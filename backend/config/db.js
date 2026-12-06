const mongoose = require('mongoose');
const dns = require('dns');

const MONGO_OPTIONS = {
  maxPoolSize: 20,
  minPoolSize: 2,
  serverSelectionTimeoutMS: 5000,
  socketTimeoutMS: 45000
};

const connectDB = async () => {
  const mongoUri = process.env.MONGO_URI || 'mongodb://localhost:27017/bookstore';

  try {
    const conn = await mongoose.connect(mongoUri, MONGO_OPTIONS);
    console.log(`MongoDB Connected: ${conn.connection.host} (db: ${conn.connection.name})`);
    return conn;
  } catch (error) {
    if (/querySrv/i.test(error.message) && mongoUri.startsWith('mongodb+srv://')) {
      try {
        dns.setServers(['8.8.8.8', '1.1.1.1']);
        const conn = await mongoose.connect(mongoUri, MONGO_OPTIONS);
        console.log(`MongoDB Connected (via public DNS): ${conn.connection.host} (db: ${conn.connection.name})`);
        return conn;
      } catch (retryError) {
        console.warn(`MongoDB Connection Warning: ${retryError.message}`);
        console.warn('Tip: Toggle "Legacy URI String" in MongoDB Atlas Connect if SRV DNS is blocked by your network.');
        console.warn('Running with in-memory / fallback data mock handler.');
        return null;
      }
    }

    console.warn(`MongoDB Connection Warning: ${error.message}`);
    console.warn('Running with in-memory / fallback data mock handler.');
    return null;
  }
};

module.exports = connectDB;
