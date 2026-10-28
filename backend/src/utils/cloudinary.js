import { v2 as cloudinary } from 'cloudinary';
import fs from 'node:fs/promises';

cloudinary.config({
  cloud_name: process.env.CLOUDINARY_CLOUD_NAME,
  api_key: process.env.CLOUDINARY_API_KEY,
  api_secret: process.env.CLOUDINARY_API_SECRET,
  secure: true,
});

export async function uploadToCloudinary(
  filePath,
  folder = 'curelife/doctors',
) {
  try {
    // Verify that the temporary file exists.
    await fs.access(filePath);

    // Upload the image to Cloudinary.
    const result = await cloudinary.uploader.upload(filePath, {
      folder,
      resource_type: 'image',
    });

    console.log('Cloudinary upload successful:', {
      public_id: result.public_id,
      format: result.format,
    });

    return result;
  } catch (error) {
    console.error('Cloudinary upload failed:', {
      message: error.message,
      http_code: error.http_code,
      name: error.name,
    });

    throw error;
  } finally {
    // Remove the temporary file whether upload succeeds or fails.
    await fs.unlink(filePath).catch((error) => {
      if (error.code !== 'ENOENT') {
        console.warn('Could not remove temporary file:', error.message);
      }
    });
  }
}

export async function deleteFromCloudinary(publicId) {
  if (!publicId) return null;

  try {
    return await cloudinary.uploader.destroy(publicId, {
      resource_type: 'image',
    });
  } catch (error) {
    console.error('Cloudinary image deletion failed:', {
      message: error.message,
      http_code: error.http_code,
    });

    throw error;
  }
}

export default cloudinary;
