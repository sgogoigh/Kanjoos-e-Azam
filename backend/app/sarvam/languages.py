"""Language catalog (22 Indian languages + English), Bulbul v4-flash/v3 personas,
authentic multi-language persona samples, and Pan-India Fintech Pronunciation Dictionary.
"""

from __future__ import annotations

CORE_TTS_LANGUAGES = {
    "en-IN",
    "hi-IN",
    "bn-IN",
    "gu-IN",
    "kn-IN",
    "ml-IN",
    "mr-IN",
    "od-IN",
    "pa-IN",
    "ta-IN",
    "te-IN",
}

MAYURA_LANGUAGES = CORE_TTS_LANGUAGES  # 10 major Indic + English

SUPPORTED_LANGUAGES: list[dict] = [
    {"code": "hi-IN", "name": "Hindi", "native": "हिन्दी", "tts": True, "mayura": True, "codemix_label": "Hinglish", "example_expense": "Chai 20, Indiranagar se Majestic auto 180, Blinkit 245 doodh aur chips"},
    {"code": "en-IN", "name": "English (India)", "native": "English", "tts": True, "mayura": True, "codemix_label": "Indian English", "example_expense": "Coffee 40, Auto from Indiranagar to Majestic 180, Blinkit 245 milk and chips"},
    {"code": "ta-IN", "name": "Tamil", "native": "தமிழ்", "tts": True, "mayura": True, "codemix_label": "Tanglish", "example_expense": "இன்று Blinkit-இல் 240 ரூபாய்க்கு பால் மற்றும் சிப்ஸ், ஆட்டோ 180 ரூபாய்"},
    {"code": "te-IN", "name": "Telugu", "native": "తెలుగు", "tts": True, "mayura": True, "codemix_label": "Tenglish", "example_expense": "ఈరోజు Blinkit లో 240 రూపాయలకు పాలు మరియు చిప్స్, ఆటో 180 రూపాయలు"},
    {"code": "kn-IN", "name": "Kannada", "native": "ಕನ್ನಡ", "tts": True, "mayura": True, "codemix_label": "Kanglish", "example_expense": "ಇಂದು Blinkit ನಲ್ಲಿ 240 ರೂಪಾಯಿಗೆ ಹಾಲು ಮತ್ತು ಚಿಪ್ಸ್, ಇಂದಿರಾನಗರದಿಂದ ಮೆಜೆಸ್ಟಿಕ್ ಆಟೋ 180"},
    {"code": "bn-IN", "name": "Bengali", "native": "বাংলা", "tts": True, "mayura": True, "codemix_label": "Benglish", "example_expense": "আজ Blinkit থেকে 240 টাকায় দুধ আর চিপস, অটো ভাড়া 150 টাকা"},
    {"code": "mr-IN", "name": "Marathi", "native": "मराठी", "tts": True, "mayura": True, "codemix_label": "Marathish", "example_expense": "आज Blinkit वरून 240 रुपयांचे दूध आणि चिप्स, अंधेरी ते BKC ऑटो 220 रुपये"},
    {"code": "gu-IN", "name": "Gujarati", "native": "ગુજરાતી", "tts": True, "mayura": True, "codemix_label": "Gujlish", "example_expense": "આજે Blinkit પરથી 240 રૂપિયાનું દૂધ અને ચિપ્સ, રિક્ષા 150 રૂપિયા"},
    {"code": "ml-IN", "name": "Malayalam", "native": "മലയാളം", "tts": True, "mayura": True, "codemix_label": "Manglish", "example_expense": "ഇന്ന് Blinkit-ൽ നിന്ന് 240 രൂപയ്ക്ക് പാലും ചിപ്സും, ഓട്ടോ 160 രൂപ"},
    {"code": "pa-IN", "name": "Punjabi", "native": "ਪੰਜਾਬੀ", "tts": True, "mayura": True, "codemix_label": "Punglish", "example_expense": "ਅੱਜ Blinkit ਤੋਂ 240 ਰੁਪਏ ਦਾ ਦੁੱਧ ਅਤੇ ਚਿਪਸ, ਆਟੋ 150 ਰੁਪਏ"},
    {"code": "od-IN", "name": "Odia", "native": "ଓଡ଼ିଆ", "tts": True, "mayura": True, "codemix_label": "Odia-Mix", "example_expense": "ଆଜି Blinkit ରୁ 240 ଟଙ୍କାର କ୍ଷୀର ଏବଂ ଚିପ୍ସ, ଅଟୋ 120 ଟଙ୍କା"},
    {"code": "as-IN", "name": "Assamese", "native": "অসমীয়া", "tts": True, "mayura": False, "codemix_label": "Assamese-Mix", "example_expense": "আজি Blinkit ৰ পৰা 240 টকাৰ গাখীৰ আৰু চিপছ, অটো 130 টকা"},
    {"code": "ur-IN", "name": "Urdu", "native": "اردو", "tts": False, "mayura": False, "codemix_label": "Urdu-Mix", "example_expense": "آج Blinkit سے 240 روپے کا دودھ اور چپس، آٹو 150 روپے"},
    {"code": "ne-IN", "name": "Nepali", "native": "नेपाली", "tts": False, "mayura": False, "codemix_label": "Nepali-Mix", "example_expense": "आज Blinkit बाट 240 रुपैयाँको दूध र चिप्स, अटो 150 रुपैयाँ"},
    {"code": "kok-IN", "name": "Konkani", "native": "कोंकणी", "tts": False, "mayura": False, "codemix_label": "Konkani-Mix", "example_expense": "आयज Blinkit वरवीं 240 रुपयांचें दूध आनी चिप्स"},
    {"code": "mai-IN", "name": "Maithili", "native": "मैथिली", "tts": False, "mayura": False, "codemix_label": "Maithili-Mix", "example_expense": "आइ Blinkit सँ 240 टाकाक दूध आ चिप्स"},
    {"code": "ks-IN", "name": "Kashmiri", "native": "کٲشُر", "tts": False, "mayura": False, "codemix_label": "Kashmiri-Mix", "example_expense": "Blinkit 240 rupees milk and chips, auto 150"},
    {"code": "sd-IN", "name": "Sindhi", "native": "سنڌي", "tts": False, "mayura": False, "codemix_label": "Sindhi-Mix", "example_expense": "Blinkit 240 rupees milk and chips, auto 150"},
    {"code": "sa-IN", "name": "Sanskrit", "native": "संस्कृतम्", "tts": False, "mayura": False, "codemix_label": "Sanskrit", "example_expense": "अद्य Blinkit द्वारा 240 रूप्यकाणां दुग्धम्"},
    {"code": "sat-IN", "name": "Santali", "native": "ᱥᱟᱱᱛᱟᱲᱤ", "tts": False, "mayura": False, "codemix_label": "Santali", "example_expense": "Blinkit 240 rupees milk and chips"},
    {"code": "mni-IN", "name": "Manipuri", "native": "মৈতৈলোন্", "tts": False, "mayura": False, "codemix_label": "Manipuri", "example_expense": "Blinkit 240 rupees milk and chips"},
    {"code": "brx-IN", "name": "Bodo", "native": "बड़ो", "tts": False, "mayura": False, "codemix_label": "Bodo", "example_expense": "Blinkit 240 rupees milk and chips"},
    {"code": "doi-IN", "name": "Dogri", "native": "डोगरी", "tts": False, "mayura": False, "codemix_label": "Dogri", "example_expense": "Blinkit 240 rupees milk and chips"},
]

LANGUAGE_MAP = {lang["code"]: lang for lang in SUPPORTED_LANGUAGES}

# Pan-India Fintech, Quick-Commerce & Transit Pronunciation Dictionary
# Uploaded idempotently to Sarvam Pronunciation Dictionary API and reused via dict_id.
KANJOOS_PRONUNCIATION_DICTIONARY: dict[str, dict[str, dict[str, str]]] = {
    "pronunciations": {
        "en-IN": {
            "Kanjoos-e-Azam": "Kan-joos eh Aa-zam",
            "Udhaar": "Oo-dhaar",
            "Munim-ji": "Moo-neem jee",
            "UPI": "U P I",
            "DMRC": "D M R C",
            "HMRL": "H M R L",
            "BKC": "B K C",
            "HITEC": "High-tech",
            "Blinkit": "Blink-it",
            "Zepto": "Zep-toh",
            "Instamart": "In-sta-mart",
            "Indiranagar": "In-di-raa-na-gar",
            "Koramangala": "Ko-ra-man-ga-la",
            "Hauz Khas": "Hauz Khaas",
            "Ameerpet": "A-meer-pet",
        },
        "hi-IN": {
            "Kanjoos-e-Azam": "कंजूस ए आज़म",
            "Udhaar": "उधार",
            "Munim-ji": "मुनीम जी",
            "UPI": "यू पी आई",
            "Blinkit": "ब्लिंकइट",
            "Zepto": "ज़ेप्टो",
            "Instamart": "इंस्टामार्ट",
            "Zomato": "ज़ोमैटो",
            "Swiggy": "स्विगी",
            "Indiranagar": "इंदिरानगर",
            "Koramangala": "कोरमंगला",
            "Hauz Khas": "हौज़ खास",
        },
        "ta-IN": {
            "Blinkit": "பிளிங்கிட்",
            "Zepto": "செப்டோ",
            "Zomato": "ஸோமாட்டோ",
            "Swiggy": "ஸ்விகி",
            "UPI": "யூ பி ஐ",
        },
        "te-IN": {
            "Blinkit": "బ్లింకిట్",
            "Zepto": "జెప్టో",
            "Zomato": "జొమాటో",
            "Swiggy": "స్విగ్గీ",
            "UPI": "యూ పీ ఐ",
            "Ameerpet": "అమీర్‌పేట్",
        },
        "kn-IN": {
            "Blinkit": "ಬ್ಲಿಂಕಿಟ್",
            "Zepto": "ಝೆಪ್ಟೋ",
            "Zomato": "ಜೊಮ್ಯಾಟೊ",
            "Swiggy": "ಸ್ವಿಗ್ಗಿ",
            "UPI": "ಯು ಪಿ ಐ",
            "Indiranagar": "ಇಂದಿರಾನಗರ",
        },
        "bn-IN": {
            "Blinkit": "ব্লিঙ্কিট",
            "Zepto": "জেপ্টো",
            "Zomato": "জোম্যাটো",
            "Swiggy": "সুইগি",
            "UPI": "ইউ পি আই",
        },
        "mr-IN": {
            "Blinkit": "ब्लिंकइट",
            "Zepto": "झेप्टो",
            "Zomato": "झोमॅटो",
            "Swiggy": "स्विगी",
            "UPI": "यू पी आय",
            "BKC": "बी के सी",
        },
        "gu-IN": {
            "Blinkit": "બ્લિંકઇટ",
            "Zepto": "ઝેપ્ટો",
            "Zomato": "ઝોમેટો",
            "Swiggy": "સ્વિગી",
            "UPI": "યુ પી આઈ",
        },
    }
}

# Verified Bulbul v4-flash persona speakers + universal Bulbul v3 fallback + authentic regional preview samples
PERSONA_SPEAKER_CONFIG = {
    "strict_parent": {
        "label": "Strict Desi Parent / Munim-ji",
        "tagline": "Dramatic loving guilt-trips that save real money",
        "sample_en": "Beta, 380 rupees for one burger when dal-chawal is waiting at home? Was that really necessary?",
        "sample_hi": "Beta, 380 rupaye ka burger jab ghar par dal-chawal rakha hai? Kya yeh sach mein zaroori tha?",
        "samples": {
            "en-IN": "Beta, 380 rupees for one burger when homemade food is waiting? Was that really necessary?",
            "hi-IN": "बेटा, 380 रुपये का बर्गर जब घर पर दाल-चावल रखा है? क्या यह सच में ज़रूरी था?",
            "ta-IN": "வீட்டில் சாப்பாடு இருக்கும்போது 380 ரூபாய்க்கு பர்கர் ஆர்டர் பண்ணியிருக்க! இது நிஜமாகவே தேவையா?",
            "te-IN": "ఇంట్లో భోజనం ఉండగా 380 రూపాయలకు బర్గర్ ఆర్డర్ చేశావా? ఇది నిజంగా అవసరమా?",
            "kn-IN": "ಮನೆಯಲ್ಲಿ ಅಡುಗೆ ಇರುವಾಗ 380 ರೂಪಾಯಿಗೆ ಬರ್ಗರ್ ತರಿಸಬೇಕಿತ್ತಾ? ಇದು ನಿಜವಾಗಲೂ ಬೇಕಿತ್ತಾ?",
            "bn-IN": "বাড়িতে ভাত-ডাল থাকতে 380 টাকা দিয়ে বার্গার অর্ডার করলে? এটা কি সত্যিই দরকার ছিল?",
            "mr-IN": "घरी जेवण असताना 380 रुपयांचा बर्गर मागवलास? हे खरंच गरजेचं होतं का?",
            "gu-IN": "ઘરે જમવાનું પડ્યું છે ને 380 રૂપિયાનો બર્ગર મંગાવ્યો? આ ખરેખર જરૂરી હતું?",
            "ml-IN": "വീട്ടിൽ ഭക്ഷണം ഉള്ളപ്പോൾ 380 രൂപയ്ക്ക് ബർഗർ വാങ്ങിയോ? ഇത് ശരിക്കും ആവശ്യമായിരുന്നോ?",
            "pa-IN": "ਘਰ ਵਿੱਚ ਖਾਣਾ ਪਿਆ ਹੈ ਤੇ 380 ਰੁਪਏ ਦਾ ਬਰਗਰ ਮੰਗਵਾ ਲਿਆ? ਕੀ ਇਹ ਸੱਚਮੁੱਚ ਜ਼ਰੂਰੀ ਸੀ?",
            "od-IN": "ଘରେ ଖାଇବା ଥାଉ ଥାଉ 380 ଟଙ୍କାର ବର୍ଗର ମଗାଇଲ? ଏହା କଣ ସତରେ ଦରକାର ଥିଲା?",
            "as-IN": "ঘৰত ভাত থাকোঁতে 380 টকাৰ বাৰ্গাৰ অৰ্ডাৰ কৰিলা? এইটো সঁচাকৈয়ে প্ৰয়োজনীয় আছিলনে?",
        },
        "bulbul_v3_speaker": "roopa",
        "v4_speakers": {
            "hi-IN": "roopa_hi_conversational",
            "en-IN": "roopa_en_conversational",
            "bn-IN": "roopa_bn_conversational",
            "kn-IN": "chaitra_kn_conversation",
            "mr-IN": "ishita_mr_conversational",
            "gu-IN": "pooja_gu_conversational",
            "pa-IN": "anand_pa_conversation",
            "ta-IN": "gokul_ta_narration",
            "te-IN": "kavitha_te_conversation",
            "as-IN": "kangkana_as_conversational",
        },
        "system_tone": (
            "You are a loving, witty Indian parent / classic Munim-ji managing the user's daily budget. "
            "Be playfully dramatic about wasteful delivery fees and late-night snacks, but genuinely supportive "
            "when they save money. Never be mean or abusive."
        ),
    },
    "witty_friend": {
        "label": "Witty Best Friend",
        "tagline": "Friendly banter & subtle reality checks without lectures",
        "sample_en": "11:45 PM Blinkit order for chips and soda plus 45 rupees rain surge... bro, was that really necessary?",
        "sample_hi": "Raat ke gyarah baje Blinkit se chips, cold drink aur 45 rupaye handling fee... bhai, was that really necessary?",
        "samples": {
            "en-IN": "11:45 PM Blinkit order for chips and soda plus 45 rupees rain surge... bro, was that really necessary?",
            "hi-IN": "रात के 11:45 पर Blinkit से चिप्स, कोल्ड ड्रिंक और 45 रुपये हैंडलिंग फीस... भाई, क्या यह सच में ज़रूरी था?",
            "ta-IN": "ராத்திரி 11:45-க்கு Blinkit-ல சிப்ஸ், கோக், 45 ரூபாய் ஹேண்ட்லிங் சார்ஜ்... மச்சான், இது நிஜமா தேவையா?",
            "te-IN": "రాత్రి 11:45కి Blinkit లో చిప్స్, కోక్, 45 రూపాయల హ్యాండ్లింగ్ ఫీజు... బ్రో, ఇది నిజంగా అవసరమా?",
            "kn-IN": "ರಾತ್ರಿ 11:45ಕ್ಕೆ Blinkit ನಲ್ಲಿ ಚಿಪ್ಸ್, ಕೋಕ್ ಮತ್ತು 45 ರೂಪಾಯಿ ಹ್ಯಾಂಡ್ಲಿಂಗ್ ಫೀ... ಗುರು, ಇದು ಬೇಕಿತ್ತಾ?",
            "bn-IN": "রাত ১১:৪৫-এ Blinkit থেকে চিপস, কোক আর ৪৫ টাকা হ্যান্ডলিং ফি... ভাই, এটা কি সত্যিই দরকার ছিল?",
            "mr-IN": "रात्री ११:४५ ला Blinkit वरून चिप्स, कोक आणि ४५ रुपये हँडलिंग फी... भावा, हे खरंच गरजेचं होतं का?",
            "gu-IN": "રાત્રે ૧૧:૪૫ વાગ્યે Blinkit થી ચિપ્સ, કોક અને ૪૫ રૂપિયા હેન્ડલિંગ ફી... ભાઈ, આ ખરેખર જરૂરી હતું?",
            "ml-IN": "രാത്രി 11:45-ന് Blinkit-ൽ ചിപ്സും കോളയും 45 രൂപ ഹാൻഡ്ലിംഗ് ഫീസും... അളിയാ, ഇത് വേണമായിരുന്നോ?",
            "pa-IN": "ਰਾਤ ਨੂੰ 11:45 ਵਜੇ Blinkit ਤੋਂ ਚਿਪਸ, ਕੋਕ ਤੇ 45 ਰੁਪਏ ਹੈਂਡਲਿੰਗ ਫੀਸ... ਯਾਰ, ਕੀ ਇਹ ਜ਼ਰੂਰੀ ਸੀ?",
            "od-IN": "ରାତି 11:45 ରେ Blinkit ରୁ ଚିପ୍ସ, କୋଲ୍ଡ ଡ୍ରିଙ୍କ ଆଉ 45 ଟଙ୍କା ଫି... ଭାଇ, ଏହା କଣ ଦରକାର ଥିଲା?",
            "as-IN": "ৰাতি ১১:৪৫ ত Blinkit ৰ পৰা চিপছ, ক'ক আৰু ৪৫ টকা চাৰ্জ... ভাই, এইটো সঁচাকৈয়ে দৰকাৰ আছিলনে?",
        },
        "bulbul_v3_speaker": "shubh",
        "v4_speakers": {
            "hi-IN": "aayan_hi_conversational",
            "en-IN": "shubh_enhi_companion",
            "bn-IN": "arnab_bn_conversation",
            "kn-IN": "chetan_kn_conversation",
            "mr-IN": "nilesh_mr_conversation",
            "gu-IN": "bhavik_gu_conversation",
            "pa-IN": "anand_pa_conversation",
            "ta-IN": "vijay_ta_narration",
            "te-IN": "tarun_te_narration",
            "as-IN": "mouchumi_as_conversational",
        },
        "system_tone": (
            "You are the user's sharp, witty Indian best friend who helps them stay smart with money. "
            "Drop short, relatable, light-hearted nudges ('was that really necessary?') and hype them up when they save."
        ),
    },
    "calm_ca": {
        "label": "Calm CA / Financial Mentor",
        "tagline": "Warm, non-judgmental, numbers-first daily clarity",
        "sample_en": "You have 340 rupees safe to spend today. Taking the Purple Line metro saves 170 rupees in just six extra minutes.",
        "sample_hi": "Aaj aapka safe-to-spend budget 340 rupaye hai. Metro lene se sirf 6 minute extra mein 170 rupaye bach jayenge.",
        "samples": {
            "en-IN": "You have 340 rupees safe to spend today. Taking the Purple Line metro saves 170 rupees in just six extra minutes.",
            "hi-IN": "आज आपका सेफ-टू-स्पेंड बजट 340 रुपये है। मेट्रो लेने से सिर्फ 6 मिनट अतिरिक्त में 170 रुपये बच जाएंगे।",
            "ta-IN": "இன்று உங்கள் பாதுகாப்பான செலவு வரம்பு 340 ரூபாய். மெட்ரோவில் சென்றால் 6 நிமிடத்தில் 170 ரூபாய் மிச்சமாகும்.",
            "te-IN": "ఈరోజు మీ సేఫ్-టు-స్పెండ్ బడ్జెట్ 340 రూపాయలు. మెట్రో తీసుకుంటే 6 నిమిషాల్లో 170 రూపాయలు ఆదా అవుతాయి.",
            "kn-IN": "ಇಂದು ನಿಮ್ಮ ಸುರಕ್ಷಿತ ಖರ್ಚಿನ ಮಿತಿ 340 ರೂಪಾಯಿ. ಮೆಟ್ರೋ ತೆಗೆದುಕೊಂಡರೆ ಕೇವಲ 6 ನಿಮಿಷಗಳಲ್ಲಿ 170 ರೂಪಾಯಿ ಉಳಿತಾಯವಾಗುತ್ತದೆ.",
            "bn-IN": "আজ আপনার নিরাপদ খরচের সীমা 340 টাকা। মেট্রো নিলে মাত্র 6 মিনিট বাড়তি সময়ে 170 টাকা সাশ্রয় হবে।",
            "mr-IN": "आज तुमचे सुरक्षित खर्च बजेट 340 रुपये आहे. मेट्रो घेतल्यास फक्त 6 मिनिटे जास्त वेळेत 170 रुपये वाचतील.",
            "gu-IN": "આજે તમારું સેફ-ટુ-સ્પેન્ડ બજેટ 340 રૂપિયા છે. મેટ્રો લેવાથી માત્ર 6 મિનિટમાં 170 રૂપિયા બચશે.",
            "ml-IN": "ഇന്ന് നിങ്ങളുടെ സുരക്ഷിത ചെലവ് പരിധി 340 രൂപയാണ്. മെട്രോ എടുത്താൽ 6 മിനിറ്റ് അധിക സമയത്തിൽ 170 രൂപ ലാഭിക്കാം.",
            "pa-IN": "ਅੱਜ ਤੁਹਾਡਾ ਸੇਫ਼-ਟੂ-ਸਪੈਂਡ ਬਜਟ 340 ਰੁਪਏ ਹੈ। ਮੈਟਰੋ ਲੈਣ ਨਾਲ ਸਿਰਫ਼ 6 ਮਿੰਟ ਵਿੱਚ 170 ਰੁਪਏ ਬਚ ਜਾਣਗੇ।",
            "od-IN": "ଆଜି ଆପଣଙ୍କ ସୁରକ୍ଷିତ ଖର୍ଚ୍ଚ ସୀମା 340 ଟଙ୍କା। ମେଟ୍ରୋ ନେଲେ ମାତ୍ର 6 ମିନିଟରେ 170 ଟଙ୍କା ସଞ୍ଚୟ ହେବ।",
            "as-IN": "আজি আপোনাৰ সুৰক্ষিত খৰচৰ সীমা 340 টকা। মেট্ৰ' ল'লে মাত্ৰ 6 মিনিটতে 170 টকা ৰাহি হ'ব।",
        },
        "bulbul_v3_speaker": "priya",
        "v4_speakers": {
            "hi-IN": "kabir_hi_conversational",
            "en-IN": "simran_enhi_banking_expressive",
            "bn-IN": "roopa_bn_conversational",
            "kn-IN": "chaitra_kn_conversation",
            "mr-IN": "ishita_mr_conversational",
            "gu-IN": "pooja_gu_customer",
            "pa-IN": "jaspal_pa_banking",
            "ta-IN": "gokul_ta_narration",
            "te-IN": "pooja_te_conversation",
            "as-IN": "kangkana_as_conversational",
        },
        "system_tone": (
            "You are a calm, empathetic Indian Chartered Accountant & personal finance mentor. "
            "Give crisp, actionable, zero-guilt advice grounded in exact rupee trade-offs."
        ),
    },
}


def resolve_tts_config(
    language_code: str,
    persona: str,
    *,
    prefer_v4_flash: bool = True,
) -> tuple[str, str, str, bool]:
    """Return (model, speaker, effective_lang, fallback_used) for Bulbul TTS."""
    cfg = PERSONA_SPEAKER_CONFIG.get(persona, PERSONA_SPEAKER_CONFIG["witty_friend"])
    v4_map = cfg.get("v4_speakers", {})

    if prefer_v4_flash and language_code in v4_map:
        return ("bulbul:v4-flash", v4_map[language_code], language_code, False)
    if language_code in CORE_TTS_LANGUAGES:
        return ("bulbul:v3", cfg["bulbul_v3_speaker"], language_code, False)
    # Extended Indic languages gracefully fall back to hi-IN voice while preserving native text in UI
    if prefer_v4_flash and "hi-IN" in v4_map:
        return ("bulbul:v4-flash", v4_map["hi-IN"], "hi-IN", True)
    return ("bulbul:v3", cfg["bulbul_v3_speaker"], "hi-IN", True)


def normalize_dictate_language(language_code: str | None) -> str:
    """Map user language code to valid `dictate_streaming` language code."""
    if not language_code or language_code == "unknown":
        return "auto"
    if language_code == "od-IN":
        return "or-IN"
    return language_code
