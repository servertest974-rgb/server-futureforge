const mongoose = require('mongoose');

const siteSettingSchema = new mongoose.Schema(
  {
    key: { type: String, required: true, unique: true, default: 'global' },
    organizationNameEn: { type: String, default: 'Future Forge Foundation' },
    organizationNameHi: { type: String, default: 'फ्यूचर फोर्ज फाउंडेशन' },
    contactEmail: { type: String, default: 'hariom@futureforge.in' },
    contactPhone: { type: String, default: '+91 62669 09267' },
    addressEn: {
      type: String,
      default:
        'Ward 12, Chand Road, In front of Shriram Engineering, Chourai, Dist. Chhindwara, Madhya Pradesh, 489115',
    },
    addressHi: {
      type: String,
      default: 'वार्ड 12, चाँद रोड, श्रीराम इंजीनियरिंग के सामने, चौरई, जिला छिंदवाड़ा, मध्य प्रदेश - 489115',
    },
    officeHours: { type: String, default: 'Mon - Sat, 10:00 AM - 6:00 PM' },
    registrationsOpen: { type: Boolean, default: true },
    maintenanceMode: { type: Boolean, default: false },
    heroAnnouncementEn: {
      type: String,
      default: 'An Initiative by Shri Hariom Varma Ji — Empowering Youth, Women & Villages',
    },
    heroAnnouncementHi: {
      type: String,
      default: 'श्री हरिओम वर्मा जी की पहल — युवा, महिला और ग्रामीण सशक्तिकरण',
    },
    founderDeskQuoteEn: {
      type: String,
      default:
        'Our mission is to empower every youth, every woman, and every village with education, skills, and opportunities toward a self-reliant India.',
    },
    founderDeskQuoteHi: {
      type: String,
      default:
        'हमारा उद्देश्य प्रत्येक युवा, महिला और गाँव को शिक्षा, कौशल और विकास के अवसरों से जोड़कर आत्मनिर्भर समाज का निर्माण करना है।',
    },
    seoTitle: {
      type: String,
      default: 'Future Forge Foundation | Education, Skills, Employment & Rural Development',
    },
    seoDescription: {
      type: String,
      default:
        'Future Forge Foundation, an initiative by Shri Hariom Verma, empowers youth and women through education, skill development, employment opportunities, entrepreneurship and rural development.',
    },
    seoKeywords: {
      type: String,
      default:
        'Future Forge Foundation, Hariom Verma, Youth Empowerment, Rural Development, Skill Development, Employment Opportunities, Career Guidance, Women Empowerment, Digital Education, Viksit Bharat 2047',
    },
    siteUrl: { type: String, default: 'https://www.futureforge.in' },
    ogImage: { type: String, default: '/assets/hero-youth.png' },
    googleVerificationCode: { type: String, default: '' },
    youtubeUrl: { type: String, default: 'https://www.youtube.com' },
    facebookUrl: { type: String, default: 'https://www.facebook.com' },
    instagramUrl: { type: String, default: 'https://www.instagram.com' },
    linkedinUrl: { type: String, default: 'https://www.linkedin.com' },
    twitterUrl: { type: String, default: 'https://x.com' },
    updatedBy: { type: String, default: 'Admin' },
  },
  { timestamps: true }
);

module.exports = mongoose.model('SiteSetting', siteSettingSchema);
