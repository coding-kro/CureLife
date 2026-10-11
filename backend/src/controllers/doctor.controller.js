import { doctorModel } from '../models/doctor.model.js';
import { uploadToCloudinary } from '../utils/cloudinary.js';
import JWT from 'jsonwebtoken';
import bcrypt from 'bcrypt';
import fs from 'fs';
// HELPER FUNCTIONS

// this function will convert time 12hrs to number of minutes since midnight
// and return AM or PM
const parseTimeToMinutes = (t = '') => {
  const [time = '0:00', ampm = ''] = (t || '').split(' ');
  const [hh = 0, mm = 0] = time.split(':').map(Number);
  let h = hh % 12;
  if ((ampm || '').toUpperCase() === 'PM') h += 12;
  return h * 60 + (mm || 0);
};

// this function remove duplicate slot and return the slot filter by time
function dedupeAndSortSchedule(schedule = {}) {
  const out = {};
  Object.entries(schedule).forEach(([date, slots]) => {
    if (!Array.isArray(slots)) return;
    const uniq = Array.from(new Set(slots));
    uniq.sort((a, b) => parseTimeToMinutes(a) - parseTimeToMinutes(b));
    out[date] = uniq;
  });
  return out;
}

// this function accept the obj or json string
function parseScheduleInput(s) {
  if (!s) return {};
  if (typeof s === 'string') {
    try {
      s = JSON.parse(s);
    } catch {
      return {};
    }
  }
  return dedupeAndSortSchedule(s || {});
}

// this function will convert doctor data into a plain text
function normalizeDocForClient(raw = {}) {
  const doc = { ...raw };

  // convert Mongoose Map to plain object
  if (doc.schedule && typeof doc.schedule.forEach === 'function') {
    const obj = {};
    doc.schedule.forEach((val, key) => {
      obj[key] = Array.isArray(val) ? val : [];
    });
    doc.schedule = obj;
  } else if (!doc.schedule || typeof doc.schedule !== 'object') {
    doc.schedule = {};
  }

  doc.availability =
    doc.availability === undefined ? 'Available' : doc.availability;
  doc.patients = doc.patients ?? '';
  doc.rating = doc.rating ?? 0;
  doc.fee = doc.fee ?? doc.fees ?? 0;

  return doc;
}

// to create a Doctor
export const createDoctorController = async (req, res) => {
  try {
    const body = req.body || {};

    if (!body.email || !body.password || !body.name) {
      return res.status(400).json({
        success: false,
        message: 'Name, email and password are required.',
      });
    }

    const normalizedEmail = body.email.trim().toLowerCase();

    const existingDoctor = await doctorModel.findOne({
      email: normalizedEmail,
    });

    if (existingDoctor) {
      // If an image was uploaded before the duplicate email check fails, clean it up!
      if (req.file?.path) {
        try {
          fs.unlinkSync(req.file.path);
        } catch (err) {
          console.error('Failed to delete local temp file:', err);
        }
      }

      return res.status(400).json({
        success: false,
        message: 'Email already exists.',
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
      } finally {
        // FIXED: Ensure temp file cleanup always runs safely inside a try/finally block
        if (req.file?.path && fs.existsSync(req.file.path)) {
          try {
            fs.unlinkSync(req.file.path);
          } catch (unlinkError) {
            console.error('Failed to delete local temp file:', unlinkError);
          }
        }
      }
    }

    const schedule = parseScheduleInput(body.schedule);

    const hashedPassword = await bcrypt.hash(body.password, 10);

    const doc = new doctorModel({
      email: normalizedEmail,
      password: hashedPassword,
      name: body.name,
      specialization: body.specialization || '',
      imageUrl,
      imagePublicId,
      availability: body.availability || 'Available',
      experience: body.experience || '',
      qualifications: body.qualifications || '',
      location: body.location || '',
      about: body.about || '',
      fee: body.fee !== undefined ? Number(body.fee) : 0,
      schedule,
      success: body.success || '',
      patients: body.patients || '',
      rating: body.rating !== undefined ? Number(body.rating) : 0,
    });

    await doc.save();

    const secret = process.env.JWT_SECRET;
    if (!secret) {
      console.warn('JWT SECRET is not defined');
      return res.status(500).json({
        success: false,
        message: 'Server Misconfigured',
      });
    }

    const token = JWT.sign(
      {
        id: doc._id.toString(),
        email: doc.email,
        role: 'doctor',
      },
      secret,
      { expiresIn: '7d' },
    );

    const out = normalizeDocForClient(doc.toObject());
    delete out.password;

    return res.status(200).json({
      success: true,
      data: out,
      token,
    });
  } catch (err) {
    // Clean up temp file if an unhandled exception occurred mid-execution
    if (req.file?.path && fs.existsSync(req.file.path)) {
      try {
        fs.unlinkSync(req.file.path);
      } catch (unlinkError) {
        console.error(
          'Failed to delete local temp file on error:',
          unlinkError,
        );
      }
    }

    console.error('Error in createDoctorController:', err);
    return res.status(500).json({
      success: false,
      message: 'Internal server error.',
    });
  }
};

// to login Doctor
export const doctorLoginController = async (req, res) => {
  try {
    const { email, password } = req.body || {};
    if (!email || !password) {
      return res.status(400).json({
        success: false,
        message: 'Email and Password are required.',
      });
    }

    const normalizedEmail = email.trim().toLowerCase();

    const doc = await doctorModel
      .findOne({ email: normalizedEmail })
      .select('+password');

    if (!doc) {
      return res.status(401).json({
        success: false,
        message: 'Invalid credentials',
      });
    }

    const isPassTrue = await bcrypt.compare(password, doc.password);

    if (!isPassTrue) {
      return res.status(401).json({
        success: false,
        message: 'Invalid credentials',
      });
    }

    const secret = process.env.JWT_SECRET;
    if (!secret) {
      console.warn('JWT SECRET is not defined');
      return res.status(500).json({
        success: false,
        message: 'Server Misconfigured',
      });
    }

    const token = JWT.sign(
      {
        id: doc._id.toString(),
        email: doc.email,
        role: 'doctor',
      },
      secret,
      { expiresIn: '7d' },
    );

    const out = normalizeDocForClient(doc.toObject());
    delete out.password;

    return res.status(201).json({
      success: true,
      token,
      data: out,
    });
  } catch (err) {
    console.error('Error in doctorLoginController:', err);
    return res.status(500).json({
      success: false,
      message: 'Internal server error.',
    });
  }
};
