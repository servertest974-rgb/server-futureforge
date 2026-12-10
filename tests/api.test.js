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

test('Admin endpoints reject unauthenticated requests', async () => {
  const res = await reqJson('/api/admin/overview');
  assert.equal(res.status, 401);
  assert.equal(res.data.success, false);
});

test('Admin login, overview stats, CRUD workflows, and CSV export work end-to-end', async () => {
  const badLogin = await reqJson('/api/admin/login', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ email: 'admin@futureforge.in', password: 'wrong-password' }),
  });
  assert.equal(badLogin.status, 401);

  const login = await reqJson('/api/admin/login', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ email: 'admin@futureforge.in', password: process.env.ADMIN_PASSWORD || 'Admin@1234' }),
  });
  assert.equal(login.status, 200);
  assert.ok(login.data.token);
  assert.equal(login.data.user.role, 'Super Admin');

  const authHeaders = {
    'Content-Type': 'application/json',
    Authorization: `Bearer ${login.data.token}`,
  };

  const overview = await reqJson('/api/admin/overview', { headers: authHeaders });
  assert.equal(overview.status, 200);
  assert.equal(overview.data.stats.totalRegistrations, 2);
  assert.equal(overview.data.stats.students, 2);
  assert.equal(overview.data.trends30Days.length, 30);
  const sumBreakdown = overview.data.categoryBreakdown.reduce((acc, item) => acc + item.count, 0);
  assert.equal(sumBreakdown, overview.data.stats.totalRegistrations);

  const regList = await reqJson('/api/admin/registrations', { headers: authHeaders });
  assert.equal(regList.status, 200);
  assert.equal(regList.data.items.length, 2);
  const firstReg = regList.data.items[0];
  const patchReg = await reqJson(`/api/admin/registrations/${firstReg.source}/${firstReg._id}`, {
    method: 'PATCH',
    headers: authHeaders,
    body: JSON.stringify({ status: 'Approved', adminNotes: 'Verified by Coordinator' }),
  });
  assert.equal(patchReg.status, 200);
  assert.equal(patchReg.data.item.status, 'Approved');

  const jobRes = await reqJson('/api/admin/jobs', {
    method: 'POST',
    headers: authHeaders,
    body: JSON.stringify({
      titleEn: 'District MIS Assistant',
      companyEn: 'Future Forge Cell',
      category: 'IT / Software',
      location: 'Chhindwara, MP',
    }),
  });
  assert.equal(jobRes.status, 201);
  const jobId = jobRes.data.item._id;

  const blogRes = await reqJson('/api/admin/blog', {
    method: 'POST',
    headers: authHeaders,
    body: JSON.stringify({
      titleEn: 'Skill Camp Outcomes Report',
      category: 'Skills',
      excerptEn: 'Highlights from Chourai vocational training camp.',
    }),
  });
  assert.equal(blogRes.status, 201);

  const eventRes = await reqJson('/api/admin/events', {
    method: 'POST',
    headers: authHeaders,
    body: JSON.stringify({
      titleEn: 'Career Workshop 2026',
      eventDate: new Date(Date.now() + 86400000).toISOString(),
      locationEn: 'Chourai, MP',
      category: 'Skill Workshop',
    }),
  });
  assert.equal(eventRes.status, 201);

  const settingsPatch = await reqJson('/api/admin/settings', {
    method: 'PATCH',
    headers: authHeaders,
    body: JSON.stringify({ contactPhone: '+91 62669 09267', registrationsOpen: true }),
  });
  assert.equal(settingsPatch.status, 200);
  assert.equal(settingsPatch.data.settings.registrationsOpen, true);

  const updateBroadcast = await reqJson('/api/admin/updates', {
    method: 'POST',
    headers: authHeaders,
    body: JSON.stringify({
      subjectEn: 'Upcoming Rozgar Mela',
      messageEn: 'Bring your documents for on-spot placement assistance.',
      audience: 'All Subscribers',
    }),
  });
  assert.equal(updateBroadcast.status, 201);
  assert.equal(updateBroadcast.data.item.recipientCount, 1);

  const csvRes = await fetch(`${baseUrl}/api/admin/export?type=registrations`, { headers: authHeaders });
  assert.equal(csvRes.status, 200);
  const csvText = await csvRes.text();
  assert.match(csvText, /Registration ID/);
  assert.match(csvText, /Asha Verma/);

  const delJob = await reqJson(`/api/admin/jobs/${jobId}`, { method: 'DELETE', headers: authHeaders });
  assert.equal(delJob.status, 200);
});
