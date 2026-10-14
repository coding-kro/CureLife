import mongoose from 'mongoose';
import crypto from 'node:crypto';
import dotenv from 'dotenv';
import Razorpay from 'razorpay';

import { appointmentModel } from '../models/appointment.model.js';
import { doctorModel } from '../models/doctor.model.js';
import { getAuth } from '@clerk/express';
import { clerkClient } from '@clerk/clerk-sdk-node';

dotenv.config();

const MAJOR_ADMIN_ID = process.env.MAJOR_ADMIN_ID || null;

const razorpay =
  process.env.RAZORPAY_KEY_ID && process.env.RAZORPAY_KEY_SECRET
    ? new Razorpay({
        key_id: process.env.RAZORPAY_KEY_ID,
        key_secret: process.env.RAZORPAY_KEY_SECRET,
      })
    : null;

// HELPERS

function resolveClerkUserId(req) {
  try {
    const auth = req.auth || {};

    if (auth.userId || auth.user_id || auth.user?.id) {
      return auth.userId || auth.user_id || auth.user.id;
    }

    if (req.user?.id) return req.user.id;

    return getAuth(req)?.userId || null;
  } catch {
    return null;
  }
}

function escapeRegex(value = '') {
  return String(value).replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

function pagination(query = {}) {
  const limit = Math.min(
    200,
    Math.max(1, Number.parseInt(query.limit, 10) || 50),
  );

  const page = Math.max(1, Number.parseInt(query.page, 10) || 1);

  return {
    limit,
    page,
    skip: (page - 1) * limit,
  };
}

function getDoctorImage(doctor) {
  return {
    url: doctor.imageUrl || doctor.image || doctor.profileImage?.url || '',
    publicId: doctor.imagePublicId || doctor.profileImage?.publicId || '',
  };
}

function buildSearchFilter(search) {
  if (!search || !String(search).trim()) return {};

  const regex = new RegExp(escapeRegex(String(search).trim()), 'i');

  return {
    $or: [{ patientName: regex }, { mobile: regex }, { notes: regex }],
  };
}

// GET ALL APPOINTMENTS
// Protect this route with admin/doctor authorization.

export const getAppointementsController = async (req, res) => {
  try {
    const {
      doctorId,
      mobile,
      status,
      search = '',
      patientClerkId,
      createdBy,
    } = req.query;

    const { limit, page, skip } = pagination(req.query);

    const filter = {};

    if (doctorId) {
      if (!mongoose.isValidObjectId(doctorId)) {
        return res.status(400).json({
          success: false,
          message: 'Invalid doctor ID',
        });
      }

      filter.doctorId = doctorId;
    }

    if (mobile) filter.mobile = mobile;
    if (status) filter.status = status;
    if (patientClerkId) filter.createdBy = patientClerkId;
    if (createdBy) filter.createdBy = createdBy;

    Object.assign(filter, buildSearchFilter(search));

    const [appointments, total] = await Promise.all([
      appointmentModel
        .find(filter)
        .sort({ createdAt: -1 })
        .skip(skip)
        .limit(limit)
        .populate('doctorId', 'name specialization owner imageUrl image')
        .lean(),

      appointmentModel.countDocuments(filter),
    ]);

    return res.status(200).json({
      success: true,
      appointments,
      meta: {
        page,
        limit,
        total,
        count: appointments.length,
      },
      message: 'Appointments fetched successfully',
    });
  } catch (error) {
    console.error('getAppointementsController:', error);

    return res.status(500).json({
      success: false,
      message: 'Unable to fetch appointments',
    });
  }
};

// GET APPOINTMENTS FOR THE LOGGED-IN PATIENT
// Do not trust a client-supplied createdBy value.

export const getAppointementsByPatientController = async (req, res) => {
  try {
    const clerkUserId = resolveClerkUserId(req);

    if (!clerkUserId) {
      return res.status(401).json({
        success: false,
        message: 'Authentication required',
      });
    }

    const appointments = await appointmentModel
      .find({ createdBy: clerkUserId })
      .sort({ date: 1, time: 1 })
      .populate('doctorId', 'name specialization imageUrl image')
      .lean();

    return res.status(200).json({
      success: true,
      appointments,
      message: 'Patient appointments fetched successfully',
    });
  } catch (error) {
    console.error('getAppointementsByPatientController:', error);

    return res.status(500).json({
      success: false,
      message: 'Unable to fetch patient appointments',
    });
  }
};

// CREATE APPOINTMENT
// Supports Cash, Online (Razorpay), and free appointments.

export const createAppointmentController = async (req, res) => {
  let createdAppointmentId = null;

  try {
    const {
      doctorId,
      patientName,
      mobile,
      age,
      gender = '',
      date,
      time,
      paymentMethod = 'Online',
    } = req.body || {};

    const clerkUserId = resolveClerkUserId(req);

    if (!clerkUserId) {
      return res.status(401).json({
        success: false,
        message: 'Authentication required',
      });
    }

    if (
      !doctorId ||
      !patientName?.trim() ||
      !mobile?.trim() ||
      !date ||
      !time
    ) {
      return res.status(400).json({
        success: false,
        message: 'Doctor, patient name, mobile, date, and time are required',
      });
    }

    if (!mongoose.isValidObjectId(doctorId)) {
      return res.status(400).json({
        success: false,
        message: 'Invalid doctor ID',
      });
    }

    if (!['Cash', 'Online'].includes(paymentMethod)) {
      return res.status(400).json({
        success: false,
        message: 'Payment method must be Cash or Online',
      });
    }

    if (
      age !== undefined &&
      age !== null &&
      age !== '' &&
      (!Number.isFinite(Number(age)) || Number(age) < 0 || Number(age) > 130)
    ) {
      return res.status(400).json({
        success: false,
        message: 'Please provide a valid patient age',
      });
    }

    const doctor = await doctorModel.findById(doctorId).lean();

    if (!doctor) {
      return res.status(404).json({
        success: false,
        message: 'Doctor not found',
      });
    }

    // Always use the fee saved in the database.
    const numericFee = Number(doctor.fee);

    if (!Number.isFinite(numericFee) || numericFee < 0) {
      return res.status(400).json({
        success: false,
        message: 'Doctor fee is invalid',
      });
    }

    // Basic duplicate-slot check.
    // For high traffic, implement an atomic slot reservation as well.
    const existingBooking = await appointmentModel.findOne({
      doctorId: doctor._id,
      date: String(date),
      time: String(time),
      status: { $nin: ['Canceled', 'Completed'] },
    });

    if (existingBooking) {
      return res.status(409).json({
        success: false,
        message: 'This appointment slot is already booked',
      });
    }

    const baseAppointment = {
      owner: doctor.owner || MAJOR_ADMIN_ID || String(doctor._id),
      createdBy: clerkUserId,
      patientName: patientName.trim(),
      mobile: mobile.trim(),
      age: age === '' || age == null ? null : Number(age),
      gender,
      doctorId: doctor._id,
      doctorName: doctor.name || '',
      speciality: doctor.specialization || doctor.speciality || '',
      doctorImage: getDoctorImage(doctor),
      date: String(date),
      time: String(time),
      fees: numericFee,
      status: 'Pending',
      payment: {
        method: paymentMethod,
        status: 'Pending',
        amount: numericFee,
        providerId: '',
        meta: {},
      },
    };

    // Free appointment.
    if (numericFee === 0) {
      const appointment = await appointmentModel.create({
        ...baseAppointment,
        status: 'Confirmed',
        payment: {
          ...baseAppointment.payment,
          status: 'Paid',
          amount: 0,
        },
        paidAt: new Date(),
      });

      return res.status(201).json({
        success: true,
        appointment,
        keyId: null,
        order: null,
        message: 'Free appointment created successfully',
      });
    }

    // Cash appointment.
    if (paymentMethod === 'Cash') {
      const appointment = await appointmentModel.create(baseAppointment);

      return res.status(201).json({
        success: true,
        appointment,
        keyId: null,
        order: null,
        message: 'Cash appointment created successfully',
      });
    }

    // Online appointment requires Razorpay configuration.
    if (!razorpay) {
      return res.status(500).json({
        success: false,
        message: 'Razorpay is not configured on the server',
      });
    }

    // Razorpay expects the amount in paise.
    const amountInPaise = Math.round(numericFee * 100);

    if (!Number.isSafeInteger(amountInPaise) || amountInPaise <= 0) {
      return res.status(400).json({
        success: false,
        message: 'Invalid payment amount',
      });
    }

    const order = await razorpay.orders.create({
      amount: amountInPaise,
      currency: 'INR',
      receipt: `appt_${new mongoose.Types.ObjectId()}`,
      notes: {
        doctorId: String(doctor._id),
        patientName: patientName.trim().slice(0, 100),
        clerkUserId,
      },
    });

    const appointment = await appointmentModel.create({
      ...baseAppointment,
      sessionId: order.id,
      payment: {
        ...baseAppointment.payment,
        providerId: order.id,
        meta: {
          razorpayOrderId: order.id,
        },
      },
    });

    createdAppointmentId = appointment._id;

    return res.status(201).json({
      success: true,
      appointment,
      keyId: process.env.RAZORPAY_KEY_ID,
      order: {
        id: order.id,
        amount: order.amount,
        currency: order.currency,
      },
      message: 'Appointment and Razorpay order created',
    });
  } catch (error) {
    console.error('createAppointmentController:', error);

    // Best-effort cleanup if the appointment was created but a later
    // operation failed. Never expose server details to the client.
    if (createdAppointmentId) {
      try {
        await appointmentModel.findByIdAndDelete(createdAppointmentId);
      } catch (cleanupError) {
        console.error('Appointment cleanup failed:', cleanupError);
      }
    }

    return res.status(500).json({
      success: false,
      message: 'Unable to create appointment',
    });
  }
};

// CONFIRM RAZORPAY PAYMENT

export const confirmPaymentController = async (req, res) => {
  try {
    const { razorpay_order_id, razorpay_payment_id, razorpay_signature } =
      req.body || {};

    const clerkUserId = resolveClerkUserId(req);

    if (!clerkUserId) {
      return res.status(401).json({
        success: false,
        message: 'Authentication required',
      });
    }

    if (!razorpay_order_id || !razorpay_payment_id || !razorpay_signature) {
      return res.status(400).json({
        success: false,
        message: 'Missing Razorpay payment details',
      });
    }

    if (!razorpay || !process.env.RAZORPAY_KEY_SECRET) {
      return res.status(500).json({
        success: false,
        message: 'Razorpay is not configured',
      });
    }

    // Verify Razorpay's HMAC signature.
    const expectedSignature = crypto
      .createHmac('sha256', process.env.RAZORPAY_KEY_SECRET)
      .update(`${razorpay_order_id}|${razorpay_payment_id}`)
      .digest('hex');

    if (!/^[a-f0-9]{64}$/i.test(razorpay_signature)) {
      return res.status(400).json({
        success: false,
        message: 'Invalid payment signature',
      });
    }

    const received = Buffer.from(razorpay_signature, 'hex');
    const expected = Buffer.from(expectedSignature, 'hex');

    if (
      received.length !== expected.length ||
      !crypto.timingSafeEqual(received, expected)
    ) {
      return res.status(400).json({
        success: false,
        message: 'Invalid payment signature',
      });
    }

    // Only the user who created this appointment can confirm it.
    const appointment = await appointmentModel.findOne({
      sessionId: razorpay_order_id,
      createdBy: clerkUserId,
    });

    if (!appointment) {
      return res.status(404).json({
        success: false,
        message: 'Appointment not found for this payment',
      });
    }

    if (appointment.status === 'Canceled') {
      return res.status(409).json({
        success: false,
        message: 'This appointment has been canceled',
      });
    }

    // Verify payment details directly with Razorpay.
    const payment = await razorpay.payments.fetch(razorpay_payment_id);

    if (payment.order_id !== razorpay_order_id) {
      return res.status(400).json({
        success: false,
        message: 'Payment does not match the order',
      });
    }

    if (payment.currency !== 'INR') {
      return res.status(400).json({
        success: false,
        message: 'Unexpected payment currency',
      });
    }

    const expectedAmount = Math.round(Number(appointment.fees) * 100);

    if (payment.amount !== expectedAmount) {
      return res.status(400).json({
        success: false,
        message: 'Payment amount does not match appointment fee',
      });
    }

    if (payment.status !== 'captured') {
      return res.status(400).json({
        success: false,
        message: 'Payment has not been captured',
      });
    }

    // Idempotency: don't replace an already recorded payment.
    if (
      appointment.payment?.status === 'Paid' &&
      appointment.payment?.providerId !== razorpay_payment_id
    ) {
      return res.status(409).json({
        success: false,
        message: 'A different payment has already been recorded',
      });
    }

    appointment.payment.status = 'Paid';
    appointment.payment.method = 'Online';
    appointment.payment.providerId = razorpay_payment_id;

    appointment.payment.meta = {
      ...(appointment.payment.meta?.toObject?.() ||
        appointment.payment.meta ||
        {}),
      razorpayOrderId: razorpay_order_id,
      razorpayPaymentId: razorpay_payment_id,
    };

    appointment.status = 'Confirmed';
    appointment.paidAt = appointment.paidAt || new Date();

    await appointment.save();

    return res.status(200).json({
      success: true,
      appointment,
      message: 'Payment verified and appointment confirmed',
    });
  } catch (error) {
    console.error('confirmPaymentController:', error);

    return res.status(500).json({
      success: false,
      message: 'Unable to verify payment',
    });
  }
};

// UPDATE / RESCHEDULE APPOINTMENT
// Protect this route with appropriate authorization.

export const updateAppointementController = async (req, res) => {
  try {
    const { id } = req.body || {};

    if (!id || !mongoose.isValidObjectId(id)) {
      return res.status(400).json({
        success: false,
        message: 'A valid appointment ID is required',
      });
    }

    const appointment = await appointmentModel.findById(id);

    if (!appointment) {
      return res.status(404).json({
        success: false,
        message: 'Appointment not found',
      });
    }

    const body = req.body || {};
    const terminal = ['Completed', 'Canceled'].includes(appointment.status);

    if (terminal && body.status && body.status !== appointment.status) {
      return res.status(400).json({
        success: false,
        message: 'Cannot change a completed or canceled appointment',
      });
    }

    const update = {};

    const allowedStatuses = [
      'Pending',
      'Confirmed',
      'Completed',
      'Canceled',
      'Rescheduled',
    ];

    if (body.status !== undefined) {
      if (!allowedStatuses.includes(body.status)) {
        return res.status(400).json({
          success: false,
          message: 'Invalid appointment status',
        });
      }

      update.status = body.status;
    }

    if (body.notes !== undefined) {
      update.notes = body.notes;
    }

    if (body.date !== undefined || body.time !== undefined) {
      if (terminal) {
        return res.status(400).json({
          success: false,
          message: 'Cannot reschedule a completed or canceled appointment',
        });
      }

      if (!body.date || !body.time) {
        return res.status(400).json({
          success: false,
          message: 'Both date and time are required for rescheduling',
        });
      }

      const duplicate = await appointmentModel.findOne({
        _id: { $ne: id },
        doctorId: appointment.doctorId,
        date: String(body.date),
        time: String(body.time),
        status: { $nin: ['Canceled', 'Completed'] },
      });

      if (duplicate) {
        return res.status(409).json({
          success: false,
          message: 'The requested appointment slot is already booked',
        });
      }

      update.date = String(body.date);
      update.time = String(body.time);
      update.status = 'Rescheduled';
      update.rescheduledTo = {
        date: String(body.date),
        time: String(body.time),
      };
    }

    const updated = await appointmentModel
      .findByIdAndUpdate(id, update, {
        new: true,
        runValidators: true,
      })
      .populate('doctorId', 'name specialization imageUrl image')
      .lean();

    return res.status(200).json({
      success: true,
      appointment: updated,
      message: 'Appointment updated successfully',
    });
  } catch (error) {
    console.error('updateAppointementController:', error);

    return res.status(500).json({
      success: false,
      message: 'Unable to update appointment',
    });
  }
};

// CANCEL APPOINTMENT
// Protect this route with ownership/admin authorization.

export const cancelAppointmentController = async (req, res) => {
  try {
    const { id } = req.body || {};

    if (!id || !mongoose.isValidObjectId(id)) {
      return res.status(400).json({
        success: false,
        message: 'A valid appointment ID is required',
      });
    }

    const appointment = await appointmentModel.findById(id);

    if (!appointment) {
      return res.status(404).json({
        success: false,
        message: 'Appointment not found',
      });
    }

    if (appointment.status === 'Completed') {
      return res.status(400).json({
        success: false,
        message: 'Completed appointments cannot be canceled',
      });
    }

    if (appointment.status === 'Canceled') {
      return res.status(200).json({
        success: true,
        appointment,
        message: 'Appointment is already canceled',
      });
    }

    appointment.status = 'Canceled';

    await appointment.save();

    return res.status(200).json({
      success: true,
      appointment,
      message: 'Appointment canceled successfully',
    });
  } catch (error) {
    console.error('cancelAppointmentController:', error);

    return res.status(500).json({
      success: false,
      message: 'Unable to cancel appointment',
    });
  }
};

// DASHBOARD STATISTICS
// Protect this route with admin authorization.

export const getStatsController = async (req, res) => {
  try {
    const sevenDaysAgo = new Date();
    sevenDaysAgo.setDate(sevenDaysAgo.getDate() - 7);

    const [total, paidAgg, recentLast7Days] = await Promise.all([
      appointmentModel.countDocuments(),

      appointmentModel.aggregate([
        { $match: { 'payment.status': 'Paid' } },
        {
          $group: {
            _id: null,
            total: { $sum: '$fees' },
          },
        },
      ]),

      appointmentModel.countDocuments({
        createdAt: { $gte: sevenDaysAgo },
      }),
    ]);

    const revenue = paidAgg[0]?.total || 0;

    return res.status(200).json({
      success: true,
      stats: {
        total,
        revenue,
        recentLast7Days,
      },
    });
  } catch (error) {
    console.error('getStatsController:', error);

    return res.status(500).json({
      success: false,
      message: 'Unable to fetch dashboard statistics',
    });
  }
};

// GET APPOINTMENTS BY DOCTOR
// Protect this route with doctor/admin authorization.

export const getAppointmentByDoctorController = async (req, res) => {
  try {
    const { doctorId } = req.params;

    if (!doctorId || !mongoose.isValidObjectId(doctorId)) {
      return res.status(400).json({
        success: false,
        message: 'A valid doctor ID is required',
      });
    }

    const { mobile, status, search = '' } = req.query;

    const { limit, page, skip } = pagination(req.query);

    const filter = { doctorId };

    if (mobile) filter.mobile = mobile;
    if (status) filter.status = status;

    Object.assign(filter, buildSearchFilter(search));

    const [appointments, total] = await Promise.all([
      appointmentModel
        .find(filter)
        .sort({ date: 1, time: 1 })
        .skip(skip)
        .limit(limit)
        .populate('doctorId', 'name specialization owner imageUrl image')
        .lean(),

      appointmentModel.countDocuments(filter),
    ]);

    return res.status(200).json({
      success: true,
      appointments,
      meta: {
        page,
        limit,
        total,
        count: appointments.length,
      },
      message: 'Doctor appointments fetched successfully',
    });
  } catch (error) {
    console.error('getAppointmentByDoctorController:', error);

    return res.status(500).json({
      success: false,
      message: 'Unable to fetch doctor appointments',
    });
  }
};

// GET REGISTERED CLERK USER COUNT
// Protect this route with admin authorization.

export const getRegisterUserCountController = async (req, res) => {
  try {
    const result = await clerkClient.users.getCount();

    return res.status(200).json({
      success: true,
      totalUsers: result,
      message: 'Registered user count fetched successfully',
    });
  } catch (error) {
    console.error('getRegisterUserCountController:', error);

    return res.status(500).json({
      success: false,
      message: 'Unable to fetch registered user count',
    });
  }
};
