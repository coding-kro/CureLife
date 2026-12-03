import mongoose from 'mongoose';
import crypto from 'node:crypto';
import Razorpay from 'razorpay';

import { appointmentModel } from '../models/appointment.model.js';
import { doctorModel } from '../models/doctor.model.js';
import { clerkClient } from '@clerk/clerk-sdk-node';

// ========================================
// RAZORPAY CONFIGURATION
// ========================================

const razorpay =
  process.env.RAZORPAY_KEY_ID && process.env.RAZORPAY_KEY_SECRET
    ? new Razorpay({
        key_id: process.env.RAZORPAY_KEY_ID,
        key_secret: process.env.RAZORPAY_KEY_SECRET,
      })
    : null;

const MAJOR_ADMIN_ID = process.env.MAJOR_ADMIN_ID || null;

// ========================================
// HELPERS
// ========================================

const resolveClerkUserId = (req) => {
  return req.authUserId || req.auth?.userId || null;
};

const isValidObjectId = (id) => mongoose.isValidObjectId(id);

const escapeRegex = (value = '') =>
  String(value).replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

const pagination = (query = {}) => {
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
};

const getDoctorImage = (doctor) => ({
  url: doctor.imageUrl || doctor.image || doctor.profileImage?.url || '',
  publicId: doctor.imagePublicId || doctor.profileImage?.publicId || '',
});

const buildSearchFilter = (search) => {
  if (!search || !String(search).trim()) return {};

  const regex = new RegExp(escapeRegex(String(search).trim()), 'i');

  return {
    $or: [{ patientName: regex }, { mobile: regex }, { notes: regex }],
  };
};

const getDoctorIdFromRequest = (req) => {
  return req.doctor?._id || req.doctor?.id || null;
};

const verifyRazorpaySignature = (orderId, paymentId, receivedSignature) => {
  if (
    !process.env.RAZORPAY_KEY_SECRET ||
    !orderId ||
    !paymentId ||
    !receivedSignature ||
    !/^[a-f0-9]{64}$/i.test(receivedSignature)
  ) {
    return false;
  }

  const expectedSignature = crypto
    .createHmac('sha256', process.env.RAZORPAY_KEY_SECRET)
    .update(`${orderId}|${paymentId}`)
    .digest('hex');

  const received = Buffer.from(receivedSignature, 'hex');
  const expected = Buffer.from(expectedSignature, 'hex');

  return (
    received.length === expected.length &&
    crypto.timingSafeEqual(received, expected)
  );
};

const getPaymentMeta = (payment) => {
  if (!payment?.meta) return {};

  if (typeof payment.meta.toObject === 'function') {
    return payment.meta.toObject();
  }

  return { ...payment.meta };
};

// ========================================
// GET ALL APPOINTMENTS — ADMIN
// ========================================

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
      if (!isValidObjectId(doctorId)) {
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

// ========================================
// GET LOGGED-IN PATIENT APPOINTMENTS
// ========================================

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

// ========================================
// CREATE APPOINTMENT
// Cash, Online Razorpay, and Free
// ========================================

export const createAppointmentController = async (req, res) => {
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

    if (!isValidObjectId(doctorId)) {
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
      (!Number.isFinite(Number(age)) || Number(age) < 0 || Number(age) > 120)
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

    // Supports both boolean and string availability formats.
    const availability = doctor.availability;

    const doctorUnavailable =
      availability === false ||
      (typeof availability === 'string' &&
        availability.toLowerCase() !== 'available');

    if (doctorUnavailable) {
      return res.status(400).json({
        success: false,
        message: 'This doctor is currently unavailable',
      });
    }

    // Always use the fee stored in the database.
    const numericFee = Number(doctor.fee);

    if (!Number.isFinite(numericFee) || numericFee < 0) {
      return res.status(400).json({
        success: false,
        message: 'Doctor fee is invalid',
      });
    }

    // Prevent duplicate active bookings for the same slot.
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

    // FREE APPOINTMENT
    if (numericFee === 0) {
      const appointment = await appointmentModel.create({
        ...baseAppointment,
        status: 'Confirmed',
        payment: {
          ...baseAppointment.payment,
          status: 'Paid',
          amount: 0,
        },
      });

      return res.status(201).json({
        success: true,
        appointment,
        keyId: null,
        order: null,
        message: 'Free appointment created successfully',
      });
    }

    // CASH APPOINTMENT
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

    // ONLINE PAYMENT
    if (!razorpay) {
      return res.status(500).json({
        success: false,
        message: 'Razorpay is not configured on the server',
      });
    }

    // Convert INR to paise.
    const amountInPaise = Math.round(numericFee * 100);

    if (!Number.isSafeInteger(amountInPaise) || amountInPaise <= 0) {
      return res.status(400).json({
        success: false,
        message: 'Invalid payment amount',
      });
    }

    // Create Razorpay order.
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

    // Save appointment with Razorpay order ID.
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

    return res.status(500).json({
      success: false,
      message: 'Unable to create appointment',
    });
  }
};

// ========================================
// CONFIRM RAZORPAY PAYMENT
// ========================================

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

    if (!razorpay) {
      return res.status(500).json({
        success: false,
        message: 'Razorpay is not configured',
      });
    }

    // Verify checkout signature.
    const signatureValid = verifyRazorpaySignature(
      razorpay_order_id,
      razorpay_payment_id,
      razorpay_signature,
    );

    if (!signatureValid) {
      return res.status(400).json({
        success: false,
        message: 'Invalid payment signature',
      });
    }

    // Only the patient who created this order can confirm it.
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

    // Idempotency: same payment already confirmed.
    if (
      appointment.payment?.status === 'Paid' &&
      appointment.payment?.providerId === razorpay_payment_id
    ) {
      return res.status(200).json({
        success: true,
        appointment,
        message: 'Payment was already verified',
      });
    }

    if (appointment.payment?.status === 'Paid') {
      return res.status(409).json({
        success: false,
        message: 'A different payment has already been recorded',
      });
    }

    if (
      appointment.status === 'Canceled' ||
      appointment.payment?.status === 'Refunded'
    ) {
      return res.status(409).json({
        success: false,
        message: 'This appointment cannot be confirmed',
      });
    }

    // Fetch payment directly from Razorpay.
    const payment = await razorpay.payments.fetch(razorpay_payment_id);

    // Verify payment belongs to this order.
    if (payment.order_id !== razorpay_order_id) {
      return res.status(400).json({
        success: false,
        message: 'Payment does not match the order',
      });
    }

    // Verify currency.
    if (payment.currency !== 'INR') {
      return res.status(400).json({
        success: false,
        message: 'Unexpected payment currency',
      });
    }

    // Verify exact amount.
    const expectedAmount = Math.round(
      Number(appointment.payment?.amount ?? appointment.fees) * 100,
    );

    if (payment.amount !== expectedAmount) {
      return res.status(400).json({
        success: false,
        message: 'Payment amount does not match appointment fee',
      });
    }

    // Do not confirm an authorized or failed payment.
    if (payment.status !== 'captured') {
      return res.status(400).json({
        success: false,
        message: 'Payment has not been captured',
      });
    }

    // Verify the Razorpay order itself.
    const order = await razorpay.orders.fetch(razorpay_order_id);

    if (
      order.id !== razorpay_order_id ||
      order.amount !== expectedAmount ||
      order.currency !== 'INR'
    ) {
      return res.status(400).json({
        success: false,
        message: 'Razorpay order details do not match',
      });
    }

    // Atomic update prevents concurrent confirmations
    // from overwriting each other's payment details.
    const updatedAppointment = await appointmentModel.findOneAndUpdate(
      {
        _id: appointment._id,
        createdBy: clerkUserId,
        sessionId: razorpay_order_id,
        'payment.status': 'Pending',
        status: { $ne: 'Canceled' },
      },
      {
        $set: {
          // paidAt belongs to the appointment root level.
          paidAt: new Date(),

          'payment.status': 'Paid',
          'payment.method': 'Online',
          'payment.providerId': razorpay_payment_id,
          'payment.meta': {
            ...getPaymentMeta(appointment.payment),
            razorpayOrderId: razorpay_order_id,
            razorpayPaymentId: razorpay_payment_id,
          },

          status: 'Confirmed',
        },
      },
      { new: true, runValidators: true },
    );

    if (!updatedAppointment) {
      // Another request may have completed the same payment.
      const latestAppointment = await appointmentModel.findById(
        appointment._id,
      );

      if (
        latestAppointment?.payment?.status === 'Paid' &&
        latestAppointment.payment.providerId === razorpay_payment_id
      ) {
        return res.status(200).json({
          success: true,
          appointment: latestAppointment,
          message: 'Payment was already verified',
        });
      }

      return res.status(409).json({
        success: false,
        message: 'Appointment payment could not be updated',
      });
    }

    return res.status(200).json({
      success: true,
      appointment: updatedAppointment,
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

// ========================================
// UPDATE / RESCHEDULE APPOINTMENT
// DOCTOR AUTHENTICATION
// ========================================

export const updateAppointementController = async (req, res) => {
  try {
    const { id } = req.params;
    const doctorId = getDoctorIdFromRequest(req);

    if (!doctorId) {
      return res.status(401).json({
        success: false,
        message: 'Doctor authentication required',
      });
    }

    if (!isValidObjectId(id)) {
      return res.status(400).json({
        success: false,
        message: 'A valid appointment ID is required',
      });
    }

    const appointment = await appointmentModel.findOne({
      _id: id,
      doctorId,
    });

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

      // An online appointment cannot be confirmed or completed
      // until its payment has been verified.
      if (
        ['Confirmed', 'Completed'].includes(body.status) &&
        appointment.payment?.method === 'Online' &&
        appointment.payment?.status !== 'Paid'
      ) {
        return res.status(400).json({
          success: false,
          message: 'Online payment must be completed first',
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
        doctorId,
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
      .findOneAndUpdate(
        { _id: id, doctorId },
        { $set: update },
        {
          new: true,
          runValidators: true,
        },
      )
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

// ========================================
// CANCEL APPOINTMENT
// PATIENT OWNERSHIP CHECK
// ========================================

export const cancelAppointmentController = async (req, res) => {
  try {
    const { id } = req.params;
    const clerkUserId = resolveClerkUserId(req);

    if (!clerkUserId) {
      return res.status(401).json({
        success: false,
        message: 'Authentication required',
      });
    }

    if (!isValidObjectId(id)) {
      return res.status(400).json({
        success: false,
        message: 'A valid appointment ID is required',
      });
    }

    const appointment = await appointmentModel.findOne({
      _id: id,
      createdBy: clerkUserId,
    });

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
      message:
        'Appointment canceled. If payment was made, refund handling must be processed separately.',
    });
  } catch (error) {
    console.error('cancelAppointmentController:', error);

    return res.status(500).json({
      success: false,
      message: 'Unable to cancel appointment',
    });
  }
};

// ========================================
// RESCHEDULE APPOINTMENT
// PATIENT AUTHENTICATION + OWNERSHIP CHECK
// ========================================

export const reschedulePatientAppointmentController = async (req, res) => {
  try {
    const { id } = req.params;
    const { date, time } = req.body || {};

    const clerkUserId = resolveClerkUserId(req);

    if (!clerkUserId) {
      return res.status(401).json({
        success: false,
        message: 'Authentication required',
      });
    }

    if (!isValidObjectId(id)) {
      return res.status(400).json({
        success: false,
        message: 'A valid appointment ID is required',
      });
    }

    if (
      typeof date !== 'string' ||
      !date.trim() ||
      typeof time !== 'string' ||
      !time.trim()
    ) {
      return res.status(400).json({
        success: false,
        message: 'Both date and time are required',
      });
    }

    const appointment = await appointmentModel.findOne({
      _id: id,
      createdBy: clerkUserId,
    });

    if (!appointment) {
      return res.status(404).json({
        success: false,
        message: 'Appointment not found',
      });
    }

    if (['Completed', 'Canceled'].includes(appointment.status)) {
      return res.status(400).json({
        success: false,
        message: 'Completed or canceled appointments cannot be rescheduled',
      });
    }

    const requestedDate = date.trim();
    const requestedTime = time.trim();

    // Prevent booking a slot already occupied by another active appointment.
    const duplicate = await appointmentModel.findOne({
      _id: { $ne: appointment._id },
      doctorId: appointment.doctorId,
      date: requestedDate,
      time: requestedTime,
      status: { $nin: ['Canceled', 'Completed'] },
    });

    if (duplicate) {
      return res.status(409).json({
        success: false,
        message: 'The requested appointment slot is already booked',
      });
    }

    // Update only the appointment belonging to this patient.
    const updatedAppointment = await appointmentModel
      .findOneAndUpdate(
        {
          _id: appointment._id,
          createdBy: clerkUserId,
          status: { $nin: ['Completed', 'Canceled'] },
        },
        {
          $set: {
            date: requestedDate,
            time: requestedTime,
            status: 'Rescheduled',
            rescheduledTo: {
              date: requestedDate,
              time: requestedTime,
            },
          },
        },
        {
          new: true,
          runValidators: true,
        },
      )
      .populate('doctorId', 'name specialization imageUrl image')
      .lean();

    if (!updatedAppointment) {
      return res.status(409).json({
        success: false,
        message: 'Appointment could not be rescheduled. Please try again.',
      });
    }

    return res.status(200).json({
      success: true,
      appointment: updatedAppointment,
      message: 'Appointment rescheduled successfully',
    });
  } catch (error) {
    console.error('reschedulePatientAppointmentController:', error);

    return res.status(500).json({
      success: false,
      message: 'Unable to reschedule appointment',
    });
  }
};

// ========================================
// DASHBOARD STATISTICS — ADMIN
// ========================================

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

    return res.status(200).json({
      success: true,
      stats: {
        total,
        revenue: paidAgg[0]?.total || 0,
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

// ========================================
// GET APPOINTMENTS BY DOCTOR
// DOCTOR OWNERSHIP CHECK
// ========================================

export const getAppointmentByDoctorController = async (req, res) => {
  try {
    const { doctorId } = req.params;
    const authenticatedDoctorId = getDoctorIdFromRequest(req);

    if (!authenticatedDoctorId) {
      return res.status(401).json({
        success: false,
        message: 'Doctor authentication required',
      });
    }

    if (!isValidObjectId(doctorId)) {
      return res.status(400).json({
        success: false,
        message: 'A valid doctor ID is required',
      });
    }

    if (String(authenticatedDoctorId) !== String(doctorId)) {
      return res.status(403).json({
        success: false,
        message: 'You are not authorized to view these appointments',
      });
    }

    const { mobile, status, search = '' } = req.query;
    const { limit, page, skip } = pagination(req.query);

    const filter = { doctorId: authenticatedDoctorId };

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

// ========================================
// REGISTERED CLERK USER COUNT — ADMIN
// ========================================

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
