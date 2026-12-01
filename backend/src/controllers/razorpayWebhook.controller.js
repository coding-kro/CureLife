import crypto from 'crypto';

import { appointmentModel } from '../models/appointment.model.js';
import { serviceAppointmentModel } from '../models/serviceAppointment.model.js';

const verifyWebhookSignature = (rawBody, signature) => {
  const secret = process.env.RAZORPAY_WEBHOOK_SECRET;

  if (!secret || !signature || !Buffer.isBuffer(rawBody)) {
    return false;
  }

  const expectedSignature = crypto
    .createHmac('sha256', secret)
    .update(rawBody)
    .digest('hex');

  if (
    !/^[a-f0-9]{64}$/i.test(signature) ||
    signature.length !== expectedSignature.length
  ) {
    return false;
  }

  return crypto.timingSafeEqual(
    Buffer.from(signature, 'hex'),
    Buffer.from(expectedSignature, 'hex'),
  );
};

const updateAppointmentPayment = async (Model, payment) => {
  const orderId = payment.order_id;
  const paymentId = payment.id;
  const amountInPaise = payment.amount;
  const currency = payment.currency;

  if (!orderId || !paymentId || !Number.isFinite(amountInPaise)) {
    return;
  }

  const appointment = await Model.findOne({
    'payment.sessionId': orderId,
  });

  if (!appointment) {
    return;
  }

  // Already processed: webhook retries are safe.
  if (
    appointment.payment?.status === 'Paid' &&
    appointment.payment?.providerId === paymentId
  ) {
    return;
  }

  // Never overwrite a different successful payment.
  if (
    appointment.payment?.status === 'Paid' ||
    appointment.status === 'Canceled' ||
    appointment.payment?.status === 'Refunded'
  ) {
    console.warn(
      `Webhook skipped for appointment ${appointment._id}: already paid or unavailable.`,
    );
    return;
  }

  const expectedAmount = Math.round(
    Number(appointment.payment?.amount ?? appointment.fees ?? 0) * 100,
  );

  if (
    currency !== 'INR' ||
    amountInPaise !== expectedAmount ||
    payment.status !== 'captured'
  ) {
    console.warn(
      `Webhook payment details did not match appointment ${appointment._id}.`,
    );
    return;
  }

  const updated = await Model.findOneAndUpdate(
    {
      _id: appointment._id,
      'payment.sessionId': orderId,
      'payment.status': 'Pending',
      status: { $ne: 'Canceled' },
    },
    {
      $set: {
        'payment.status': 'Paid',
        'payment.method': 'Online',
        'payment.providerId': paymentId,
        'payment.paidAt': new Date(
          payment.created_at ? payment.created_at * 1000 : Date.now(),
        ),
        'payment.meta.razorpayOrderId': orderId,
        'payment.meta.razorpayPaymentId': paymentId,
        status: 'Confirmed',
      },
    },
    { new: true },
  );

  if (updated) {
    console.log(`Razorpay webhook: appointment ${updated._id} marked as paid.`);
  }
};

export const razorpayWebhookController = async (req, res) => {
  try {
    const signature = req.headers['x-razorpay-signature'];

    if (!verifyWebhookSignature(req.body, signature)) {
      console.warn('Razorpay webhook signature verification failed.');

      return res.status(400).json({
        success: false,
        message: 'Invalid webhook signature.',
      });
    }

    const event = JSON.parse(req.body.toString('utf8'));

    if (event.event !== 'payment.captured') {
      return res.status(200).json({
        success: true,
        message: 'Webhook event acknowledged.',
      });
    }

    const payment = event.payload?.payment?.entity;

    if (!payment) {
      return res.status(400).json({
        success: false,
        message: 'Payment information missing from webhook.',
      });
    }

    // Check both appointment collections.
    await updateAppointmentPayment(appointmentModel, payment);
    await updateAppointmentPayment(serviceAppointmentModel, payment);

    return res.status(200).json({
      success: true,
      message: 'Webhook processed successfully.',
    });
  } catch (error) {
    console.error('Razorpay webhook error:', error);

    return res.status(500).json({
      success: false,
      message: 'Webhook processing failed.',
    });
  }
};
