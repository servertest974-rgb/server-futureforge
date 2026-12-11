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

test('Volunteer registration validates, deduplicates, supports lookup, and syncs with Admin APIs', async () => {
  const missingFields = await reqJson('/api/volunteers', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      fullName: 'Vikram Patel',
      gender: 'Male',
      dateOfBirth: '1999-08-12',
      mobile: '9876543210',
      agreedToTerms: true,
    }),
  });
  assert.equal(missingFields.status, 400);

  const created = await reqJson('/api/volunteers', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      category: 'Volunteer Registration',
      fullName: 'Vikram Patel',
      gender: 'Male',
      dateOfBirth: '1999-08-12',
      mobile: '+91 9876543210',
      email: 'vikram@example.in',
      state: 'Madhya Pradesh',
      district: 'Chhindwara',
      cityBlock: 'Chourai',
      qualification: 'Graduate',
      areasOfInterest: ['Education', 'Volunteering'],
      agreedToTerms: true,
    }),
  });
  assert.equal(created.status, 201);
  assert.match(created.data.volunteerId, /^FFF-VOL-\d{4}-\d{4}$/);
  assert.equal(created.data.volunteer.status, 'Pending');
  assert.equal(created.data.volunteer.loginApproved, false);
  assert.equal(created.data.volunteer.loginApprovalStatus, 'Pending');

  const duplicate = await reqJson('/api/volunteers', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      fullName: 'Vikram Patel',
      gender: 'Male',
      dateOfBirth: '1999-08-12',
      mobile: '9876543210',
      state: 'Madhya Pradesh',
      district: 'Chhindwara',
      cityBlock: 'Chourai',
      areasOfInterest: ['Volunteering'],
      agreedToTerms: true,
    }),
  });
  assert.equal(duplicate.status, 409);
  assert.equal(duplicate.data.code, 'ALREADY_REGISTERED');
  assert.equal(duplicate.data.volunteerId, created.data.volunteerId);

  const statsRes = await reqJson('/api/volunteers/stats');
  assert.equal(statsRes.status, 200);
  assert.equal(statsRes.data.stats.totalVolunteers, 1);

  const badLookup = await reqJson(`/api/volunteers/lookup?volunteerId=${created.data.volunteerId}&mobile=9000000000`);
  assert.equal(badLookup.status, 404);

  const lookup = await reqJson(`/api/volunteers/lookup?volunteerId=${created.data.volunteerId}&mobile=9876543210`);
  assert.equal(lookup.status, 200);
  assert.equal(lookup.data.volunteer.fullName, 'Vikram Patel');
  assert.equal(lookup.data.volunteer.loginApproved, false);

  const badVolLogin = await reqJson('/api/volunteers/login', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ mobile: '9876543210', dateOfBirth: '1990-01-01' }),
  });
  assert.equal(badVolLogin.status, 401);

  // Unapproved volunteer must be blocked from login until Admin approves
  const pendingBlock = await reqJson('/api/volunteers/login', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ mobile: '9876543210', dateOfBirth: '1999-08-12' }),
  });
  assert.equal(pendingBlock.status, 403);
  assert.equal(pendingBlock.data.code, 'LOGIN_PENDING_APPROVAL');

  const login = await reqJson('/api/admin/login', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      email: 'admin@futureforge.in',
      password: process.env.ADMIN_PASSWORD || 'Admin@1234',
    }),
  });
  const authHeaders = {
    'Content-Type': 'application/json',
    Authorization: `Bearer ${login.data.token}`,
  };

  const overview = await reqJson('/api/admin/overview', { headers: authHeaders });
  assert.equal(overview.status, 200);
  assert.equal(overview.data.stats.volunteers, 1);
  assert.equal(overview.data.counts.pendingVolunteerApprovals, 1);

  const list = await reqJson('/api/admin/volunteers?state=Madhya+Pradesh&loginApprovalStatus=Pending', {
    headers: authHeaders,
  });
  assert.equal(list.status, 200);
  assert.equal(list.data.items.length, 1);

  // Admin approves Volunteer login
  const approveRes = await reqJson(`/api/admin/volunteers/${list.data.items[0]._id}/approve-login`, {
    method: 'POST',
    headers: authHeaders,
    body: JSON.stringify({ assignedRole: 'Block Coordinator', status: 'Active' }),
  });
  assert.equal(approveRes.status, 200);
  assert.equal(approveRes.data.item.loginApproved, true);
  assert.equal(approveRes.data.item.loginApprovalStatus, 'Approved');
  assert.equal(approveRes.data.item.assignedRole, 'Block Coordinator');

  // Now Volunteer login succeeds
  const volLoginDob = await reqJson('/api/volunteers/login', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ mobile: '9876543210', dateOfBirth: '1999-08-12' }),
  });
  assert.equal(volLoginDob.status, 200);
  assert.equal(volLoginDob.data.volunteer.volunteerId, created.data.volunteerId);
  assert.equal(volLoginDob.data.volunteer.loginApproved, true);

  const volCsv = await fetch(`${baseUrl}/api/admin/export?type=volunteers`, { headers: authHeaders });
  assert.equal(volCsv.status, 200);
  const volCsvText = await volCsv.text();
  assert.match(volCsvText, /FFF-VOL-/);
  assert.match(volCsvText, /Vikram Patel/);
  assert.match(volCsvText, /Approved/);
});

test('Unified portal /api/auth works across Volunteer, Registration, Quick, and Newsletter accounts', async () => {
  const unauthMe = await reqJson('/api/auth/me');
  assert.equal(unauthMe.status, 401);

  // 1. Volunteer login returns JWT token & profile
  const volAuth = await reqJson('/api/auth/login', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      category: 'Volunteer Registration',
      authMethod: 'dob',
      mobile: '9876543210',
      dateOfBirth: '1999-08-12',
    }),
  });
  assert.equal(volAuth.status, 200);
  assert.ok(volAuth.data.token);
  assert.equal(volAuth.data.user.fullName, 'Vikram Patel');

  // Portal JWT must never unlock Admin endpoints
  const adminReject = await reqJson('/api/admin/overview', {
    headers: { Authorization: `Bearer ${volAuth.data.token}` },
  });
  assert.equal(adminReject.status, 401);

  // Authenticated /api/auth/me returns user + live portalData
  const meRes = await reqJson('/api/auth/me', {
    headers: { Authorization: `Bearer ${volAuth.data.token}` },
  });
  assert.equal(meRes.status, 200);
  assert.equal(meRes.data.user.volunteerId, volAuth.data.user.volunteerId);
  assert.ok(Array.isArray(meRes.data.portalData.openJobs));
  assert.ok(meRes.data.portalData.linkedApplications.length >= 1);

  // Profile update + Set password + Password login
  const profPatch = await reqJson('/api/auth/profile', {
    method: 'PATCH',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${volAuth.data.token}`,
    },
    body: JSON.stringify({ cityBlock: 'Chourai Main', availability: 'Weekends' }),
  });
  assert.equal(profPatch.status, 200);
  assert.equal(profPatch.data.user.cityBlock, 'Chourai Main');

  const setPass = await reqJson('/api/auth/password', {
    method: 'PATCH',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${volAuth.data.token}`,
    },
    body: JSON.stringify({ newPassword: 'MySecret99' }),
  });
  assert.equal(setPass.status, 200);
  assert.equal(setPass.data.user.hasPassword, true);

  const passLogin = await reqJson('/api/auth/login', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      category: 'Volunteer Registration',
      authMethod: 'password',
      mobile: '9876543210',
      password: 'MySecret99',
    }),
  });
  assert.equal(passLogin.status, 200);
  assert.ok(passLogin.data.token);

  // 2. Full Registration login (Student Asha Verma via DOB)
  const studentLogin = await reqJson('/api/auth/login', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      category: 'Student Registration',
      authMethod: 'dob',
      mobile: '9834567210',
      dateOfBirth: '2002-04-15',
    }),
  });
  assert.equal(studentLogin.status, 200);
  assert.equal(studentLogin.data.user.fullName, 'Asha Verma');

  // 3. Newsletter subscriber login
  const newsLogin = await reqJson('/api/auth/login', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      category: 'Newsletter Subscription',
      email: 'citizen@example.in',
    }),
  });
  assert.equal(newsLogin.status, 200);
  assert.equal(newsLogin.data.user.email, 'citizen@example.in');

  // 4. Forgot Registration ID lookup
  const lookupId = await reqJson('/api/auth/lookup-id', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ mobile: '9834567210', dateOfBirth: '2002-04-15' }),
  });
  assert.equal(lookupId.status, 200);
  assert.ok(lookupId.data.matches.some((m) => m.fullName === 'Asha Verma'));

  // 5. Revoking volunteer approval immediately blocks active token & future login
  const adminLogin = await reqJson('/api/admin/login', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      email: 'admin@futureforge.in',
      password: process.env.ADMIN_PASSWORD || 'Admin@1234',
    }),
  });
  const adminHeaders = {
    'Content-Type': 'application/json',
    Authorization: `Bearer ${adminLogin.data.token}`,
  };
  const revokeRes = await reqJson(`/api/admin/volunteers/${volAuth.data.user.id}/reject-login`, {
    method: 'POST',
    headers: adminHeaders,
    body: JSON.stringify({ reason: 'Verification paused by coordinator' }),
  });
  assert.equal(revokeRes.status, 200);
  assert.equal(revokeRes.data.item.loginApproved, false);

  const revokedMe = await reqJson('/api/auth/me', {
    headers: { Authorization: `Bearer ${passLogin.data.token}` },
  });
  assert.equal(revokedMe.status, 403);
  assert.equal(revokedMe.data.code, 'LOGIN_APPROVAL_REVOKED');

  // 6. Approved volunteer family survey CRUD + real Excel (.xlsx) export
  const ExcelJS = require('exceljs');
  await reqJson(`/api/admin/volunteers/${volAuth.data.user.id}/approve-login`, {
    method: 'POST',
    headers: adminHeaders,
    body: JSON.stringify({ status: 'Active' }),
  });

  // Non-volunteer token must be rejected from volunteer surveys
  const studentLogin2 = await reqJson('/api/auth/login', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      category: 'Student Registration',
      authMethod: 'dob',
      mobile: '9834567210',
      dateOfBirth: '2002-04-15',
    }),
  });
  const studentBlocked = await reqJson('/api/volunteers/surveys', {
    headers: { Authorization: `Bearer ${studentLogin2.data.token}` },
  });
  assert.equal(studentBlocked.status, 403);

  const volHeaders = {
    'Content-Type': 'application/json',
    Authorization: `Bearer ${passLogin.data.token}`,
  };
  const surveyCreate = await reqJson('/api/volunteers/surveys', {
    method: 'POST',
    headers: volHeaders,
    body: JSON.stringify({
      villageName: 'Kishanpur',
      headName: 'Ramesh Verma',
      headPhone: '9826012345',
      totalMembers: 5,
      members15To50: 3,
      members50Plus: 1,
      student: { name: 'Riya Verma', className: '10th', skill: 'Computer', interest: 'Science', phone: '9826012345' },
      employed: { name: 'Ramesh Verma', work: 'Farming', skill: 'Agriculture', interest: 'Dairy', phone: '9826012345' },
      unemployed: { name: 'Suresh Verma', education: '12th', skill: 'ITI', interest: 'Technical', phone: '9826012346' },
      dropout: { name: 'Aman Verma', lastPassedClass: '8th', phone: '9826012347', reason: 'Financial need' },
      skilledMember: { name: 'Sunita Verma', skill: 'Tailoring', age: '32', phone: '9826012348' },
      health: { patientName: 'Babu Lal', disease: 'Blood Pressure' },
      majorProblem: 'Need irrigation & youth ITI training center',
    }),
  });
  assert.equal(surveyCreate.status, 201);
  assert.equal(surveyCreate.data.item.serialNo, 1);

  const surveyList = await reqJson('/api/volunteers/surveys', { headers: volHeaders });
  assert.equal(surveyList.status, 200);
  assert.equal(surveyList.data.items.length, 1);
  assert.equal(surveyList.data.stats.totalMembersCovered, 5);

  const xlsxRes = await fetch(`${baseUrl}/api/volunteers/surveys/export`, { headers: volHeaders });
  assert.equal(xlsxRes.status, 200);
  assert.match(xlsxRes.headers.get('content-type') || '', /spreadsheetml\.sheet/);
  const buf = Buffer.from(await xlsxRes.arrayBuffer());
  const wb = new ExcelJS.Workbook();
  await wb.xlsx.load(buf);
  const sheet = wb.getWorksheet('ग्राम परिवार सर्वेक्षण फॉर्म');
  assert.ok(sheet);
  assert.equal(sheet.getCell('B1').value, 'मुखिया का नाम');
  assert.equal(sheet.getCell('AF1').value, 'परिवार की प्रमुख समस्या');
  assert.equal(sheet.getCell('B3').value, 'Ramesh Verma');
  assert.equal(sheet.getCell('Y3').value, 'Financial need');
  assert.equal(sheet.getCell('AF3').value, 'Need irrigation & youth ITI training center');

  const adminSurveys = await reqJson('/api/admin/surveys', { headers: adminHeaders });
  assert.equal(adminSurveys.status, 200);
  assert.equal(adminSurveys.data.items.length, 1);
});
