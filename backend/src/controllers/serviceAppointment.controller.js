import crypto from 'node:crypto';
import mongoose from 'mongoose';
import Razorpay from 'razorpay';

import { serviceAppointmentModel } from '../models/serviceAppointment.model.js';
import { serviceModel } from '../models/service.model.js';

const razorpay =
  process.env.RAZORPAY_KEY_ID && process.env.RAZORPAY_KEY_SECRET
    ? new Razorpay({
        key_id: process.env.RAZORPAY_KEY_ID,
        key_secret: process.env.RAZORPAY_KEY_SECRET,
      })
    : null;

// HELPERS

const getPatientIdFromRequest = (req) => {
  return req.patient?._id?.toString() || null;
};

const isValidObjectId = (id) => mongoose.isValidObjectId(id);

const escapeRegex = (value = '') =>
  String(value).replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

const sendError = (res, status, message) =>
  res.status(status).json({ success: false, message });

const parseTimeString = (timeStr) => {
  if (typeof timeStr !== 'string') return null;

  const match = timeStr.trim().match(/^(\d{1,2}):(\d{2})\s*(AM|PM)$/i);

  if (!match) return null;

  const hour = Number(match[1]);
  const minute = Number(match[2]);
  const ampm = match[3].toUpperCase();

  if (hour < 1 || hour > 12 || minute < 0 || minute > 59) {
    return null;
  }

  return { hour, minute, ampm };
};

const normalizeTime = (body) => {
  if (body.time) {
    return parseTimeString(body.time);
  }

  const hour = Number(body.hour);
  const minute = Number(body.minute);
  const ampm = String(body.ampm || '').toUpperCase();

  if (
    !Number.isInteger(hour) ||
    hour < 1 ||
    hour > 12 ||
    !Number.isInteger(minute) ||
    minute < 0 ||
    minute > 59 ||
    !['AM', 'PM'].includes(ampm)
  ) {
    return null;
  }

  return { hour, minute, ampm };
};

const formatTime = ({ hour, minute, ampm }) =>
  `${String(hour).padStart(2, '0')}:${String(minute).padStart(2, '0')} ${ampm}`;

const isValidDate = (value) => {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(String(value || ''))) {
    return false;
  }

  const date = new Date(`${value}T00:00:00.000Z`);

  return (
    !Number.isNaN(date.getTime()) && date.toISOString().slice(0, 10) === value
  );
};

const isFutureSlot = (date, time) => {
  const [year, month, day] = date.split('-').map(Number);

  let hour = time.hour % 12;

  if (time.ampm === 'PM') hour += 12;

  const selected = new Date(year, month - 1, day, hour, time.minute, 0, 0);

  return selected.getTime() > Date.now();
};

const verifySignature = (orderId, paymentId, signature) => {
  const secret = process.env.RAZORPAY_KEY_SECRET;

  if (!secret || !orderId || !paymentId || !signature) return false;

  if (!/^[a-f0-9]{64}$/i.test(signature)) return false;

  const expected = crypto
    .createHmac('sha256', secret)
    .update(`${orderId}|${paymentId}`)
    .digest();

  const received = Buffer.from(signature, 'hex');

  return (
    expected.length === received.length &&
    crypto.timingSafeEqual(expected, received)
  );
};

const isSlotConfigured = (service, date, time) => {
  const slots =
    service.slots instanceof Map
      ? service.slots.get(date) || []
      : service.slots?.[date] || [];

  // The selected date must have at least one configured slot.
  if (!Array.isArray(slots) || slots.length === 0) {
    return false;
  }

  // Normalize time strings to avoid "9:00 AM" vs "09:00 AM" mismatches.
  const normalize = (value) => {
    const parsed = parseTimeString(value);

    return parsed ? formatTime(parsed) : null;
  };

  const requestedTime = formatTime(time);

  return slots.some((slot) => normalize(slot) === requestedTime);
};

const findSlotConflict = async ({ serviceId, date, time, excludeId }) => {
  const filter = {
    serviceId,
    date,
    hour: time.hour,
    minute: time.minute,
    ampm: time.ampm,
    status: { $nin: ['Canceled', 'Completed'] },
  };

  if (excludeId) {
    filter._id = { $ne: excludeId };
  }

  return serviceAppointmentModel.exists(filter);
};

// CREATE APPOINTMENT

export const createServiceAppointmentController = async (req, res) => {
  let createdOrderId = null;

  try {
    const patientId = getPatientIdFromRequest(req);

    if (!patientId) {
      return sendError(res, 401, 'Please sign in to book an appointment.');
    }

    const {
      serviceId,
      patientName,
      mobile,
      age,
      gender = '',
      date,
      paymentMethod = 'Online',
      meta = {},
    } = req.body || {};

    if (!serviceId || !isValidObjectId(serviceId)) {
      return sendError(res, 400, 'A valid serviceId is required.');
    }

    if (
      typeof patientName !== 'string' ||
      patientName.trim().length < 2 ||
      patientName.trim().length > 100
    ) {
      return sendError(res, 400, 'Please provide a valid patient name.');
    }

    if (
      typeof mobile !== 'string' ||
      !/^[+]?[\d\s()-]{7,20}$/.test(mobile.trim())
    ) {
      return sendError(res, 400, 'Please provide a valid mobile number.');
    }

    if (!isValidDate(date)) {
      return sendError(res, 400, 'Date must be a valid YYYY-MM-DD date.');
    }

    if (!['Cash', 'Online'].includes(paymentMethod)) {
      return sendError(res, 400, 'Payment method must be Cash or Online.');
    }

    let numericAge = null;

    if (age !== undefined && age !== null && age !== '') {
      numericAge = Number(age);

      if (!Number.isInteger(numericAge) || numericAge < 0 || numericAge > 120) {
        return sendError(res, 400, 'Age must be an integer between 0 and 120.');
      }
    }

    if (!['', 'Male', 'Female', 'Other'].includes(gender)) {
      return sendError(res, 400, 'Invalid gender value.');
    }

    const time = normalizeTime(req.body || {});

    if (!time) {
      return sendError(res, 400, 'Please provide a valid appointment time.');
    }

    if (!isFutureSlot(date, time)) {
      return sendError(res, 400, 'Please select a future appointment slot.');
    }

    const service = await serviceModel.findById(serviceId).lean();

    if (!service) {
      return sendError(res, 404, 'Service not found.');
    }

    if (service.available !== true) {
      return sendError(res, 409, 'This service is currently unavailable.');
    }

    if (!isSlotConfigured(service, date, time)) {
      return sendError(
        res,
        409,
        'This date or time slot is not available for this service.',
      );
    }

    const servicePrice = Number(service.price);

    if (!Number.isFinite(servicePrice) || servicePrice < 0) {
      return sendError(
        res,
        500,
        'The service price is not configured correctly.',
      );
    }

    const amountInPaise = Math.round(servicePrice * 100);

    if (
      servicePrice > 0 &&
      (!Number.isSafeInteger(amountInPaise) || amountInPaise <= 0)
    ) {
      return sendError(res, 400, 'Invalid payment amount.');
    }

    const conflict = await findSlotConflict({
      serviceId: service._id,
      date,
      time,
    });

    if (conflict) {
      return sendError(
        res,
        409,
        'This appointment slot has already been booked.',
      );
    }

    const base = {
      createdBy: patientId,
      patientName: patientName.trim(),
      mobile: mobile.trim(),
      age: numericAge,
      gender,
      serviceId: service._id,
      serviceName: service.name || 'Service',
      serviceImage: {
        url: service.imageUrl || '',
        publicId: service.imagePublicId || '',
      },
      fees: servicePrice,
      date,
      hour: time.hour,
      minute: time.minute,
      ampm: time.ampm,
    };

    if (servicePrice === 0) {
      const appointment = await serviceAppointmentModel.create({
        ...base,
        status: 'Pending',
        payment: {
          method: 'Cash',
          status: 'Paid',
          amount: 0,
          paidAt: new Date(),
        },
      });

      return res.status(201).json({
        success: true,
        message: 'Free service appointment created successfully.',
        appointment,
      });
    }

    if (paymentMethod === 'Cash') {
      const appointment = await serviceAppointmentModel.create({
        ...base,
        status: 'Pending',
        payment: {
          method: 'Cash',
          status: 'Pending',
          amount: servicePrice,
        },
      });

      return res.status(201).json({
        success: true,
        message: 'Appointment booked successfully. Payment is pending.',
        appointment,
      });
    }

    if (!razorpay) {
      return sendError(res, 503, 'Razorpay is not configured on the server.');
    }

    const receipt = `svc_${Date.now()}_${crypto.randomBytes(4).toString('hex')}`;

    let order;

    try {
      order = await razorpay.orders.create({
        amount: amountInPaise,
        currency: 'INR',
        receipt,
        notes: {
          serviceId: String(service._id),
          patientId,
        },
      });

      createdOrderId = order.id;
    } catch (error) {
      console.error('Razorpay order creation failed:', error);
      return sendError(
        res,
        502,
        'Unable to initiate payment. Please try again.',
      );
    }

    let appointment;

    try {
      appointment = await serviceAppointmentModel.create({
        ...base,
        status: 'Pending',
        payment: {
          method: 'Online',
          status: 'Pending',
          amount: servicePrice,
          sessionId: order.id,
          attempts: 1,
          lastAttemptAt: new Date(),
          meta: {
            orderId: order.id,
            currency: 'INR',
          },
        },
      });
    } catch (error) {
      console.error('Failed to save service appointment:', error);
      return sendError(res, 500, 'Failed to create the appointment record.');
    }

    return res.status(201).json({
      success: true,
      message: 'Payment order created successfully.',
      appointment,
      order: {
        id: order.id,
        amount: order.amount,
        currency: order.currency,
      },
      keyId: process.env.RAZORPAY_KEY_ID,
    });
  } catch (error) {
    console.error('createServiceAppointmentController:', error);

    return sendError(res, 500, 'Internal server error.');
  }
};

// VERIFY RAZORPAY PAYMENT

export const confirmServicePaymentController = async (req, res) => {
  try {
    const patientId = getPatientIdFromRequest(req);

    if (!patientId) {
      return sendError(res, 401, 'Please sign in to verify payment.');
    }

    if (!razorpay) {
      return sendError(res, 503, 'Razorpay is not configured on the server.');
    }

    const {
      razorpay_order_id: orderId,
      razorpay_payment_id: paymentId,
      razorpay_signature: signature,
    } = req.body || {};

    if (!orderId || !paymentId || !signature) {
      return sendError(res, 400, 'Missing Razorpay payment details.');
    }

    const appointment = await serviceAppointmentModel.findOne({
      'payment.sessionId': orderId,
      createdBy: patientId,
    });

    if (!appointment) {
      return sendError(res, 404, 'Appointment or payment order not found.');
    }

    if (
      appointment.payment.status === 'Paid' &&
      appointment.payment.providerId === paymentId
    ) {
      return res.status(200).json({
        success: true,
        message: 'Payment was already verified.',
        appointment,
      });
    }

    if (appointment.payment.status === 'Paid') {
      return sendError(res, 409, 'This appointment has already been paid.');
    }

    if (appointment.status === 'Canceled') {
      return sendError(res, 409, 'This appointment has been canceled.');
    }

    if (appointment.payment.status === 'Refunded') {
      return sendError(res, 409, 'This payment has been refunded.');
    }

    if (!verifySignature(orderId, paymentId, signature)) {
      return sendError(res, 400, 'Payment signature verification failed.');
    }

    let payment;
    let order;

    try {
      [payment, order] = await Promise.all([
        razorpay.payments.fetch(paymentId),
        razorpay.orders.fetch(orderId),
      ]);
    } catch (error) {
      console.error('Razorpay verification failed:', error);
      return sendError(res, 502, 'Unable to verify payment with Razorpay.');
    }

    const expectedAmount = Math.round(Number(appointment.fees) * 100);

    if (
      payment.order_id !== orderId ||
      order.id !== orderId ||
      payment.amount !== expectedAmount ||
      order.amount !== expectedAmount ||
      payment.currency !== 'INR' ||
      order.currency !== 'INR'
    ) {
      return sendError(res, 400, 'Payment amount or order does not match.');
    }

    if (payment.status !== 'captured') {
      return sendError(
        res,
        409,
        `Payment is not captured yet (current status: ${payment.status}).`,
      );
    }

    // Atomic update: only one payment can mark this appointment Paid.
    const updated = await serviceAppointmentModel.findOneAndUpdate(
      {
        _id: appointment._id,
        createdBy: patientId,
        'payment.sessionId': orderId,
        'payment.status': 'Pending',
        status: { $ne: 'Canceled' },
      },
      {
        $set: {
          'payment.status': 'Paid',
          'payment.providerId': paymentId,
          'payment.paidAt': new Date(),
          status: 'Confirmed',
        },
      },
      { new: true, runValidators: true },
    );

    if (!updated) {
      const latest = await serviceAppointmentModel.findById(appointment._id);

      if (
        latest?.payment.status === 'Paid' &&
        latest.payment.providerId === paymentId
      ) {
        return res.status(200).json({
          success: true,
          message: 'Payment was already verified.',
          appointment: latest,
        });
      }

      return sendError(res, 409, 'Appointment payment state has changed.');
    }

    return res.status(200).json({
      success: true,
      message: 'Payment verified and appointment confirmed.',
      appointment: updated,
    });
  } catch (error) {
    console.error('confirmServicePaymentController:', error);
    return sendError(res, 500, 'Internal server error.');
  }
};

// GET ALL APPOINTMENTS (ADMIN)

export const getServiceAppointmentsController = async (req, res) => {
  try {
    const { serviceId, mobile, status, search = '' } = req.query;

    const page = Math.max(1, Number.parseInt(req.query.page, 10) || 1);

    const limit = Math.min(
      200,
      Math.max(1, Number.parseInt(req.query.limit, 10) || 50),
    );

    const filter = {};

    if (serviceId) {
      if (!isValidObjectId(serviceId)) {
        return sendError(res, 400, 'Invalid serviceId.');
      }

      filter.serviceId = serviceId;
    }

    if (mobile) filter.mobile = String(mobile).trim();

    const allowedStatuses = [
      'Pending',
      'Confirmed',
      'Rescheduled',
      'Completed',
      'Canceled',
    ];

    if (status) {
      if (!allowedStatuses.includes(status)) {
        return sendError(res, 400, 'Invalid appointment status.');
      }

      filter.status = status;
    }

    if (search) {
      const regex = new RegExp(escapeRegex(search), 'i');

      filter.$or = [
        { patientName: regex },
        { mobile: regex },
        { serviceName: regex },
      ];
    }

    const [appointments, total] = await Promise.all([
      serviceAppointmentModel
        .find(filter)
        .populate('serviceId', 'name price imageUrl')
        .sort({ createdAt: -1 })
        .skip((page - 1) * limit)
        .limit(limit)
        .lean(),

      serviceAppointmentModel.countDocuments(filter),
    ]);

    return res.status(200).json({
      success: true,
      appointments,
      meta: {
        page,
        limit,
        total,
        count: appointments.length,
        totalPages: Math.ceil(total / limit),
      },
      message: 'Appointments retrieved successfully.',
    });
  } catch (error) {
    console.error('getServiceAppointmentsController:', error);
    return sendError(res, 500, 'Internal server error.');
  }
};

// GET APPOINTMENT BY ID (ADMIN)

export const getServiceAppointmentByIdController = async (req, res) => {
  try {
    const { id } = req.params;

    if (!isValidObjectId(id)) {
      return sendError(res, 400, 'Invalid appointment ID.');
    }

    const appointment = await serviceAppointmentModel
      .findById(id)
      .populate('serviceId', 'name price imageUrl')
      .lean();

    if (!appointment) {
      return sendError(res, 404, 'Appointment not found.');
    }

    return res.status(200).json({
      success: true,
      appointment,
    });
  } catch (error) {
    console.error('getServiceAppointmentByIdController:', error);
    return sendError(res, 500, 'Internal server error.');
  }
};

// UPDATE APPOINTMENT (ADMIN)

export const updateServiceAppointmentController = async (req, res) => {
  try {
    const { id } = req.params;
    const body = req.body || {};

    if (!isValidObjectId(id)) {
      return sendError(res, 400, 'Invalid appointment ID.');
    }

    const appointment = await serviceAppointmentModel.findById(id);

    if (!appointment) {
      return sendError(res, 404, 'Appointment not found.');
    }
    // Completed and Canceled appointments are terminal.
    const terminalStatuses = ['Completed', 'Canceled'];

    if (
      terminalStatuses.includes(appointment.status) &&
      ((body.status !== undefined && body.status !== appointment.status) ||
        body.rescheduledTo !== undefined)
    ) {
      return sendError(
        res,
        409,
        `${appointment.status} appointments cannot be reopened or rescheduled.`,
      );
    }

    // ----------------------------------------
    // 1. ADMIN PAYMENT STATUS MANAGEMENT
    // ----------------------------------------

    let requestedPaymentStatus;

    if (body.paymentStatus !== undefined) {
      requestedPaymentStatus = body.paymentStatus;
    }

    if (body['payment.status'] !== undefined) {
      if (requestedPaymentStatus !== undefined) {
        return sendError(res, 400, 'Provide payment status only once.');
      }

      requestedPaymentStatus = body['payment.status'];
    }

    if (body.payment !== undefined) {
      if (
        !body.payment ||
        typeof body.payment !== 'object' ||
        Array.isArray(body.payment)
      ) {
        return sendError(res, 400, 'Invalid payment data.');
      }

      const paymentKeys = Object.keys(body.payment);

      if (
        paymentKeys.length !== 1 ||
        paymentKeys[0] !== 'status' ||
        requestedPaymentStatus !== undefined
      ) {
        return sendError(
          res,
          400,
          'Only payment status can be updated by Admin.',
        );
      }

      requestedPaymentStatus = body.payment.status;
    }

    if (requestedPaymentStatus !== undefined) {
      if (!['Pending', 'Paid'].includes(requestedPaymentStatus)) {
        return sendError(res, 400, 'Payment status must be Pending or Paid.');
      }

      // Online payment must only be updated through Razorpay verification.
      if (appointment.payment.method === 'Online') {
        return sendError(
          res,
          403,
          'Online payment status can only be changed after Razorpay verification.',
        );
      }

      // Admin can manually manage Cash payment status.
      if (appointment.payment.method !== 'Cash') {
        return sendError(res, 400, 'Unsupported payment method.');
      }

      // A free appointment should not be changed back to unpaid.
      if (Number(appointment.fees) === 0 && requestedPaymentStatus !== 'Paid') {
        return sendError(
          res,
          409,
          'Free service appointments cannot have pending payment.',
        );
      }

      appointment.payment.status = requestedPaymentStatus;

      if (requestedPaymentStatus === 'Paid') {
        appointment.payment.paidAt = appointment.payment.paidAt || new Date();
      } else {
        appointment.payment.paidAt = null;
        appointment.payment.providerId = '';
      }
    }

    // ----------------------------------------
    // 2. ADMIN BOOKING STATUS MANAGEMENT
    // ----------------------------------------

    const allowedStatuses = [
      'Pending',
      'Confirmed',
      'Rescheduled',
      'Completed',
      'Canceled',
    ];

    if (body.status !== undefined) {
      if (!allowedStatuses.includes(body.status)) {
        return sendError(res, 400, 'Invalid appointment status.');
      }

      // Do not reopen a canceled appointment.
      if (appointment.status === 'Canceled' && body.status !== 'Canceled') {
        return sendError(res, 409, 'Canceled appointments cannot be reopened.');
      }

      // Online bookings require verified payment before confirmation.
      if (
        body.status === 'Confirmed' &&
        appointment.payment.method === 'Online' &&
        Number(appointment.fees) > 0 &&
        appointment.payment.status !== 'Paid'
      ) {
        return sendError(
          res,
          409,
          'Online appointment cannot be confirmed before successful payment verification.',
        );
      }

      // Cash bookings can be confirmed even if payment is Pending.
      // Booking status and payment status remain separate.
      appointment.status = body.status;
    }

    // ----------------------------------------
    // 3. ADMIN RESCHEDULING
    // ----------------------------------------

    if (body.rescheduledTo !== undefined) {
      if (!body.rescheduledTo || !isValidDate(body.rescheduledTo.date)) {
        return sendError(res, 400, 'Invalid rescheduled date.');
      }

      const time = normalizeTime(body.rescheduledTo);

      if (!time || !isFutureSlot(body.rescheduledTo.date, time)) {
        return sendError(res, 400, 'Invalid rescheduled appointment time.');
      }

      if (['Completed', 'Canceled'].includes(appointment.status)) {
        return sendError(
          res,
          409,
          'Completed or canceled appointments cannot be rescheduled.',
        );
      }

      const service = await serviceModel.findById(appointment.serviceId).lean();

      if (!service) {
        return sendError(res, 404, 'Service not found.');
      }

      if (
        service.available !== true ||
        !isSlotConfigured(service, body.rescheduledTo.date, time)
      ) {
        return sendError(res, 409, 'The selected service slot is unavailable.');
      }

      const conflict = await findSlotConflict({
        serviceId: appointment.serviceId,
        date: body.rescheduledTo.date,
        time,
        excludeId: appointment._id,
      });

      if (conflict) {
        return sendError(res, 409, 'This service slot is already booked.');
      }

      // Save the new appointment date and time.
      appointment.rescheduledTo = {
        date: body.rescheduledTo.date,
        hour: time.hour,
        minute: time.minute,
        ampm: time.ampm,
      };

      appointment.date = body.rescheduledTo.date;
      appointment.hour = time.hour;
      appointment.minute = time.minute;
      appointment.ampm = time.ampm;

      appointment.status = 'Rescheduled';
    }

    await appointment.save();

    return res.status(200).json({
      success: true,
      message: 'Appointment updated successfully.',
      appointment,
    });
  } catch (error) {
    console.error('updateServiceAppointmentController:', error);

    return sendError(res, 500, 'Internal server error.');
  }
};

// CANCEL APPOINTMENT (PATIENT)

export const cancelServiceAppointmentsController = async (req, res) => {
  try {
    const patientId = getPatientIdFromRequest(req);
    const { id } = req.params;

    if (!patientId) {
      return sendError(res, 401, 'Authentication is required.');
    }

    if (!isValidObjectId(id)) {
      return sendError(res, 400, 'Invalid appointment ID.');
    }

    const appointment = await serviceAppointmentModel.findOne({
      _id: id,
      createdBy: patientId,
    });

    if (!appointment) {
      return sendError(res, 404, 'Appointment not found.');
    }

    if (appointment.status === 'Completed') {
      return sendError(res, 409, 'Completed appointments cannot be canceled.');
    }

    if (appointment.status === 'Canceled') {
      return res.status(200).json({
        success: true,
        message: 'Appointment is already canceled.',
        appointment,
      });
    }

    appointment.status = 'Canceled';

    await appointment.save();

    return res.status(200).json({
      success: true,
      message:
        appointment.payment.status === 'Paid'
          ? 'Appointment canceled. Contact the clinic regarding any applicable refund.'
          : 'Appointment canceled successfully.',
      appointment,
    });
  } catch (error) {
    console.error('cancelServiceAppointmentsController:', error);
    return sendError(res, 500, 'Internal server error.');
  }
};

// SERVICE APPOINTMENT STATISTICS (ADMIN)
export const getServiceAppointmentsStatsController = async (req, res) => {
  try {
    const services = await serviceModel.aggregate([
      {
        $lookup: {
          from: serviceAppointmentModel.collection.name,
          localField: '_id',
          foreignField: 'serviceId',
          as: 'appointments',
        },
      },
      {
        $addFields: {
          totalAppointments: { $size: '$appointments' },

          completed: {
            $size: {
              $filter: {
                input: '$appointments',
                as: 'appointment',
                cond: { $eq: ['$$appointment.status', 'Completed'] },
              },
            },
          },

          canceled: {
            $size: {
              $filter: {
                input: '$appointments',
                as: 'appointment',
                cond: { $eq: ['$$appointment.status', 'Canceled'] },
              },
            },
          },

          earning: {
            $sum: {
              $map: {
                input: {
                  $filter: {
                    input: '$appointments',
                    as: 'appointment',
                    cond: {
                      $and: [
                        { $eq: ['$$appointment.payment.status', 'Paid'] },
                        { $ne: ['$$appointment.status', 'Canceled'] },
                      ],
                    },
                  },
                },
                as: 'paidAppointment',
                in: '$$paidAppointment.payment.amount',
              },
            },
          },
        },
      },
      {
        $project: {
          name: '$name',
          price: 1,
          image: '$imageUrl',
          totalAppointments: 1,
          completed: 1,
          canceled: 1,
          earning: 1,
        },
      },
      { $sort: { name: 1 } },
    ]);

    return res.status(200).json({
      success: true,
      services,
      totalServices: services.length,
      message: 'Service appointment statistics retrieved successfully.',
    });
  } catch (error) {
    console.error('getServiceAppointmentsStatsController:', error);
    return sendError(res, 500, 'Internal server error.');
  }
};

// GET PATIENT APPOINTMENTS

export const getServicesAppointementsByPatient = async (req, res) => {
  try {
    const patientId = getPatientIdFromRequest(req);

    if (!patientId) {
      return sendError(res, 401, 'Please sign in to view your appointments.');
    }

    const appointments = await serviceAppointmentModel
      .find({ createdBy: patientId })
      .populate('serviceId', 'name price imageUrl')
      .sort({ createdAt: -1 })
      .lean();

    return res.status(200).json({
      success: true,
      data: appointments,
      count: appointments.length,
      message: 'Your appointments were retrieved successfully.',
    });
  } catch (error) {
    console.error('getServicesAppointementsByPatient:', error);
    return sendError(res, 500, 'Internal server error.');
  }
};
