export function formatINR(amount: number): string {
  const neg = amount < 0 ? "-" : "";
  const val = Math.round(Math.abs(amount));
  const str = String(val);
  // Indian numbering format (e.g. 1,25,400) safe across Hermes & JSC engines
  if (str.length <= 3) return `${neg}₹${str}`;
  const lastThree = str.slice(-3);
  const rest = str.slice(0, -3).replace(/\B(?=(\d{2})+(?!\d))/g, ",");
  return `${neg}₹${rest},${lastThree}`;
}

export const CATEGORY_LABELS: Record<string, string> = {
  food_delivery: "Food Delivery",
  quick_commerce: "Quick-Comm",
  groceries: "Groceries",
  dining: "Chai & Dining",
  commute: "Commute",
  bills: "Bills & Rent",
  shopping: "Shopping",
  entertainment: "Fun & Outings",
  health: "Health",
  other: "Other",
};

export const REGIONAL_VOICE_HINTS: Record<string, string> = {
  "ta-IN": "இன்று Blinkit-இல் 240 ரூபாய்க்கு பால் மற்றும் சிப்ஸ், ஆட்டோ 180",
  "te-IN": "ఈరోజు Blinkit లో 240 రూపాయలకు పాలు మరియు చిప్స్, ఆటో 180",
  "kn-IN": "ಇಂದು Blinkit ನಲ್ಲಿ 240 ರೂಪಾಯಿಗೆ ಹಾಲು ಮತ್ತು ಚಿಪ್ಸ್, ಆಟೋ 180",
  "bn-IN": "আজ Blinkit থেকে 240 টাকায় দুধ আর চিপস, অটো 150 টাকা",
  "mr-IN": "आज Blinkit वरून 240 रुपयांचे दूध आणि चिप्स, ऑटो 180 रुपये",
  "gu-IN": "આજે Blinkit પરથી 240 રૂપિયાનું દૂધ અને ચિપ્સ, રિક્ષા 150",
  "ml-IN": "ഇന്ന് Blinkit-ൽ നിന്ന് 240 രൂപയ്ക്ക് പാലും ചിപ്സും, ഓട്ടോ 160",
  "pa-IN": "ਅੱਜ Blinkit ਤੋਂ 240 ਰੁਪਏ ਦਾ ਦੁੱਧ ਅਤੇ ਚਿਪਸ, ਆਟੋ 150",
  "od-IN": "ଆଜି Blinkit ରୁ 240 ଟଙ୍କାର କ୍ଷୀର ଏବଂ ଚିପ୍ସ, ଅଟୋ 120",
  "as-IN": "আজি Blinkit ৰ পৰা 240 টকাৰ গাখীৰ আৰু চিপছ, অটো 130",
  "hi-IN": "Chai 20, Indiranagar se Majestic auto 180, Blinkit 240 doodh aur chips",
  "en-IN": "Coffee 40, Indiranagar to Majestic auto 180, Blinkit 240 milk and chips",
};

export const TRANSIT_PREFS = [
  { id: "smart_tradeoff", label: "Smart trade-off" },
  { id: "always_suggest", label: "Always suggest" },
  { id: "metro_only", label: "Metro only" },
  { id: "comfort_first", label: "Comfort first" },
] as const;
