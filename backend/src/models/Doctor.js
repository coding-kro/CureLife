import mongoose, { Schema } from 'mongoose';

const doctorSchema = new Schema(
  {
    email: {
      type: String,
      required: [true, 'Email is required'],
      unique: true,
      lowercase: true,
      trim: true,
      index: true,
      match: [/^\S+@\S+\.\S+$/, 'Please provide a valid email'],
    },

    password: {
      type: String,
      required: [true, 'Password is required'],
      select: false,
      minlength: 8,
    },

    name: {
      type: String,
      required: [true, 'Doctor name is required'],
      trim: true,
      index: true,
    },

    specialization: {
      type: String,
      default: '',
      trim: true,
      index: true,
    },

    imageUrl: {
      type: String,
      default: null,
    },

    imagePublicId: {
      type: String,
      default: null,
    },

    experience: {
      type: String,
      default: '',
      trim: true,
    },

    qualifications: {
      type: String,
      default: '',
      trim: true,
    },

    location: {
      type: String,
      default: '',
      trim: true,
    },

    about: {
      type: String,
      default: '',
      trim: true,
    },

    fee: {
      type: Number,
      default: 0,
      min: [0, 'Fee cannot be negative'],
    },

    availability: {
      type: String,
      enum: ['Available', 'Unavailable'],
      default: 'Available',
    },

    schedule: {
      type: Map,
      of: [String],
      default: () => ({}),
    },

    success: {
      type: String,
      default: '',
      trim: true,
    },

    patients: {
      type: String,
      default: '',
      trim: true,
    },

    rating: {
      type: Number,
      default: 0,
      min: 0,
      max: 5,
    },
  },
  {
    timestamps: true,
  },
);

doctorSchema.index({ name: 'text', specialization: 'text' });

export const doctorModel = mongoose.model('Doctor', doctorSchema);
