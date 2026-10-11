import mongoose, { Schema } from 'mongoose';

const serviceSchema = new Schema(
  {
    name: {
      type: String,
      required: [true, 'Service name is required'],
      trim: true,
    },
    about: {
      type: String,
      default: '',
      trim: true,
    },
    shortDescription: {
      type: String,
      default: '',
      trim: true,
    },

    price: {
      type: Number,
      default: 0,
      min: [0, 'Price cannot be negative'],
    },
    available: {
      type: Boolean,
      default: true,
    },

    imageUrl: {
      type: String,
      default: null,
    },
    imagePublicId: {
      type: String,
      default: null,
    },

    dates: {
      type: [String],
      default: [],
    },
    slots: {
      type: Map,
      of: [String],
      default: {},
    },

    instructions: {
      type: [String],
      default: [],
    },

    totalAppointments: {
      type: Number,
      default: 0,
    },
    completed: {
      type: Number,
      default: 0,
      min: 0,
    },
    canceled: {
      type: Number,
      default: 0,
      min: 0,
    },
  },
  { timestamps: true },
);

// Search services by name and short description
serviceSchema.index({
  name: 'text',
  shortDescription: 'text',
});

export const serviceModel = mongoose.model('Service', serviceSchema);
