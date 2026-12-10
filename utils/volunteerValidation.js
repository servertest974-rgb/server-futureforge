const VOLUNTEER_INTERESTS = [
  'Education',
  'Employment',
  'Skill Development',
  'Women Empowerment',
  'Entrepreneurship',
  'Volunteering',
  'Rural Development',
  'Other',
];

const VALID_GENDERS = ['Female', 'Male', 'Other', 'Prefer not to say'];

const normalizeMobileNumber = (raw) => {
  const digits = String(raw || '').replace(/\D/g, '');
  if (digits.length === 12 && digits.startsWith('91')) return digits.slice(2);
  if (digits.length === 11 && digits.startsWith('0')) return digits.slice(1);
  return digits;
};

/**
 * Validate and normalize Volunteer Registration payload matching the public form fields.
 * Returns { valid: true, value } or { valid: false, message }.
 */
const validateVolunteerPayload = (body = {}, { requireTerms = true } = {}) => {
  const fullName = String(body.fullName || '').trim();
  const gender = String(body.gender || '').trim();
  const dateOfBirthRaw = body.dateOfBirth ? String(body.dateOfBirth).trim() : '';
  const parsedDate = dateOfBirthRaw ? new Date(dateOfBirthRaw) : null;
  const mobile = normalizeMobileNumber(body.mobile);
  const email = String(body.email || '').trim().toLowerCase();
  const state = String(body.state || '').trim().slice(0, 100);
  const district = String(body.district || '').trim().slice(0, 100);
  const cityBlock = String(body.cityBlock || '').trim().slice(0, 100);
  const qualification = String(body.qualification || '').trim().slice(0, 120);
  const availability = String(body.availability || 'Flexible').trim().slice(0, 80);

  const rawInterests = Array.isArray(body.areasOfInterest) ? body.areasOfInterest : [];
  const areasOfInterest = [...new Set(rawInterests.map((v) => String(v).trim()).filter(Boolean))];

  if (!fullName || fullName.length > 120) {
    return { valid: false, message: 'Please enter a valid full name (up to 120 characters).' };
  }
  if (!VALID_GENDERS.includes(gender)) {
    return { valid: false, message: 'Please select a valid gender.' };
  }
  if (!dateOfBirthRaw || !parsedDate || Number.isNaN(parsedDate.getTime()) || parsedDate > new Date()) {
    return { valid: false, message: 'Please provide a valid date of birth.' };
  }
  if (!/^\d{10}$/.test(mobile)) {
    return { valid: false, message: 'Please enter a valid 10-digit mobile number.' };
  }
  if (email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
    return { valid: false, message: 'Please provide a valid email address.' };
  }
  if (!state) {
    return { valid: false, message: 'Please select your state.' };
  }
  if (!district) {
    return { valid: false, message: 'Please enter your district.' };
  }
  if (!cityBlock) {
    return { valid: false, message: 'Please enter your city or block.' };
  }
  if (
    areasOfInterest.length === 0 ||
    areasOfInterest.some((item) => !VOLUNTEER_INTERESTS.includes(item))
  ) {
    return { valid: false, message: 'Please select at least one valid area of interest.' };
  }
  if (requireTerms && body.agreedToTerms !== true) {
    return { valid: false, message: 'Please agree to the Terms & Privacy Policy.' };
  }

  return {
    valid: true,
    value: {
      category: 'Volunteer Registration',
      fullName,
      gender,
      dateOfBirth: parsedDate,
      mobile,
      email,
      state,
      district,
      cityBlock,
      qualification,
      areasOfInterest,
      availability,
      agreedToTerms: body.agreedToTerms === true || !requireTerms,
    },
  };
};

module.exports = {
  VOLUNTEER_INTERESTS,
  VALID_GENDERS,
  normalizeMobileNumber,
  validateVolunteerPayload,
};
