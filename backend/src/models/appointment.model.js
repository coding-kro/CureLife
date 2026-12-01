import mongoose, { Schema } from 'mongoose';

const appointmentSchema = new Schema(
  {
    owner: {
      type: String,
      required: [true, 'Appointment owner is required'],
      trim: true,
      index: true,
    },

    createdBy: {
      type: String,
      default: null,
      index: true,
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
      default: null,
      min: [0, 'Age cannot be negative'],
      max: [120, 'Please provide a valid age'],
    },

    gender: {
      type: String,
      trim: true,
      enum: {
        values: ['', 'Male', 'Female', 'Other', 'Prefer not to say'],
        message: 'Invalid gender value',
      },
      default: '',
    },

    doctorId: {
      type: Schema.Types.ObjectId,
      ref: 'Doctor',
      required: [true, 'Doctor is required'],
      index: true,
    },

    doctorName: {
      type: String,
      trim: true,
      default: '',
    },

    speciality: {
      type: String,
      trim: true,
      default: '',
    },

    doctorImage: {
      url: {
        type: String,
        default: '',
      },
      publicId: {
        type: String,
        default: '',
      },
    },

    date: {
      type: String,
      required: [true, 'Appointment date is required'],
      trim: true,
    },

    time: {
      type: String,
      required: [true, 'Appointment time is required'],
      trim: true,
    },

    fees: {
      type: Number,
      required: [true, 'Appointment fees are required'],
      min: [0, 'Fees cannot be negative'],
      default: 0,
    },

    status: {
      type: String,
      enum: ['Pending', 'Confirmed', 'Completed', 'Canceled', 'Rescheduled'],
      default: 'Pending',
      index: true,
    },

    rescheduledTo: {
      date: {
        type: String,
        default: null,
      },
      time: {
        type: String,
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
        min: [0, 'Payment amount cannot be negative'],
        default: 0,
      },

      providerId: {
        type: String,
        default: '',
        trim: true,
      },

      meta: {
        type: Schema.Types.Mixed,
        default: () => ({}),
      },

      attempts: {
        type: Number,
        default: 0,
        min: 0,
      },

      lastAttemptAt: {
        type: Date,
        default: null,
      },
    },

    // Razorpay order ID
    sessionId: {
      type: String,
      default: null,
      trim: true,
    },

    // Keep payment date at the root level.
    paidAt: {
      type: Date,
      default: null,
    },
  },
  {
    timestamps: true,
  },
);

// Query indexes
appointmentSchema.index({ owner: 1, createdAt: -1 });
appointmentSchema.index({ createdBy: 1, createdAt: -1 });
appointmentSchema.index({ doctorId: 1, date: 1, time: 1 });
appointmentSchema.index({ status: 1, date: 1 });

// Unique Razorpay order ID.
// Null and empty session IDs are excluded.
appointmentSchema.index(
  { sessionId: 1 },
  {
    unique: true,
    partialFilterExpression: {
      sessionId: { $type: 'string', $gt: '' },
    },
    name: 'unique_razorpay_order_per_appointment',
  },
);

export const appointmentModel = mongoose.model(
  'Appointment',
  appointmentSchema,
);
