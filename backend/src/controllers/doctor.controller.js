import mongoose from 'mongoose';
import { doctorModel } from '../models/doctor.model.js';
import {
  deleteFromCloudinary,
  uploadToCloudinary,
} from '../utils/cloudinary.js';
import JWT from 'jsonwebtoken';
import bcrypt from 'bcrypt';
import fs from 'node:fs';

// Helper functions

const removeTempFile = (filePath) => {
  if (!filePath) return;

  try {
    if (fs.existsSync(filePath)) fs.unlinkSync(filePath);
  } catch (error) {
    console.error('Failed to remove temporary upload:', error.message);
  }
};

const parseTimeToMinutes = (value = '') => {
  if (typeof value !== 'string') return Infinity;

  const match = value.trim().match(/^(\d{1,2}):(\d{2})\s*(AM|PM)$/i);
  if (!match) return Infinity;

  const hours = Number(match[1]);
  const minutes = Number(match[2]);
  const period = match[3].toUpperCase();

  if (hours < 1 || hours > 12 || minutes < 0 || minutes > 59) {
    return Infinity;
  }

  let normalizedHours = hours % 12;
  if (period === 'PM') normalizedHours += 12;

  return normalizedHours * 60 + minutes;
};

function dedupeAndSortSchedule(schedule = {}) {
  if (!schedule || typeof schedule !== 'object' || Array.isArray(schedule)) {
    throw new Error('Schedule must be an object keyed by date.');
  }

  const result = {};

  for (const [date, slots] of Object.entries(schedule)) {
    if (!Array.isArray(slots)) {
      throw new Error(`Schedule slots for ${date} must be an array.`);
    }

    const validSlots = slots.filter(
      (slot) =>
        typeof slot === 'string' && parseTimeToMinutes(slot) !== Infinity,
    );

    if (validSlots.length !== slots.length) {
      throw new Error(`Schedule for ${date} contains an invalid time slot.`);
    }

    result[date] = [...new Set(validSlots)].sort(
      (a, b) => parseTimeToMinutes(a) - parseTimeToMinutes(b),
    );
  }

  return result;
}

function parseScheduleInput(input) {
  if (input === undefined || input === null || input === '') {
    return {};
  }

  let schedule = input;

  if (typeof schedule === 'string') {
    try {
      schedule = JSON.parse(schedule);
    } catch {
      throw new Error('Schedule must contain valid JSON.');
    }
  }

  return dedupeAndSortSchedule(schedule);
}

function normalizeDocForClient(raw = {}) {
  const doc = { ...raw };

  if (doc.schedule instanceof Map) {
    doc.schedule = Object.fromEntries(doc.schedule);
  } else if (doc.schedule && typeof doc.schedule.forEach === 'function') {
    const scheduleObject = {};

    doc.schedule.forEach((value, key) => {
      scheduleObject[key] = Array.isArray(value) ? value : [];
    });

    doc.schedule = scheduleObject;
  } else if (!doc.schedule || typeof doc.schedule !== 'object') {
    doc.schedule = {};
  }

  doc.availability ??= 'Available';
  doc.patients ??= '';
  doc.rating ??= 0;
  doc.fee ??= doc.fees ?? doc.consultationFee ?? 0;

  delete doc.password;

  return doc;
}

const isValidDoctorId = (id) => mongoose.isValidObjectId(id);

const escapeRegex = (value) => value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

// Create doctor

export const createDoctorController = async (req, res) => {
  try {
    const body = req.body || {};
    const secret = process.env.JWT_SECRET;

    if (!secret) {
      console.error('JWT_SECRET is not configured.');
      removeTempFile(req.file?.path);

      return res.status(500).json({
        success: false,
        message: 'Server misconfigured.',
      });
    }

    if (
      typeof body.email !== 'string' ||
      !body.email.trim() ||
      typeof body.password !== 'string' ||
      !body.password ||
      typeof body.name !== 'string' ||
      !body.name.trim()
    ) {
      removeTempFile(req.file?.path);

      return res.status(400).json({
        success: false,
        message: 'Name, email and password are required.',
      });
    }

    const normalizedEmail = body.email.trim().toLowerCase();

    if (!/^\S+@\S+\.\S+$/.test(normalizedEmail)) {
      removeTempFile(req.file?.path);

      return res.status(400).json({
        success: false,
        message: 'Please provide a valid email address.',
      });
    }

    if (body.password.length < 8) {
      removeTempFile(req.file?.path);

      return res.status(400).json({
        success: false,
        message: 'Password must be at least 8 characters long.',
      });
    }

    const existingDoctor = await doctorModel.findOne({
      email: normalizedEmail,
    });

    if (existingDoctor) {
      removeTempFile(req.file?.path);

      return res.status(409).json({
        success: false,
        message: 'Email already exists.',
      });
    }

    const fee =
      body.fee === undefined || body.fee === '' ? 0 : Number(body.fee);

    const rating =
      body.rating === undefined || body.rating === '' ? 0 : Number(body.rating);

    if (!Number.isFinite(fee) || fee < 0) {
      removeTempFile(req.file?.path);

      return res.status(400).json({
        success: false,
        message: 'Fee must be a valid non-negative number.',
      });
    }

    if (!Number.isFinite(rating) || rating < 0 || rating > 5) {
      removeTempFile(req.file?.path);

      return res.status(400).json({
        success: false,
        message: 'Rating must be between 0 and 5.',
      });
    }

    const availability = body.availability || 'Available';

    if (!['Available', 'Unavailable'].includes(availability)) {
      removeTempFile(req.file?.path);

      return res.status(400).json({
        success: false,
        message: 'Availability must be Available or Unavailable.',
      });
    }

    let schedule;

    try {
      schedule = parseScheduleInput(body.schedule);
    } catch (error) {
      removeTempFile(req.file?.path);

      return res.status(400).json({
        success: false,
        message: error.message,
      });
    }

    let imageUrl = body.imageUrl || null;
    let imagePublicId = body.imagePublicId || null;

    if (req.file?.path) {
      try {
        const uploaded = await uploadToCloudinary(
          req.file.path,
          'curelife/doctors',
        );

        imageUrl = uploaded?.secure_url || uploaded?.url || imageUrl;

        imagePublicId =
          uploaded?.public_id || uploaded?.publicId || imagePublicId;

        if (!imageUrl) {
          throw new Error('Cloudinary did not return an image URL.');
        }
      } finally {
        removeTempFile(req.file.path);
      }
    }

    const hashedPassword = await bcrypt.hash(body.password, 10);

    const doctor = new doctorModel({
      email: normalizedEmail,
      password: hashedPassword,
      name: body.name.trim(),
      specialization: body.specialization || '',
      imageUrl,
      imagePublicId,
      availability,
      experience: body.experience || '',
      qualifications: body.qualifications || '',
      location: body.location || '',
      about: body.about || '',
      fee,
      schedule,
      success: body.success || '',
      patients: body.patients || '',
      rating,
    });

    await doctor.save();

    const token = JWT.sign(
      {
        id: doctor._id.toString(),
        email: doctor.email,
        role: 'doctor',
      },
      secret,
      { expiresIn: '7d' },
    );

    return res.status(201).json({
      success: true,
      message: 'Doctor created successfully.',
      data: normalizeDocForClient(doctor.toObject()),
      token,
    });
  } catch (error) {
    removeTempFile(req.file?.path);
    console.error('Error in createDoctorController:', error);

    if (error.code === 11000) {
      return res.status(409).json({
        success: false,
        message: 'Email already exists.',
      });
    }

    if (error.name === 'ValidationError' || error.name === 'CastError') {
      return res.status(400).json({
        success: false,
        message: error.message,
      });
    }

    return res.status(500).json({
      success: false,
      message: 'Internal server error.',
    });
  }
};

// Get doctors

export const getDoctorsController = async (req, res) => {
  try {
    const { q = '', limit: limitRaw = 200, page: pageRaw = 1 } = req.query;

    const limit = Math.min(
      500,
      Math.max(1, Number.parseInt(limitRaw, 10) || 200),
    );

    const page = Math.max(1, Number.parseInt(pageRaw, 10) || 1);

    const skip = (page - 1) * limit;
    const match = {};

    if (typeof q === 'string' && q.trim()) {
      const search = new RegExp(escapeRegex(q.trim()), 'i');

      match.$or = [
        { name: search },
        { specialization: search },
        { speciality: search },
        { email: search },
      ];
    }

    const [doctors, total] = await Promise.all([
      doctorModel.aggregate([
        { $match: match },
        {
          $lookup: {
            from: 'appointments',
            localField: '_id',
            foreignField: 'doctorId',
            as: 'appointments',
          },
        },
        {
          $addFields: {
            appointmentsTotal: {
              $size: '$appointments',
            },

            appointmentsCompleted: {
              $size: {
                $filter: {
                  input: '$appointments',
                  as: 'appointment',
                  cond: {
                    $eq: ['$$appointment.status', 'Completed'],
                  },
                },
              },
            },

            appointmentsCanceled: {
              $size: {
                $filter: {
                  input: '$appointments',
                  as: 'appointment',
                  cond: {
                    $in: ['$$appointment.status', ['Canceled', 'Cancelled']],
                  },
                },
              },
            },

            earnings: {
              $sum: {
                $map: {
                  input: {
                    $filter: {
                      input: '$appointments',
                      as: 'appointment',
                      cond: {
                        $eq: ['$$appointment.status', 'Completed'],
                      },
                    },
                  },
                  as: 'appointment',
                  in: {
                    $ifNull: ['$$appointment.fees', '$$appointment.fee'],
                  },
                },
              },
            },
          },
        },
        {
          $project: {
            appointments: 0,
            password: 0,
          },
        },
        { $sort: { name: 1 } },
        { $skip: skip },
        { $limit: limit },
      ]),

      doctorModel.countDocuments(match),
    ]);

    const normalized = doctors.map((doctor) => {
      const data = normalizeDocForClient(doctor);

      return {
        ...data,
        id: doctor._id,
        specialization: doctor.specialization || doctor.speciality || '',
        fee: doctor.fee ?? doctor.fees ?? doctor.consultationFee ?? 0,
        imageUrl: doctor.imageUrl || doctor.image || doctor.avatar || null,
        appointmentsTotal: doctor.appointmentsTotal || 0,
        appointmentsCompleted: doctor.appointmentsCompleted || 0,
        appointmentsCanceled: doctor.appointmentsCanceled || 0,
        earnings: doctor.earnings || 0,
        raw: data,
      };
    });

    return res.status(200).json({
      success: true,
      data: normalized,
      doctors: normalized,
      meta: {
        page,
        limit,
        total,
        totalPages: Math.ceil(total / limit),
      },
    });
  } catch (error) {
    console.error('Error in getDoctorsController:', error);

    return res.status(500).json({
      success: false,
      message: 'Server error.',
    });
  }
};

// Get doctor by ID

export const getDoctorByIdController = async (req, res) => {
  try {
    const { id } = req.params;

    if (!isValidDoctorId(id)) {
      return res.status(400).json({
        success: false,
        message: 'Invalid doctor ID.',
      });
    }

    const doctor = await doctorModel.findById(id).select('-password').lean();

    if (!doctor) {
      return res.status(404).json({
        success: false,
        message: 'Doctor not found.',
      });
    }

    return res.status(200).json({
      success: true,
      message: 'Doctor fetched successfully.',
      data: normalizeDocForClient(doctor),
    });
  } catch (error) {
    console.error('Error in getDoctorByIdController:', error);

    return res.status(500).json({
      success: false,
      message: 'Server error.',
    });
  }
};

// Update doctor

export const updateDoctorController = async (req, res) => {
  try {
    const { id } = req.params;
    const body = req.body || {};

    if (!isValidDoctorId(id)) {
      removeTempFile(req.file?.path);

      return res.status(400).json({
        success: false,
        message: 'Invalid doctor ID.',
      });
    }

    // Verify that the logged-in doctor owns this profile.
    if (!req.doctor || String(req.doctor._id) !== String(id)) {
      removeTempFile(req.file?.path);

      return res.status(403).json({
        success: false,
        message: 'Not authorized to update this doctor.',
      });
    }

    const existing = await doctorModel.findById(id).select('+password');

    if (!existing) {
      removeTempFile(req.file?.path);

      return res.status(404).json({
        success: false,
        message: 'Doctor not found.',
      });
    }

    // Validate schedule before updating anything.
    let updatedSchedule;

    if (body.schedule !== undefined) {
      try {
        updatedSchedule = parseScheduleInput(body.schedule);
      } catch (error) {
        removeTempFile(req.file?.path);

        return res.status(400).json({
          success: false,
          message: error.message,
        });
      }
    }

    // Validate fee.
    let updatedFee;

    if (body.fee !== undefined) {
      updatedFee = Number(body.fee);

      if (!Number.isFinite(updatedFee) || updatedFee < 0) {
        removeTempFile(req.file?.path);

        return res.status(400).json({
          success: false,
          message: 'Fee must be a non-negative number.',
        });
      }
    }

    // Validate availability.
    if (
      body.availability !== undefined &&
      !['Available', 'Unavailable'].includes(body.availability)
    ) {
      removeTempFile(req.file?.path);

      return res.status(400).json({
        success: false,
        message: 'Invalid availability status.',
      });
    }

    // Validate email.
    let normalizedEmail;

    if (body.email !== undefined) {
      if (
        typeof body.email !== 'string' ||
        !/^\S+@\S+\.\S+$/.test(body.email.trim())
      ) {
        removeTempFile(req.file?.path);

        return res.status(400).json({
          success: false,
          message: 'Please provide a valid email address.',
        });
      }

      normalizedEmail = body.email.trim().toLowerCase();

      const otherDoctor = await doctorModel.findOne({
        email: normalizedEmail,
        _id: { $ne: id },
      });

      if (otherDoctor) {
        removeTempFile(req.file?.path);

        return res.status(409).json({
          success: false,
          message: 'Email already in use.',
        });
      }
    }

    // Validate password if supplied.
    let hashedPassword;

    if (body.password) {
      if (typeof body.password !== 'string' || body.password.length < 8) {
        removeTempFile(req.file?.path);

        return res.status(400).json({
          success: false,
          message: 'Password must be at least 8 characters long.',
        });
      }

      hashedPassword = await bcrypt.hash(body.password, 10);
    }

    // Update profile image.
    if (req.file?.path) {
      let uploaded;

      try {
        uploaded = await uploadToCloudinary(req.file.path, 'curelife/doctors');
      } finally {
        removeTempFile(req.file.path);
      }

      if (!uploaded?.secure_url && !uploaded?.url) {
        throw new Error('Cloudinary image upload failed.');
      }

      const previousPublicId = existing.imagePublicId;

      existing.imageUrl = uploaded.secure_url || uploaded.url;

      existing.imagePublicId =
        uploaded.public_id || uploaded.publicId || existing.imagePublicId;

      // Remove old image without blocking the profile update.
      if (previousPublicId && previousPublicId !== existing.imagePublicId) {
        deleteFromCloudinary(previousPublicId).catch((error) => {
          console.warn('Old image cleanup warning:', error.message || error);
        });
      }
    } else if (typeof body.imageUrl === 'string') {
      existing.imageUrl = body.imageUrl.trim() || null;
    }

    // Update editable profile fields only.
    const updatableFields = [
      'name',
      'specialization',
      'experience',
      'qualifications',
      'location',
      'about',
    ];

    for (const field of updatableFields) {
      if (body[field] !== undefined) {
        existing[field] = body[field];
      }
    }

    // Update fee.
    if (updatedFee !== undefined) {
      existing.fee = updatedFee;
    }

    // Update availability.
    if (body.availability !== undefined) {
      existing.availability = body.availability;
    }

    // Update schedule.
    if (updatedSchedule !== undefined) {
      existing.schedule = updatedSchedule;
    }

    // Update email.
    if (normalizedEmail !== undefined) {
      existing.email = normalizedEmail;
    }

    // Update password.
    if (hashedPassword) {
      existing.password = hashedPassword;
    }

    // IMPORTANT:
    // rating, patients and success are server-managed statistics.
    // Doctors cannot update them through this endpoint.

    await existing.save();

    return res.status(200).json({
      success: true,
      message: 'Doctor details updated successfully.',
      data: normalizeDocForClient(existing.toObject()),
    });
  } catch (error) {
    removeTempFile(req.file?.path);

    console.error('Error in updateDoctorController:', error);

    if (error.code === 11000) {
      return res.status(409).json({
        success: false,
        message: 'Email already in use.',
      });
    }

    if (error.name === 'ValidationError' || error.name === 'CastError') {
      return res.status(400).json({
        success: false,
        message: error.message,
      });
    }

    return res.status(500).json({
      success: false,
      message: 'Server error.',
    });
  }
};

// Delete doctor

export const deleteDoctorController = async (req, res) => {
  try {
    const { id } = req.params;

    if (!isValidDoctorId(id)) {
      return res.status(400).json({
        success: false,
        message: 'Invalid doctor ID.',
      });
    }

    const doctor = await doctorModel.findById(id);

    if (!doctor) {
      return res.status(404).json({
        success: false,
        message: 'Doctor not found.',
      });
    }

    // IMPORTANT: Protect this route with admin authorization middleware.
    if (doctor.imagePublicId) {
      try {
        await deleteFromCloudinary(doctor.imagePublicId);
      } catch (error) {
        console.warn(
          'Cloudinary image deletion warning:',
          error.message || error,
        );
      }
    }

    await doctorModel.findByIdAndDelete(id);

    return res.status(200).json({
      success: true,
      message: 'Doctor deleted successfully.',
    });
  } catch (error) {
    console.error('Error in deleteDoctorController:', error);

    return res.status(500).json({
      success: false,
      message: 'Server error.',
    });
  }
};

// Toggle availability

export const toggleAvailabity = async (req, res) => {
  try {
    const { id } = req.params;

    if (!isValidDoctorId(id)) {
      return res.status(400).json({
        success: false,
        message: 'Invalid doctor ID.',
      });
    }

    if (!req.doctor || String(req.doctor._id || req.doctor.id) !== String(id)) {
      return res.status(403).json({
        success: false,
        message: 'Not authorized to update this doctor.',
      });
    }

    const doctor = await doctorModel.findById(id);

    if (!doctor) {
      return res.status(404).json({
        success: false,
        message: 'Doctor not found.',
      });
    }

    doctor.availability =
      doctor.availability === 'Available' ? 'Unavailable' : 'Available';

    await doctor.save();

    return res.status(200).json({
      success: true,
      message: 'Availability updated successfully.',
      data: normalizeDocForClient(doctor.toObject()),
    });
  } catch (error) {
    console.error('Error in toggleAvailabity:', error);

    return res.status(500).json({
      success: false,
      message: 'Server error.',
    });
  }
};

// Doctor login

export const doctorLoginController = async (req, res) => {
  try {
    const { email, password } = req.body || {};

    if (
      typeof email !== 'string' ||
      !email.trim() ||
      typeof password !== 'string' ||
      !password
    ) {
      return res.status(400).json({
        success: false,
        message: 'Email and password are required.',
      });
    }

    const secret = process.env.JWT_SECRET;

    if (!secret) {
      console.error('JWT_SECRET is not configured.');

      return res.status(500).json({
        success: false,
        message: 'Server misconfigured.',
      });
    }

    const doctor = await doctorModel
      .findOne({ email: email.trim().toLowerCase() })
      .select('+password');

    if (!doctor) {
      return res.status(401).json({
        success: false,
        message: 'Invalid credentials.',
      });
    }

    const passwordMatches = await bcrypt.compare(password, doctor.password);

    if (!passwordMatches) {
      return res.status(401).json({
        success: false,
        message: 'Invalid credentials.',
      });
    }

    const token = JWT.sign(
      {
        id: doctor._id.toString(),
        email: doctor.email,
        role: 'doctor',
      },
      secret,
      { expiresIn: '7d' },
    );

    return res.status(200).json({
      success: true,
      message: 'Doctor login successful.',
      token,
      data: normalizeDocForClient(doctor.toObject()),
    });
  } catch (error) {
    console.error('Error in doctorLoginController:', error);

    return res.status(500).json({
      success: false,
      message: 'Internal server error.',
    });
  }
};
