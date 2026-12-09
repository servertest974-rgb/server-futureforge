const test = require('node:test');
const assert = require('node:assert/strict');
const http = require('node:http');
const mongoose = require('mongoose');
const { MongoMemoryServer } = require('mongodb-memory-server');

let mongod;
let server;
let baseUrl;

const reqJson = async (endpoint, options = {}) => {
  const res = await fetch(`${baseUrl}${endpoint}`, options);
  const data = await res.json();
  return { status: res.status, data };
};

test.before(async () => {
  mongod = await MongoMemoryServer.create();
  process.env.MONGODB_URI = mongod.getUri();
  const { seedSchemes } = require('../seedSchemes');
  await seedSchemes({ skipConnect: false, closeAfter: false });

  const app = require('../app');
  server = http.createServer(app);
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
  baseUrl = `http://127.0.0.1:${server.address().port}`;
});

test.after(async () => {
  if (server) await new Promise((resolve) => server.close(resolve));
  await mongoose.disconnect();
  if (mongod) await mongod.stop();
});

test('GET /api/health returns connected database', async () => {
  const res = await reqJson('/api/health');
  assert.equal(res.status, 200);
  assert.equal(res.data.database, 'connected');
});

test('POST /api/quick-registration generates FFF-YYYY-XXXX ID', async () => {
  const res = await reqJson('/api/quick-registration', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      category: 'Student Registration',
      fullName: 'Rohan Verma',
      mobile: '9834567210',
    }),
  });
  assert.equal(res.status, 201);
  assert.match(res.data.registrationId, /^FFF-\d{4}-\d{4}$/);
});

test('POST /api/registrations saves the public registration details', async () => {
  const res = await reqJson('/api/registrations', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      category: 'Student Registration',
      fullName: 'Asha Verma',
      gender: 'Female',
      dateOfBirth: '2002-04-15',
      mobile: '+91 9834567210',
      email: 'asha@example.in',
      state: 'Uttar Pradesh',
      district: 'Lucknow',
      cityBlock: 'Gomti Nagar',
      qualification: 'Graduate',
      areasOfInterest: ['Education', 'Volunteering'],
      agreedToTerms: true,
    }),
  });
  assert.equal(res.status, 201);
  assert.match(res.data.registrationId, /^FFF-\d{4}-\d{4}$/);

  const Registration = require('../models/Registration');
  const saved = await Registration.findOne({ registrationId: res.data.registrationId }).lean();
  assert.equal(saved.fullName, 'Asha Verma');
  assert.equal(saved.mobile, '9834567210');
  assert.deepEqual(saved.areasOfInterest, ['Education', 'Volunteering']);
  assert.equal(saved.agreedToTerms, true);
});

test('POST /api/registrations rejects submissions without consent', async () => {
  const res = await reqJson('/api/registrations', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      category: 'Student Registration',
      fullName: 'Asha Verma',
      gender: 'Female',
      dateOfBirth: '2002-04-15',
      mobile: '9834567210',
      agreedToTerms: false,
    }),
  });
  assert.equal(res.status, 400);
  assert.match(res.data.message, /agree to the Terms/i);
});

test('GET /api/schemes returns seeded schemes and supports q/state/category filters', async () => {
  const all = await reqJson('/api/schemes');
  assert.equal(all.status, 200);
  assert.equal(all.data.schemes.length, 8);

  const filtered = await reqJson('/api/schemes?q=PMKVY&category=Skill+Development');
  assert.equal(filtered.status, 200);
  assert.equal(filtered.data.schemes.length, 1);
});

test('POST /api/newsletter saves subscription and handles duplicate cleanly', async () => {
  const first = await reqJson('/api/newsletter', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ email: 'citizen@example.in' }),
  });
  assert.equal(first.status, 201);

  const second = await reqJson('/api/newsletter', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ email: 'citizen@example.in' }),
  });
  assert.equal(second.status, 200);
  assert.equal(second.data.alreadySubscribed, true);
});
