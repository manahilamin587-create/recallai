const URDU_REGEX = /[\u0600-\u06FF\u0750-\u077F\uFB50-\uFDFF\uFE70-\uFEFF]/
const ROMAN_URDU_WORDS =
  /\b(hai|hain|aur|mein|nahi|nahin|hota|hoti|hote|kyunke|kyunki|matlab|liye|jaise|iska|iske|iski|yeh|woh|kya|samajh|tarah|wala|wali|wale|karna|karta|karti|karte|kiya|jata|jati|sakta|sakti|bohat|bahut|lekin|agar|phir|se|ko|ka|ki|ke|par|bhi|ek|aik|apna|apni|apne)\b/gi

// Multi-word Roman Urdu phrases mapped to [Devanagari (hi-IN), Urdu script (ur-PK)].
// Handled before single words so ambiguous words like "is", "us", "do", "main" never corrupt English.
const ROMAN_URDU_PHRASES = [
  ['is mein', 'इस में', 'اس میں'],
  ['is main', 'इस में', 'اس میں'],
  ['is liye', 'इस लिए', 'اس لیے'],
  ['is tarah', 'इस तरह', 'اس طرح'],
  ['is par', 'इस पर', 'اس پر'],
  ['is ka', 'इस का', 'اس کا'],
  ['is ki', 'इस की', 'اس کی'],
  ['is ke', 'इस के', 'اس کے'],
  ['is ko', 'इस को', 'اس کو'],
  ['is se', 'इस से', 'اس سے'],
  ['us mein', 'उस में', 'اس میں'],
  ['us main', 'उस में', 'اس میں'],
  ['us tarah', 'उस तरह', 'اس طرح'],
  ['us par', 'उस पर', 'اس پر'],
  ['us ka', 'उस का', 'اس کا'],
  ['us ki', 'उस की', 'اس کی'],
  ['us ke', 'उस के', 'اس کے'],
  ['us ko', 'उस को', 'اس کو'],
  ['us se', 'उस से', 'اس سے'],
  ['ke liye', 'के लिए', 'کے لیے'],
  ['ke baad', 'के बाद', 'کے بعد'],
  ['ke pehle', 'के पहले', 'کے پہلے'],
  ['ke andar', 'के अंदर', 'کے اندر'],
  ['ke sath', 'के साथ', 'کے ساتھ'],
  ['ke saath', 'के साथ', 'کے ساتھ'],
  ['ke zariye', 'के ज़रिए', 'کے ذریعے'],
  ['ke mutabiq', 'के मुताबिक़', 'کے مطابق'],
  ['ke ilawa', 'के अलावा', 'کے علاوہ'],
  ['ke alawa', 'के अलावा', 'کے علاوہ'],
  ['ke darmiyan', 'के दरमियान', 'کے درمیان'],
  ['ke baare mein', 'के बारे में', 'کے بارے میں'],
  ['ke baray mein', 'के बारे में', 'کے بارے میں'],
  ['sab se', 'सब से', 'سب سے'],
  ['to phir', 'तो फिर', 'تو پھر'],
  ['do tarah', 'दो तरह', 'دو طرح'],
  ['do qisam', 'दो क़िस्म', 'دو قسم'],
  ['ek dusre', 'एक दूसरे', 'ایک دوسرے'],
  ['ek doosre', 'एक दूसरे', 'ایک دوسرے'],
  ['ho jata hai', 'हो जाता है', 'ہو جاتا ہے'],
  ['ho jati hai', 'हो जाती है', 'ہو جاتی ہے'],
  ['ho jate hain', 'हो जाते हैं', 'ہو جاتے ہیں'],
  ['kar sakta hai', 'कर सकता है', 'کر سکتا ہے'],
  ['kar sakti hai', 'कर सकती है', 'کر سکتی ہے'],
  ['kar sakte hain', 'कर सकते हैं', 'کر سکتے ہیں'],
  ['kaha jata hai', 'कहा जाता है', 'کہا جاتا ہے'],
  ['kehte hain', 'कहते हैं', 'کہتے ہیں'],
  ['kisi bhi', 'किसी भी', 'کسی بھی'],
  ['main ne', 'मैंने', 'میں نے'],
  ['main bhi', 'मैं भी', 'میں بھی'],
]

// Safe single-word Roman Urdu -> [Devanagari, Urdu] map (strictly excludes English words).
const ROMAN_URDU_SINGLE = {
  hai: ['है', 'ہے'],
  hain: ['हैं', 'ہیں'],
  tha: ['था', 'تھا'],
  thi: ['थी', 'تھی'],
  thay: ['थे', 'تھے'],
  aur: ['और', 'اور'],
  ya: ['या', 'یا'],
  lekin: ['लेकिन', 'لیکن'],
  magar: ['मगर', 'مگر'],
  balkay: ['बल्कि', 'بلکہ'],
  balke: ['बल्कि', 'بلکہ'],
  kyunke: ['क्योंकि', 'کیونکہ'],
  kyunki: ['क्योंकि', 'کیونکہ'],
  kyunkay: ['क्योंकि', 'کیونکہ'],
  kyunkey: ['क्योंकि', 'کیونکہ'],
  chunke: ['चूँकि', 'چونکہ'],
  taake: ['ताकि', 'تاکہ'],
  taki: ['ताकि', 'تاکہ'],
  agar: ['अगर', 'اگر'],
  warna: ['वरना', 'ورنہ'],
  jab: ['जब', 'جب'],
  jabke: ['जबकि', 'جبکہ'],
  phir: ['फिर', 'پھر'],
  ab: ['अब', 'اب'],
  abhi: ['अभी', 'ابھی'],
  kabhi: ['कभी', 'کبھی'],
  pehle: ['पहले', 'پہلے'],
  pehlay: ['पहले', 'پہلے'],
  baad: ['बाद', 'بعد'],
  mein: ['में', 'میں'],
  par: ['पर', 'پر'],
  se: ['से', 'سے'],
  ko: ['को', 'کو'],
  ka: ['का', 'کا'],
  ki: ['की', 'کی'],
  ke: ['के', 'کے'],
  kay: ['के', 'کے'],
  bhi: ['भी', 'بھی'],
  nahi: ['नहीं', 'نہیں'],
  nahin: ['नहीं', 'نہیں'],
  na: ['ना', 'نا'],
  kya: ['क्या', 'کیا'],
  kyun: ['क्यों', 'کیوں'],
  kaise: ['कैसे', 'کیسے'],
  kaisay: ['कैसे', 'کیسے'],
  kahan: ['कहाँ', 'کہاں'],
  kab: ['कब', 'کب'],
  kaun: ['कौन', 'کون'],
  kitna: ['कितना', 'کتنا'],
  kitni: ['कितनी', 'کتنی'],
  kitne: ['कितने', 'کتنے'],
  ye: ['ये', 'یہ'],
  yeh: ['यह', 'یہ'],
  wo: ['वो', 'وہ'],
  woh: ['वह', 'وہ'],
  yahi: ['यही', 'یہی'],
  wahi: ['वही', 'وہی'],
  iska: ['इसका', 'اس کا'],
  iski: ['इसकी', 'اس کی'],
  iske: ['इसके', 'اس کے'],
  isko: ['इसको', 'اس کو'],
  isse: ['इससे', 'اس سے'],
  isme: ['इसमें', 'اس میں'],
  ismein: ['इसमें', 'اس میں'],
  isliye: ['इसलिए', 'اس لیے'],
  uska: ['उसका', 'اس کا'],
  uski: ['उसकी', 'اس کی'],
  uske: ['उसके', 'اس کے'],
  usko: ['उसको', 'اس کو'],
  unka: ['उनका', 'ان کا'],
  unki: ['उनकी', 'ان کی'],
  unke: ['उनके', 'ان کے'],
  unko: ['उनको', 'ان کو'],
  unmein: ['उनमें', 'ان میں'],
  apna: ['अपना', 'اپنا'],
  apni: ['अपनी', 'اپنی'],
  apne: ['अपने', 'اپنے'],
  hamara: ['हमारा', 'ہمارا'],
  hamari: ['हमारी', 'ہماری'],
  hamare: ['हमारे', 'ہمارے'],
  aap: ['आप', 'آپ'],
  aapka: ['आपका', 'آپ کا'],
  aapki: ['आपकी', 'آپ کی'],
  aapke: ['आपके', 'آپ کے'],
  ek: ['एक', 'ایک'],
  aik: ['एक', 'ایک'],
  chaar: ['चार', 'چار'],
  paanch: ['पाँच', 'پانچ'],
  sab: ['सब', 'سب'],
  saare: ['सारे', 'سارے'],
  sare: ['सारे', 'سارے'],
  kuch: ['कुछ', 'کچھ'],
  kuchh: ['कुछ', 'کچھ'],
  kisi: ['किसी', 'کسی'],
  koi: ['कोई', 'کوئی'],
  har: ['हर', 'ہر'],
  bohat: ['बहुत', 'بہت'],
  bahut: ['बहुत', 'بہت'],
  zyada: ['ज़्यादा', 'زیادہ'],
  ziyada: ['ज़्यादा', 'زیادہ'],
  kam: ['कम', 'کم'],
  sirf: ['सिर्फ़', 'صرف'],
  bilkul: ['बिल्कुल', 'بالکل'],
  zaroor: ['ज़रूर', 'ضرور'],
  zaroori: ['ज़रूरी', 'ضروری'],
  lazmi: ['लाज़मी', 'لازمی'],
  mumkin: ['मुमकिन', 'ممکن'],
  mushkil: ['मुश्किल', 'مشکل'],
  asaan: ['आसान', 'آسان'],
  aasan: ['आसान', 'آسان'],
  seedha: ['सीधा', 'سیدھا'],
  alag: ['अलग', 'الگ'],
  mukhtalif: ['मुख़्तलिफ़', 'مختلف'],
  barabar: ['बराबर', 'برابر'],
  behtar: ['बेहतर', 'بہتر'],
  behtareen: ['बेहतरीन', 'بہترین'],
  khaas: ['ख़ास', 'خاص'],
  khas: ['ख़ास', 'خاص'],
  aam: ['आम', 'عام'],
  naya: ['नया', 'نیا'],
  nayi: ['नई', 'نئی'],
  naye: ['नए', 'نئے'],
  purana: ['पुराना', 'پرانا'],
  purani: ['पुरानी', 'پرانی'],
  bada: ['बड़ा', 'بڑا'],
  badi: ['बड़ी', 'بڑی'],
  bade: ['बड़े', 'بڑے'],
  bara: ['बड़ा', 'بڑا'],
  bari: ['बड़ी', 'بڑی'],
  chota: ['छोटा', 'چھوٹا'],
  choti: ['छोटी', 'چھوٹی'],
  chote: ['छोटे', 'چھوٹے'],
  chhota: ['छोटा', 'چھوٹا'],
  chhoti: ['छोटी', 'چھوٹی'],
  lamba: ['लंबा', 'لمبا'],
  lambi: ['लंबी', 'لمبی'],
  upar: ['ऊपर', 'اوپر'],
  neeche: ['नीचे', 'نیچے'],
  andar: ['अंदर', 'اندر'],
  bahar: ['बाहर', 'باہر'],
  aage: ['आगे', 'آگے'],
  aagay: ['आगे', 'آگے'],
  peeche: ['पीछे', 'پیچھے'],
  peechay: ['पीछे', 'پیچھے'],
  sath: ['साथ', 'ساتھ'],
  saath: ['साथ', 'ساتھ'],
  bina: ['बिना', 'بنا'],
  baghair: ['बग़ैर', 'بغیر'],
  darmiyan: ['दरमियान', 'درمیان'],
  beech: ['बीच', 'بیچ'],
  baare: ['बारे', 'بارے'],
  baray: ['बारे', 'بارے'],
  tarah: ['तरह', 'طرح'],
  tareeqa: ['तरीक़ा', 'طریقہ'],
  tareeqay: ['तरीक़े', 'طریقے'],
  qisam: ['क़िस्म', 'قسم'],
  qism: ['क़िस्म', 'قسم'],
  hissa: ['हिस्सा', 'حصہ'],
  hissay: ['हिस्से', 'حصے'],
  cheez: ['चीज़', 'چیز'],
  cheezein: ['चीज़ें', 'چیزیں'],
  kaam: ['काम', 'کام'],
  waqt: ['वक़्त', 'وقت'],
  jagah: ['जगह', 'جگہ'],
  misal: ['मिसाल', 'مثال'],
  misaal: ['मिसाल', 'مثال'],
  maslan: ['मसलन', 'مثلاً'],
  jaise: ['जैसे', 'جیسے'],
  jaisay: ['जैसे', 'جیسے'],
  jaisa: ['जैसा', 'جیسا'],
  jaisi: ['जैसी', 'جیسی'],
  waisa: ['वैसा', 'ویسا'],
  waisi: ['वैसी', 'ویسی'],
  aisa: ['ऐसा', 'ایسا'],
  aisi: ['ऐसी', 'ایسی'],
  aise: ['ऐसे', 'ایسے'],
  aisay: ['ऐसे', 'ایسے'],
  matlab: ['मतलब', 'مطلب'],
  maqsad: ['मक़सद', 'مقصد'],
  faida: ['फ़ायदा', 'فائدہ'],
  fayda: ['फ़ायदा', 'فائدہ'],
  nuqsan: ['नुक़सान', 'نقصان'],
  wajah: ['वजह', 'وجہ'],
  natija: ['नतीजा', 'نتیجہ'],
  jawab: ['जवाब', 'جواب'],
  sawal: ['सवाल', 'سوال'],
  farq: ['फ़र्क़', 'فرق'],
  taluq: ['ताल्लुक़', 'تعلق'],
  rabta: ['राबता', 'رابطہ'],
  tartib: ['तरतीब', 'ترتیب'],
  tarteeb: ['तरतीब', 'ترتیب'],
  silsila: ['सिलसिला', 'سلسلہ'],
  darja: ['दर्जा', 'درجہ'],
  buniyadi: ['बुनियादी', 'بنیادی'],
  bunyadi: ['बुनियादी', 'بنیادی'],
  asal: ['असल', 'اصل'],
  haqeeqat: ['हक़ीक़त', 'حقیقت'],
  istemal: ['इस्तेमाल', 'استعمال'],
  istamal: ['इस्तेमाल', 'استعمال'],
  shuru: ['शुरू', 'شروع'],
  khatam: ['ख़त्म', 'ختم'],
  mukammal: ['मुकम्मल', 'مکمل'],
  mukhtasar: ['मुख़्तसर', 'مختصر'],
  tafseel: ['तफ़सील', 'تفصیل'],
  samajh: ['समझ', 'سمجھ'],
  samajhna: ['समझना', 'سمجھنا'],
  samajhne: ['समझने', 'سمجھنے'],
  samajhnay: ['समझने', 'سمجھنے'],
  samjha: ['समझा', 'سمجھا'],
  batata: ['बताता', 'بتاتا'],
  batati: ['बताती', 'بتاتی'],
  batate: ['बताते', 'بتاتے'],
  bataya: ['बताया', 'بتایا'],
  dikhata: ['दिखाता', 'دکھاتا'],
  dikhati: ['दिखाती', 'دکھاتی'],
  rakhta: ['रखता', 'رکھتا'],
  rakhti: ['रखती', 'رکھتی'],
  rakhte: ['रखते', 'رکھتے'],
  milta: ['मिलता', 'ملتا'],
  milti: ['मिलती', 'ملتی'],
  milte: ['मिलते', 'ملتے'],
  chalta: ['चलता', 'چلتا'],
  chalti: ['चलती', 'چلتی'],
  chalte: ['चलते', 'چلتے'],
  banta: ['बनता', 'بنتا'],
  banti: ['बनती', 'بنتی'],
  bante: ['बनते', 'بنتے'],
  banata: ['बनाता', 'بناتا'],
  banati: ['बनाती', 'بناتی'],
  banate: ['बनाते', 'بناتے'],
  banaya: ['बनाया', 'بنایا'],
  likha: ['लिखा', 'لکھا'],
  likhna: ['लिखना', 'لکھنا'],
  parhna: ['पढ़ना', 'پڑھنا'],
  padhna: ['पढ़ना', 'پڑھنا'],
  dekhna: ['देखना', 'دیکھنا'],
  dekha: ['देखा', 'دیکھا'],
  lena: ['लेना', 'لینا'],
  dena: ['देना', 'دینا'],
  deta: ['देता', 'دیتا'],
  deti: ['देती', 'دیتی'],
  dete: ['देते', 'دیتے'],
  diya: ['दिया', 'دیا'],
  liya: ['लिया', 'لیا'],
  karna: ['करना', 'کرنا'],
  karne: ['करने', 'کرنے'],
  karnay: ['करने', 'کرنے'],
  karta: ['करता', 'کرتا'],
  karti: ['करती', 'کرتی'],
  karte: ['करते', 'کرتے'],
  kartay: ['करते', 'کرتے'],
  kiya: ['किया', 'کیا'],
  kiye: ['किए', 'کیے'],
  hona: ['होना', 'ہونا'],
  hone: ['होने', 'ہونے'],
  honay: ['होने', 'ہونے'],
  hota: ['होता', 'ہوتا'],
  hoti: ['होती', 'ہوتی'],
  hote: ['होते', 'ہوتے'],
  hotay: ['होते', 'ہوتے'],
  hua: ['हुआ', 'ہوا'],
  hui: ['हुई', 'ہوئی'],
  hue: ['हुए', 'ہوئے'],
  raha: ['रहा', 'رہا'],
  rahi: ['रही', 'رہی'],
  rahe: ['रहे', 'رہے'],
  gaya: ['गया', 'گیا'],
  gayi: ['गई', 'گئی'],
  gaye: ['गए', 'گئے'],
  jata: ['जाता', 'جاتا'],
  jati: ['जाती', 'جاتی'],
  jate: ['जाते', 'جاتے'],
  jatay: ['जाते', 'جاتے'],
  sakta: ['सकता', 'سکتا'],
  sakti: ['सकती', 'سکتی'],
  sakte: ['सकते', 'سکتے'],
  saktay: ['सकते', 'سکتے'],
  chahiye: ['चाहिए', 'چاہیے'],
  chahie: ['चाहिए', 'چاہیے'],
  chahte: ['चाहते', 'چاہتے'],
  padta: ['पड़ता', 'پڑتا'],
  parta: ['पड़ता', 'پڑتا'],
  parti: ['पड़ती', 'پڑتی'],
  wala: ['वाला', 'والا'],
  wali: ['वाली', 'والی'],
  wale: ['वाले', 'والے'],
  walay: ['वाले', 'والے'],
  yaani: ['यानी', 'یعنی'],
  yani: ['यानी', 'یعنی'],
  jo: ['जो', 'جو'],
  jis: ['जिस', 'جس'],
  jisme: ['जिसमें', 'جس میں'],
  jismein: ['जिसमें', 'جس میں'],
  jiska: ['जिसका', 'جس کا'],
  jiski: ['जिसकी', 'جس کی'],
  jiske: ['जिसके', 'جس کے'],
  jisko: ['जिसको', 'جس کو'],
  jisse: ['जिससे', 'جس سے'],
  jahan: ['जहाँ', 'جہاں'],
  wahan: ['वहाँ', 'وہاں'],
  yahan: ['यहाँ', 'یہاں'],
  dono: ['दोनों', 'دونوں'],
  pehla: ['पहला', 'پہلا'],
  pehli: ['पहली', 'پہلی'],
  dusra: ['दूसरा', 'دوسرا'],
  doosra: ['दूसरा', 'دوسرا'],
  dusri: ['दूसरी', 'دوسری'],
  doosri: ['दूसरी', 'دوسری'],
  teesra: ['तीसरा', 'تیسرا'],
  teesri: ['तीसरी', 'تیسری'],
  aakhri: ['आख़िरी', 'آخری'],
  aakhir: ['आख़िर', 'آخر'],
  akhir: ['आख़िर', 'آخر'],
  shamil: ['शामिल', 'شامل'],
  maujood: ['मौजूद', 'موجود'],
  mojood: ['मौजूद', 'موجود'],
  zariye: ['ज़रिए', 'ذریعے'],
  zariyay: ['ज़रिए', 'ذریعے'],
  mutabiq: ['मुताबिक़', 'مطابق'],
  khilaf: ['ख़िलाफ़', 'خلاف'],
  ilawa: ['अलावा', 'علاوہ'],
  alawa: ['अलावा', 'علاوہ'],
  bawajood: ['बावजूद', 'باوجود'],
  dauran: ['दौरान', 'دوران'],
  doran: ['दौरान', 'دوران'],
  jaldi: ['जल्दी', 'جلدی'],
  tez: ['तेज़', 'تیز'],
  ahista: ['आहिस्ता', 'آہستہ'],
  aahista: ['आहिस्ता', 'آہستہ'],
  theek: ['ठीक', 'ٹھیک'],
  sahi: ['सही', 'صحیح'],
  ghalat: ['ग़लत', 'غلط'],
  galat: ['ग़लत', 'غلط'],
  poora: ['पूरा', 'پورا'],
  poori: ['पूरी', 'پوری'],
  poore: ['पूरे', 'پورے'],
  aadha: ['आधा', 'آدھا'],
  aadhi: ['आधी', 'آدھی'],
}

export function getSpeechRecognition() {
  if (typeof window === 'undefined') return null
  return window.SpeechRecognition || window.webkitSpeechRecognition || null
}

export function isSpeechRecognitionSupported() {
  return Boolean(getSpeechRecognition())
}

export function isSpeechSynthesisSupported() {
  return (
    typeof window !== 'undefined' &&
    'speechSynthesis' in window &&
    typeof window.SpeechSynthesisUtterance !== 'undefined'
  )
}

export function isRomanUrduText(text, style = '') {
  if (style === 'roman_urdu' || style === 'urdu') return true
  const matches = String(text || '').match(ROMAN_URDU_WORDS)
  return Boolean(matches && matches.length >= 3)
}

export function detectSpeechLang(text, style = '') {
  if (URDU_REGEX.test(text || '')) return 'ur-PK'
  if (isRomanUrduText(text, style)) return 'hi-IN'
  return 'en-US'
}

export function cleanForSpeech(text) {
  return String(text || '')
    .replace(/\*\*([^*]+)\*\*/g, '$1')
    .replace(/\[(?:[^[\]]*(?:\bp\.|\bpp\.|\bmin\.|\bSource)[^[\]]*)\]/gi, '')
    .replace(/[#_`]/g, '')
    .replace(/\s+/g, ' ')
    .trim()
}

export function convertRomanUrduForVoice(text, targetScript) {
  const idx = targetScript === 'ur' ? 1 : 0
  let out = String(text || '')
  for (const [phrase, hi, ur] of ROMAN_URDU_PHRASES) {
    const replacement = idx === 1 ? ur : hi
    out = out.replace(new RegExp(`\\b${phrase.replace(/\s+/g, '\\s+')}\\b`, 'gi'), replacement)
  }
  out = out.replace(/\b([A-Za-z]+)\b/g, (word) => {
    const entry = ROMAN_URDU_SINGLE[word.toLowerCase()]
    return entry ? entry[idx] : word
  })
  return out
}

export function stopSpeaking() {
  if (isSpeechSynthesisSupported()) {
    window.speechSynthesis.cancel()
  }
}

function voiceRankForUrdu(voice) {
  const lang = (voice.lang || '').toLowerCase()
  const name = (voice.name || '').toLowerCase()
  if (lang === 'ur-pk') return 1
  if (lang.startsWith('ur')) return 2
  if (lang === 'hi-in' && name.includes('google')) return 3
  if (lang === 'hi-in') return 4
  if (lang.startsWith('hi')) return 5
  if (lang === 'en-pk') return 6
  if (lang === 'en-in') return 7
  return 99
}

export function getSortedVoices() {
  if (!isSpeechSynthesisSupported()) return []
  const voices = window.speechSynthesis.getVoices?.() || []
  return [...voices].sort((a, b) => {
    const rankDiff = voiceRankForUrdu(a) - voiceRankForUrdu(b)
    if (rankDiff !== 0) return rankDiff
    return (a.name || '').localeCompare(b.name || '')
  })
}

export function hasUrduCapableVoice(voices = getSortedVoices()) {
  return voices.some((v) => voiceRankForUrdu(v) < 99)
}

function pickVoice(voices, { isUrdu, preferredVoiceURI }) {
  if (!voices.length) return null
  if (preferredVoiceURI) {
    const chosen = voices.find((v) => v.voiceURI === preferredVoiceURI)
    if (chosen) return chosen
  }
  if (isUrdu) {
    const ranked = [...voices].sort((a, b) => voiceRankForUrdu(a) - voiceRankForUrdu(b))
    if (voiceRankForUrdu(ranked[0]) < 99) return ranked[0]
  }
  return (
    voices.find((v) => (v.lang || '').toLowerCase() === 'en-us') ||
    voices.find((v) => (v.lang || '').toLowerCase().startsWith('en')) ||
    voices[0]
  )
}

export function speakText(
  text,
  { style = '', language = '', preferredVoiceURI = '', onStart, onEnd, onError } = {}
) {
  if (!isSpeechSynthesisSupported()) return false
  const cleaned = cleanForSpeech(text)
  if (!cleaned) return false

  window.speechSynthesis.cancel()

  const hasUrduScript = URDU_REGEX.test(cleaned)
  const isRomanUrdu = !hasUrduScript && isRomanUrduText(cleaned, language || style)
  const isUrdu = hasUrduScript || isRomanUrdu

  const voices = window.speechSynthesis.getVoices?.() || []
  const voice = pickVoice(voices, { isUrdu, preferredVoiceURI })
  const voiceLang = (voice?.lang || '').toLowerCase()

  let spokenText = cleaned
  if (isRomanUrdu) {
    if (voiceLang.startsWith('hi')) {
      spokenText = convertRomanUrduForVoice(cleaned, 'hi')
    } else if (voiceLang.startsWith('ur')) {
      spokenText = convertRomanUrduForVoice(cleaned, 'ur')
    }
  }

  const utterance = new window.SpeechSynthesisUtterance(spokenText)
  if (voice) {
    utterance.voice = voice
    utterance.lang = voice.lang || (isUrdu ? 'hi-IN' : 'en-US')
  } else {
    utterance.lang = isUrdu ? 'hi-IN' : 'en-US'
  }
  if (isUrdu) {
    utterance.rate = 0.94
  }

  utterance.onstart = () => onStart?.()
  utterance.onend = () => onEnd?.()
  utterance.onerror = () => onError?.()

  window.speechSynthesis.speak(utterance)
  return true
}

export function speechErrorMessage(errorCode) {
  switch (errorCode) {
    case 'not-allowed':
    case 'service-not-allowed':
      return 'Microphone permission was denied. Allow microphone access in your browser to use voice.'
    case 'no-speech':
      return 'No speech was detected. Please try speaking again.'
    case 'audio-capture':
      return 'No microphone was found on this device.'
    case 'network':
      return 'Speech recognition needs a working internet connection in your browser.'
    case 'aborted':
      return ''
    default:
      return 'Voice recognition stopped unexpectedly. Please try again.'
  }
}

export const VOICE_COMMANDS_HINT =
  'dashboard, library, ask sources, general ai, past papers, planner, calendar, opportunities, internships, visuals, quizzes, flashcards, plans, "start typing", "send", "stop voice"'

export function matchNavCommand(rawTranscript) {
  const text = String(rawTranscript || '')
    .toLowerCase()
    .replace(/[^\w\s]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()

  if (!text) return null

  const rules = [
    { match: /\b(general\s*ai|journal\s*ai|general\s*tutor|journal\s*tutor|ai\s*tutor|tutor)\b/, path: '/tutor', label: 'General AI Tutor' },
    { match: /\b(dashboard|home)\b/, path: '/dashboard', label: 'Dashboard' },
    { match: /\b(library|documents|docs)\b/, path: '/library', label: 'Library' },
    { match: /\b(ask\s*sources?|ask\s*ai|chat|sources?)\b/, path: '/chat', label: 'Ask From Sources' },
    { match: /\b(quizzes|quiz)\b/, path: '/quizzes', label: 'Quizzes' },
    { match: /\b(flashcards|flashcard|cards)\b/, path: '/flashcards', label: 'Flashcards' },
    { match: /\b(past\s*papers?|papers?)\b/, path: '/papers', label: 'Past Papers' },
    { match: /\b(planner|calendar|schedule|revision|reminders?)\b/, path: '/planner', label: 'Revision Planner' },
    { match: /\b(opportunities|internships?|universities|exchange|scholarships?|career|jobs?)\b/, path: '/opportunities', label: 'Opportunities & Career Prep' },
    { match: /\b(visuals?|visual\s*studio|diagrams?|mind\s*maps?|simulators?|videos?)\b/, path: '/visuals', label: 'Visual Studio' },
    { match: /\b(plans|plan|pricing)\b/, path: '/plans', label: 'Plans' },
  ]

  for (const rule of rules) {
    if (rule.match.test(text)) {
      return { path: rule.path, label: rule.label }
    }
  }
  return null
}
