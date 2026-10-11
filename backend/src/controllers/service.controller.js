import mongoose from 'mongoose';
import fs from 'node:fs';

import { serviceModel } from '../models/service.model.js';
import {
  uploadToCloudinary,
  deleteFromCloudinary,
} from '../utils/cloudinary.js';

//  Helper Functions

const removeTempFile = (filePath) => {
  if (!filePath) return;

  try {
    if (fs.existsSync(filePath)) fs.unlinkSync(filePath);
  } catch (error) {
    console.warn('Failed to remove temporary upload:', error.message);
  }
};

const parseJsonArrayField = (field, fieldName = 'Field') => {
  if (field === undefined || field === null || field === '') return [];
  if (Array.isArray(field)) return field;

  if (typeof field === 'string') {
    try {
      const parsed = JSON.parse(field);

      if (Array.isArray(parsed)) return parsed;
      if (typeof parsed === 'string' && parsed.trim()) {
        return [parsed.trim()];
      }
      if (parsed === null) return [];

      throw new Error(`${fieldName} must be an array.`);
    } catch (error) {
      if (error.message === `${fieldName} must be an array.`) {
        throw error;
      }

      return field
        .split(',')
        .map((item) => item.trim())
        .filter(Boolean);
    }
  }

  throw new Error(`${fieldName} must be an array or JSON array.`);
};

const parseStringArray = (value, fieldName) => {
  const result = parseJsonArrayField(value, fieldName);

  if (!result.every((item) => typeof item === 'string')) {
    throw new Error(`${fieldName} must contain only strings.`);
  }

  return result.map((item) => item.trim()).filter(Boolean);
};

const normalizeSlotsToMap = (slotStrings = []) => {
  const map = {};

  const months = [
    'Jan',
    'Feb',
    'Mar',
    'Apr',
    'May',
    'Jun',
    'Jul',
    'Aug',
    'Sep',
    'Oct',
    'Nov',
    'Dec',
  ];

  for (const rawValue of slotStrings) {
    if (typeof rawValue !== 'string' || !rawValue.trim()) {
      throw new Error('Each slot must be a non-empty string.');
    }

    const raw = rawValue.trim();

    const match = raw.match(
      /^(\d{1,2})\s+([A-Za-z]{3})\s+(\d{4})\s*[•·-]\s*(\d{1,2}):(\d{2})\s*(AM|PM)$/i,
    );

    if (!match) {
      map.unspecified ||= [];
      map.unspecified.push(raw);
      continue;
    }

    const [, dayRaw, monthShort, year, hourRaw, minuteRaw, ampm] = match;

    const monthIndex = months.findIndex(
      (month) => month.toLowerCase() === monthShort.toLowerCase(),
    );

    const day = Number(dayRaw);
    const hour = Number(hourRaw);
    const minute = Number(minuteRaw);

    if (
      monthIndex < 0 ||
      day < 1 ||
      day > 31 ||
      hour < 1 ||
      hour > 12 ||
      minute < 0 ||
      minute > 59
    ) {
      throw new Error(`Invalid slot value: ${raw}`);
    }

    const date = new Date(Date.UTC(Number(year), monthIndex, day));

    if (
      date.getUTCFullYear() !== Number(year) ||
      date.getUTCMonth() !== monthIndex ||
      date.getUTCDate() !== day
    ) {
      throw new Error(`Invalid slot date: ${raw}`);
    }

    const dateKey = `${year}-${String(monthIndex + 1).padStart(2, '0')}-${String(day).padStart(2, '0')}`;

    const time = `${String(hour).padStart(2, '0')}:${String(minute).padStart(2, '0')} ${ampm.toUpperCase()}`;

    map[dateKey] ||= [];

    if (!map[dateKey].includes(time)) {
      map[dateKey].push(time);
    }
  }

  return map;
};

const sanitizePrice = (value) => {
  if (value === undefined || value === null || value === '') {
    return 0;
  }

  const price =
    typeof value === 'number'
      ? value
      : Number(String(value).trim().replace(/,/g, ''));

  if (!Number.isFinite(price) || price < 0) {
    throw new Error('Price must be a valid non-negative number.');
  }

  return price;
};

const parseAvailability = (value, fallback = true) => {
  if (value === undefined || value === null || value === '') {
    return fallback;
  }

  if (typeof value === 'boolean') return value;

  const normalized = String(value).trim().toLowerCase();

  if (['available', 'true', '1', 'yes'].includes(normalized)) {
    return true;
  }

  if (['unavailable', 'false', '0', 'no'].includes(normalized)) {
    return false;
  }

  throw new Error('Availability must be true/false or available/unavailable.');
};

const isValidId = (id) => mongoose.isValidObjectId(id);

const uploadServiceImage = async (file) => {
  if (!file?.path) return null;

  try {
    const uploaded = await uploadToCloudinary(file.path, 'curelife/services');

    const imageUrl = uploaded?.secure_url || uploaded?.url;

    const imagePublicId = uploaded?.public_id || uploaded?.publicId || null;

    if (!imageUrl) {
      throw new Error('Cloudinary did not return an image URL.');
    }

    return { imageUrl, imagePublicId };
  } finally {
    removeTempFile(file.path);
  }
};

const sendError = (res, error, context) => {
  console.error(`${context}:`, error);

  const clientErrors = [
    'Price must',
    'Availability must',
    'must be an array',
    'must contain only strings',
    'Each slot',
    'Invalid slot',
  ];

  if (clientErrors.some((message) => error.message?.startsWith(message))) {
    return res.status(400).json({
      success: false,
      message: error.message,
    });
  }

  if (error.name === 'ValidationError' || error.name === 'CastError') {
    return res.status(400).json({
      success: false,
      message: error.message,
    });
  }

  if (error.code === 11000) {
    return res.status(409).json({
      success: false,
      message: 'A service with these details already exists.',
    });
  }

  return res.status(500).json({
    success: false,
    message: 'Server error.',
  });
};

//  Create Service

export const createServiceController = async (req, res) => {
  try {
    const body = req.body || {};

    if (typeof body.name !== 'string' || !body.name.trim()) {
      removeTempFile(req.file?.path);

      return res.status(400).json({
        success: false,
        message: 'Service name is required.',
      });
    }

    const instructions = parseStringArray(body.instructions, 'Instructions');

    const rawSlots = parseStringArray(body.slots, 'Slots');
    const slots = normalizeSlotsToMap(rawSlots);
    const dates = parseStringArray(body.dates, 'Dates');

    const price = sanitizePrice(body.price);

    const available = parseAvailability(
      body.available ?? body.availability,
      true,
    );

    let image = null;

    if (req.file) {
      image = await uploadServiceImage(req.file);
    }

    const service = await serviceModel.create({
      name: body.name.trim(),
      about: typeof body.about === 'string' ? body.about.trim() : '',
      shortDescription:
        typeof body.shortDescription === 'string'
          ? body.shortDescription.trim()
          : '',
      price,
      available,
      instructions,
      slots,
      dates,
      imageUrl: image?.imageUrl || null,
      imagePublicId: image?.imagePublicId || null,
    });

    return res.status(201).json({
      success: true,
      data: service,
      message: 'Service created successfully.',
    });
  } catch (error) {
    removeTempFile(req.file?.path);

    return sendError(res, error, 'Error in createServiceController');
  }
};

//  Get All Services

export const getServicesController = async (req, res) => {
  try {
    const list = await serviceModel.find().sort({ createdAt: -1 }).lean();

    return res.status(200).json({
      success: true,
      data: list,
      message: 'All services fetched successfully.',
    });
  } catch (error) {
    return sendError(res, error, 'Error in getServicesController');
  }
};

//  Get Service By ID

export const getServiceByIdController = async (req, res) => {
  try {
    const { id } = req.params;

    if (!isValidId(id)) {
      return res.status(400).json({
        success: false,
        message: 'Invalid service ID.',
      });
    }

    const service = await serviceModel.findById(id).lean();

    if (!service) {
      return res.status(404).json({
        success: false,
        message: 'Service not found.',
      });
    }

    return res.status(200).json({
      success: true,
      data: service,
      message: 'Service fetched successfully.',
    });
  } catch (error) {
    return sendError(res, error, 'Error in getServiceByIdController');
  }
};

//  Update Service

export const updateServiceController = async (req, res) => {
  try {
    const { id } = req.params;

    if (!isValidId(id)) {
      removeTempFile(req.file?.path);

      return res.status(400).json({
        success: false,
        message: 'Invalid service ID.',
      });
    }

    const existing = await serviceModel.findById(id);

    if (!existing) {
      removeTempFile(req.file?.path);

      return res.status(404).json({
        success: false,
        message: 'Service not found.',
      });
    }

    // Correctly read the request body.
    const body = req.body || {};
    const updateData = {};

    if (body.name !== undefined) {
      if (typeof body.name !== 'string' || !body.name.trim()) {
        removeTempFile(req.file?.path);

        return res.status(400).json({
          success: false,
          message: 'Service name cannot be empty.',
        });
      }

      updateData.name = body.name.trim();
    }

    if (body.about !== undefined) {
      updateData.about = String(body.about);
    }

    if (body.shortDescription !== undefined) {
      updateData.shortDescription = String(body.shortDescription);
    }

    if (body.price !== undefined) {
      updateData.price = sanitizePrice(body.price);
    }

    if (body.available !== undefined || body.availability !== undefined) {
      updateData.available = parseAvailability(
        body.available ?? body.availability,
        existing.available,
      );
    }

    if (body.instructions !== undefined) {
      updateData.instructions = parseStringArray(
        body.instructions,
        'Instructions',
      );
    }

    if (body.dates !== undefined) {
      updateData.dates = parseStringArray(body.dates, 'Dates');
    }

    if (body.slots !== undefined) {
      const rawSlots = parseStringArray(body.slots, 'Slots');
      updateData.slots = normalizeSlotsToMap(rawSlots);
    }

    let uploadedImage = null;

    if (req.file) {
      uploadedImage = await uploadServiceImage(req.file);

      updateData.imageUrl = uploadedImage.imageUrl;
      updateData.imagePublicId = uploadedImage.imagePublicId;
    }

    const updated = await serviceModel.findByIdAndUpdate(id, updateData, {
      new: true,
      runValidators: true,
    });

    // Delete the old image only after the database update succeeds.
    if (
      uploadedImage &&
      existing.imagePublicId &&
      existing.imagePublicId !== uploadedImage.imagePublicId
    ) {
      try {
        await deleteFromCloudinary(existing.imagePublicId);
      } catch (error) {
        console.warn(
          'Cloudinary old-image cleanup failed:',
          error.message || error,
        );
      }
    }

    return res.status(200).json({
      success: true,
      data: updated,
      message: 'Service updated successfully.',
    });
  } catch (error) {
    removeTempFile(req.file?.path);

    return sendError(res, error, 'Error in updateServiceController');
  }
};

//  Delete Service

export const deleteServiceController = async (req, res) => {
  try {
    const { id } = req.params;

    if (!isValidId(id)) {
      return res.status(400).json({
        success: false,
        message: 'Invalid service ID.',
      });
    }

    const existing = await serviceModel.findById(id);

    if (!existing) {
      return res.status(404).json({
        success: false,
        message: 'Service not found.',
      });
    }

    await existing.deleteOne();

    if (existing.imagePublicId) {
      try {
        await deleteFromCloudinary(existing.imagePublicId);
      } catch (error) {
        console.warn(
          'Failed to delete service image from Cloudinary:',
          error.message || error,
        );
      }
    }

    return res.status(200).json({
      success: true,
      message: 'Service deleted successfully.',
    });
  } catch (error) {
    return sendError(res, error, 'Error in deleteServiceController');
  }
};
