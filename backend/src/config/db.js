import mongoose from 'mongoose';

export const connectDB = async () => {
  try {
    const conn = await mongoose.connect(process.env.MONGO_URI, {
      dbName: 'curelife',
    });

    console.log(`Connected to DB: ${conn.connection.host}`);
  } catch (error) {
    console.log(`Failed to connect DB: ${error.message}`);
    process.exit(1);
  }
};
