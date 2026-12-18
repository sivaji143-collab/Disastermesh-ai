import type { Language } from '../types';

export const TRANSLATIONS: Record<
  Language,
  {
    appName: string;
    tagline: string;
    navCommand: string;
    navCitizen: string;
    navVolunteer: string;
    navShelters: string;
    navSimulator: string;
    signIn: string;
    signOut: string;
    onlineLabel: string;
    offlineLabel: string;
    simulateOffline: string;
    goOnline: string;
    disclaimer112: string;
    aiHumanNotice: string;
    sosTitle: string;
    sosSubtitle: string;
    sosCategoryLabel: string;
    sosMessageLabel: string;
    sosMessagePlaceholder: string;
    sosLocationLabel: string;
    sosLocationPlaceholder: string;
    useGpsBtn: string;
    voiceInputBtn: string;
    submitSosBtn: string;
    analyzeAiBtn: string;
    mySosTitle: string;
    syncNowBtn: string;
    nearbySheltersTitle: string;
    emptyQueue: string;
    categories: Record<string, string>;
    urgencies: Record<string, string>;
  }
> = {
  en: {
    appName: 'DisasterMesh AI',
    tagline: 'When Networks Fail, Humanity Connects.',
    navCommand: 'Command Center',
    navCitizen: 'Citizen SOS',
    navVolunteer: 'Volunteer Ops',
    navShelters: 'Shelters & Aid',
    navSimulator: 'Mesh Simulator',
    signIn: 'Sign In',
    signOut: 'Sign Out',
    onlineLabel: 'Connected',
    offlineLabel: 'Offline Mode',
    simulateOffline: 'Simulate Outage',
    goOnline: 'Restore Connection',
    disclaimer112: 'Complements official emergency services (dial 112 when reachable). Message delivery or rescue is never guaranteed.',
    aiHumanNotice: 'AI-assisted suggestion only. Human coordinator verification is required before dispatching rescue teams.',
    sosTitle: 'Create Emergency SOS Report',
    sosSubtitle: 'Works completely offline. Saved locally first and synchronized automatically when connectivity returns.',
    sosCategoryLabel: 'Emergency Category',
    sosMessageLabel: 'Describe the Emergency (English, Telugu, or Hindi)',
    sosMessagePlaceholder: 'Example: Flood water reached first floor, 5 people including 1 elderly person trapped near Gandhi Nagar bridge.',
    sosLocationLabel: 'Manual Location / Landmark',
    sosLocationPlaceholder: 'Street, village, ward, or landmark',
    useGpsBtn: 'Capture GPS',
    voiceInputBtn: 'Voice Dictation',
    submitSosBtn: 'Save & Send SOS',
    analyzeAiBtn: 'Preview AI Extraction',
    mySosTitle: 'Local Offline SOS Queue & History',
    syncNowBtn: 'Sync Pending Queue',
    nearbySheltersTitle: 'Nearby Relief Shelters',
    emptyQueue: 'No SOS reports stored locally on this device yet.',
    categories: {
      FLOOD: 'Flood / Rising Water',
      MEDICAL: 'Medical / Injury',
      TRAPPED: 'Trapped / Collapse',
      FIRE: 'Fire / Gas Hazard',
      LANDSLIDE: 'Landslide / Road Block',
      SHELTER_NEED: 'Shelter Needed',
      FOOD_WATER: 'Food & Drinking Water',
      OTHER: 'Other Emergency',
    },
    urgencies: {
      CRITICAL: 'Critical',
      HIGH: 'High',
      MEDIUM: 'Medium',
      LOW: 'Low',
    },
  },
  te: {
    appName: 'DisasterMesh AI',
    tagline: 'నెట్‌వర్క్‌లు విఫలమైనప్పుడు, మానవత్వం కలుస్తుంది.',
    navCommand: 'కమాండ్ సెంటర్',
    navCitizen: 'పౌర SOS',
    navVolunteer: 'వాలంటీర్ సేవలు',
    navShelters: 'ఆశ్రయ శిబిరాలు',
    navSimulator: 'మెష్ సిమ్యులేటర్',
    signIn: 'సైన్ ఇన్',
    signOut: 'లాగ్ అవుట్',
    onlineLabel: 'ఆన్‌లైన్',
    offlineLabel: 'ఆఫ్‌లైన్ మోడ్',
    simulateOffline: 'నెట్‌వర్క్ ఆపండి',
    goOnline: 'కనెక్షన్ పునరుద్ధరించు',
    disclaimer112: 'ఇది అధికారిక అత్యవసర సేవలకు (112) సహాయకారి మాత్రమే. సందేశం చేరుతుందని హామీ ఇవ్వబడదు.',
    aiHumanNotice: 'ఇది AI సహాయక సూచన మాత్రమే. రక్షణ బృందాలను పంపే ముందు మానవ సమన్వయకర్త ధృవీకరణ తప్పనిసరి.',
    sosTitle: 'అత్యవసర SOS నివేదికను పంపండి',
    sosSubtitle: 'ఇంటర్నెట్ లేకుండా కూడా పనిచేస్తుంది. ముందుగా మీ ఫోన్‌లో సేవ్ అవుతుంది.',
    sosCategoryLabel: 'అత్యవసర విభాగం',
    sosMessageLabel: 'పరిస్థితిని వివరించండి (తెలుగు, హిందీ, లేదా ఇంగ్లీష్)',
    sosMessagePlaceholder: 'ఉదాహరణ: వరద నీరు మొదటి అంతస్తుకు చేరింది, 5 మంది డాబాపై చిక్కుకున్నారు.',
    sosLocationLabel: 'ప్రాంతం / చిరునామా',
    sosLocationPlaceholder: 'గ్రామం, వీధి, లేదా సమీప గుర్తు',
    useGpsBtn: 'GPS తీసుకోండి',
    voiceInputBtn: 'వాయిస్ ఇన్‌పుట్',
    submitSosBtn: 'SOS సేవ్ చేసి పంపండి',
    analyzeAiBtn: 'AI విశ్లేషణ చూడండి',
    mySosTitle: 'స్థానిక ఆఫ్‌లైన్ SOS జాబితా',
    syncNowBtn: 'పెండింగ్ SOS సింక్ చేయండి',
    nearbySheltersTitle: 'సమీప సహాయ శిబిరాలు',
    emptyQueue: 'ఈ పరికరంలో ఇంకా SOS నివేదికలు సేవ్ కాలేదు.',
    categories: {
      FLOOD: 'వరద / నీటి ముప్పు',
      MEDICAL: 'వైద్య అత్యవసరం',
      TRAPPED: 'చిక్కుకున్నారు',
      FIRE: 'అగ్ని ప్రమాదం',
      LANDSLIDE: 'కొండచరియలు',
      SHELTER_NEED: 'ఆశ్రయం అవసరం',
      FOOD_WATER: 'ఆహారం & తాగునీరు',
      OTHER: 'ఇతర అత్యవసరం',
    },
    urgencies: {
      CRITICAL: 'అత్యంత తీవ్రం',
      HIGH: 'అధికం',
      MEDIUM: 'మధ్యస్థం',
      LOW: 'తక్కువ',
    },
  },
  hi: {
    appName: 'DisasterMesh AI',
    tagline: 'जब नेटवर्क टूट जाए, मानवता जुड़ती है।',
    navCommand: 'कमांड सेंटर',
    navCitizen: 'नागरिक SOS',
    navVolunteer: 'स्वयंसेवक सेवा',
    navShelters: 'आश्रय और सहायता',
    navSimulator: 'मेश सिम्युलेटर',
    signIn: 'साइन इन',
    signOut: 'लॉग आउट',
    onlineLabel: 'ऑनलाइन',
    offlineLabel: 'ऑफ़लाइन मोड',
    simulateOffline: 'नेटवर्क बंद करें',
    goOnline: 'कनेक्शन बहाल करें',
    disclaimer112: 'यह आधिकारिक आपातकालीन सेवाओं (112) का पूरक है। संदेश पहुँचने या बचाव की गारंटी नहीं है।',
    aiHumanNotice: 'यह केवल AI-सहायता प्राप्त सुझाव है। बचाव दल भेजने से पहले मानव समन्वयक की पुष्टि आवश्यक है।',
    sosTitle: 'आपातकालीन SOS रिपोर्ट बनाएँ',
    sosSubtitle: 'बिना इंटरनेट के काम करता है। पहले डिवाइस में सुरक्षित होता है और नेटवर्क मिलने पर सिंक होता है।',
    sosCategoryLabel: 'आपातकाल श्रेणी',
    sosMessageLabel: 'स्थिति का विवरण दें (हिंदी, तेलुगु, या अंग्रेज़ी)',
    sosMessagePlaceholder: 'उदाहरण: बाढ़ का पानी पहली मंजिल तक आ गया है, 5 लोग छत पर फंसे हैं।',
    sosLocationLabel: 'स्थान / लैंडमार्क',
    sosLocationPlaceholder: 'मोहल्ला, गाँव, या नजदीकी पहचान',
    useGpsBtn: 'GPS प्राप्त करें',
    voiceInputBtn: 'वॉइस इनपुट',
    submitSosBtn: 'SOS सहेजें और भेजें',
    analyzeAiBtn: 'AI विश्लेषण देखें',
    mySosTitle: 'स्थानीय ऑफ़लाइन SOS कतार',
    syncNowBtn: 'लंबित कतार सिंक करें',
    nearbySheltersTitle: 'नजदीकी राहत शिविर',
    emptyQueue: 'इस डिवाइस पर अभी तक कोई SOS रिपोर्ट सहेजी नहीं गई है।',
    categories: {
      FLOOD: 'बाढ़ / जलभराव',
      MEDICAL: 'चिकित्सा / चोट',
      TRAPPED: 'फँसे हुए लोग',
      FIRE: 'आग / गैस खतरा',
      LANDSLIDE: 'भूस्खलन',
      SHELTER_NEED: 'आश्रय की आवश्यकता',
      FOOD_WATER: 'भोजन और पानी',
      OTHER: 'अन्य आपातकाल',
    },
    urgencies: {
      CRITICAL: 'अत्यंत गंभीर',
      HIGH: 'उच्च',
      MEDIUM: 'मध्यम',
      LOW: 'कम',
    },
  },
};
