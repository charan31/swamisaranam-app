// The pooja can be read in six languages. The chants are typed in Telugu script (lib/pooja-data); for the
// other languages they are written letter by letter in that language's script, which keeps the Sanskrit and
// Telugu words exactly as recited. Step titles and instructions are translated below.
// Draft translations: have a native speaker check them before release.
import { FIXED_EN, type Bi } from './pooja-data';

export type PoojaLang = 'en' | 'te' | 'ta' | 'kn' | 'ml' | 'hi';

// label: in its own script; name: in English; short: for the small language button.
export const POOJA_LANGS: { id: PoojaLang; label: string; name: string; short: string }[] = [
  { id: 'te', label: 'తెలుగు', name: 'Telugu', short: 'తె' },
  { id: 'en', label: 'English', name: 'English', short: 'EN' },
  { id: 'ta', label: 'தமிழ்', name: 'Tamil', short: 'த' },
  { id: 'kn', label: 'ಕನ್ನಡ', name: 'Kannada', short: 'ಕ' },
  { id: 'ml', label: 'മലയാളം', name: 'Malayalam', short: 'മ' },
  { id: 'hi', label: 'हिन्दी', name: 'Hindi', short: 'हि' },
];

export const isPoojaLang = (v: unknown): v is PoojaLang => POOJA_LANGS.some((l) => l.id === v);
export const langLabel = (id: PoojaLang) => POOJA_LANGS.find((l) => l.id === id)!.label;

const TE0 = 0x0c00;
const TE1 = 0x0c7f;
const isTe = (c: number) => c >= TE0 && c <= TE1;

// Kannada, Malayalam and Devanagari follow the same layout as Telugu, so most letters are a fixed offset away.
const OFFSET: Partial<Record<PoojaLang, number>> = { kn: 0x80, ml: 0x100, hi: -0x300 };

// Hindi has no short e and o in everyday writing: use the long letters.
const HI_FIX: Record<number, string> = { 0x0c0e: 'ए', 0x0c12: 'ओ', 0x0c46: 'े', 0x0c4a: 'ो' };

// Tamil has fewer consonants: aspirated and voiced letters use the nearest Tamil letter.
const TA_CONS: Record<string, string> = {
  క: 'க', ఖ: 'க', గ: 'க', ఘ: 'க', ఙ: 'ங',
  చ: 'ச', ఛ: 'ச', జ: 'ஜ', ఝ: 'ஜ', ఞ: 'ஞ',
  ట: 'ட', ఠ: 'ட', డ: 'ட', ఢ: 'ட', ణ: 'ண',
  త: 'த', థ: 'த', ద: 'த', ధ: 'த', న: 'ந',
  ప: 'ப', ఫ: 'ப', బ: 'ப', భ: 'ப', మ: 'ம',
  య: 'ய', ర: 'ர', ఱ: 'ற', ల: 'ல', ళ: 'ள', వ: 'வ',
  శ: 'ஶ', ష: 'ஷ', స: 'ஸ', హ: 'ஹ',
};
const TA_OTHER: Record<string, string> = {
  అ: 'அ', ఆ: 'ஆ', ఇ: 'இ', ఈ: 'ஈ', ఉ: 'உ', ఊ: 'ஊ', ఋ: 'ரு', ౠ: 'ரூ',
  ఎ: 'எ', ఏ: 'ஏ', ఐ: 'ஐ', ఒ: 'ஒ', ఓ: 'ஓ', ఔ: 'ஔ',
  'ా': 'ா', 'ి': 'ி', 'ీ': 'ீ', 'ు': 'ு', 'ూ': 'ூ', 'ృ': '்ரு', 'ౄ': '்ரூ',
  'ె': 'ெ', 'ే': 'ே', 'ై': 'ை', 'ొ': 'ொ', 'ో': 'ோ', 'ౌ': 'ௌ',
  '్': '்', 'ం': 'ம்', 'ః': 'ஃ', 'ఁ': 'ம்',
};

// English: a plain spelling without accents, as devotees usually write the chants.
const EN_CONS: Record<string, string> = {
  క: 'k', ఖ: 'kh', గ: 'g', ఘ: 'gh', ఙ: 'ng',
  చ: 'ch', ఛ: 'chh', జ: 'j', ఝ: 'jh', ఞ: 'ny',
  ట: 't', ఠ: 'th', డ: 'd', ఢ: 'dh', ణ: 'n',
  త: 't', థ: 'th', ద: 'd', ధ: 'dh', న: 'n',
  ప: 'p', ఫ: 'ph', బ: 'b', భ: 'bh', మ: 'm',
  య: 'y', ర: 'r', ఱ: 'r', ల: 'l', ళ: 'l', వ: 'v',
  శ: 'sh', ష: 'sh', స: 's', హ: 'h',
};
const EN_VOWEL: Record<string, string> = {
  అ: 'a', ఆ: 'aa', ఇ: 'i', ఈ: 'ee', ఉ: 'u', ఊ: 'oo', ఋ: 'ru', ౠ: 'roo',
  ఎ: 'e', ఏ: 'e', ఐ: 'ai', ఒ: 'o', ఓ: 'o', ఔ: 'au',
};
const EN_SIGN: Record<string, string> = {
  'ా': 'aa', 'ి': 'i', 'ీ': 'ee', 'ు': 'u', 'ూ': 'oo', 'ృ': 'ru', 'ౄ': 'roo',
  'ె': 'e', 'ే': 'e', 'ై': 'ai', 'ొ': 'o', 'ో': 'o', 'ౌ': 'au',
};
// Before these, the anusvara sounds as n (Ganga, Shankara); elsewhere as m (Om, Swaminam).
const NASAL_N = new Set('కఖగఘచఛజఝటఠడఢతథదధ');

function toEnglish(s: string): string {
  const ch = [...s];
  let out = '';
  for (let i = 0; i < ch.length; i++) {
    const c = ch[i];
    if (EN_CONS[c]) {
      out += EN_CONS[c];
      const nx = ch[i + 1];
      if (nx === '్') i++;
      else if (EN_SIGN[nx]) {
        out += EN_SIGN[nx];
        i++;
      } else out += 'a';
    } else if (EN_VOWEL[c]) out += EN_VOWEL[c];
    else if (c === 'ం' || c === 'ఁ') out += NASAL_N.has(ch[i + 1] ?? '') ? 'n' : 'm';
    else if (c === 'ః') out += 'h';
    else if (c === '\u200c' || c === '\u200d') continue;
    else out += c;
  }
  // Om is written with a capital O, and Sri and Swami the familiar way ("Om Sri Swamiye", not "om shree svaamiye").
  return out.replace(/\bom\b/g, 'Om').replace(/\bshree\b/g, 'Sri').replace(/\bsvaami/g, 'Swami').replace(/svaami/g, 'swami');
}

// In Tamil the anusvara is written as the nasal of the consonant that follows it (சங்கர, ஶாந்தி).
const TA_NASAL: [string, string][] = [
  ['కఖగఘ', 'ங்'],
  ['చఛజఝ', 'ஞ்'],
  ['టఠడఢ', 'ண்'],
  ['తథదధ', 'ந்'],
];

function toTamil(s: string): string {
  const ch = [...s];
  return ch
    .map((c, i) => {
      if (c === 'ం') {
        const nx = ch[i + 1] ?? '';
        const hit = nx ? TA_NASAL.find(([set]) => set.includes(nx)) : undefined;
        if (hit) return hit[1];
      }
      return TA_CONS[c] ?? TA_OTHER[c] ?? c;
    })
    .join('');
}

/** A chant line, typed in Telugu, written in the script of the chosen language. */
export function script(line: string, lang: PoojaLang): string {
  if (lang === 'te' || !line) return line;
  if (lang === 'en') return FIXED_EN.get(line) ?? toEnglish(line);
  if (lang === 'ta') return toTamil(line);
  const off = OFFSET[lang]!;
  let out = '';
  for (const c of line) {
    const code = c.codePointAt(0)!;
    if (!isTe(code)) out += c;
    else if (lang === 'hi' && HI_FIX[code]) out += HI_FIX[code];
    else out += String.fromCodePoint(code + off);
  }
  return out;
}

type Four = { ta: string; kn: string; ml: string; hi: string };

/** Step titles and instructions, keyed by the English text in lib/pooja-data. */
const TR: Record<string, Four> = {
  'Full pooja': { ta: 'முழு பூஜை', kn: 'ಪೂರ್ಣ ಪೂಜೆ', ml: 'പൂർണ്ണ പൂജ', hi: 'पूर्ण पूजा' },
  Ganesha: { ta: 'கணேசர்', kn: 'ಗಣೇಶ', ml: 'ഗണേശൻ', hi: 'गणेश' },
  Subramanya: { ta: 'சுப்பிரமணியர்', kn: 'ಸುಬ್ರಹ್ಮಣ್ಯ', ml: 'സുബ്രഹ്മണ്യൻ', hi: 'सुब्रह्मण्य' },
  Ayyappa: { ta: 'ஐயப்பன்', kn: 'ಅಯ್ಯಪ್ಪ', ml: 'അയ്യപ്പൻ', hi: 'अय्यप्पा' },
  Lakshmi: { ta: 'லட்சுமி', kn: 'ಲಕ್ಷ್ಮೀ', ml: 'ലക്ഷ്മി', hi: 'लक्ष्मी' },

  'Getting ready': { ta: 'தயாராகுதல்', kn: 'ಸಿದ್ಧತೆ', ml: 'ഒരുക്കം', hi: 'तैयारी' },
  'Prepare the altar': { ta: 'பூஜை மேடையைத் தயார் செய்யுங்கள்', kn: 'ಪೂಜಾ ಮಂಟಪವನ್ನು ಸಿದ್ಧಪಡಿಸಿ', ml: 'പൂജാപീഠം ഒരുക്കുക', hi: 'पूजा स्थान तैयार करें' },
  "Clean Swami's picture, decorate it with vibhuti, sandal and kumkum, and put a flower garland on it.": {
    ta: 'சுவாமியின் படத்தைச் சுத்தம் செய்து, விபூதி, சந்தனம், குங்குமத்தால் அலங்கரித்து, பூமாலை அணிவியுங்கள்.',
    kn: 'ಸ್ವಾಮಿಯ ಚಿತ್ರವನ್ನು ಶುಚಿಗೊಳಿಸಿ, ವಿಭೂತಿ, ಗಂಧ, ಕುಂಕುಮದಿಂದ ಅಲಂಕರಿಸಿ, ಹೂವಿನ ಹಾರ ಹಾಕಿ.',
    ml: 'സ്വാമിയുടെ ചിത്രം വൃത്തിയാക്കി, ഭസ്മം, ചന്ദനം, കുങ്കുമം എന്നിവ കൊണ്ട് അലങ്കരിച്ച്, പൂമാല ചാർത്തുക.',
    hi: 'स्वामी के चित्र को साफ़ करें, विभूति, चंदन और कुमकुम से सजाएँ, और फूलों की माला पहनाएँ।',
  },
  'Opening prayer': { ta: 'தொடக்கப் பிரார்த்தனை', kn: 'ಆರಂಭ ಪ್ರಾರ್ಥನೆ', ml: 'ആരംഭ പ്രാർത്ഥന', hi: 'आरंभ प्रार्थना' },
  'Begin the pooja with this sloka. After the prayer, light the lamp.': {
    ta: 'இந்த சுலோகத்துடன் பூஜையைத் தொடங்குங்கள். பிரார்த்தனைக்குப் பின் விளக்கேற்றுங்கள்.',
    kn: 'ಈ ಶ್ಲೋಕದೊಂದಿಗೆ ಪೂಜೆಯನ್ನು ಆರಂಭಿಸಿ. ಪ್ರಾರ್ಥನೆಯ ನಂತರ ದೀಪ ಹಚ್ಚಿ.',
    ml: 'ഈ ശ്ലോകത്തോടെ പൂജ തുടങ്ങുക. പ്രാർത്ഥനയ്ക്കു ശേഷം വിളക്ക് കൊളുത്തുക.',
    hi: 'इस श्लोक से पूजा आरंभ करें। प्रार्थना के बाद दीपक जलाएँ।',
  },
  Achamanam: { ta: 'ஆசமனம்', kn: 'ಆಚಮನ', ml: 'ആചമനം', hi: 'आचमन' },
  'Achamanam serves to purify your thoughts, calm your emotions and focus your mind on prayer.': {
    ta: 'ஆசமனம் உங்கள் எண்ணங்களைத் தூய்மைப்படுத்தி, உணர்ச்சிகளை அமைதிப்படுத்தி, மனதைப் பிரார்த்தனையில் ஒருமுகப்படுத்துகிறது.',
    kn: 'ಆಚಮನವು ನಿಮ್ಮ ಆಲೋಚನೆಗಳನ್ನು ಶುದ್ಧಗೊಳಿಸಿ, ಭಾವನೆಗಳನ್ನು ಶಾಂತಗೊಳಿಸಿ, ಮನಸ್ಸನ್ನು ಪ್ರಾರ್ಥನೆಯಲ್ಲಿ ಕೇಂದ್ರೀಕರಿಸುತ್ತದೆ.',
    ml: 'ആചമനം നിങ്ങളുടെ ചിന്തകളെ ശുദ്ധീകരിക്കുകയും വികാരങ്ങളെ ശാന്തമാക്കുകയും മനസ്സിനെ പ്രാർത്ഥനയിൽ ഏകാഗ്രമാക്കുകയും ചെയ്യുന്നു.',
    hi: 'आचमन आपके विचारों को शुद्ध करता है, भावनाओं को शांत करता है और मन को प्रार्थना में एकाग्र करता है।',
  },
  'Pour water from the glass into your palm with a spoon and sip it with each of the first three names. Wash your hand, then say the rest.': {
    ta: 'கரண்டியால் உள்ளங்கையில் நீர் விட்டு, முதல் மூன்று நாமங்களுக்கும் ஒவ்வொரு முறை அருந்துங்கள். கையைக் கழுவி, மீதியைச் சொல்லுங்கள்.',
    kn: 'ಚಮಚದಿಂದ ಅಂಗೈಗೆ ನೀರು ಹಾಕಿ, ಮೊದಲ ಮೂರು ನಾಮಗಳಲ್ಲಿ ಪ್ರತಿಯೊಂದಕ್ಕೂ ಕುಡಿಯಿರಿ. ಕೈ ತೊಳೆದು, ಉಳಿದವನ್ನು ಹೇಳಿ.',
    ml: 'സ്പൂൺ കൊണ്ട് ഉള്ളംകയ്യിൽ വെള്ളം ഒഴിച്ച്, ആദ്യത്തെ മൂന്ന് നാമങ്ങൾക്കും ഓരോ തവണ കുടിക്കുക. കൈ കഴുകി ബാക്കി ചൊല്ലുക.',
    hi: 'चम्मच से हथेली में जल लें और पहले तीन नामों में से हर एक के साथ उसे पिएँ। हाथ धोकर बाकी पढ़ें।',
  },
  'Take a little water in the right palm and sip it with each of the first three names. Then say the rest.': {
    ta: 'வலது உள்ளங்கையில் சிறிது நீர் எடுத்து, முதல் மூன்று நாமங்களுக்கும் ஒவ்வொரு முறை அருந்துங்கள். பின் மீதியைச் சொல்லுங்கள்.',
    kn: 'ಬಲ ಅಂಗೈಯಲ್ಲಿ ಸ್ವಲ್ಪ ನೀರು ತೆಗೆದುಕೊಂಡು, ಮೊದಲ ಮೂರು ನಾಮಗಳಲ್ಲಿ ಪ್ರತಿಯೊಂದಕ್ಕೂ ಕುಡಿಯಿರಿ. ನಂತರ ಉಳಿದವನ್ನು ಹೇಳಿ.',
    ml: 'വലത് ഉള്ളംകയ്യിൽ അല്പം വെള്ളമെടുത്ത്, ആദ്യത്തെ മൂന്ന് നാമങ്ങൾക്കും ഓരോ തവണ കുടിക്കുക. പിന്നെ ബാക്കി ചൊല്ലുക.',
    hi: 'दाहिनी हथेली में थोड़ा जल लें और पहले तीन नामों में से हर एक के साथ पिएँ। फिर बाकी पढ़ें।',
  },

  'Ganapati pooja': { ta: 'கணபதி பூஜை', kn: 'ಗಣಪತಿ ಪೂಜೆ', ml: 'ഗണപതി പൂജ', hi: 'गणपति पूजा' },
  'Ganapati dhyanam': { ta: 'கணபதி தியானம்', kn: 'ಗಣಪತಿ ಧ್ಯಾನ', ml: 'ഗണപതി ധ്യാനം', hi: 'गणपति ध्यान' },
  'Hold flowers and akshintalu in your hands and meditate on Ganapati.': {
    ta: 'கைகளில் பூவும் அட்சதையும் எடுத்துக்கொண்டு கணபதியைத் தியானியுங்கள்.',
    kn: 'ಕೈಯಲ್ಲಿ ಹೂವು ಮತ್ತು ಅಕ್ಷತೆ ಹಿಡಿದು ಗಣಪತಿಯನ್ನು ಧ್ಯಾನಿಸಿ.',
    ml: 'കൈകളിൽ പൂവും അക്ഷതവും എടുത്ത് ഗണപതിയെ ധ്യാനിക്കുക.',
    hi: 'हाथों में फूल और अक्षत लेकर गणपति का ध्यान करें।',
  },
  "Place the flowers and akshintalu at Ganapati's feet and bow.": {
    ta: 'பூவையும் அட்சதையையும் கணபதியின் பாதங்களில் வைத்து வணங்குங்கள்.',
    kn: 'ಹೂವು ಮತ್ತು ಅಕ್ಷತೆಯನ್ನು ಗಣಪತಿಯ ಪಾದಗಳಲ್ಲಿ ಇಟ್ಟು ನಮಸ್ಕರಿಸಿ.',
    ml: 'പൂവും അക്ഷതവും ഗണപതിയുടെ പാദങ്ങളിൽ വെച്ച് നമസ്കരിക്കുക.',
    hi: 'फूल और अक्षत गणपति के चरणों में रखकर प्रणाम करें।',
  },
  'Avahanam and padyam': { ta: 'ஆவாஹனம், பாத்யம்', kn: 'ಆವಾಹನ ಮತ್ತು ಪಾದ್ಯ', ml: 'ആവാഹനവും പാദ്യവും', hi: 'आवाहन और पाद्य' },
  'Offer each with its line.': {
    ta: 'ஒவ்வொன்றையும் அதன் வரியுடன் சமர்ப்பியுங்கள்.',
    kn: 'ಪ್ರತಿಯೊಂದನ್ನು ಅದರ ಸಾಲಿನೊಂದಿಗೆ ಅರ್ಪಿಸಿ.',
    ml: 'ഓരോന്നും അതിന്റെ വരിയോടൊപ്പം സമർപ്പിക്കുക.',
    hi: 'हर एक को उसकी पंक्ति के साथ अर्पित करें।',
  },
  "With a flower or a betel leaf, sprinkle water on Ganapati's feet.": {
    ta: 'ஒரு பூ அல்லது வெற்றிலையால் கணபதியின் பாதங்களில் நீர் தெளியுங்கள்.',
    kn: 'ಹೂವು ಅಥವಾ ವೀಳ್ಯದೆಲೆಯಿಂದ ಗಣಪತಿಯ ಪಾದಗಳಿಗೆ ನೀರು ಚಿಮುಕಿಸಿ.',
    ml: 'ഒരു പൂവോ വെറ്റിലയോ കൊണ്ട് ഗണപതിയുടെ പാദങ്ങളിൽ വെള്ളം തളിക്കുക.',
    hi: 'फूल या पान के पत्ते से गणपति के चरणों पर जल छिड़कें।',
  },
  'Ganapati Ashtottara Shatanamavali': {
    ta: 'கணபதி அஷ்டோத்தர சதநாமாவளி',
    kn: 'ಗಣಪತಿ ಅಷ್ಟೋತ್ತರ ಶತನಾಮಾವಳಿ',
    ml: 'ഗണപതി അഷ്ടോത്തര ശതനാമാവലി',
    hi: 'गणपति अष्टोत्तर शतनामावली',
  },
  'Offer a flower or akshintalu with each name.': {
    ta: 'ஒவ்வொரு நாமத்துடனும் ஒரு பூ அல்லது அட்சதை சமர்ப்பியுங்கள்.',
    kn: 'ಪ್ರತಿ ನಾಮದೊಂದಿಗೆ ಒಂದು ಹೂವು ಅಥವಾ ಅಕ್ಷತೆ ಅರ್ಪಿಸಿ.',
    ml: 'ഓരോ നാമത്തോടൊപ്പവും ഒരു പൂവോ അക്ഷതമോ സമർപ്പിക്കുക.',
    hi: 'हर नाम के साथ एक फूल या अक्षत अर्पित करें।',
  },

  'Subrahmanya Swamy pooja': { ta: 'சுப்பிரமணிய சுவாமி பூஜை', kn: 'ಸುಬ್ರಹ್ಮಣ್ಯ ಸ್ವಾಮಿ ಪೂಜೆ', ml: 'സുബ്രഹ്മണ്യ സ്വാമി പൂജ', hi: 'सुब्रह्मण्य स्वामी पूजा' },
  'Subrahmanya dhyanam': { ta: 'சுப்பிரமணிய தியானம்', kn: 'ಸುಬ್ರಹ್ಮಣ್ಯ ಧ್ಯಾನ', ml: 'സുബ്രഹ്മണ്യ ധ്യാനം', hi: 'सुब्रह्मण्य ध्यान' },
  'Meditate on Subrahmanya Swamy with this sloka.': {
    ta: 'இந்த சுலோகத்துடன் சுப்பிரமணிய சுவாமியைத் தியானியுங்கள்.',
    kn: 'ಈ ಶ್ಲೋಕದೊಂದಿಗೆ ಸುಬ್ರಹ್ಮಣ್ಯ ಸ್ವಾಮಿಯನ್ನು ಧ್ಯಾನಿಸಿ.',
    ml: 'ഈ ശ്ലോകത്തോടെ സുബ്രഹ്മണ്യ സ്വാമിയെ ധ്യാനിക്കുക.',
    hi: 'इस श्लोक से सुब्रह्मण्य स्वामी का ध्यान करें।',
  },
  'Subrahmanya Ashtottara Shatanamavali': {
    ta: 'சுப்பிரமணிய அஷ்டோத்தர சதநாமாவளி',
    kn: 'ಸುಬ್ರಹ್ಮಣ್ಯ ಅಷ್ಟೋತ್ತರ ಶತನಾಮಾವಳಿ',
    ml: 'സുബ്രഹ്മണ്യ അഷ്ടോത്തര ശതനാമാവലി',
    hi: 'सुब्रह्मण्य अष्टोत्तर शतनामावली',
  },

  'Swami Ayyappa pooja': { ta: 'சுவாமி ஐயப்பன் பூஜை', kn: 'ಸ್ವಾಮಿ ಅಯ್ಯಪ್ಪ ಪೂಜೆ', ml: 'സ്വാമി അയ്യപ്പ പൂജ', hi: 'स्वामी अय्यप्पा पूजा' },
  'Ayyappa dhyanam': { ta: 'ஐயப்பன் தியானம்', kn: 'ಅಯ್ಯಪ್ಪ ಧ್ಯಾನ', ml: 'അയ്യപ്പ ധ്യാനം', hi: 'अय्यप्पा ध्यान' },
  'Meditate on Swami Ayyappa with this sloka.': {
    ta: 'இந்த சுலோகத்துடன் சுவாமி ஐயப்பனைத் தியானியுங்கள்.',
    kn: 'ಈ ಶ್ಲೋಕದೊಂದಿಗೆ ಸ್ವಾಮಿ ಅಯ್ಯಪ್ಪನನ್ನು ಧ್ಯಾನಿಸಿ.',
    ml: 'ഈ ശ്ലോകത്തോടെ സ്വാമി അയ്യപ്പനെ ധ്യാനിക്കുക.',
    hi: 'इस श्लोक से स्वामी अय्यप्पा का ध्यान करें।',
  },
  'Anga pooja': { ta: 'அங்க பூஜை', kn: 'ಅಂಗ ಪೂಜೆ', ml: 'അംഗ പൂജ', hi: 'अंग पूजा' },
  "Offer a flower to each part of Swami's form, from the feet up, with its line.": {
    ta: 'பாதம் முதல் மேல்நோக்கி, சுவாமியின் ஒவ்வொரு அங்கத்திற்கும் அதன் வரியுடன் ஒரு பூ சமர்ப்பியுங்கள்.',
    kn: 'ಪಾದದಿಂದ ಮೇಲಕ್ಕೆ, ಸ್ವಾಮಿಯ ಪ್ರತಿ ಅಂಗಕ್ಕೂ ಅದರ ಸಾಲಿನೊಂದಿಗೆ ಒಂದು ಹೂವು ಅರ್ಪಿಸಿ.',
    ml: 'പാദം മുതൽ മുകളിലേക്ക്, സ്വാമിയുടെ ഓരോ അംഗത്തിനും അതിന്റെ വരിയോടൊപ്പം ഒരു പൂവ് സമർപ്പിക്കുക.',
    hi: 'चरणों से ऊपर की ओर, स्वामी के हर अंग को उसकी पंक्ति के साथ एक फूल अर्पित करें।',
  },
  'Ayyappa Ashtottara Shatanamavali': {
    ta: 'ஐயப்பன் அஷ்டோத்தர சதநாமாவளி',
    kn: 'ಅಯ್ಯಪ್ಪ ಅಷ್ಟೋತ್ತರ ಶತನಾಮಾವಳಿ',
    ml: 'അയ്യപ്പ അഷ്ടോത്തര ശതനാമാവലി',
    hi: 'अय्यप्पा अष्टोत्तर शतनामावली',
  },
  Dhoopam: { ta: 'தூபம்', kn: 'ಧೂಪ', ml: 'ധൂപം', hi: 'धूप' },
  'Show incense to Swami.': {
    ta: 'சுவாமிக்கு ஊதுபத்தி காட்டுங்கள்.',
    kn: 'ಸ್ವಾಮಿಗೆ ಊದುಬತ್ತಿ ತೋರಿಸಿ.',
    ml: 'സ്വാമിക്ക് ചന്ദനത്തിരി കാണിക്കുക.',
    hi: 'स्वामी को अगरबत्ती दिखाएँ।',
  },
  Deepam: { ta: 'தீபம்', kn: 'ದೀಪ', ml: 'ദീപം', hi: 'दीप' },
  'Show the lamp to Swami.': {
    ta: 'சுவாமிக்கு தீபம் காட்டுங்கள்.',
    kn: 'ಸ್ವಾಮಿಗೆ ದೀಪ ತೋರಿಸಿ.',
    ml: 'സ്വാമിക്ക് ദീപം കാണിക്കുക.',
    hi: 'स्वामी को दीपक दिखाएँ।',
  },
  Naivedyam: { ta: 'நைவேத்தியம்', kn: 'ನೈವೇದ್ಯ', ml: 'നൈവേദ്യം', hi: 'नैवेद्य' },
  'Place fruit, a broken coconut or payasam before Swami and recite the following.': {
    ta: 'பழம், உடைத்த தேங்காய் அல்லது பாயசத்தை சுவாமி முன் வைத்து, பின்வருவதைச் சொல்லுங்கள்.',
    kn: 'ಹಣ್ಣು, ಒಡೆದ ತೆಂಗಿನಕಾಯಿ ಅಥವಾ ಪಾಯಸವನ್ನು ಸ್ವಾಮಿಯ ಮುಂದೆ ಇಟ್ಟು, ಕೆಳಗಿನದನ್ನು ಹೇಳಿ.',
    ml: 'പഴം, ഉടച്ച തേങ്ങ അല്ലെങ്കിൽ പായസം സ്വാമിയുടെ മുന്നിൽ വെച്ച്, താഴെയുള്ളത് ചൊല്ലുക.',
    hi: 'फल, फोड़ा हुआ नारियल या पायसम स्वामी के सामने रखें और नीचे दिया पाठ पढ़ें।',
  },

  'Sharanu ghosha and stotras': { ta: 'சரண கோஷம், ஸ்தோத்திரங்கள்', kn: 'ಶರಣು ಘೋಷ ಮತ್ತು ಸ್ತೋತ್ರಗಳು', ml: 'ശരണം വിളിയും സ്തോത്രങ്ങളും', hi: 'शरण घोष और स्तोत्र' },
  'Sri Ayyappa Swamy Sharanu Ghosha': {
    ta: 'ஸ்ரீ ஐயப்ப சுவாமி சரண கோஷம்',
    kn: 'ಶ್ರೀ ಅಯ್ಯಪ್ಪ ಸ್ವಾಮಿ ಶರಣು ಘೋಷ',
    ml: 'ശ്രീ അയ്യപ്പ സ്വാമി ശരണം വിളി',
    hi: 'श्री अय्यप्पा स्वामी शरण घोष',
  },
  'Chant each line aloud.': {
    ta: 'ஒவ்வொரு வரியையும் உரக்கச் சொல்லுங்கள்.',
    kn: 'ಪ್ರತಿ ಸಾಲನ್ನು ಗಟ್ಟಿಯಾಗಿ ಹೇಳಿ.',
    ml: 'ഓരോ വരിയും ഉറക്കെ ചൊല്ലുക.',
    hi: 'हर पंक्ति ज़ोर से बोलें।',
  },
  'Bhutanatha Stotra Ratnavali': { ta: 'பூதநாத ஸ்தோத்திர ரத்னாவளி', kn: 'ಭೂತನಾಥ ಸ್ತೋತ್ರ ರತ್ನಾವಳಿ', ml: 'ഭൂതനാഥ സ്തോത്ര രത്നാവലി', hi: 'भूतनाथ स्तोत्र रत्नावली' },
  'Recite each verse, then the refrain.': {
    ta: 'ஒவ்வொரு பாடலையும் சொல்லி, பின் பல்லவியைச் சொல்லுங்கள்.',
    kn: 'ಪ್ರತಿ ಪದ್ಯವನ್ನು ಹೇಳಿ, ನಂತರ ಪಲ್ಲವಿಯನ್ನು ಹೇಳಿ.',
    ml: 'ഓരോ ശ്ലോകവും ചൊല്ലി, പിന്നെ പല്ലവി ചൊല്ലുക.',
    hi: 'हर श्लोक पढ़ें, फिर टेक दोहराएँ।',
  },
  'Namaskara mantram': { ta: 'நமஸ்கார மந்திரம்', kn: 'ನಮಸ್ಕಾರ ಮಂತ್ರ', ml: 'നമസ്കാര മന്ത്രം', hi: 'नमस्कार मंत्र' },
  'Recite and bow to Swami.': {
    ta: 'சொல்லி, சுவாமியை வணங்குங்கள்.',
    kn: 'ಹೇಳಿ, ಸ್ವಾಮಿಗೆ ನಮಸ್ಕರಿಸಿ.',
    ml: 'ചൊല്ലി, സ്വാമിയെ നമസ്കരിക്കുക.',
    hi: 'पढ़ें और स्वामी को प्रणाम करें।',
  },

  'Harathi and closing': { ta: 'ஆரத்தியும் நிறைவும்', kn: 'ಆರತಿ ಮತ್ತು ಸಮಾಪ್ತಿ', ml: 'ആരതിയും സമാപനവും', hi: 'आरती और समापन' },
  Harathi: { ta: 'ஆரத்தி', kn: 'ಆರತಿ', ml: 'ആരതി', hi: 'आरती' },
  Harati: { ta: 'ஆரத்தி', kn: 'ಆರತಿ', ml: 'ആരതി', hi: 'आरती' },
  'Wave the camphor harathi before Swami while singing.': {
    ta: 'பாடிக்கொண்டே சுவாமிக்குக் கற்பூர ஆரத்தி காட்டுங்கள்.',
    kn: 'ಹಾಡುತ್ತಾ ಸ್ವಾಮಿಗೆ ಕರ್ಪೂರದ ಆರತಿ ಬೆಳಗಿ.',
    ml: 'പാടിക്കൊണ്ട് സ്വാമിക്ക് കർപ്പൂര ആരതി ഉഴിയുക.',
    hi: 'गाते हुए स्वामी के सामने कपूर की आरती घुमाएँ।',
  },
  'Show the camphor light in a clockwise circle while chanting.': {
    ta: 'சொல்லிக்கொண்டே கற்பூர ஆரத்தியை வலஞ்சுழியாகச் சுற்றுங்கள்.',
    kn: 'ಹೇಳುತ್ತಾ ಕರ್ಪೂರದ ಆರತಿಯನ್ನು ಪ್ರದಕ್ಷಿಣಾಕಾರವಾಗಿ ಬೆಳಗಿ.',
    ml: 'ചൊല്ലിക്കൊണ്ട് കർപ്പൂര ആരതി വലത്തോട്ട് ചുറ്റിക്കുക.',
    hi: 'पढ़ते हुए कपूर की आरती घड़ी की दिशा में घुमाएँ।',
  },
  Kshamapana: { ta: 'க்ஷமாபணம்', kn: 'ಕ್ಷಮಾಪಣೆ', ml: 'ക്ഷമാപണം', hi: 'क्षमापन' },
  'Ask Swami to forgive any mistakes made in the pooja.': {
    ta: 'பூஜையில் நேர்ந்த தவறுகளை மன்னிக்கும்படி சுவாமியிடம் வேண்டுங்கள்.',
    kn: 'ಪೂಜೆಯಲ್ಲಿ ಆದ ತಪ್ಪುಗಳನ್ನು ಕ್ಷಮಿಸುವಂತೆ ಸ್ವಾಮಿಯನ್ನು ಬೇಡಿ.',
    ml: 'പൂജയിൽ വന്ന തെറ്റുകൾ ക്ഷമിക്കണമെന്ന് സ്വാമിയോട് പ്രാർത്ഥിക്കുക.',
    hi: 'पूजा में हुई किसी भी भूल के लिए स्वामी से क्षमा माँगें।',
  },
  'Theertha prasada viniyogamu': { ta: 'தீர்த்த பிரசாத வினியோகம்', kn: 'ತೀರ್ಥ ಪ್ರಸಾದ ವಿನಿಯೋಗ', ml: 'തീർത്ഥ പ്രസാദ വിനിയോഗം', hi: 'तीर्थ प्रसाद विनियोग' },
  'Recite this, then take the theertham and prasadam.': {
    ta: 'இதைச் சொல்லி, பின் தீர்த்தமும் பிரசாதமும் பெறுங்கள்.',
    kn: 'ಇದನ್ನು ಹೇಳಿ, ನಂತರ ತೀರ್ಥ ಮತ್ತು ಪ್ರಸಾದ ಸ್ವೀಕರಿಸಿ.',
    ml: 'ഇത് ചൊല്ലി, പിന്നെ തീർത്ഥവും പ്രസാദവും സ്വീകരിക്കുക.',
    hi: 'यह पढ़ें, फिर तीर्थ और प्रसाद लें।',
  },
  'Bhajana sharanamulu': { ta: 'பஜனை சரணங்கள்', kn: 'ಭಜನೆ ಶರಣುಗಳು', ml: 'ഭജന ശരണങ്ങൾ', hi: 'भजन शरण' },
  'One person calls the first half and everyone answers with the second.': {
    ta: 'ஒருவர் முதல் பாதியைச் சொல்ல, அனைவரும் இரண்டாம் பாதியால் பதில் சொல்லுங்கள்.',
    kn: 'ಒಬ್ಬರು ಮೊದಲ ಅರ್ಧ ಹೇಳುತ್ತಾರೆ, ಎಲ್ಲರೂ ಎರಡನೇ ಅರ್ಧದಿಂದ ಉತ್ತರಿಸುತ್ತಾರೆ.',
    ml: 'ഒരാൾ ആദ്യപകുതി വിളിക്കുന്നു, എല്ലാവരും രണ്ടാം പകുതി ഏറ്റുവിളിക്കുന്നു.',
    hi: 'एक व्यक्ति पहला आधा बोले और सब दूसरा आधा बोलकर उत्तर दें।',
  },
  'Shanti mantram': { ta: 'சாந்தி மந்திரம்', kn: 'ಶಾಂತಿ ಮಂತ್ರ', ml: 'ശാന്തി മന്ത്രം', hi: 'शांति मंत्र' },
  'End the pooja with this.': {
    ta: 'இதனுடன் பூஜையை நிறைவு செய்யுங்கள்.',
    kn: 'ಇದರೊಂದಿಗೆ ಪೂಜೆಯನ್ನು ಮುಗಿಸಿ.',
    ml: 'ഇതോടെ പൂജ സമാപിക്കുക.',
    hi: 'इससे पूजा समाप्त करें।',
  },

  'Mala mantras': { ta: 'மாலை மந்திரங்கள்', kn: 'ಮಾಲೆ ಮಂತ್ರಗಳು', ml: 'മാല മന്ത്രങ്ങൾ', hi: 'माला मंत्र' },
  'Mala dharana mantram': { ta: 'மாலை தாரண மந்திரம்', kn: 'ಮಾಲಾ ಧಾರಣ ಮಂತ್ರ', ml: 'മാലാധാരണ മന്ത്രം', hi: 'माला धारण मंत्र' },
  'Recited when wearing the mala at the start of the Deeksha.': {
    ta: 'தீட்சையின் தொடக்கத்தில் மாலை அணியும்போது சொல்லப்படுகிறது.',
    kn: 'ದೀಕ್ಷೆಯ ಆರಂಭದಲ್ಲಿ ಮಾಲೆ ಧರಿಸುವಾಗ ಹೇಳುವುದು.',
    ml: 'ദീക്ഷയുടെ തുടക്കത്തിൽ മാല ധരിക്കുമ്പോൾ ചൊല്ലുന്നത്.',
    hi: 'दीक्षा के आरंभ में माला पहनते समय पढ़ा जाता है।',
  },
  'Mala visarjana mantram': { ta: 'மாலை விசர்ஜன மந்திரம்', kn: 'ಮಾಲಾ ವಿಸರ್ಜನ ಮಂತ್ರ', ml: 'മാലാ വിസർജ്ജന മന്ത്രം', hi: 'माला विसर्जन मंत्र' },
  'Recited when removing the mala after returning from the yatra.': {
    ta: 'யாத்திரை முடிந்து திரும்பிய பின் மாலையைக் கழற்றும்போது சொல்லப்படுகிறது.',
    kn: 'ಯಾತ್ರೆಯಿಂದ ಹಿಂತಿರುಗಿದ ನಂತರ ಮಾಲೆ ತೆಗೆಯುವಾಗ ಹೇಳುವುದು.',
    ml: 'യാത്ര കഴിഞ്ഞ് മടങ്ങിയ ശേഷം മാല ഊരുമ്പോൾ ചൊല്ലുന്നത്.',
    hi: 'यात्रा से लौटने के बाद माला उतारते समय पढ़ा जाता है।',
  },

  'Lakshmi pooja': { ta: 'லட்சுமி பூஜை', kn: 'ಲಕ್ಷ್ಮೀ ಪೂಜೆ', ml: 'ലക്ഷ്മി പൂജ', hi: 'लक्ष्मी पूजा' },
  'Offer each upachara in turn: water, cloth, sandal, rice, flowers, incense, lamp, food and betel.': {
    ta: 'ஒவ்வொரு உபசாரத்தையும் வரிசையாகச் சமர்ப்பியுங்கள்: நீர், வஸ்திரம், சந்தனம், அட்சதை, பூ, தூபம், தீபம், நைவேத்தியம், தாம்பூலம்.',
    kn: 'ಪ್ರತಿ ಉಪಚಾರವನ್ನು ಕ್ರಮವಾಗಿ ಅರ್ಪಿಸಿ: ನೀರು, ವಸ್ತ್ರ, ಗಂಧ, ಅಕ್ಷತೆ, ಹೂವು, ಧೂಪ, ದೀಪ, ನೈವೇದ್ಯ, ತಾಂಬೂಲ.',
    ml: 'ഓരോ ഉപചാരവും ക്രമത്തിൽ സമർപ്പിക്കുക: ജലം, വസ്ത്രം, ചന്ദനം, അക്ഷതം, പൂവ്, ധൂപം, ദീപം, നൈവേദ്യം, താംബൂലം.',
    hi: 'हर उपचार क्रम से अर्पित करें: जल, वस्त्र, चंदन, अक्षत, फूल, धूप, दीप, नैवेद्य और तांबूल।',
  },
  'Adanda pooja of Lakshmi': { ta: 'லட்சுமி அங்க பூஜை', kn: 'ಲಕ್ಷ್ಮೀ ಅಂಗ ಪೂಜೆ', ml: 'ലക്ഷ്മി അംഗ പൂജ', hi: 'लक्ष्मी अंग पूजा' },
  'Offer flowers or akshata at each name.': {
    ta: 'ஒவ்வொரு நாமத்திற்கும் பூ அல்லது அட்சதை சமர்ப்பியுங்கள்.',
    kn: 'ಪ್ರತಿ ನಾಮಕ್ಕೆ ಹೂವು ಅಥವಾ ಅಕ್ಷತೆ ಅರ್ಪಿಸಿ.',
    ml: 'ഓരോ നാമത്തിനും പൂവോ അക്ഷതമോ സമർപ്പിക്കുക.',
    hi: 'हर नाम पर फूल या अक्षत अर्पित करें।',
  },
  'The text for this step is not added yet.': {
    ta: 'இந்தப் படியின் உரை இன்னும் சேர்க்கப்படவில்லை.',
    kn: 'ಈ ಹಂತದ ಪಠ್ಯವನ್ನು ಇನ್ನೂ ಸೇರಿಸಿಲ್ಲ.',
    ml: 'ഈ ഘട്ടത്തിന്റെ പാഠം ഇതുവരെ ചേർത്തിട്ടില്ല.',
    hi: 'इस चरण का पाठ अभी जोड़ा नहीं गया है।',
  },
  Ashtottaram: { ta: 'அஷ்டோத்தரம்', kn: 'ಅಷ್ಟೋತ್ತರ', ml: 'അഷ്ടോത്തരം', hi: 'अष्टोत्तर' },
  'Chant the 108 names. Offer flowers or akshata with each name.': {
    ta: '108 நாமங்களைச் சொல்லுங்கள். ஒவ்வொரு நாமத்துடனும் பூ அல்லது அட்சதை சமர்ப்பியுங்கள்.',
    kn: '108 ನಾಮಗಳನ್ನು ಜಪಿಸಿ. ಪ್ರತಿ ನಾಮದೊಂದಿಗೆ ಹೂವು ಅಥವಾ ಅಕ್ಷತೆ ಅರ್ಪಿಸಿ.',
    ml: '108 നാമങ്ങൾ ജപിക്കുക. ഓരോ നാമത്തോടൊപ്പവും പൂവോ അക്ഷതമോ സമർപ്പിക്കുക.',
    hi: '108 नामों का जाप करें। हर नाम के साथ फूल या अक्षत अर्पित करें।',
  },
  'The 108 names of Lakshmi are not added yet. They will be added from a verified source.': {
    ta: 'லட்சுமியின் 108 நாமங்கள் இன்னும் சேர்க்கப்படவில்லை. சரிபார்த்த மூலத்திலிருந்து சேர்க்கப்படும்.',
    kn: 'ಲಕ್ಷ್ಮಿಯ 108 ನಾಮಗಳನ್ನು ಇನ್ನೂ ಸೇರಿಸಿಲ್ಲ. ಪರಿಶೀಲಿಸಿದ ಮೂಲದಿಂದ ಸೇರಿಸಲಾಗುವುದು.',
    ml: 'ലക്ഷ്മിയുടെ 108 നാമങ്ങൾ ഇതുവരെ ചേർത്തിട്ടില്ല. പരിശോധിച്ച ഉറവിടത്തിൽ നിന്ന് ചേർക്കും.',
    hi: 'लक्ष्मी के 108 नाम अभी जोड़े नहीं गए हैं। इन्हें प्रामाणिक स्रोत से जोड़ा जाएगा।',
  },
};

/** A title or instruction in the chosen language; English if no translation is written yet. */
export function poojaText(b: Bi, lang: PoojaLang): string {
  if (lang === 'en') return b.en;
  if (lang === 'te') return b.te;
  return TR[b.en]?.[lang] ?? b.en;
}
