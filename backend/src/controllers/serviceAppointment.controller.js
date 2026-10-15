import crypto from 'node:crypto';
import mongoose from 'mongoose';
import Razorpay from 'razorpay';
import { getAuth } from '@clerk/express';

import { serviceAppointmentModel } from '../models/serviceAppointment.model.js';
import { serviceModel } from '../models/service.model.js';

const razorpay =
  process.env.RAZORPAY_KEY_ID && process.env.RAZORPAY_KEY_SECRET
    ? new Razorpay({
        key_id: process.env.RAZORPAY_KEY_ID,
        key_secret: process.env.RAZORPAY_KEY_SECRET,
      })
    : null;

//  HELPERS

const getClerkUserId = (req) => {
  try {
    return getAuth(req)?.userId || null;
  } catch {
    return null;
  }
};

const isValidObjectId = (id) => mongoose.isValidObjectId(id);

const escapeRegex = (value = '') =>
  String(value).replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

const sendError = (res, status, message) =>
  res.status(status).json({ success: false, message });

const parseTimeString = (timeStr) => {
  if (typeof timeStr !== 'string') return null;

  const match = timeStr.trim().match(/^(\d{1,2})(?::?(\d{2}))?\s*(AM|PM)?$/i);

  if (!match) return null;

  let hour = Number(match[1]);
  const minute = Number(match[2] || 0);
  const suffix = match[3]?.toUpperCase();

  if (minute < 0 || minute > 59) return null;

  if (suffix) {
    if (hour < 1 || hour > 12) return null;

    return { hour, minute, ampm: suffix };
  }

  if (hour < 0 || hour > 23) return null;

  if (hour === 0) return { hour: 12, minute, ampm: 'AM' };
  if (hour === 12) return { hour: 12, minute, ampm: 'PM' };
  if (hour > 12) return { hour: hour - 12, minute, ampm: 'PM' };

  return { hour, minute, ampm: 'AM' };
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

const isValidDate = (value) => {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(String(value || ''))) {
    return false;
  }

  const date = new Date(`${value}T00:00:00.000Z`);

  return (
    !Number.isNaN(date.getTime()) && date.toISOString().slice(0, 10) === value
  );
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

//  CREATE APPOINTMENT

export const createServiceAppointmentController = async (req, res) => {
  try {
    const clerkUserId = getClerkUserId(req);

    if (!clerkUserId) {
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
      email,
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

    let numericAge;

    if (age !== undefined && age !== null && age !== '') {
      numericAge = Number(age);

      if (!Number.isInteger(numericAge) || numericAge < 0 || numericAge > 120) {
        return sendError(res, 400, 'Age must be an integer between 0 and 120.');
      }
    }

    if (!['', 'Male', 'Female', 'Other'].includes(gender)) {
      return sendError(res, 400, 'Invalid gender value.');
    }

    const time = normalizeTime(req.body);

    if (!time) {
      return sendError(
        res,
        400,
        'Provide a valid time or hour, minute and AM/PM.',
      );
    }

    // Always use the service stored in the database.
    const service = await serviceModel.findById(serviceId).lean();

    if (!service) {
      return sendError(res, 404, 'Service not found.');
    }

    if (service.available === false) {
      return sendError(res, 409, 'This service is currently unavailable.');
    }

    const servicePrice = Number(service.price);

    if (!Number.isFinite(servicePrice) || servicePrice < 0) {
      console.error('Invalid service price:', serviceId, service.price);
      return sendError(
        res,
        500,
        'The service price is not configured correctly.',
      );
    }

    const serviceImage = {
      url: service.imageUrl || service.image?.url || service.image || '',
      publicId: service.imagePublicId || service.image?.publicId || '',
    };

    // This prevents duplicate active bookings by the same user
    // for the same service and time. It is not an atomic slot lock.
    const existing = await serviceAppointmentModel
      .findOne({
        serviceId,
        createdBy: clerkUserId,
        date,
        hour: time.hour,
        minute: time.minute,
        ampm: time.ampm,
        status: { $nin: ['Canceled', 'Completed'] },
      })
      .lean();

    if (existing) {
      return sendError(
        res,
        409,
        'You already have an active booking for this service at that time.',
      );
    }

    const base = {
      createdBy: clerkUserId,
      patientName: patientName.trim(),
      mobile: mobile.trim(),
      age: numericAge,
      gender,
      serviceId: service._id,
      serviceName: service.name || service.title || 'Service',
      serviceImage,
      fees: servicePrice,
      date,
      hour: time.hour,
      minute: time.minute,
      ampm: time.ampm,
    };

    // Free appointment: no payment gateway is required.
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

    // Cash appointment.
    if (paymentMethod === 'Cash') {
      const appointment = await serviceAppointmentModel.create({
        ...base,
        status: 'Pending',
        payment: {
          method: 'Cash',
          status: 'Pending',
          amount: servicePrice,
          meta: typeof meta === 'object' && meta !== null ? meta : {},
        },
      });

      return res.status(201).json({
        success: true,
        message: 'Appointment booked successfully. Payment is pending.',
        appointment,
      });
    }

    // Online payment through Razorpay.
    if (!razorpay) {
      return sendError(res, 503, 'Razorpay is not configured on the server.');
    }

    const amountInPaise = Math.round(servicePrice * 100);

    if (!Number.isSafeInteger(amountInPaise) || amountInPaise <= 0) {
      return sendError(res, 400, 'Invalid payment amount.');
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
          clerkUserId,
        },
      });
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
          meta: {
            orderId: order.id,
            currency: 'INR',
          },
        },
      });
    } catch (error) {
      console.error('Failed to save appointment:', error);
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

//  VERIFY RAZORPAY PAYMENT

export const confirmServicePaymentController = async (req, res) => {
  try {
    const clerkUserId = getClerkUserId(req);

    if (!clerkUserId) {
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
      return sendError(
        res,
        400,
        'razorpay_order_id, razorpay_payment_id and razorpay_signature are required.',
      );
    }

    // Find the order belonging to this signed-in user.
    const appointment = await serviceAppointmentModel.findOne({
      'payment.sessionId': orderId,
      createdBy: clerkUserId,
    });

    if (!appointment) {
      return sendError(res, 404, 'Appointment or payment order not found.');
    }

    // Make confirmation idempotent for the same payment.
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
      console.error('Razorpay payment verification failed:', error);
      return sendError(res, 502, 'Unable to verify payment with Razorpay.');
    }

    if (
      payment.order_id !== orderId ||
      order.id !== appointment.payment.sessionId
    ) {
      return sendError(res, 400, 'Payment does not match this appointment.');
    }

    const expectedAmount = Math.round(Number(appointment.fees) * 100);

    if (
      payment.amount !== expectedAmount ||
      order.amount !== expectedAmount ||
      payment.currency !== 'INR' ||
      order.currency !== 'INR'
    ) {
      return sendError(res, 400, 'Payment amount or currency does not match.');
    }

    // Do not mark a merely authorized payment as Paid.
    if (payment.status !== 'captured') {
      return sendError(
        res,
        409,
        `Payment is not captured yet (current status: ${payment.status}).`,
      );
    }

    appointment.payment.status = 'Paid';
    appointment.payment.providerId = paymentId;
    appointment.payment.paidAt = new Date();
    appointment.status = 'Confirmed';

    await appointment.save();

    return res.status(200).json({
      success: true,
      message: 'Payment verified and appointment confirmed.',
      appointment,
    });
  } catch (error) {
    console.error('confirmServicePaymentController:', error);
    return sendError(res, 500, 'Internal server error.');
  }
};

//  GET ALL APPOINTMENTS
// This endpoint must be protected by admin authorization in the router.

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
        .populate('serviceId', 'name title price image imageUrl')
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

//  GET APPOINTMENT BY ID

export const getServiceAppointmentByIdController = async (req, res) => {
  try {
    const clerkUserId = getClerkUserId(req);
    const { id } = req.params;

    if (!clerkUserId) {
      return sendError(res, 401, 'Authentication is required.');
    }

    if (!isValidObjectId(id)) {
      return sendError(res, 400, 'Invalid appointment ID.');
    }

    // Patients can only access their own appointment.
    const appointment = await serviceAppointmentModel
      .findOne({ _id: id, createdBy: clerkUserId })
      .populate('serviceId', 'name title price image imageUrl')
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

//  UPDATE APPOINTMENT
// Protect this endpoint with admin authorization in the router.
// Never allow clients to directly edit payment status or payment amount.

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

    if (body.notes !== undefined) {
      return sendError(
        res,
        400,
        'The current appointment model does not define a notes field.',
      );
    }

    if (body.payment !== undefined || body['payment.status'] !== undefined) {
      return sendError(
        res,
        400,
        'Payment fields cannot be changed through this endpoint.',
      );
    }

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

      if (appointment.status === 'Canceled' && body.status !== 'Canceled') {
        return sendError(
          res,
          409,
          'A canceled appointment cannot be reopened here.',
        );
      }

      if (
        body.status === 'Confirmed' &&
        appointment.fees > 0 &&
        appointment.payment.status !== 'Paid'
      ) {
        return sendError(
          res,
          409,
          'An unpaid appointment cannot be marked Confirmed.',
        );
      }

      appointment.status = body.status;
    }

    if (body.rescheduledTo !== undefined) {
      if (!body.rescheduledTo || !isValidDate(body.rescheduledTo.date)) {
        return sendError(
          res,
          400,
          'rescheduledTo.date must be a valid YYYY-MM-DD date.',
        );
      }

      const time = normalizeTime(body.rescheduledTo);

      if (!time) {
        return sendError(res, 400, 'Invalid rescheduled appointment time.');
      }

      if (['Completed', 'Canceled'].includes(appointment.status)) {
        return sendError(
          res,
          409,
          'Completed or canceled appointments cannot be rescheduled.',
        );
      }

      const conflict = await serviceAppointmentModel
        .findOne({
          _id: { $ne: appointment._id },
          serviceId: appointment.serviceId,
          date: body.rescheduledTo.date,
          hour: time.hour,
          minute: time.minute,
          ampm: time.ampm,
          status: { $nin: ['Canceled', 'Completed'] },
        })
        .lean();

      if (conflict) {
        return sendError(
          res,
          409,
          'This service already has an appointment at the selected time.',
        );
      }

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

//  CANCEL APPOINTMENT

export const cancelServiceAppointmentsController = async (req, res) => {
  try {
    const clerkUserId = getClerkUserId(req);
    const { id } = req.params;

    if (!clerkUserId) {
      return sendError(res, 401, 'Authentication is required.');
    }

    if (!isValidObjectId(id)) {
      return sendError(res, 400, 'Invalid appointment ID.');
    }

    const appointment = await serviceAppointmentModel.findOne({
      _id: id,
      createdBy: clerkUserId,
    });

    if (!appointment) {
      return sendError(res, 404, 'Appointment not found.');
    }

    if (appointment.status === 'Completed') {
      return sendError(res, 409, 'A completed appointment cannot be canceled.');
    }

    if (appointment.status === 'Canceled') {
      return res.status(200).json({
        success: true,
        message: 'Appointment is already canceled.',
        appointment,
      });
    }

    appointment.status = 'Canceled';

    // Do not pretend a payment was refunded just because
    // the appointment was canceled.
    await appointment.save();

    return res.status(200).json({
      success: true,
      message: 'Appointment canceled successfully.',
      appointment,
    });
  } catch (error) {
    console.error('cancelServiceAppointmentsController:', error);
    return sendError(res, 500, 'Internal server error.');
  }
};

//  SERVICE APPOINTMENT STATISTICS
// Protect this endpoint with admin authorization in the router.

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
          name: { $ifNull: ['$name', '$title'] },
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

//  GET PATIENT APPOINTMENTS

export const getServicesAppointementsByPatient = async (req, res) => {
  try {
    const clerkUserId = getClerkUserId(req);

    if (!clerkUserId) {
      return sendError(res, 401, 'Please sign in to view your appointments.');
    }

    // Never accept createdBy from the query string.
    const appointments = await serviceAppointmentModel
      .find({ createdBy: clerkUserId })
      .populate('serviceId', 'name title price image imageUrl')
      .sort({ createdAt: -1 })
      .lean();

    return res.status(200).json({
      success: true,
      data: appointments,
      count: appointments.length,
      message: 'Your appointments were retrieved successfully.',
    });
  } catch (error) {
    console.error('getServicesAppointmentsByPatient:', error);
    return sendError(res, 500, 'Internal server error.');
  }
};
