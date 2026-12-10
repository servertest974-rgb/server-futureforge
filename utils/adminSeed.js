const AdminUser = require('../models/AdminUser');
const JobListing = require('../models/JobListing');
const BlogPost = require('../models/BlogPost');
const Initiative = require('../models/Initiative');
const EventItem = require('../models/EventItem');
const MediaItem = require('../models/MediaItem');
const SiteSetting = require('../models/SiteSetting');
const { hashPassword } = require('./adminAuth');

const INITIAL_JOBS = [
  {
    titleEn: 'Computer Operator',
    titleHi: 'कंप्यूटर ऑपरेटर',
    companyEn: 'Growth Solutions Pvt. Ltd.',
    companyHi: 'ग्रोथ सॉल्यूशंस प्रा. लि.',
    category: 'IT / Software',
    location: 'Lucknow, UP',
    locationHi: 'लखनऊ, उ.प्र.',
    jobType: 'Full Time',
    qualification: '12th Pass / Graduate',
    experience: '0 - 2 Years',
    salaryEn: '₹18,000 - ₹25,000 / month',
    badge: 'New',
    descriptionEn: 'Manage office data entry, MS Office reports, and digital records.',
    descriptionHi: 'दैनिक कार्यालय डेटा एंट्री, एमएस ऑफिस रिपोर्ट और डिजिटल रिकॉर्ड प्रबंधन।',
    status: 'Open',
    applicantsCount: 24,
  },
  {
    titleEn: 'Field Executive',
    titleHi: 'फील्ड एग्जीक्यूटिव',
    companyEn: 'ARC Rural Services',
    companyHi: 'एआरसी रूरल सर्विसेज',
    category: 'Sales & Marketing',
    location: 'Chhindwara, MP',
    locationHi: 'छिंदवाड़ा, म.प्र.',
    jobType: 'Full Time',
    qualification: '12th Pass',
    experience: '0 - 1 Year',
    salaryEn: '₹15,000 - ₹20,000 / month',
    badge: 'Urgent',
    descriptionEn: 'Community outreach, beneficiary onboarding, and village camp coordination.',
    descriptionHi: 'सामुदायिक संपर्क, लाभार्थी पंजीकरण और ग्राम शिविर समन्वय।',
    status: 'Open',
    applicantsCount: 19,
  },
  {
    titleEn: 'ITI Electrician Trainee',
    titleHi: 'आईटीआई इलेक्ट्रीशियन प्रशिक्षु',
    companyEn: 'Vindhya Power & Infra',
    companyHi: 'विंध्य पावर एंड इंफ्रा',
    category: 'Engineering',
    location: 'Jabalpur, MP',
    locationHi: 'जबलपुर, म.प्र.',
    jobType: 'Full Time',
    qualification: 'ITI Certified',
    experience: 'Fresher',
    salaryEn: '₹16,000 - ₹22,000 / month',
    badge: 'Featured',
    descriptionEn: 'Electrical maintenance, solar panel installation, and rural wiring projects.',
    descriptionHi: 'इलेक्ट्रिकल रखरखाव, सोलर पैनल इंस्टॉलेशन और ग्रामीण वायरिंग परियोजनाएँ।',
    status: 'Open',
    applicantsCount: 31,
  },
  {
    titleEn: 'Center Coordinator (Women SHG)',
    titleHi: 'केंद्र समन्वयक (महिला स्वयं सहायता समूह)',
    companyEn: 'Future Forge Skill Mission',
    companyHi: 'फ्यूचर फोर्ज कौशल मिशन',
    category: 'Development / NGO',
    location: 'Chourai, MP',
    locationHi: 'चौरई, म.प्र.',
    jobType: 'Full Time',
    qualification: 'Graduate',
    experience: '1 - 3 Years',
    salaryEn: '₹20,000 - ₹26,000 / month',
    badge: 'New',
    descriptionEn: 'Coordinate women tailoring, micro-enterprise training, and SHG bookkeeping.',
    descriptionHi: 'महिला सिलाई, सूक्ष्म उद्यम प्रशिक्षण और एसएचजी लेखा समन्वय।',
    status: 'Open',
    applicantsCount: 14,
  },
];

const INITIAL_BLOGS = [
  {
    titleEn: 'New Skill Opportunities for Rural Youth',
    titleHi: 'गाँव के युवाओं के लिए कौशल विकास के नए अवसर',
    slug: 'rural-youth-skill-opportunities',
    category: 'Skills',
    author: 'Shri Hariom Verma',
    excerptEn: 'How district-level vocational workshops are bridging youth unemployment.',
    excerptHi: 'जिला स्तरीय व्यावसायिक कार्यशालाएँ ग्रामीण युवाओं को आत्मनिर्भर बना रही हैं।',
    contentEn: 'Practical technical training combined with job placement counseling empowers young citizens across semi-urban and rural blocks.',
    contentHi: 'व्यावहारिक तकनीकी प्रशिक्षण और रोजगार मार्गदर्शन ग्रामीण व अर्ध-शहरी क्षेत्रों के युवाओं को सशक्त बनाता है।',
    coverImage: '/assets/blog-1.jpg',
    status: 'Published',
    views: 2410,
  },
  {
    titleEn: 'Employment Portal Creating Local Opportunities',
    titleHi: 'रोज़गार पोर्टल: स्थानीय युवाओं को मिल रहा लाभ',
    slug: 'employment-portal-local-opportunities',
    category: 'Employment',
    author: 'Editorial Desk',
    excerptEn: 'Connecting vetted regional employers with skilled local talent directly.',
    excerptHi: 'क्षेत्रीय नियोक्ताओं और प्रशिक्षित स्थानीय युवाओं के बीच सीधा सेतु।',
    contentEn: 'Our employment portal streamlines job discovery, resume mentoring, and interview preparation for first-time job seekers.',
    contentHi: 'रोजगार पोर्टल पहली बार नौकरी खोजने वाले युवाओं को सीधा अवसर और साक्षात्कार मार्गदर्शन प्रदान करता है।',
    coverImage: '/assets/blog-2.jpg',
    status: 'Published',
    views: 3120,
  },
  {
    titleEn: 'Women Empowerment Through Self-Help Micro-Enterprises',
    titleHi: 'स्व-सहायता सूक्ष्म उद्यमों से महिला सशक्तिकरण',
    slug: 'women-shg-micro-enterprises',
    category: 'Women Empowerment',
    author: 'Future Forge Team',
    excerptEn: 'Rural women groups launching sustainable stitching, dairy, and digital centers.',
    excerptHi: 'ग्रामीण महिला समूह सिलाई, डेयरी और डिजिटल केंद्रों के माध्यम से आत्मनिर्भर बन रही हैं।',
    contentEn: 'Structured financial literacy, SHG credit linkage, and cooperative marketing help women achieve lasting economic independence.',
    contentHi: 'वित्तीय साक्षरता और बाजार जुड़ाव महिलाओं को स्थायी आर्थिक आत्मनिर्भरता की ओर ले जाता है।',
    coverImage: '/assets/blog-3.jpg',
    status: 'Published',
    views: 1890,
  },
];

const INITIAL_INITIATIVES = [
  {
    titleEn: 'Youth Education & Dropout Re-entry Guidance',
    titleHi: 'युवा शिक्षा एवं ड्रॉपआउट पुनः अध्ययन मार्गदर्शन',
    category: 'Education',
    beneficiariesCount: 3842,
    districtsCovered: 14,
    leadName: 'Shri Hariom Verma',
    status: 'Active',
    descriptionEn: 'Guiding under-educated youth, reconnecting school dropouts, and skill building alongside ongoing studies.',
    descriptionHi: 'कम पढ़े-लिखे युवाओं को आगे बढ़ने का मार्गदर्शन, पढ़ाई छोड़ चुके छात्रों की शिक्षा पुनः प्रारंभ कराना और पढ़ रहे छात्रों का कौशल विकास।',
    image: '/assets/init-education.jpg',
  },
  {
    titleEn: 'Rozgar Setu & Placement Drives',
    titleHi: 'रोज़गार सेतु एवं प्लेसमेंट अभियान',
    category: 'Employment',
    beneficiariesCount: 2916,
    districtsCovered: 11,
    leadName: 'Placement Cell',
    status: 'Active',
    descriptionEn: 'Regional job fairs connecting trained youth with trusted MSMEs and employers.',
    descriptionHi: 'क्षेत्रीय रोजगार मेलों के माध्यम से प्रशिक्षित युवाओं को विश्वसनीय नियोक्ताओं से जोड़ना।',
    image: '/assets/init-employment.jpg',
  },
  {
    titleEn: 'Saksham Mahila Livelihood Mission',
    titleHi: 'सक्षम महिला आजीविका मिशन',
    category: 'Women Empowerment',
    beneficiariesCount: 1765,
    districtsCovered: 9,
    leadName: 'Women Welfare Wing',
    status: 'Active',
    descriptionEn: 'Vocational skills, SHG mentorship, and micro-enterprise capital access for rural women.',
    descriptionHi: 'ग्रामीण महिलाओं के लिए व्यावसायिक कौशल, समूह मार्गदर्शन और सूक्ष्म उद्यम सहायता।',
    image: '/assets/init-women.jpg',
  },
  {
    titleEn: 'Gram Samriddhi & Village Representative Network',
    titleHi: 'ग्राम समृद्धि एवं ग्राम प्रतिनिधि नेटवर्क',
    category: 'Rural Development',
    beneficiariesCount: 1245,
    districtsCovered: 18,
    leadName: 'Village Coordinator Desk',
    status: 'Active',
    descriptionEn: 'Empowering village representatives to bring government schemes and training to doorstep.',
    descriptionHi: 'ग्राम प्रतिनिधियों के माध्यम से सरकारी योजनाओं व प्रशिक्षण को हर गाँव तक पहुँचाना।',
    image: '/assets/init-rural.jpg',
  },
];

const INITIAL_EVENTS = [
  {
    titleEn: 'District Rozgar Mela & Career Guidance Camp',
    titleHi: 'जिला स्तरीय रोज़गार मेला एवं करियर मार्गदर्शन शिविर',
    eventDate: new Date(Date.now() + 7 * 24 * 60 * 60 * 1000),
    locationEn: 'Chourai Community Hall, Chhindwara, MP',
    locationHi: 'चौरई सामुदायिक भवन, छिंदवाड़ा, म.प्र.',
    category: 'Employment Fair',
    attendeesExpected: 450,
    status: 'Upcoming',
    descriptionEn: 'On-spot interviews with 20+ regional employers and dropout education counseling.',
    descriptionHi: '20 से अधिक क्षेत्रीय नियोक्ताओं द्वारा साक्षात्कार और शिक्षा निरंतरता परामर्श।',
  },
  {
    titleEn: 'Digital & Vocational Skill Workshop for Students',
    titleHi: 'छात्रों के लिए डिजिटल एवं व्यावसायिक कौशल कार्यशाला',
    eventDate: new Date(Date.now() + 14 * 24 * 60 * 60 * 1000),
    locationEn: 'Future Forge Training Center, Ward 12',
    locationHi: 'फ्यूचर फोर्ज प्रशिक्षण केंद्र, वार्ड 12',
    category: 'Skill Workshop',
    attendeesExpected: 180,
    status: 'Upcoming',
    descriptionEn: 'Hands-on MS Office, Tally, and spoken communication orientation.',
    descriptionHi: 'एमएस ऑफिस, टैली और संवाद कौशल का व्यावहारिक प्रशिक्षण।',
  },
  {
    titleEn: 'Rural Women Self-Help Entrepreneurship Summit',
    titleHi: 'ग्रामीण महिला स्व-सहायता उद्यमिता सम्मेलन',
    eventDate: new Date(Date.now() - 5 * 24 * 60 * 60 * 1000),
    locationEn: 'Chhindwara Vikas Bhavan, MP',
    locationHi: 'छिंदवाड़ा विकास भवन, म.प्र.',
    category: 'Women Empowerment',
    attendeesExpected: 320,
    status: 'Completed',
    descriptionEn: 'Connected 45 SHGs with Mudra & NRLM enterprise advisors.',
    descriptionHi: '45 महिला स्वयं सहायता समूहों को मुद्रा और आजीविका सलाहकारों से जोड़ा गया।',
  },
];

const INITIAL_MEDIA = [
  {
    titleEn: 'Community Career Counseling Session',
    titleHi: 'सामुदायिक करियर मार्गदर्शन सत्र',
    type: 'Photo',
    category: 'Education',
    url: '/assets/hero-youth.png',
    captionEn: 'Shri Hariom Verma interacting with rural youth and students.',
    captionHi: 'ग्रामीण युवाओं और विद्यार्थियों के साथ संवाद कार्यक्रम।',
    featured: true,
  },
  {
    titleEn: 'Women Skill Development Center',
    titleHi: 'महिला कौशल विकास केंद्र',
    type: 'Photo',
    category: 'Women Empowerment',
    url: '/assets/promo-women.jpg',
    captionEn: 'Vocational training batch empowering rural women.',
    captionHi: 'ग्रामीण महिलाओं के लिए व्यावसायिक प्रशिक्षण बैच।',
    featured: true,
  },
  {
    titleEn: 'Rural Health & Awareness Drive',
    titleHi: 'ग्रामीण स्वास्थ्य एवं जागरूकता शिविर',
    type: 'Press',
    category: 'Health',
    url: '/assets/init-health.jpg',
    captionEn: 'Free health checkup and welfare camp coverage.',
    captionHi: 'निःशुल्क स्वास्थ्य जाँच और जनकल्याण शिविर।',
    featured: false,
  },
  {
    titleEn: 'Vocational Skill Lab Inauguration',
    titleHi: 'व्यावसायिक कौशल प्रयोगशाला शुभारंभ',
    type: 'Banner',
    category: 'Skills',
    url: '/assets/init-skills.jpg',
    captionEn: 'Practical technical skill lab open for district youth.',
    captionHi: 'जिले के युवाओं के लिए व्यावहारिक तकनीकी कौशल लैब।',
    featured: false,
  },
];

let seedPromise = null;
let seededConnId = null;

/**
 * Idempotently ensure initial Super Admin account, global settings, and sample dashboard entities exist.
 */
const ensureAdminSeedData = async (mongooseConnection) => {
  const connId = mongooseConnection?.id ?? 'default';
  if (seededConnId === connId) return;
  if (seedPromise) return seedPromise;

  seedPromise = (async () => {
    const adminEmail = (process.env.ADMIN_EMAIL || 'admin@futureforge.in').trim().toLowerCase();
    const adminPassword = process.env.ADMIN_PASSWORD || 'Admin@1234';

    const existingAdminCount = await AdminUser.countDocuments();
    if (existingAdminCount === 0) {
      await AdminUser.create({
        name: 'Shri Hariom Verma',
        email: adminEmail,
        passwordHash: hashPassword(adminPassword),
        role: 'Super Admin',
        status: 'Active',
        avatar: '/assets/founder-hariom3.png',
      });
    }

    const existingSettings = await SiteSetting.findOne({ key: 'global' }).lean();
    if (!existingSettings) {
      await SiteSetting.create({ key: 'global' });
    }

    if ((await JobListing.countDocuments()) === 0) {
      await JobListing.insertMany(INITIAL_JOBS);
    }
    if ((await BlogPost.countDocuments()) === 0) {
      await BlogPost.insertMany(INITIAL_BLOGS);
    }
    if ((await Initiative.countDocuments()) === 0) {
      await Initiative.insertMany(INITIAL_INITIATIVES);
    }
    if ((await EventItem.countDocuments()) === 0) {
      await EventItem.insertMany(INITIAL_EVENTS);
    }
    if ((await MediaItem.countDocuments()) === 0) {
      await MediaItem.insertMany(INITIAL_MEDIA);
    }

    seededConnId = connId;
  })();

  try {
    await seedPromise;
  } finally {
    seedPromise = null;
  }
};

module.exports = {
  ensureAdminSeedData,
};
