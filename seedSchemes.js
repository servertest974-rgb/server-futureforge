require('dotenv').config();
const connectDB = require('./config/db');
const { disconnectDB } = connectDB;
const Scheme = require('./models/Scheme');

const SEED_SCHEMES = [
  {
    title: 'Pradhan Mantri Kaushal Vikas Yojana (PMKVY 4.0)',
    titleHi: 'प्रधानमंत्री कौशल विकास योजना (PMKVY 4.0)',
    state: 'All India',
    category: 'Skill Development',
    ministry: 'Ministry of Skill Development & Entrepreneurship',
    description:
      'Free short-term industry-relevant skill training and NSDC certification for youth.',
    descriptionHi:
      'बेरोजगार युवाओं और छात्रों के लिए निःशुल्क उद्योग-आधारित कौशल प्रशिक्षण और सरकारी प्रमाणपत्र।',
    benefits: 'Free training, assessment & NSDC certification',
    officialLink: 'https://www.skillindiadigital.gov.in/',
  },
  {
    title: 'National Scholarship Portal (NSP) – Post-Matric Scholarship',
    titleHi: 'राष्ट्रीय छात्रवृत्ति पोर्टल (NSP) – पोस्ट-मैट्रिक छात्रवृत्ति',
    state: 'All India',
    category: 'Education',
    ministry: 'Ministry of Education',
    description:
      'Financial scholarship support for students from Class 11 through college and technical courses.',
    descriptionHi:
      'कक्षा 11 से उच्च शिक्षा व तकनीकी पाठ्यक्रमों के विद्यार्थियों हेतु छात्रवृत्ति सहायता।',
    benefits: 'Tuition fee reimbursement & annual academic allowance',
    officialLink: 'https://scholarships.gov.in/',
  },
  {
    title: 'Pradhan Mantri Mudra Yojana (PMMY)',
    titleHi: 'प्रधानमंत्री मुद्रा योजना (PMMY)',
    state: 'All India',
    category: 'Employment',
    ministry: 'Ministry of Finance',
    description:
      'Collateral-free business and self-employment loans under Shishu, Kishore, and Tarun categories.',
    descriptionHi:
      'छोटे व्यापारियों, कारीगरों और नए उद्यमियों के लिए बिना गारंटी स्वरोजगार ऋण।',
    benefits: 'Micro-enterprise loans up to ₹10–20 Lakh via scheduled banks',
    officialLink: 'https://www.mudra.org.in/',
  },
  {
    title: 'Lakhpati Didi & Deendayal Antyodaya Yojana (NRLM)',
    titleHi: 'लखपति दीदी एवं दीनदयाल अंत्योदय योजना (NRLM)',
    state: 'All India',
    category: 'Women Welfare',
    ministry: 'Ministry of Rural Development',
    description:
      'Empowers rural women Self-Help Group (SHG) members with livelihood training and market linkage.',
    descriptionHi:
      'ग्रामीण महिला स्वयं सहायता समूहों की सदस्यों को आजीविका प्रशिक्षण और बाजार जुड़ाव।',
    benefits: 'Skill training, revolving fund & micro-enterprise support',
    officialLink: 'https://aajeevika.gov.in/',
  },
  {
    title: 'PM Vishwakarma & Gramodyog Vikas Yojana',
    titleHi: 'पीएम विश्वकर्मा एवं ग्रामोद्योग विकास योजना',
    state: 'All India',
    category: 'Rural Schemes',
    ministry: 'Ministry of MSME',
    description:
      'Toolkit grant, training stipend, and credit linkage for rural artisans and craftspeople.',
    descriptionHi:
      'ग्रामीण कारीगरों और शिल्पकारों के लिए प्रशिक्षण, टूलकिट सहायता और सस्ता ऋण।',
    benefits: '₹500/day training stipend & ₹15,000 toolkit voucher',
    officialLink: 'https://pmvishwakarma.gov.in/',
  },
  {
    title: 'Mukhyamantri Yuva Udyami Vikas Abhiyan (Uttar Pradesh)',
    titleHi: 'मुख्यमंत्री युवा उद्यमी विकास अभियान (उत्तर प्रदेश)',
    state: 'Uttar Pradesh',
    category: 'Employment',
    ministry: 'MSME Department, Government of Uttar Pradesh',
    description:
      'Interest-free project financing up to ₹5 Lakh for skill-trained youth in Uttar Pradesh.',
    descriptionHi:
      'उत्तर प्रदेश के प्रशिक्षित युवाओं को नया उद्यम शुरू करने हेतु ₹5 लाख तक ब्याज-मुक्त ऋण।',
    benefits: 'Interest-free loan up to ₹5 Lakh + 10% margin grant',
    officialLink: 'https://diupmsme.upsdc.gov.in/',
  },
  {
    title: 'Bihar Student Credit Card & Kushal Yuva Program',
    titleHi: 'बिहार स्टूडेंट क्रेडिट कार्ड एवं कुशल युवा कार्यक्रम',
    state: 'Bihar',
    category: 'Education',
    ministry: 'Government of Bihar',
    description:
      'Soft education loans up to ₹4 Lakh for higher studies plus free IT & communication training.',
    descriptionHi:
      'बिहार के छात्रों को उच्च शिक्षा हेतु ₹4 लाख शिक्षा ऋण व निःशुल्क कंप्यूटर प्रशिक्षण।',
    benefits: 'Education credit support + KYP certification',
    officialLink: 'https://www.7nishchay-yuvaupmission.bihar.gov.in/',
  },
  {
    title: 'Rashtriya Gokul & Kisan Rural Enterprise Scheme',
    titleHi: 'राष्ट्रीय गोकुल एवं ग्रामीण कृषि उद्यम योजना',
    state: 'All India',
    category: 'Rural Schemes',
    ministry: 'Ministry of Agriculture & Farmers Welfare',
    description:
      'Supports rural dairy entrepreneurship, FPOs, and village agricultural infrastructure.',
    descriptionHi:
      'ग्रामीण डेयरी उद्यमिता, किसान उत्पादक संगठनों और कृषि अवसंरचना को प्रोत्साहन।',
    benefits: 'Capital subsidy & technical advisory for rural entrepreneurs',
    officialLink: 'https://agriinfra.dac.gov.in/',
  },
];

async function seedSchemes({ skipConnect = false, closeAfter = false } = {}) {
  if (!skipConnect) {
    await connectDB();
  }

  let added = 0;
  for (const item of SEED_SCHEMES) {
    const exists = await Scheme.findOne({ title: item.title });
    if (!exists) {
      await Scheme.create(item);
      added += 1;
    }
  }
  console.log(`✓ Schemes seed complete (${added} added, ${SEED_SCHEMES.length} total definitions)`);

  if (closeAfter) {
    await disconnectDB();
  }
}

if (require.main === module) {
  seedSchemes({ closeAfter: true })
    .then(() => process.exit(0))
    .catch((err) => {
      console.error('Seed failed:', err);
      process.exit(1);
    });
}

module.exports = { seedSchemes, SEED_SCHEMES };
