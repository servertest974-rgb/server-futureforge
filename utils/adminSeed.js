const AdminUser = require('../models/AdminUser');
const JobListing = require('../models/JobListing');
const BlogPost = require('../models/BlogPost');
const Initiative = require('../models/Initiative');
const EventItem = require('../models/EventItem');
const MediaItem = require('../models/MediaItem');
const SiteSetting = require('../models/SiteSetting');
const UpdateBroadcast = require('../models/UpdateBroadcast');
const { hashPassword } = require('./adminAuth');
const { INITIAL_BLOGS_FULL } = require('./blogSeedData');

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

const INITIAL_INITIATIVES = [
  {
    titleEn: 'Future Education Mission',
    titleHi: 'भविष्य शिक्षा मिशन',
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
    titleEn: 'Future Employment Mission',
    titleHi: 'भविष्य रोज़गार मिशन',
    category: 'Employment',
    beneficiariesCount: 2916,
    districtsCovered: 11,
    leadName: 'Placement Cell',
    status: 'Active',
    descriptionEn: 'Regional job fairs, resume coaching, and employment portal connecting youth with trusted employers.',
    descriptionHi: 'क्षेत्रीय रोजगार मेलों व रोजगार पोर्टल के माध्यम से प्रशिक्षित युवाओं को विश्वसनीय नियोक्ताओं से जोड़ना।',
    image: '/assets/init-employment.jpg',
  },
  {
    titleEn: 'Future Skill Academy',
    titleHi: 'भविष्य कौशल अकादमी',
    category: 'Skills',
    beneficiariesCount: 3420,
    districtsCovered: 12,
    leadName: 'Skill Training Wing',
    status: 'Active',
    descriptionEn: 'Hands-on computer, AI awareness, technical trade, communication, and vocational workshops.',
    descriptionHi: 'कंप्यूटर, डिजिटल तकनीक, संचार कौशल, टैली एवं व्यावहारिक व्यावसायिक प्रशिक्षण।',
    image: '/assets/init-skills.jpg',
  },
  {
    titleEn: 'Future Women Empowerment',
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
    titleEn: 'Future Rural Development',
    titleHi: 'ग्राम समृद्धि एवं ग्राम प्रतिनिधि नेटवर्क',
    category: 'Rural Development',
    beneficiariesCount: 1245,
    districtsCovered: 18,
    leadName: 'Village Coordinator Desk',
    status: 'Active',
    descriptionEn: 'Empowering village representatives to bring education, schemes, and training to every doorstep.',
    descriptionHi: 'ग्राम प्रतिनिधियों के माध्यम से सरकारी योजनाओं, शिक्षा व प्रशिक्षण को हर गाँव तक पहुँचाना।',
    image: '/assets/init-rural.jpg',
  },
  {
    titleEn: 'Future Health Mission',
    titleHi: 'भविष्य स्वास्थ्य एवं जनकल्याण मिशन',
    category: 'Health',
    beneficiariesCount: 1680,
    districtsCovered: 10,
    leadName: 'Health Outreach Cell',
    status: 'Active',
    descriptionEn: 'Preventive healthcare camps, maternal nutrition awareness, hygiene drives, and primary medical guidance.',
    descriptionHi: 'निःशुल्क स्वास्थ्य जाँच शिविर, पोषण एवं स्वच्छता जागरूकता और प्राथमिक चिकित्सा मार्गदर्शन।',
    image: '/assets/init-health.jpg',
  },
  {
    titleEn: 'Future Legal Awareness Mission',
    titleHi: 'नागरिक अधिकार एवं कानूनी जागरूकता अभियान',
    category: 'Legal Awareness',
    beneficiariesCount: 980,
    districtsCovered: 8,
    leadName: 'Legal Aid Cell',
    status: 'Active',
    descriptionEn: 'Legal literacy workshops on consumer rights, cyber safety, helpline 1930, and free legal aid.',
    descriptionHi: 'उपभोक्ता संरक्षण, साइबर सुरक्षा, हेल्पलाइन 1930 और निःशुल्क विधिक सहायता जागरूकता शिविर।',
    image: '/assets/init-legal.jpg',
  },
  {
    titleEn: 'Government Scheme Sahayata Mission',
    titleHi: 'सरकारी योजना सहायता अभियान',
    category: 'Government Schemes',
    beneficiariesCount: 2450,
    districtsCovered: 15,
    leadName: 'Yojana Help Desk',
    status: 'Active',
    descriptionEn: 'Helping citizens understand eligibility and documentation for Central & State welfare schemes.',
    descriptionHi: 'केंद्र व राज्य सरकार की कल्याणकारी योजनाओं की पात्रता व आवेदन प्रक्रिया में प्रत्यक्ष सहयोग।',
    image: '/assets/init-schemes.jpg',
  },
  {
    titleEn: 'Future Entrepreneurship Mission',
    titleHi: 'उद्यमिता एवं स्वरोजगार विकास पहल',
    category: 'Entrepreneurship',
    beneficiariesCount: 1120,
    districtsCovered: 9,
    leadName: 'MSME Enterprise Desk',
    status: 'Active',
    descriptionEn: 'Guided mentorship for small businesses, Mudra/Udyam linkage, and local micro-enterprises.',
    descriptionHi: 'छोटे व्यवसाय, मुद्रा व उद्यम पंजीकरण और स्थानीय स्वरोजगार के लिए व्यावहारिक मार्गदर्शन।',
    image: '/assets/init-enterprise.jpg',
  },
  {
    titleEn: 'Future Youth Leadership Forum',
    titleHi: 'युवा नेतृत्व एवं स्वयंसेवा अभियान',
    category: 'Youth Leadership',
    beneficiariesCount: 1540,
    districtsCovered: 14,
    leadName: 'Volunteer Cell',
    status: 'Active',
    descriptionEn: 'Developing youth community leaders, social volunteers, and Viksit Bharat 2047 changemakers.',
    descriptionHi: 'युवा नेतृत्व क्षमता निर्माण, ग्राम-परिवार सर्वेक्षण एवं सामुदायिक विकास पहल।',
    image: '/assets/init-youth.jpg',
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
    captionEn: 'Free health checkup and welfare camp coverage in Chourai & Chhindwara.',
    captionHi: 'चौरई एवं छिंदवाड़ा में निःशुल्क स्वास्थ्य जाँच और जनकल्याण शिविर की प्रेस रिपोर्ट।',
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
  {
    titleEn: 'Future Forge Mission Vision Film — Empowering Villages',
    titleHi: 'फ्यूचर फोर्ज मिशन वीडियो — गाँव-गाँव सशक्तिकरण',
    type: 'Video',
    category: 'Mission',
    url: '/assets/campaign-skill.jpg',
    captionEn: 'Documenting dropout re-entry, computer skill workshops, and regional employment stories.',
    captionHi: 'छूटी पढ़ाई पुनः शुरू करने, कंप्यूटर कौशल और स्थानीय रोजगार कहानियों की झलक।',
    featured: true,
  },
  {
    titleEn: 'Chhindwara Rozgar Setu Press Briefing',
    titleHi: 'छिंदवाड़ा रोज़गार सेतु अभियान समाचार कवरेज',
    type: 'Press',
    category: 'Employment',
    url: '/assets/hero-employment.png',
    captionEn: 'Local employers pledge 250+ entry-level apprenticeships through Future Forge Portal.',
    captionHi: 'फ्यूचर फोर्ज पोर्टल के माध्यम से स्थानीय उद्यमियों द्वारा 250+ युवाओं को अवसर।',
    featured: false,
  },
  {
    titleEn: 'Legal Rights & Cyber Safety Awareness Camp Video',
    titleHi: 'कानूनी अधिकार एवं साइबर सुरक्षा जागरूकता कार्यशाला',
    type: 'Video',
    category: 'Legal Awareness',
    url: '/assets/init-legal.jpg',
    captionEn: 'Highlights from citizen rights session covering Helpline 1930 and DLSA free legal aid.',
    captionHi: 'हेल्पलाइन 1930 और निःशुल्क विधिक सहायता सत्र के मुख्य अंश।',
    featured: false,
  },
  {
    titleEn: 'Gram Samriddhi Field Volunteer Survey Team',
    titleHi: 'ग्राम समृद्धि परिवार सर्वेक्षण दल',
    type: 'Photo',
    category: 'Rural Development',
    url: '/assets/about-hero.jpg',
    captionEn: 'Trained field volunteers conducting family needs assessments across ward clusters.',
    captionHi: 'ग्राम एवं वार्ड स्तर पर परिवार कल्याण सर्वेक्षण करती स्वयंसेवक टीम।',
    featured: false,
  },
];

const INITIAL_UPDATES = [
  {
    subjectEn: 'New Employment Portal Job Drive & Resume Screening Open',
    subjectHi: 'रोज़गार पोर्टल पर नया भर्ती अभियान एवं रिज्यूमे स्क्रीनिंग प्रारंभ',
    messageEn: 'Job seekers across Chhindwara, Chourai, Jabalpur, and Lucknow can now upload resumes under Form 03 and apply directly.',
    messageHi: 'छिंदवाड़ा, चौरई, जबलपुर व क्षेत्र के अभ्यर्थी अब फॉर्म 03 के माध्यम से अपना रिज्यूमे अपलोड कर सीधे आवेदन कर सकते हैं।',
    audience: 'All Subscribers',
    recipientCount: 1,
    sentBy: 'Shri Hariom Verma',
    status: 'Sent',
  },
  {
    subjectEn: '16 New Guidance & Skill Development Articles Published in Hindi',
    subjectHi: 'हिंदी भाषा में 16 नए करियर, कौशल एवं सरकारी योजना लेख प्रकाशित',
    messageEn: 'Explore our updated 13-category Knowledge Blog covering scholarships, AI tools, Mudra self-employment, and legal awareness.',
    messageHi: 'शिक्षा, छात्रवृत्ति, एआई कौशल, मुद्रा स्वरोजगार व कानूनी अधिकारों पर आधारित हमारे 13-श्रेणी ब्लॉग को पढ़ें।',
    audience: 'Registered Members',
    recipientCount: 1,
    sentBy: 'Editorial Team',
    status: 'Sent',
  },
];

let seedPromise = null;
let seededConnId = null;

/**
 * Idempotently ensure initial Super Admin account, global settings, 13-category 16+ blogs, initiatives, media, and updates exist.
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
    } else {
      const missingUpdates = {};
      const fillIfMissing = (field, defaultVal) => {
        if (!existingSettings[field]) {
          missingUpdates[field] = defaultVal;
        }
      };
      fillIfMissing(
        'founderDeskQuoteEn',
        'Our mission is to empower every youth, every woman, and every village with education, skills, and opportunities toward a self-reliant India.'
      );
      fillIfMissing(
        'founderDeskQuoteHi',
        'हमारा उद्देश्य प्रत्येक युवा, महिला और गाँव को शिक्षा, कौशल और विकास के अवसरों से जोड़कर आत्मनिर्भर समाज का निर्माण करना है।'
      );
      fillIfMissing(
        'seoTitle',
        'Future Forge Foundation | Education, Skills, Employment & Rural Development'
      );
      fillIfMissing(
        'seoDescription',
        'Future Forge Foundation, an initiative by Shri Hariom Verma, empowers youth and women through education, skill development, employment opportunities, entrepreneurship and rural development.'
      );
      fillIfMissing(
        'seoKeywords',
        'Future Forge Foundation, Hariom Verma, Youth Empowerment, Rural Development, Skill Development, Employment Opportunities, Career Guidance, Women Empowerment, Digital Education, Viksit Bharat 2047'
      );
      fillIfMissing('siteUrl', 'https://www.futureforge.in');
      fillIfMissing('ogImage', '/assets/hero-youth.png');
      fillIfMissing('youtubeUrl', 'https://www.youtube.com');
      fillIfMissing('facebookUrl', 'https://www.facebook.com');
      fillIfMissing('instagramUrl', 'https://www.instagram.com');
      fillIfMissing('linkedinUrl', 'https://www.linkedin.com');
      fillIfMissing('twitterUrl', 'https://x.com');
      if (Object.keys(missingUpdates).length > 0) {
        await SiteSetting.updateOne({ _id: existingSettings._id }, { $set: missingUpdates });
      }
    }

    if ((await JobListing.countDocuments()) === 0) {
      await JobListing.insertMany(INITIAL_JOBS);
    }

    const blogCount = await BlogPost.countDocuments();
    if (blogCount < 16) {
      await BlogPost.bulkWrite(
        INITIAL_BLOGS_FULL.map((doc) => ({
          updateOne: {
            filter: { slug: doc.slug },
            update: { $setOnInsert: { ...doc, status: 'Published' } },
            upsert: true,
          },
        }))
      );
    }

    const initCount = await Initiative.countDocuments();
    if (initCount === 0) {
      await Initiative.insertMany(INITIAL_INITIATIVES);
    } else if (initCount <= 4) {
      await Initiative.bulkWrite(
        INITIAL_INITIATIVES.map((doc) => ({
          updateOne: {
            filter: { titleEn: doc.titleEn },
            update: { $setOnInsert: doc },
            upsert: true,
          },
        }))
      );
    }

    if ((await EventItem.countDocuments()) === 0) {
      await EventItem.insertMany(INITIAL_EVENTS);
    }

    const mediaCount = await MediaItem.countDocuments();
    if (mediaCount === 0) {
      await MediaItem.insertMany(INITIAL_MEDIA);
    } else if (mediaCount <= 4) {
      await MediaItem.bulkWrite(
        INITIAL_MEDIA.map((doc) => ({
          updateOne: {
            filter: { titleEn: doc.titleEn },
            update: { $setOnInsert: doc },
            upsert: true,
          },
        }))
      );
    }

    if ((await UpdateBroadcast.countDocuments()) === 0) {
      await UpdateBroadcast.insertMany(INITIAL_UPDATES);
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
