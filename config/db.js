const fs = require('fs');
const path = require('path');
const mongoose = require('mongoose');

let embeddedMongo = null;
let cachedPromise = null;

const isLocalUri = (uri) => /^mongodb:\/\/(127\.0\.0\.1|localhost)(:\d+)?(\/|$)/i.test(uri);

/**
 * Connect to MongoDB using MONGODB_URI.
 * Reuses active connections across serverless invocations and falls back
 * locally to persistent embedded MongoDB if 127.0.0.1:27017 is unavailable.
 */
const connectDB = async () => {
  if (mongoose.connection.readyState === 1) {
    return mongoose;
  }

  if (cachedPromise) {
    return cachedPromise;
  }

  const uri = process.env.MONGODB_URI || 'mongodb://127.0.0.1:27017/future-forge';
  const local = isLocalUri(uri);

  cachedPromise = (async () => {
    try {
      const conn = await mongoose.connect(uri, {
        maxPoolSize: 10,
        serverSelectionTimeoutMS: local ? 2500 : 10000,
      });
      console.log(`MongoDB connected: ${conn.connection.host}/${conn.connection.name}`);
      return conn;
    } catch (err) {
      if (!local || process.env.DISABLE_EMBEDDED_MONGO === 'true' || Boolean(process.env.VERCEL)) {
        throw err;
      }

    let MongoMemoryServer;
    try {
      ({ MongoMemoryServer } = require('mongodb-memory-server'));
    } catch {
      throw err;
    }

    console.log('Local MongoDB not detected on 27017 — starting persistent embedded MongoDB...');
    const dbPath = path.join(__dirname, '..', '.mongodb-data');
    fs.mkdirSync(dbPath, { recursive: true });

    try {
      embeddedMongo = await MongoMemoryServer.create({
        instance: {
          port: 27017,
          dbName: 'future-forge',
          dbPath,
          storageEngine: 'wiredTiger',
        },
      });
    } catch {
      embeddedMongo = await MongoMemoryServer.create({
        instance: { dbName: 'future-forge' },
      });
    }

    const baseUri = embeddedMongo.getUri().replace(/\/$/, '');
    const conn = await mongoose.connect(`${baseUri}/future-forge`, {
      maxPoolSize: 10,
    });
    console.log(`Embedded MongoDB connected: ${conn.connection.host}:${conn.connection.port}/${conn.connection.name}`);
    return conn;
  }
  })().catch((err) => {
    cachedPromise = null;
    throw err;
  });

  return cachedPromise;
};

const disconnectDB = async () => {
  cachedPromise = null;
  await mongoose.disconnect();
  if (embeddedMongo) {
    await embeddedMongo.stop();
    embeddedMongo = null;
  }
};

module.exports = connectDB;
module.exports.disconnectDB = disconnectDB;
