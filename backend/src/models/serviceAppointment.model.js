import mongoose, { Schema } from 'mongoose';

const serviceAppointmentSchema = new Schema(
  {
    createdBy: {
      type: String,
      default: null,
      index: true,
      trim: true,
    },

    patientName: {
      type: String,
      required: [true, 'Patient name is required'],
      trim: true,
      minlength: [2, 'Patient name must be at least 2 characters'],
      maxlength: [100, 'Patient name cannot exceed 100 characters'],
    },

    mobile: {
      type: String,
      required: [true, 'Mobile number is required'],
      trim: true,
      validate: {
        validator: (value) => /^[+]?[\d\s()-]{7,20}$/.test(value),
        message: 'Please provide a valid mobile number',
      },
    },

    age: {
      type: Number,
      min: [0, 'Age cannot be negative'],
      max: [120, 'Please provide a valid age'],
      default: null,
    },

    gender: {
      type: String,
      trim: true,
      enum: {
        values: ['', 'Male', 'Female', 'Other'],
        message: 'Invalid gender value',
      },
      default: '',
    },

    serviceId: {
      type: Schema.Types.ObjectId,
      ref: 'Service',
      required: [true, 'Service is required'],
      index: true,
    },

    serviceName: {
      type: String,
      required: [true, 'Service name is required'],
      trim: true,
    },

    serviceImage: {
      url: {
        type: String,
        default: '',
      },
      publicId: {
        type: String,
        default: '',
      },
    },

    fees: {
      type: Number,
      required: [true, 'Service fees are required'],
      min: [0, 'Fees cannot be negative'],
    },

    date: {
      type: String,
      required: [true, 'Appointment date is required'],
      trim: true,
      index: true,
    },

    hour: {
      type: Number,
      required: [true, 'Appointment hour is required'],
      min: [1, 'Hour must be between 1 and 12'],
      max: [12, 'Hour must be between 1 and 12'],
    },

    minute: {
      type: Number,
      required: [true, 'Appointment minute is required'],
      min: [0, 'Minute must be between 0 and 59'],
    },

    ampm: {
      type: String,
      enum: {
        values: ['AM', 'PM'],
        message: 'Time must be AM or PM',
      },
      required: true,
    },

    status: {
      type: String,
      enum: ['Pending', 'Confirmed', 'Rescheduled', 'Completed', 'Canceled'],
      default: 'Pending',
      index: true,
    },

    rescheduledTo: {
      date: {
        type: String,
        default: null,
      },
      hour: {
        type: Number,
        min: 1,
        max: 12,
        default: null,
      },
      minute: {
        type: Number,
        min: 0,
        max: 59,
        default: null,
      },
      ampm: {
        type: String,
        enum: ['AM', 'PM', null],
        default: null,
      },
    },

    payment: {
      method: {
        type: String,
        enum: ['Cash', 'Online'],
        default: 'Cash',
      },

      status: {
        type: String,
        enum: ['Pending', 'Paid', 'Failed', 'Refunded'],
        default: 'Pending',
        index: true,
      },

      amount: {
        type: Number,
        required: [true, 'Payment amount is required'],
        min: [0, 'Payment amount cannot be negative'],
      },

      providerId: {
        type: String,
        default: '',
        trim: true,
      },

      paidAt: {
        type: Date,
        default: null,
      },

      // Razorpay order ID
      sessionId: {
        type: String,
        default: '',
        trim: true,
      },

      // Payment attempt tracking
      attempts: {
        type: Number,
        default: 0,
        min: 0,
      },

      lastAttemptAt: {
        type: Date,
        default: null,
      },

      meta: {
        type: Schema.Types.Mixed,
        default: () => ({}),
      },
    },
  },
  {
    timestamps: true,
  },
);

// Patient appointment history
serviceAppointmentSchema.index({
  createdBy: 1,
  createdAt: -1,
});

// Appointment lookup by date and status
serviceAppointmentSchema.index({
  date: 1,
  status: 1,
});

// Service slot lookup
serviceAppointmentSchema.index({
  serviceId: 1,
  date: 1,
  hour: 1,
  minute: 1,
  ampm: 1,
  status: 1,
});

// Prevent a non-empty Razorpay order ID from being
// associated with more than one service appointment.
serviceAppointmentSchema.index(
  { 'payment.sessionId': 1 },
  {
    unique: true,
    partialFilterExpression: {
      'payment.sessionId': { $gt: '' },
    },
  },
);

export const serviceAppointmentModel = mongoose.model(
  'ServiceAppointment',
  serviceAppointmentSchema,
);
