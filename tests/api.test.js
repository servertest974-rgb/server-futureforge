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

test('All 20-form persistence endpoints, uploads, and admin approval flows work end-to-end', async () => {
  const login = await reqJson('/api/admin/login', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ email: 'admin@futureforge.in', password: process.env.ADMIN_PASSWORD || 'Admin@1234' }),
  });
  assert.equal(login.status, 200);
  const adminHeaders = {
    'Content-Type': 'application/json',
    Authorization: `Bearer ${login.data.token}`,
  };

  // 1. Upload private attachment (resume / contact attachment)
  const samplePdf = Buffer.from('%PDF-1.4\n% Future Forge Test Resume\n').toString('base64');
  const uploadRes = await reqJson('/api/uploads', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      fileName: 'candidate-resume.pdf',
      mimeType: 'application/pdf',
      category: 'resume',
      visibility: 'private',
      dataBase64: `data:application/pdf;base64,${samplePdf}`,
    }),
  });
  assert.equal(uploadRes.status, 201);
  assert.ok(uploadRes.data.file.fileId);

  const publicBlocked = await reqJson(`/api/uploads/${uploadRes.data.file.fileId}`);
  assert.equal(publicBlocked.status, 403);

  const adminDownload = await fetch(`${baseUrl}/api/admin/uploads/${uploadRes.data.file.fileId}`, {
    headers: { Authorization: `Bearer ${login.data.token}` },
  });
  assert.equal(adminDownload.status, 200);
  const downloadedText = await adminDownload.text();
  assert.match(downloadedText, /Future Forge Test Resume/);

  // 2. Category-specific Registration (FORM 03: Job Seeker) with details & attachment
  const jobSeekerReg = await reqJson('/api/registrations', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      formCode: 'FORM_03',
      category: 'Job Seeker Registration',
      fullName: 'Deepak Patel',
      gender: 'Male',
      dateOfBirth: '1999-05-20',
      mobile: '9826112233',
      whatsappNumber: '9826112233',
      email: 'deepak@example.in',
      state: 'Madhya Pradesh',
      district: 'Chhindwara',
      cityBlock: 'Chourai',
      qualification: 'ITI / Diploma',
      areasOfInterest: ['Employment', 'Skill Development'],
      details: {
        technicalQualification: 'ITI Electrician',
        employmentStatus: 'Unemployed',
        skills: 'Wiring, Solar Panel Setup',
        workExperience: '1 Year',
        preferredJobCategory: 'Technical & Skilled Workforce',
        preferredJobLocation: 'Chhindwara',
        expectedSalary: '15000 INR',
        willingToRelocate: 'Yes',
      },
      attachments: [
        {
          label: 'Resume',
          fileId: uploadRes.data.file.fileId,
          fileName: uploadRes.data.file.fileName,
        },
      ],
      agreedToTerms: true,
    }),
  });
  assert.equal(jobSeekerReg.status, 201);
  assert.equal(jobSeekerReg.data.item.details.technicalQualification, 'ITI Electrician');
  assert.equal(jobSeekerReg.data.item.attachments.length, 1);

  // 3. FORM 20: Contact Inquiry with attachment
  const contactRes = await reqJson('/api/contact-inquiries', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      fullName: 'Meera Joshi',
      mobile: '9811223344',
      email: 'meera@example.in',
      state: 'Madhya Pradesh',
      district: 'Seoni',
      cityVillage: 'Keolari',
      enquiryCategory: 'Skill Training',
      subject: 'New batch query',
      message: 'When does the next tailoring training batch start in Keolari?',
      attachment: { fileId: uploadRes.data.file.fileId },
      agreedToTerms: true,
    }),
  });
  assert.equal(contactRes.status, 201);
  assert.match(contactRes.data.inquiryId, /^FFF-CNT-/);

  // 4. FORM 17: Support Pledge
  const pledgeRes = await reqJson('/api/support-pledges', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      organizationOrName: 'Narmada Agro CSR Trust',
      mobile: '9755443322',
      email: 'csr@narmada.in',
      city: 'Jabalpur',
      state: 'Madhya Pradesh',
      supporterType: 'Corporate',
      preferredInitiative: 'Skill Development',
      supportMode: 'Financial',
      amountInr: 25000,
      proposedContribution: 'Sponsoring computer lab kits',
      agreedToTerms: true,
    }),
  });
  assert.equal(pledgeRes.status, 201);
  assert.match(pledgeRes.data.pledgeId, /^FFF-SUP-/);

  // 5. FORM 05: Job Vacancy -> Admin approval creates live JobListing
  const vacRes = await reqJson('/api/job-vacancies', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      employerName: 'Satpura Solar Energy Pvt Ltd',
      jobTitle: 'Solar Technician Apprentice',
      jobCategory: 'Technical & Skilled Workforce',
      numberOfVacancies: 4,
      employmentType: 'Full Time',
      jobLocation: 'Chourai, Chhindwara',
      requiredQualification: '10th / ITI',
      requiredSkills: 'Electrical basics',
      experienceRequired: '0 - 1 Years',
      salaryRange: '₹12,000 - ₹15,000',
      description: 'Install and maintain rooftop solar kits in rural villages.',
      contactNumber: '9893001122',
      contactEmail: 'hr@satpurasolar.in',
      agreedToTerms: true,
    }),
  });
  assert.equal(vacRes.status, 201);
  assert.match(vacRes.data.vacancyId, /^FFF-JOB-/);

  const approveVac = await reqJson(`/api/admin/job-vacancies/${vacRes.data.item._id}/approve`, {
    method: 'POST',
    headers: adminHeaders,
  });
  assert.equal(approveVac.status, 200);
  assert.equal(approveVac.data.item.status, 'Approved');

  const publicJobs = await reqJson('/api/jobs');
  assert.ok(publicJobs.data.jobs.some((j) => j.titleEn === 'Solar Technician Apprentice'));

  // 6. Section 13: Guest Blog Submission -> Admin publish creates live BlogPost
  const blogSubRes = await reqJson('/api/blog-submissions', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      authorName: 'Dr. Anand Mishra',
      profession: 'Educator',
      email: 'anand@example.in',
      district: 'Chhindwara',
      state: 'Madhya Pradesh',
      title: 'Evening Digital Classrooms for Dropouts',
      category: 'Education & Career',
      language: 'Hindi',
      summary: 'How community centers help youth resume open schooling.',
      content: 'Detailed story of community mentors and open school enrollment.',
      originalContentDeclaration: true,
      publicationConsent: true,
    }),
  });
  assert.equal(blogSubRes.status, 201);
  assert.match(blogSubRes.data.submissionId, /^FFF-BLG-/);

  const publishBlog = await reqJson(`/api/admin/blog-submissions/${blogSubRes.data.item._id}/publish`, {
    method: 'POST',
    headers: adminHeaders,
  });
  assert.equal(publishBlog.status, 200);
  assert.equal(publishBlog.data.item.status, 'Published');

  const publicBlogs = await reqJson('/api/blog');
  assert.ok(publicBlogs.data.posts.some((p) => p.titleEn === 'Evening Digital Classrooms for Dropouts'));

  // 7. Admin list & export checks
  const adminInq = await reqJson('/api/admin/contact-inquiries', { headers: adminHeaders });
  assert.equal(adminInq.status, 200);
  assert.equal(adminInq.data.items.length, 1);

  const adminPlg = await reqJson('/api/admin/support-pledges', { headers: adminHeaders });
  assert.equal(adminPlg.status, 200);
  assert.equal(adminPlg.data.items.length, 1);
});

test('Public feeds (/api/blog/:slug, comments moderation, /api/media, /api/updates, /api/impact, /api/initiatives) work end-to-end', async () => {
  const blogs = await reqJson('/api/blog');
  assert.equal(blogs.status, 200);
  assert.ok(blogs.data.posts.length >= 18);

  const targetSlug = 'future-forge-foundation-kya-hai-aur-kaise-jude';
  const beforeViews = (blogs.data.posts.find((p) => p.slug === targetSlug) || {}).views || 0;

  const reader = await reqJson(`/api/blog/${targetSlug}`);
  assert.equal(reader.status, 200);
  assert.equal(reader.data.post.slug, targetSlug);
  assert.equal(reader.data.post.views, beforeViews + 1);
  assert.ok(Array.isArray(reader.data.relatedPosts));

  // Public comment starts Pending and must not appear publicly until Admin approves
  const commentPost = await reqJson(`/api/blog/${targetSlug}/comments`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      authorName: 'Sandeep Tiwari',
      cityOrDistrict: 'Chhindwara',
      comment: 'Very informative Hindi article for our village students!',
    }),
  });
  assert.equal(commentPost.status, 201);
  assert.equal(commentPost.data.comment.status, 'Pending');

  const beforeApprove = await reqJson(`/api/blog/${targetSlug}`);
  assert.equal(beforeApprove.data.comments.length, 0);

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

  const approveComment = await reqJson(`/api/admin/blog-comments/${commentPost.data.comment._id}`, {
    method: 'PATCH',
    headers: adminHeaders,
    body: JSON.stringify({ status: 'Approved' }),
  });
  assert.equal(approveComment.status, 200);
  assert.equal(approveComment.data.item.status, 'Approved');

  const afterApprove = await reqJson(`/api/blog/${targetSlug}`);
  assert.equal(afterApprove.data.comments.length, 1);
  assert.equal(afterApprove.data.comments[0].authorName, 'Sandeep Tiwari');

  // Media, Initiatives, Updates, Impact, Site Settings
  const [media, initiatives, updates, impact, settings] = await Promise.all([
    reqJson('/api/media'),
    reqJson('/api/initiatives'),
    reqJson('/api/updates'),
    reqJson('/api/impact'),
    reqJson('/api/site-settings'),
  ]);
  assert.equal(media.status, 200);
  assert.ok(media.data.items.length >= 6);
  assert.equal(initiatives.status, 200);
  assert.ok(initiatives.data.initiatives.length >= 10);
  assert.equal(updates.status, 200);
  assert.ok(updates.data.updates.length >= 2);
  assert.equal(impact.status, 200);
  assert.ok(impact.data.impact.initiativeBeneficiaries > 0);
  assert.equal(settings.status, 200);
  assert.equal(settings.data.settings.key, 'global');
});

test('Step 3 Admin features: Excel exports, geographic filters, JSON backup, SEO settings, and RBAC enforcement work', async () => {
  const adminLogin = await reqJson('/api/admin/login', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      email: 'admin@futureforge.in',
      password: process.env.ADMIN_PASSWORD || 'Admin@1234',
    }),
  });
  const superHeaders = {
    'Content-Type': 'application/json',
    Authorization: `Bearer ${adminLogin.data.token}`,
  };

  // 1. Geographic filter + geoOptions
  const geoRegs = await reqJson('/api/admin/registrations?state=Madhya+Pradesh&district=Chhindwara&block=Chourai', {
    headers: superHeaders,
  });
  assert.equal(geoRegs.status, 200);
  assert.ok(geoRegs.data.items.length >= 1);
  assert.ok(Array.isArray(geoRegs.data.geoOptions.states));
  assert.ok(geoRegs.data.geoOptions.districts.includes('Chhindwara'));

  // 2. Reports byDistrict & byBlock breakdown
  const reports = await reqJson('/api/admin/reports', { headers: superHeaders });
  assert.equal(reports.status, 200);
  assert.ok(Array.isArray(reports.data.byDistrict));
  assert.ok(Array.isArray(reports.data.byBlock));
  assert.ok(reports.data.totals.blogComments >= 1);

  // 3. Excel (.xlsx) workbook export returns valid ZIP/OOXML bytes
  const xlsxRes = await fetch(`${baseUrl}/api/admin/export?type=registrations&format=xlsx`, {
    headers: { Authorization: `Bearer ${adminLogin.data.token}` },
  });
  assert.equal(xlsxRes.status, 200);
  assert.match(xlsxRes.headers.get('content-type') || '', /spreadsheetml\.sheet/i);
  const xlsxBuf = Buffer.from(await xlsxRes.arrayBuffer());
  assert.equal(xlsxBuf.slice(0, 2).toString('utf8'), 'PK');

  // 4. Full JSON Backup endpoint (Super Admin)
  const backupRes = await reqJson('/api/admin/backup', { headers: superHeaders });
  assert.equal(backupRes.status, 200);
  assert.ok(backupRes.data.counts.blogs >= 18);
  assert.ok(Array.isArray(backupRes.data.data.registrations));

  // 5. Update SEO & Founder Desk settings and confirm public sync on /api/site-settings
  const seoPatch = await reqJson('/api/admin/settings', {
    method: 'PATCH',
    headers: superHeaders,
    body: JSON.stringify({
      seoTitle: 'Future Forge Foundation | Verified Portal',
      founderDeskQuoteEn: 'Empowering villages through direct mentorship.',
      googleVerificationCode: 'google-site-verify-token',
    }),
  });
  assert.equal(seoPatch.status, 200);
  const pubSettings = await reqJson('/api/site-settings');
  assert.equal(pubSettings.data.settings.seoTitle, 'Future Forge Foundation | Verified Portal');
  assert.equal(pubSettings.data.settings.googleVerificationCode, 'google-site-verify-token');

  // 6. RBAC Enforcement: create Viewer & Editor users and verify strict 403 guards
  const createViewer = await reqJson('/api/admin/users', {
    method: 'POST',
    headers: superHeaders,
    body: JSON.stringify({
      name: 'Audit Viewer',
      email: 'viewer@futureforge.in',
      password: 'Password123',
      role: 'Viewer',
    }),
  });
  assert.equal(createViewer.status, 201);

  const createEditor = await reqJson('/api/admin/users', {
    method: 'POST',
    headers: superHeaders,
    body: JSON.stringify({
      name: 'Content Editor',
      email: 'editor@futureforge.in',
      password: 'Password123',
      role: 'Editor',
    }),
  });
  assert.equal(createEditor.status, 201);

  const viewerLogin = await reqJson('/api/admin/login', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ email: 'viewer@futureforge.in', password: 'Password123' }),
  });
  const viewerHeaders = {
    'Content-Type': 'application/json',
    Authorization: `Bearer ${viewerLogin.data.token}`,
  };

  // Viewer can read reports/exports, but gets 403 on mutations and /backup
  const viewerRead = await reqJson('/api/admin/reports', { headers: viewerHeaders });
  assert.equal(viewerRead.status, 200);
  const viewerWriteBlog = await reqJson('/api/admin/blog', {
    method: 'POST',
    headers: viewerHeaders,
    body: JSON.stringify({ titleEn: 'Blocked Post' }),
  });
  assert.equal(viewerWriteBlog.status, 403);
  const viewerBackup = await reqJson('/api/admin/backup', { headers: viewerHeaders });
  assert.equal(viewerBackup.status, 403);

  const editorLogin = await reqJson('/api/admin/login', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ email: 'editor@futureforge.in', password: 'Password123' }),
  });
  const editorHeaders = {
    'Content-Type': 'application/json',
    Authorization: `Bearer ${editorLogin.data.token}`,
  };

  // Editor can publish blog posts, but gets 403 on Super Admin /settings or Coordinator /registrations
  const editorBlog = await reqJson('/api/admin/blog', {
    method: 'POST',
    headers: editorHeaders,
    body: JSON.stringify({
      titleEn: 'Editor Published Story',
      category: 'Success Stories',
      excerptEn: 'Written by editorial role.',
    }),
  });
  assert.equal(editorBlog.status, 201);
  const editorSettings = await reqJson('/api/admin/settings', {
    method: 'PATCH',
    headers: editorHeaders,
    body: JSON.stringify({ seoTitle: 'Hijacked' }),
  });
  assert.equal(editorSettings.status, 403);
});

test('Village-level filtering/analytics and configurable social links persist end-to-end', async () => {
  const adminLogin = await reqJson('/api/admin/login', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      email: 'admin@futureforge.in',
      password: process.env.ADMIN_PASSWORD || 'Admin@1234',
    }),
  });
  assert.equal(adminLogin.status, 200);
  const superHeaders = {
    'Content-Type': 'application/json',
    Authorization: `Bearer ${adminLogin.data.token}`,
  };

  // 1. Submit Village Representative (FORM_10) with explicit villageName
  const villageReg = await reqJson('/api/registrations', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      formCode: 'FORM_10',
      category: 'Village Representative Registration',
      fullName: 'Ramesh Sarpanch',
      gender: 'Male',
      mobile: '9826778899',
      email: 'ramesh@village.in',
      state: 'Madhya Pradesh',
      district: 'Chhindwara',
      cityBlock: 'Chand',
      details: {
        villageName: 'Kishanpur',
        gramPanchayat: 'Kishanpur',
      },
      agreedToTerms: true,
    }),
  });
  assert.equal(villageReg.status, 201);

  // 2. Verify ?village= filter and geoOptions.villages in /api/admin/registrations
  const regList = await reqJson('/api/admin/registrations?village=Kishanpur', {
    headers: superHeaders,
  });
  assert.equal(regList.status, 200);
  assert.ok(Array.isArray(regList.data.geoOptions.villages));
  assert.ok(regList.data.geoOptions.villages.includes('Kishanpur'));
  const foundVillageItem = regList.data.items.find((i) => i.mobile === '9826778899');
  assert.ok(foundVillageItem);
  assert.equal(foundVillageItem.village, 'Kishanpur');

  // 3. Verify byVillage and totals.surveys in /api/admin/reports
  const reportsRes = await reqJson('/api/admin/reports', { headers: superHeaders });
  assert.equal(reportsRes.status, 200);
  assert.ok(Array.isArray(reportsRes.data.byVillage));
  assert.ok(reportsRes.data.byVillage.some((v) => v.name === 'Kishanpur' && v.count >= 1));
  assert.equal(typeof reportsRes.data.totals.surveys, 'number');

  // 4. Verify configurable official social links persist from Admin Settings -> /api/site-settings
  const socialPayload = {
    facebookUrl: 'https://facebook.com/futureforgefoundation',
    youtubeUrl: 'https://youtube.com/@futureforgefoundation',
    instagramUrl: 'https://instagram.com/futureforgefoundation',
    linkedinUrl: 'https://linkedin.com/company/futureforgefoundation',
    twitterUrl: 'https://x.com/futureforgefdn',
  };
  const socialPatch = await reqJson('/api/admin/settings', {
    method: 'PATCH',
    headers: superHeaders,
    body: JSON.stringify(socialPayload),
  });
  assert.equal(socialPatch.status, 200);

  const publicSiteSettings = await reqJson('/api/site-settings');
  assert.equal(publicSiteSettings.status, 200);
  assert.equal(publicSiteSettings.data.settings.facebookUrl, socialPayload.facebookUrl);
  assert.equal(publicSiteSettings.data.settings.youtubeUrl, socialPayload.youtubeUrl);
  assert.equal(publicSiteSettings.data.settings.instagramUrl, socialPayload.instagramUrl);
  assert.equal(publicSiteSettings.data.settings.linkedinUrl, socialPayload.linkedinUrl);
  assert.equal(publicSiteSettings.data.settings.twitterUrl, socialPayload.twitterUrl);
});
