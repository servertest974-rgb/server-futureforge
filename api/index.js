require('dotenv').config();
const app = require('../app');

/**
 * Vercel Serverless Function entrypoint forwarding all requests to Express.
 */
module.exports = (req, res) => app(req, res);
