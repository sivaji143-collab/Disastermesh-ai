export type MobileLanguage = 'en' | 'te' | 'hi';

export const MOBILE_STRINGS: Record<
  MobileLanguage,
  {
    title: string;
    createSos: string;
    volunteerMode: string;
    offlineBadge: string;
    onlineBadge: string;
    disclaimer: string;
  }
> = {
  en: {
    title: 'DisasterMesh AI',
    createSos: 'Send Offline SOS',
    volunteerMode: 'Volunteer Relay & Tasks',
    offlineBadge: 'OFFLINE — SQLite & Nearby Mesh Ready',
    onlineBadge: 'ONLINE — Sync Active',
    disclaimer: 'Complements official emergency services (112). Delivery is never guaranteed.',
  },
  te: {
    title: 'DisasterMesh AI',
    createSos: 'ఆఫ్‌లైన్ SOS పంపండి',
    volunteerMode: 'వాలంటీర్ రిలే & పనులు',
    offlineBadge: 'ఆఫ్‌లైన్ — SQLite & సమీప మెష్ సిద్ధం',
    onlineBadge: 'ఆన్‌లైన్ — సింక్ సిద్ధం',
    disclaimer: 'ఇది అధికారిక అత్యవసర సేవలకు (112) సహాయకారి మాత్రమే.',
  },
  hi: {
    title: 'DisasterMesh AI',
    createSos: 'ऑफ़लाइन SOS भेजें',
    volunteerMode: 'स्वयंसेवक रिले और कार्य',
    offlineBadge: 'ऑफ़लाइन — SQLite और नियरबाय मेश तैयार',
    onlineBadge: 'ऑनलाइन — सिंक सक्रिय',
    disclaimer: 'आधिकारिक आपातकालीन सेवाओं (112) का पूरक। संदेश की गारंटी नहीं है।',
  },
};
