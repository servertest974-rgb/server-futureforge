require('dotenv').config();
const app = require('./app');
const connectDB = require('./config/db');
const { disconnectDB } = connectDB;
const Scheme = require('./models/Scheme');
const { seedSchemes } = require('./seedSchemes');

const PORT = process.env.PORT || 5000;
let httpServer = null;

const shutdown = async (signal) => {
  try {
    if (httpServer) {
      await new Promise((resolve) => httpServer.close(resolve));
      httpServer = null;
    }
    await disconnectDB();
  } finally {
    if (signal === 'SIGUSR2') {
      process.kill(process.pid, 'SIGUSR2');
    } else {
      process.exit(0);
    }
  }
};

process.on('SIGINT', () => shutdown('SIGINT'));
process.on('SIGTERM', () => shutdown('SIGTERM'));
process.once('SIGUSR2', () => shutdown('SIGUSR2'));

const startServer = async () => {
  try {
    await connectDB();

    const schemeCount = await Scheme.countDocuments();
    if (schemeCount === 0) {
      await seedSchemes({ skipConnect: true, closeAfter: false });
    }

    httpServer = app.listen(PORT, () => {
      console.log(`Future Forge API listening on http://localhost:${PORT}`);
    });
  } catch (err) {
    console.error('Failed to start server:', err.message);
    process.exit(1);
  }
};

startServer();
