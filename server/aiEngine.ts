import { GoogleGenAI } from '@google/genai';

export type SupportedLanguage = 'en' | 'te' | 'hi';
export type EmergencyCategory =
  | 'FLOOD'
  | 'MEDICAL'
  | 'TRAPPED'
  | 'FIRE'
  | 'LANDSLIDE'
  | 'SHELTER_NEED'
  | 'FOOD_WATER'
  | 'OTHER';
export type UrgencyLevel = 'CRITICAL' | 'HIGH' | 'MEDIUM' | 'LOW';

export interface AiAnalysisResult {
  original_message: string;
  detected_language: SupportedLanguage;
  category: EmergencyCategory;
  people_affected: number | null;
  injuries_reported: string | null;
  water_level_indicator: string | null;
  structural_danger: boolean;
  extracted_location_text: string | null;
  urgency_score: number;
  urgency_level: UrgencyLevel;
  risk_indicators: string[];
  missing_fields: string[];
  explanation: string;
  ai_engine_mode: 'GEMINI_CLOUD_ASSISTED' | 'RULE_BASED_OFFLINE';
  human_review_notice: string;
}

const HUMAN_NOTICE =
  'AI-assisted priority suggestion only. Human coordinator verification is required before dispatching rescue teams. Never replaces emergency services (112).';

const CATEGORY_KEYWORDS: Record<EmergencyCategory, string[]> = {
  FLOOD: [
    'flood', 'water', 'rising', 'submerged', 'river', 'dam', 'rain', 'drowning', 'roof',
    'వరద', 'నీరు', 'నీళ్ళు', 'మునిగి', 'వర్షం', 'డాబా',
    'बाढ़', 'पानी', 'डूब', 'बारिश', 'छत', 'नदी',
  ],
  MEDICAL: [
    'injured', 'bleeding', 'heart', 'pregnant', 'medicine', 'insulin', 'oxygen', 'unconscious', 'hospital', 'doctor', 'ambulance', 'sick', 'fever',
    'గాయం', 'రక్తం', 'మందులు', 'ఆసుపత్రి', 'వైద్య', 'అపస్మారక', 'గర్భిణి', 'శ్వాస',
    'घायल', 'खून', 'दवा', 'अस्पताल', 'बेहोश', 'सांस', 'गर्भवती', 'बीमार',
  ],
  TRAPPED: [
    'trapped', 'stuck', 'collapsed', 'debris', 'under', 'cannot get out', 'stranded', 'locked',
    'చిక్కుకున్నారు', 'చిక్కుకున్నాము', 'కూలిపోయింది', 'ఇరుక్కున్నాము', 'బయటకు',
    'फंस', 'फंसे', 'मलबे', 'दबे', 'निकल नहीं', 'अटके',
  ],
  FIRE: [
    'fire', 'smoke', 'burning', 'gas leak', 'explosion', 'flame',
    'మంటలు', 'అగ్ని', 'పొగ', 'గ్యాస్', 'కాలిపోతోంది',
    'आग', 'धुआं', 'जल रहा', 'गैस', 'विस्फोट',
  ],
  LANDSLIDE: [
    'landslide', 'mudslide', 'hill', 'rockfall', 'boulder', 'mud',
    'కొండచరియలు', 'మట్టి', 'కొండ',
    'भूस्खलन', 'मिट्टी', 'पहाड़', 'चट्टान',
  ],
  SHELTER_NEED: [
    'shelter', 'evacuate', 'homeless', 'camp', 'tent', 'safe place',
    'ఆశ్రయం', 'శిబిరం', 'సురక్షిత', 'ఇల్లు లేదు',
    'आश्रय', 'शिविर', 'शरण', 'सुरक्षित जगह',
  ],
  FOOD_WATER: [
    'food', 'hungry', 'drinking water', 'thirst', 'baby milk', 'ration', 'starving',
    'ఆహారం', 'తాగునీరు', 'ఆకలి', 'పాలు', 'తిండి',
    'खाना', 'पीने का पानी', 'भूख', 'दूध', 'राशन',
  ],
  OTHER: [],
};

function detectLanguage(text: string, hint?: SupportedLanguage): SupportedLanguage {
  if (/[\u0C00-\u0C7F]/.test(text)) return 'te';
  if (/[\u0900-\u097F]/.test(text)) return 'hi';
  return hint || 'en';
}

function extractPeopleCount(text: string): number | null {
  const patterns = [
    /(\d+)\s*(?:people|persons|members|family|children|kids|adults|elderly|patients|men|women|victims)/i,
    /(\d+)\s*(?:మంది|వ్యక్తులు|కుటుంబం|పిల్లలు)/u,
    /(\d+)\s*(?:लोग|व्यक्ति|परिवार|बच्चे|मरीज)/u,
  ];
  for (const re of patterns) {
    const match = text.match(re);
    if (match) {
      const n = parseInt(match[1], 10);
      if (n > 0 && n <= 10000) return n;
    }
  }
  return null;
}

function extractLocationMention(text: string): string | null {
  const enMatch = text.match(/(?:near|at|in|sector|ward|village|colony|bridge|road|nagar)\s+([A-Za-z0-9\s\-]{3,40})/i);
  if (enMatch) return enMatch[0].trim();
  const teMatch = text.match(/([^\s,]+)\s*(?:దగ్గర|వద్ద|గ్రామం|కాలనీ|రోడ్డు)/u);
  if (teMatch) return teMatch[0].trim();
  const hiMatch = text.match(/([^\s,]+)\s*(?:के पास|गांव|कॉलोनी|मोहल्ला|रोड)/u);
  if (hiMatch) return hiMatch[0].trim();
  return null;
}

export function analyzeRuleBasedOffline(
  message: string,
  languageHint: SupportedLanguage = 'en',
  hasGpsCoordinates = false
): AiAnalysisResult {
  const normalized = message.toLowerCase();
  const detectedLang = detectLanguage(message, languageHint);

  let category: EmergencyCategory = 'OTHER';
  let bestMatches = 0;
  for (const [cat, terms] of Object.entries(CATEGORY_KEYWORDS) as [EmergencyCategory, string[]][]) {
    if (cat === 'OTHER') continue;
    let count = 0;
    for (const term of terms) {
      if (normalized.includes(term.toLowerCase())) count++;
    }
    if (count > bestMatches) {
      bestMatches = count;
      category = cat;
    }
  }

  const peopleAffected = extractPeopleCount(message);
  const extractedLocation = extractLocationMention(message);

  // Check injury / medical phrases strictly present in text
  const medicalTerms = CATEGORY_KEYWORDS.MEDICAL.filter((t) => normalized.includes(t.toLowerCase()));
  const injuriesReported = medicalTerms.length > 0 ? medicalTerms.slice(0, 3).join(', ') : null;

  // Check water level indicators strictly present in text
  let waterLevel: string | null = null;
  if (/(waist|chest|neck|roof|terrace|2nd floor|second floor|first floor|5 feet|6 feet|deep|మొదటి అంతస్తు|డాబా|కమర్|ఛాతీ|छत|गले|कमर|सीने)/iu.test(message)) {
    const m = message.match(/(waist|chest|neck|roof|terrace|2nd floor|second floor|first floor|\d+\s*feet|డాబా|అంతస్తు|छत|गले|कमर|सीने)/iu);
    waterLevel = m ? m[0] : 'Elevated water reported';
  } else if (category === 'FLOOD') {
    waterLevel = 'Flooding mentioned (exact depth not stated)';
  }

  const structuralDanger = /(collapse|collapsed|crack|falling|trapped|fire|gas|కూలి|మంట|मलबे|गिर|आग)/iu.test(message);

  // Compute explainable priority score (0-100)
  let score = 35;
  const riskIndicators: string[] = [];

  if (category === 'TRAPPED' || category === 'FIRE') {
    score += 35;
    riskIndicators.push(`High-hazard category: ${category}`);
  } else if (category === 'MEDICAL' || category === 'FLOOD' || category === 'LANDSLIDE') {
    score += 25;
    riskIndicators.push(`Active hazard category: ${category}`);
  } else if (category === 'SHELTER_NEED' || category === 'FOOD_WATER') {
    score += 12;
    riskIndicators.push(`Sustainment need: ${category}`);
  }

  if (injuriesReported) {
    score += 20;
    riskIndicators.push(`Medical/injury terms detected: ${injuriesReported}`);
  }
  if (structuralDanger) {
    score += 15;
    riskIndicators.push('Structural collapse, entrapment, or fire/gas risk mentioned');
  }
  if (waterLevel && /(neck|roof|terrace|chest|second floor|డాబా|छत)/iu.test(waterLevel)) {
    score += 15;
    riskIndicators.push(`Severe water level indicator: ${waterLevel}`);
  }
  if (peopleAffected && peopleAffected >= 5) {
    score += 10;
    riskIndicators.push(`Multiple people affected (${peopleAffected})`);
  } else if (peopleAffected && peopleAffected >= 1) {
    score += 5;
    riskIndicators.push(`People affected count stated (${peopleAffected})`);
  }
  if (/(elderly|child|baby|infant|pregnant|disabled|వృద్ధులు|పిల్లలు|గర్భిణి|बच्चे|बुजुर्ग|गर्भवती)/iu.test(message)) {
    score += 12;
    riskIndicators.push('Vulnerable individuals mentioned (children/elderly/pregnant)');
  }

  score = Math.min(100, Math.max(10, score));
  const urgencyLevel: UrgencyLevel =
    score >= 80 ? 'CRITICAL' : score >= 60 ? 'HIGH' : score >= 40 ? 'MEDIUM' : 'LOW';

  const missingFields: string[] = [];
  if (!hasGpsCoordinates && !extractedLocation) missingFields.push('Precise location / landmark');
  if (peopleAffected === null) missingFields.push('Number of people affected');
  if (!injuriesReported) missingFields.push('Medical or injury status');

  const explanation =
    riskIndicators.length > 0
      ? `Rule-based offline triage scored ${score}/100 (${urgencyLevel}) based on: ${riskIndicators.join('; ')}.`
      : `Baseline triage scored ${score}/100 (${urgencyLevel}); limited specific hazard keywords detected in original message.`;

  return {
    original_message: message,
    detected_language: detectedLang,
    category,
    people_affected: peopleAffected,
    injuries_reported: injuriesReported,
    water_level_indicator: waterLevel,
    structural_danger: structuralDanger,
    extracted_location_text: extractedLocation,
    urgency_score: score,
    urgency_level: urgencyLevel,
    risk_indicators: riskIndicators,
    missing_fields: missingFields,
    explanation,
    ai_engine_mode: 'RULE_BASED_OFFLINE',
    human_review_notice: HUMAN_NOTICE,
  };
}

export async function analyzeEmergencyMessage(params: {
  message: string;
  languageHint?: SupportedLanguage;
  hasGpsCoordinates?: boolean;
  preferOffline?: boolean;
}): Promise<AiAnalysisResult> {
  const baseline = analyzeRuleBasedOffline(
    params.message,
    params.languageHint ?? 'en',
    Boolean(params.hasGpsCoordinates)
  );

  if (params.preferOffline || !process.env.GEMINI_API_KEY) {
    return baseline;
  }

  try {
    const ai = new GoogleGenAI({
      apiKey: process.env.GEMINI_API_KEY,
      httpOptions: { headers: { 'User-Agent': 'aistudio-build' } },
    });

    const interactionPromise = ai.interactions.create({
      model: 'gemini-4-hydrogen',
      store: false,
      system_instruction:
        'You are an emergency triage extraction engine for English, Telugu, and Hindi SOS messages. ' +
        'Extract ONLY facts explicitly stated in the user message. NEVER invent or guess missing people counts, injuries, or GPS coordinates. ' +
        'If a field is not explicitly mentioned, return null for it and list it in missing_fields. ' +
        'Provide a transparent, explainable urgency score (0-100) and concise risk_indicators.',
      input: `Language hint: ${params.languageHint ?? 'en'}. Has GPS coordinates: ${Boolean(params.hasGpsCoordinates)}. Message: """${params.message}"""`,
      response_format: {
        type: 'text',
        mime_type: 'application/json',
        schema: {
          type: 'object',
          properties: {
            detected_language: { type: 'string', enum: ['en', 'te', 'hi'] },
            category: {
              type: 'string',
              enum: ['FLOOD', 'MEDICAL', 'TRAPPED', 'FIRE', 'LANDSLIDE', 'SHELTER_NEED', 'FOOD_WATER', 'OTHER'],
            },
            people_affected: { type: ['integer', 'null'] },
            injuries_reported: { type: ['string', 'null'] },
            water_level_indicator: { type: ['string', 'null'] },
            structural_danger: { type: 'boolean' },
            extracted_location_text: { type: ['string', 'null'] },
            urgency_score: { type: 'integer' },
            urgency_level: { type: 'string', enum: ['CRITICAL', 'HIGH', 'MEDIUM', 'LOW'] },
            risk_indicators: { type: 'array', items: { type: 'string' } },
            missing_fields: { type: 'array', items: { type: 'string' } },
            explanation: { type: 'string' },
          },
          required: [
            'detected_language',
            'category',
            'structural_danger',
            'urgency_score',
            'urgency_level',
            'risk_indicators',
            'missing_fields',
            'explanation',
          ],
        },
      },
    });

    const timeoutPromise = new Promise<never>((_, reject) =>
      setTimeout(() => reject(new Error('Gemini cloud AI timeout')), 5000)
    );
    const interaction = await Promise.race([interactionPromise, timeoutPromise]);

    const parsed = JSON.parse(interaction.output_text || '{}') as Partial<AiAnalysisResult>;
    const score = Math.min(100, Math.max(10, Number(parsed.urgency_score ?? baseline.urgency_score)));
    return {
      original_message: params.message,
      detected_language: (parsed.detected_language as SupportedLanguage) || baseline.detected_language,
      category: (parsed.category as EmergencyCategory) || baseline.category,
      people_affected: parsed.people_affected ?? baseline.people_affected,
      injuries_reported: parsed.injuries_reported ?? null,
      water_level_indicator: parsed.water_level_indicator ?? null,
      structural_danger: Boolean(parsed.structural_danger ?? baseline.structural_danger),
      extracted_location_text: parsed.extracted_location_text ?? baseline.extracted_location_text,
      urgency_score: score,
      urgency_level: (parsed.urgency_level as UrgencyLevel) || baseline.urgency_level,
      risk_indicators: Array.isArray(parsed.risk_indicators) ? parsed.risk_indicators : baseline.risk_indicators,
      missing_fields: Array.isArray(parsed.missing_fields) ? parsed.missing_fields : baseline.missing_fields,
      explanation: parsed.explanation || baseline.explanation,
      ai_engine_mode: 'GEMINI_CLOUD_ASSISTED',
      human_review_notice: HUMAN_NOTICE,
    };
  } catch {
    return baseline;
  }
}
