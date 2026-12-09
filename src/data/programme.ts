export interface SubTalk {
  code?: string;
  timeOverride?: string;
  title: string;
  speaker?: string;
}

export interface ScientificSession {
  id: string;
  time: string;
  title: string;
  category: 'plenary' | 'symposium' | 'oration' | 'panel' | 'research' | 'ceremony' | 'break';
  sessionInCharge?: string;
  chairpersons?: string;
  moderator?: string;
  panelists?: string;
  judges?: string;
  speaker?: string;
  talks?: SubTalk[];
}

export interface WorkshopSegment {
  time: string;
  title: string;
  speakers?: string;
  details?: { label: string; leads: string }[];
}

export interface WorkshopTrack {
  id: string;
  number: string;
  title: string;
  subtitle: string;
  timeWindow: string;
  segments: WorkshopSegment[];
}

export const DAY_1_PROGRAMME: ScientificSession[] = [
  {
    id: 'd1-welcome',
    time: '1:30 PM',
    title: 'Welcome',
    category: 'ceremony',
    speaker: 'Dr. Shalmi Mehta',
  },
  {
    id: 'd1-plenary',
    time: '1:40 PM – 2:30 PM',
    title: 'Plenary Lectures',
    category: 'plenary',
    sessionInCharge: 'Dr. Zalak Shah',
    chairpersons: 'Dr. Ravindra Kumar, Dr. Banshi Saboo',
    talks: [
      {
        code: 'a',
        title: 'Transition of care from Pediatrics to Adulthood in Type 1 Diabetes',
        speaker: 'Dr. Carine de Beaufort (ISPAD)',
      },
      {
        code: 'b',
        title: 'Future of Care in Type 1 Diabetes',
        speaker: 'Dr. Pratik Shah',
      },
    ],
  },
  {
    id: 'd1-advances',
    time: '2:30 PM – 3:10 PM',
    title: 'Recent Advances in Diabetes and Obesity',
    category: 'symposium',
    chairpersons: 'Dr. Shaila Bhattacharyya, Dr. Sandhya Kondpalle',
    talks: [
      {
        code: '1',
        title:
          'Automated Insulin Delivery – How to use Minimed 780G in the very young with Type 1 Diabetes (Sponsored by Medtronic)',
        speaker: 'Dr. Akanksha Parikh',
      },
      {
        code: '2',
        title:
          'Adolescent Obesity in the GLP-1 Era – From Weight Management to Cardiometabolic Disease Prevention (Sponsored by Novo Nordisk)',
        speaker: 'Dr. Anurag Bajpai',
      },
    ],
  },
  {
    id: 'd1-yir',
    time: '3:10 PM – 4:10 PM',
    title: 'Year in Review',
    category: 'symposium',
    sessionInCharge: 'Dr. Manoj Agrawal',
    chairpersons: 'Dr. Anju Seth, Dr. Anuradha Khadilkar',
    talks: [
      { code: 'a', title: 'Autoimmune Associations in Type 1 Diabetes', speaker: 'Dr. Jayati Jhala' },
      { code: 'b', title: 'Management of Hypoglycemia', speaker: 'Dr. Swati Kanodia' },
      {
        code: 'c',
        title: 'Clinical decision support in Type 1 Diabetes, Use of AI and Apps',
        speaker: 'Dr. Diksha Shirodkar',
      },
      { code: 'd', title: 'Non-insulin treatment for T1D', speaker: 'Dr. Arpita Bhriguvanshi' },
      { code: 'e', title: 'Non-Injectable insulin', speaker: 'Dr. Rachana Keshwani' },
    ],
  },
  {
    id: 'd1-tea',
    time: '4:10 PM – 4:30 PM',
    title: 'Tea Break',
    category: 'break',
  },
  {
    id: 'd1-beyond',
    time: '4:30 PM – 5:15 PM',
    title: 'Diabetes beyond Type 1 and Type 2',
    category: 'symposium',
    chairpersons: 'Dr. Leena Priyambada, Dr. Amarnath Kulkarni',
    talks: [
      { code: 'a', title: 'Neonatal Diabetes', speaker: 'Dr. Ravindra Kumar' },
      { code: 'b', title: 'Monogenic Diabetes', speaker: 'Dr. Santhosh Olety' },
      { code: 'c', title: 'Drug induced Diabetes', speaker: 'Dr. Rakesh Kumar' },
    ],
  },
  {
    id: 'd1-quiz',
    time: '5:15 PM – 5:40 PM',
    title: 'Kaun Banega Knowledgepati',
    category: 'panel',
    sessionInCharge: 'Dr. Ruchi Shah',
    moderator: 'Quiz Master: Dr. Nikhil Shah',
    panelists: 'Dr. P S N Menon, Dr. Vandana Jain',
  },
  {
    id: 'd1-oration',
    time: '5:45 PM – 6:30 PM',
    title: 'Oration: Changing Landscape in Type 1 Diabetes over the last 5 decades',
    category: 'oration',
    speaker: 'Dr. Aspi Irani',
    chairpersons: 'Dr. Sudha Rao, Dr. Anju Virmani',
  },
  {
    id: 'd1-inaugural',
    time: '6:30 PM – 7:15 PM',
    title: 'Inaugural Ceremony',
    category: 'ceremony',
  },
  {
    id: 'd1-gbm',
    time: '7:15 PM – 8:00 PM',
    title: 'General Body Meeting (GBM)',
    category: 'ceremony',
  },
  {
    id: 'd1-cultural',
    time: '8:00 PM onwards',
    title: 'Dinner followed by Cultural Night — Utsav: The Celebration Night',
    category: 'ceremony',
  },
];

export const DAY_2_PROGRAMME: ScientificSession[] = [
  {
    id: 'd2-poster',
    time: '8:00 AM – 9:00 AM',
    title: 'Poster Presentation',
    category: 'research',
    sessionInCharge: 'Dr. Pinky Meena',
  },
  {
    id: 'd2-oral',
    time: '9:00 AM – 10:00 AM',
    title: 'Oral Paper Presentation',
    category: 'research',
    sessionInCharge: 'Dr. Riddhi Patel',
    moderator: 'Dr. Vibha Yadav, Dr. Dhwani Raithatha',
    judges: 'Dr. Aspi Irani, Dr. Carine de Beaufort, Dr. Sudha Rao, Dr. Margaret Zacharin',
  },
  {
    id: 'd2-conundrums',
    time: '10:00 AM – 10:40 AM',
    title: 'Endocrine Conundrums',
    category: 'symposium',
    chairpersons: 'Dr. Richa Arora',
    talks: [
      { code: 'a', title: 'Refractory Rickets', speaker: 'Dr. Lokesh Sharma' },
      { code: 'b', title: 'Monogenic Lipid Disorders', speaker: 'Dr. Sarah Mathai' },
      { code: 'c', title: 'Diabetes Insipidus', speaker: 'Dr. Rajesh Joshi' },
    ],
  },
  {
    id: 'd2-gh',
    time: '10:40 AM – 11:40 AM',
    title: 'Growth Hormone Symposium',
    category: 'symposium',
    sessionInCharge: 'Dr. Prachi Karia Shah',
    chairpersons: 'Dr. Vaishakhi Rustagi, Dr. Hriday De',
    talks: [
      {
        code: 'a',
        title: 'Advances in Growth Hormone Therapy (Sponsored by Pfizer)',
        speaker: 'Dr. Vaman Khadilkar',
      },
      {
        code: 'b',
        title: 'Transition from Childhood to Adulthood – Managing those with GH deficiency',
        speaker: 'Dr. Quynh-Nhu Nguyen',
      },
      {
        code: 'c',
        title: 'Growth Hormone therapy in non GHD conditions (Sponsored by Sun Pharma)',
        speaker: 'Dr. Leenatha Reddy',
      },
      {
        code: 'd',
        title: 'Growth Hormone therapy in SGA (Sponsored by Novo Nordisk)',
        speaker: 'Dr. Saurabh Uppal',
      },
    ],
  },
  {
    id: 'd2-tea',
    time: '11:45 AM – 12:00 PM',
    title: 'Tea Break',
    category: 'break',
  },
  {
    id: 'd2-neonatal',
    time: '12:00 PM – 12:30 PM',
    title: 'Panel Discussion on Neonatal Emergencies',
    category: 'panel',
    moderator: 'Dr. Hemchand Prasad',
    panelists: 'Dr. Veena Nair, Dr. Hari Mangtani, Dr. Mahesh Maheshwari, Dr. Riaz I.',
  },
  {
    id: 'd2-plenary',
    time: '12:30 PM – 1:05 PM',
    title: 'Plenary Lectures',
    category: 'plenary',
    sessionInCharge: 'Dr. Chetan Dave',
    chairpersons: 'Dr. Varuna Vyas, Dr. Siddhnath Sudhanshu',
    talks: [
      {
        timeOverride: '12:30 PM – 12:50 PM',
        title: 'Newer Modalities of therapy in Pediatric Osteoporosis',
        speaker: 'Dr. Margaret Zacharin',
      },
      {
        timeOverride: '12:50 PM – 1:05 PM',
        title: 'Genetic testing in Pediatric Endocrinology',
        speaker: 'Dr. Vijaya Sarathi',
      },
    ],
  },
  {
    id: 'd2-guidelines',
    time: '1:05 PM – 1:50 PM',
    title: 'Release of ISPAE Guidelines & Prize Distribution',
    category: 'plenary',
    chairpersons: 'Dr. PSN Menon, Dr. Anurag Bajpai',
    talks: [
      { code: 'a', title: 'Congenital Hypothyroidism', speaker: 'Dr. Ravindra Kumar' },
      { code: 'b', title: 'Disorders of Sexual Differentiation', speaker: 'Dr. Rajni Sharma' },
    ],
  },
  {
    id: 'd2-lunch',
    time: '1:50 PM – 2:20 PM',
    title: 'Lunch Break',
    category: 'break',
  },
  {
    id: 'd2-adalat',
    time: '2:20 PM – 2:40 PM',
    title: 'AAP KI ADALAT: Early Surgery in DSD — Should we or should we not?',
    category: 'panel',
    sessionInCharge: 'Dr. Chirantap Oza',
    moderator: 'Dr. Sarah Mathai',
    panelists: 'In Favour: Dr. Ajinkya Patil · Against: Dr. J. Dhivyalaksmi',
  },
  {
    id: 'd2-beyond',
    time: '2:40 PM – 3:25 PM',
    title: 'Endocrine Beyond Diabetes — What every Pediatrician should know',
    category: 'symposium',
    chairpersons: 'Dr. Jhankhna Sanghavi (AOP Gujarat), Dr. Mitul Jasani (AOP Ahmedabad)',
    talks: [
      { code: 'a', title: 'Menstrual Irregularity', speaker: 'Dr. Vijay Jaiswal' },
      { code: 'b', title: 'Thyroid Swelling', speaker: 'Dr. Poornima R.N.' },
      { code: 'c', title: 'Congenital Adrenal Hyperplasia', speaker: 'Dr. Rahul Jahagirdar' },
    ],
  },
  {
    id: 'd2-pubertal',
    time: '3:25 PM – 3:55 PM',
    title: 'Panel Discussion on Pubertal Disorders',
    category: 'panel',
    moderator: 'Dr. Archana Arya Dayal (Sponsored by BSV)',
    panelists: 'Dr. H. N. Vani, Dr. Pradeep Kumar, Dr. Nikhil Lohiya',
  },
  {
    id: 'd2-cases',
    time: '3:55 PM – 4:45 PM',
    title: 'Clinical Approach to a Case of…',
    category: 'symposium',
    chairpersons: 'Dr. Nehal Patel (AOP Gujarat), Dr. Angelica Mehta (AOP Ahmedabad)',
    talks: [
      { code: 'a', title: 'Gynaecomastia', speaker: 'Dr. Anshika Singh' },
      { code: 'b', title: 'Undescended Testis', speaker: 'Dr. Koushik Urala' },
      { code: 'c', title: 'Micropenis', speaker: 'Dr. Sowjanya GT' },
      { code: 'd', title: 'Recurrent fractures', speaker: 'Dr. Sajili Mehta' },
      { code: 'e', title: 'Polyuria', speaker: 'Dr. Pavithra Nagaraj' },
    ],
  },
  {
    id: 'd2-thanks',
    time: '4:45 PM',
    title: 'Vote of Thanks & Tea',
    category: 'ceremony',
    speaker: 'Dr. Shalmi Mehta',
  },
];

export const WORKSHOPS_2026: WorkshopTrack[] = [
  {
    id: 'basics-diabetes',
    number: 'Workshop 01',
    title: 'Workshop on Basics in Diabetes',
    subtitle: 'Case-based education and four interactive clinical workstations',
    timeWindow: '09:00 AM – 12:30 PM',
    segments: [
      {
        time: '9:00 AM – 9:10 AM',
        title: 'Introduction – Importance of Education in the Management of Pediatric Diabetes',
        speakers: 'Dr. Anju Virmani, Dr. Sirisha Kusuma Boddu',
      },
      {
        time: '9:10 AM – 10:25 AM',
        title: 'Interactive case-based discussion',
        speakers:
          'Dr. Carine de Beaufort (ISPAD), Dr. Preeti Singh, Sheryl Salis · Moderators: Dr. Anju Virmani, Dr. Sirisha Kusuma Boddu',
      },
      {
        time: '10:25 AM – 10:30 AM',
        title: 'Transition to work stations and Tea break',
      },
      {
        time: '10:30 AM – 12:30 PM',
        title: 'Hands-on Work Stations (25 minutes each + 5 minutes transition)',
        speakers: 'Moderator: Dr. Santhosh Olety',
        details: [
          {
            label: 'All about Insulin',
            leads: 'Dr. Deepika Harit, Chhavi Kohli, Sirisha Mantha, Anil Vedwal',
          },
          {
            label: 'Blood glucose monitoring',
            leads: 'Dr. Leena Priyambada, Harsh Kohli, Mehak Dhingra, Shruti Arora',
          },
          {
            label: 'Medical Nutrition Therapy',
            leads: 'Dr. Kavita Gupta, Savita Agarwal, Natasha Vora, Rachana Dalal',
          },
          {
            label: 'Emergencies and Miscellaneous',
            leads: 'Dr. Shaila Pachapure, Aiswarya R, Dr. Shuchy Chugh',
          },
        ],
      },
    ],
  },
  {
    id: 'advances-diabetes',
    number: 'Workshop 02',
    title: 'Workshop on Advances in Diabetes',
    subtitle: 'CGMS, insulin pump automation, and live software/initiation tables',
    timeWindow: '09:00 AM – 12:30 PM',
    segments: [
      {
        time: '9:00 AM – 9:10 AM',
        title:
          'Introduction: Why Diabetes Care had to change – The journey from Numbers to Intelligence',
        speakers: 'Dr. Shaila Bhattacharyya',
      },
      {
        time: '9:10 AM – 9:30 AM',
        title:
          'Continuous Glucose Monitoring – Seeing the Invisible: Principles and Types of Continuous Glucose Monitoring',
        speakers: 'Dr. Tushar Godbole',
      },
      {
        time: '9:30 AM – 9:50 AM',
        title: 'Insulin Pump Technologies – Understanding pump technologies and automation',
        speakers: 'Dr. Ganesh Jevalikar',
      },
      {
        time: '9:50 AM – 10:10 AM',
        title: 'The Future of Diabetes Technology',
        speakers: 'Dr. Pratik Shah',
      },
      {
        time: '10:10 AM – 10:25 AM',
        title: 'Optimal settings in 780G – Case discussion (Sponsored by Medtronic)',
        speakers: 'Dr. Ruchi Shah',
      },
      {
        time: '10:25 AM – 10:40 AM',
        title: 'Q and A',
      },
      {
        time: '10:40 AM – 11:00 AM',
        title: 'Tea break',
      },
      {
        time: '11:00 AM – 12:30 PM',
        title: 'Hands-on Stations (CGMS & Pumps)',
        details: [
          {
            label: 'CGMS · Devices and its software (Table 1a)',
            leads: 'Dr. Shankar Kanumakala, Dr. Ayesha Ahmad',
          },
          {
            label: 'CGMS · Interpretation of CGMS (Table 1b)',
            leads: 'Dr. Shaila Bhattacharyya, Dr. Medha Mittal',
          },
          {
            label: 'Pumps · Devices and its software (Table 2a)',
            leads: 'Dr. Pratik Shah, Dr. Aniket Kumbhojkar',
          },
          {
            label: 'Pumps · How to initiate a pump (Table 2b)',
            leads: 'Dr. Meena Mohan, Dr. S Kannan',
          },
        ],
      },
    ],
  },
  {
    id: 'obesity-workshop',
    number: 'Workshop 03',
    title: 'Workshop on Obesity',
    subtitle: 'Etiology, pharmacotherapy debates, and pediatric comorbidity case capsules',
    timeWindow: '09:00 AM – 12:20 PM',
    segments: [
      {
        time: '9:00 AM – 9:05 AM',
        title: 'Introduction',
        speakers: 'Dr. Ahila Ayyavoo',
      },
      {
        time: '9:05 AM – 9:20 AM',
        title: 'Epidemiology and current scenario of Obesity in children',
        speakers: 'Dr. Narayan Gaonkar (UNICEF)',
      },
      {
        time: '9:20 AM – 9:35 AM',
        title: 'An Approach to a child with obesity',
        speakers: 'Dr. Vaman Khadilkar',
      },
      {
        time: '9:35 AM – 10:05 AM',
        title: 'Genetic forms of obesity / Syndromic obesity / Hypothalamic obesity',
        speakers: 'Dr. Madhura Joshi, Dr. Manpreet Sethi, Dr. Soundaram Karthik',
      },
      {
        time: '10:05 AM – 10:20 AM',
        title: 'Lifestyle Management in Pediatric Obesity',
        speakers: 'Dr. Vandana Jain',
      },
      {
        time: '10:20 AM – 10:35 AM',
        title: 'Pharmacological Management of obesity',
        speakers: 'Dr. Anurag Bajpai',
      },
      {
        time: '10:35 AM – 10:50 AM',
        title: 'Tea break',
      },
      {
        time: '10:50 AM – 11:20 AM',
        title: 'Structured Debates',
        speakers: 'Moderator: Dr. Sudha Rao',
        details: [
          {
            label: 'Debate 1 · Lifestyle vs Pharmacological Management',
            leads: 'Dr. Hemchand Prasad vs Dr. Om Lakhani',
          },
          {
            label: 'Debate 2 · Pharmacological Management vs Bariatric Surgery',
            leads: 'Dr. Rucha Mehta vs Dr. Manish Khaitan',
          },
        ],
      },
      {
        time: '11:20 AM – 12:20 PM',
        title: 'Case Capsules — Comorbidities in Obesity',
        speakers: 'Concluding remarks: Dr. Sudha Rao',
        details: [
          { label: '1. Non Alcoholic fatty liver disease', leads: 'Dr. Aayush Gupta' },
          { label: '2. Hypertension', leads: 'Dr. Ankita Maheshwari' },
          { label: '3. Menstrual irregularity', leads: 'Dr. Mudita Dhingra' },
          { label: '4. Dyslipidemia', leads: 'Dr. Kavitha Sakamuri' },
          { label: '5. Obstructive sleep apnea', leads: 'Dr. Namratha Upadhya' },
        ],
      },
    ],
  },
];
