import type { BodyRegionId } from "@/shared/bodyMap";

// Fixed tablet copy in each language, so the screens and the confirmation never wait on a translation call.
// The patient's own words are translated for the care team by the voice backend, not here.
// Hindi and Punjabi: have a native speaker read these once before the demo.

export const LANGUAGES = [
  { code: "en", name: "English" },
  { code: "fr", name: "Français" },
  { code: "hi", name: "हिन्दी" },
  { code: "pa", name: "ਪੰਜਾਬੀ" },
] as const;
export type Lang = (typeof LANGUAGES)[number]["code"];

type Copy = {
  chooseLanguage: string;
  bed: string;
  safety: string;
  feelTitle: string;
  feelHint: string;
  tapToSpeak: string;
  listening: string;
  recorded: string;
  redo: string;
  typeInstead: string;
  speakInstead: string;
  typePlaceholder: string;
  micBlocked: string;
  checking: string;
  heardTitle: string;
  heardHint: string;
  unclear: string;
  next: string;
  back: string;
  skip: string;
  whereTitle: string;
  whereHint: string;
  sideFront: string;
  sideBack: string;
  nothingSelected: string;
  reviewTitle: string;
  yourWords: string;
  recording: string;
  areas: string;
  none: string;
  send: string;
  sending: string;
  sentTitle: string;
  sentBody: string;
  another: string;
  error: string;
  notFound: string;
  emptyReport: string;
  messagesTitle: string;
  newMessage: string;
  openMessages: string;
  readAloud: string;
  playRecording: string;
  close: string;
  clear: string;
  latestUpdateTitle: string;
  noMessagesYet: string;
  historyTitle: string;
  historyEmpty: string;
  viewHistory: string;
  filterAll: string;
  filterTeam: string;
  filterYou: string;
  youSent: string;
  receivedByTeam: string;
  seenAt: string;
  latestBadge: string;
  regions: Record<BodyRegionId, string>;
};

export const COPY: Record<Lang, Copy> = {
  en: {
    chooseLanguage: "Choose your language",
    bed: "Bed {bed}",
    safety: "Feeling worse? Press your call button now.",
    feelTitle: "How are you feeling right now?",
    feelHint: "Tap the microphone and tell us in your own words.",
    tapToSpeak: "Tap to speak",
    listening: "Listening… tap to stop",
    recorded: "Recording saved",
    redo: "Record again",
    typeInstead: "Type instead",
    speakInstead: "Speak instead",
    typePlaceholder: "Describe how you feel",
    micBlocked: "The microphone isn't available. You can type instead.",
    checking: "Listening back to your recording…",
    heardTitle: "Is this what you said?",
    heardHint: "Change anything that's wrong, then press Next.",
    unclear: "We couldn't make that out. Please record again, or type instead.",
    next: "Next",
    back: "Back",
    skip: "Skip",
    whereTitle: "Where do you feel it?",
    whereHint: "Tap every area that hurts or feels different.",
    sideFront: "Front",
    sideBack: "Back",
    nothingSelected: "Nothing selected yet",
    reviewTitle: "Ready to send?",
    yourWords: "Your words",
    recording: "Voice recording",
    areas: "Areas",
    none: "None",
    send: "Send to my care team",
    sending: "Sending…",
    sentTitle: "Your care team has received your update",
    sentBody: "Someone from your team will check on you. Thank you.",
    another: "Add another update",
    error: "This couldn't be sent. Please tell your nurse.",
    notFound: "This tablet isn't linked to a bed. Please tell your nurse.",
    emptyReport: "Tell us how you feel or tap an area first.",
    messagesTitle: "Messages from your care team",
    newMessage: "You have a new message from your care team",
    openMessages: "Open",
    readAloud: "Read aloud",
    playRecording: "Play the recording",
    close: "Close",
    clear: "Clear",
    latestUpdateTitle: "Latest from your care team",
    noMessagesYet: "When your doctor or nurse sends a note or voice update, it will appear right here.",
    historyTitle: "Care communication log",
    historyEmpty: "Every update you send and every note from your care team will appear here with timestamps.",
    viewHistory: "View log",
    filterAll: "All",
    filterTeam: "Care team",
    filterYou: "Sent by you",
    youSent: "You sent",
    receivedByTeam: "Received by care team",
    seenAt: "Seen at {time}",
    latestBadge: "Latest",
    regions: {
      head: "Head",
      jaw_neck: "Jaw and neck",
      chest_center: "Centre of chest",
      chest_left: "Left chest",
      chest_right: "Right chest",
      shoulder_left: "Left shoulder",
      shoulder_right: "Right shoulder",
      arm_left: "Left arm",
      arm_right: "Right arm",
      upper_abdomen: "Upper belly",
      lower_abdomen: "Lower belly",
      neck_back: "Back of neck",
      back_upper_left: "Upper back, left",
      back_upper_right: "Upper back, right",
      back_lower: "Lower back",
    },
  },
  fr: {
    chooseLanguage: "Choisissez votre langue",
    bed: "Lit {bed}",
    safety: "Vous vous sentez plus mal ? Appuyez sur la sonnette maintenant.",
    feelTitle: "Comment vous sentez-vous en ce moment ?",
    feelHint: "Appuyez sur le micro et dites-le avec vos mots.",
    tapToSpeak: "Appuyez pour parler",
    listening: "À l'écoute… appuyez pour arrêter",
    recorded: "Enregistrement sauvegardé",
    redo: "Réenregistrer",
    typeInstead: "Écrire plutôt",
    speakInstead: "Parler plutôt",
    typePlaceholder: "Décrivez ce que vous ressentez",
    micBlocked: "Le micro n'est pas disponible. Vous pouvez écrire.",
    checking: "Vérification de votre enregistrement…",
    heardTitle: "Est-ce bien ce que vous avez dit ?",
    heardHint: "Corrigez ce qui ne va pas, puis appuyez sur Suivant.",
    unclear: "Nous n'avons pas bien compris. Réenregistrez ou écrivez plutôt.",
    next: "Suivant",
    back: "Retour",
    skip: "Passer",
    whereTitle: "Où le ressentez-vous ?",
    whereHint: "Touchez chaque zone douloureuse ou inhabituelle.",
    sideFront: "Devant",
    sideBack: "Dos",
    nothingSelected: "Aucune zone choisie",
    reviewTitle: "Prêt à envoyer ?",
    yourWords: "Vos mots",
    recording: "Enregistrement vocal",
    areas: "Zones",
    none: "Aucune",
    send: "Envoyer à mon équipe soignante",
    sending: "Envoi…",
    sentTitle: "Votre équipe soignante a reçu votre message",
    sentBody: "Un membre de l'équipe viendra vous voir. Merci.",
    another: "Ajouter un autre message",
    error: "L'envoi a échoué. Prévenez votre infirmière.",
    notFound: "Cette tablette n'est liée à aucun lit. Prévenez votre infirmière.",
    emptyReport: "Dites-nous comment vous vous sentez ou touchez d'abord une zone.",
    messagesTitle: "Messages de votre équipe soignante",
    newMessage: "Vous avez un nouveau message de votre équipe soignante",
    openMessages: "Ouvrir",
    readAloud: "Lire à voix haute",
    playRecording: "Écouter l'enregistrement",
    close: "Fermer",
    clear: "Effacer",
    latestUpdateTitle: "Dernier message de votre équipe soignante",
    noMessagesYet: "Dès que votre médecin ou infirmière enverra une note ou un message vocal, il apparaîtra ici.",
    historyTitle: "Journal des échanges",
    historyEmpty: "Chaque message envoyé et chaque note de votre équipe apparaîtra ici avec l'heure.",
    viewHistory: "Voir le journal",
    filterAll: "Tout",
    filterTeam: "Équipe soignante",
    filterYou: "Envoyé par vous",
    youSent: "Vous avez envoyé",
    receivedByTeam: "Reçu par l'équipe",
    seenAt: "Lu à {time}",
    latestBadge: "Plus récent",
    regions: {
      head: "Tête",
      jaw_neck: "Mâchoire et cou",
      chest_center: "Centre de la poitrine",
      chest_left: "Poitrine, côté gauche",
      chest_right: "Poitrine, côté droit",
      shoulder_left: "Épaule gauche",
      shoulder_right: "Épaule droite",
      arm_left: "Bras gauche",
      arm_right: "Bras droit",
      upper_abdomen: "Haut du ventre",
      lower_abdomen: "Bas du ventre",
      neck_back: "Nuque",
      back_upper_left: "Haut du dos, gauche",
      back_upper_right: "Haut du dos, droite",
      back_lower: "Bas du dos",
    },
  },
  hi: {
    chooseLanguage: "अपनी भाषा चुनें",
    bed: "बिस्तर {bed}",
    safety: "तबीयत ज़्यादा खराब लगे? अभी कॉल बटन दबाएँ।",
    feelTitle: "आप अभी कैसा महसूस कर रहे हैं?",
    feelHint: "माइक्रोफ़ोन दबाएँ और अपने शब्दों में बताएँ।",
    tapToSpeak: "बोलने के लिए दबाएँ",
    listening: "सुन रहे हैं… रोकने के लिए दबाएँ",
    recorded: "रिकॉर्डिंग सेव हो गई",
    redo: "फिर से रिकॉर्ड करें",
    typeInstead: "इसके बजाय लिखें",
    speakInstead: "इसके बजाय बोलें",
    typePlaceholder: "बताइए आप कैसा महसूस कर रहे हैं",
    micBlocked: "माइक्रोफ़ोन उपलब्ध नहीं है। आप लिखकर बता सकते हैं।",
    checking: "आपकी रिकॉर्डिंग सुनी जा रही है…",
    heardTitle: "क्या आपने यही कहा?",
    heardHint: "जो गलत है उसे ठीक करें, फिर आगे दबाएँ।",
    unclear: "हम ठीक से समझ नहीं पाए। कृपया फिर से रिकॉर्ड करें या लिखकर बताएँ।",
    next: "आगे",
    back: "पीछे",
    skip: "छोड़ें",
    whereTitle: "आपको कहाँ महसूस हो रहा है?",
    whereHint: "हर उस जगह को दबाएँ जहाँ दर्द है या कुछ अलग लग रहा है।",
    sideFront: "सामने",
    sideBack: "पीठ",
    nothingSelected: "अभी कुछ नहीं चुना गया",
    reviewTitle: "भेजने के लिए तैयार?",
    yourWords: "आपके शब्द",
    recording: "आवाज़ की रिकॉर्डिंग",
    areas: "जगहें",
    none: "कोई नहीं",
    send: "मेरी देखभाल टीम को भेजें",
    sending: "भेजा जा रहा है…",
    sentTitle: "आपकी देखभाल टीम को आपकी जानकारी मिल गई है",
    sentBody: "आपकी टीम का कोई सदस्य आपको देखने आएगा। धन्यवाद।",
    another: "एक और जानकारी भेजें",
    error: "यह भेजा नहीं जा सका। कृपया अपनी नर्स को बताएँ।",
    notFound: "यह टैबलेट किसी बिस्तर से जुड़ा नहीं है। कृपया अपनी नर्स को बताएँ।",
    emptyReport: "पहले बताइए आप कैसा महसूस कर रहे हैं या कोई जगह चुनें।",
    messagesTitle: "आपकी देखभाल टीम के संदेश",
    newMessage: "आपकी देखभाल टीम से एक नया संदेश आया है",
    openMessages: "खोलें",
    readAloud: "पढ़कर सुनाएँ",
    playRecording: "रिकॉर्डिंग सुनें",
    close: "बंद करें",
    clear: "साफ़ करें",
    latestUpdateTitle: "आपकी देखभाल टीम का ताज़ा संदेश",
    noMessagesYet: "जब आपके डॉक्टर या नर्स कोई संदेश या आवाज़ भेजेंगे, तो वह यहीं दिखाई देगा।",
    historyTitle: "बातचीत का रिकॉर्ड",
    historyEmpty: "आपका भेजा हर अपडेट और देखभाल टीम का हर संदेश यहाँ समय के साथ दिखाई देगा।",
    viewHistory: "रिकॉर्ड देखें",
    filterAll: "सभी",
    filterTeam: "देखभाल टीम",
    filterYou: "आपने भेजा",
    youSent: "आपने भेजा",
    receivedByTeam: "देखभाल टीम को मिल गया",
    seenAt: "{time} पर देखा गया",
    latestBadge: "ताज़ा",
    regions: {
      head: "सिर",
      jaw_neck: "जबड़ा और गर्दन",
      chest_center: "छाती का बीच",
      chest_left: "छाती का बायाँ हिस्सा",
      chest_right: "छाती का दायाँ हिस्सा",
      shoulder_left: "बायाँ कंधा",
      shoulder_right: "दायाँ कंधा",
      arm_left: "बायीं बाँह",
      arm_right: "दायीं बाँह",
      upper_abdomen: "पेट का ऊपरी हिस्सा",
      lower_abdomen: "पेट का निचला हिस्सा",
      neck_back: "गर्दन का पिछला हिस्सा",
      back_upper_left: "पीठ का ऊपरी बायाँ हिस्सा",
      back_upper_right: "पीठ का ऊपरी दायाँ हिस्सा",
      back_lower: "पीठ का निचला हिस्सा",
    },
  },
  pa: {
    chooseLanguage: "ਆਪਣੀ ਭਾਸ਼ਾ ਚੁਣੋ",
    bed: "ਬਿਸਤਰਾ {bed}",
    safety: "ਤਬੀਅਤ ਹੋਰ ਖ਼ਰਾਬ ਲੱਗੇ? ਹੁਣੇ ਕਾਲ ਬਟਨ ਦਬਾਓ।",
    feelTitle: "ਤੁਸੀਂ ਹੁਣ ਕਿਵੇਂ ਮਹਿਸੂਸ ਕਰ ਰਹੇ ਹੋ?",
    feelHint: "ਮਾਈਕ੍ਰੋਫ਼ੋਨ ਦਬਾਓ ਅਤੇ ਆਪਣੇ ਸ਼ਬਦਾਂ ਵਿੱਚ ਦੱਸੋ।",
    tapToSpeak: "ਬੋਲਣ ਲਈ ਦਬਾਓ",
    listening: "ਸੁਣ ਰਹੇ ਹਾਂ… ਰੋਕਣ ਲਈ ਦਬਾਓ",
    recorded: "ਰਿਕਾਰਡਿੰਗ ਸੰਭਾਲ ਲਈ ਗਈ",
    redo: "ਦੁਬਾਰਾ ਰਿਕਾਰਡ ਕਰੋ",
    typeInstead: "ਇਸ ਦੀ ਬਜਾਏ ਲਿਖੋ",
    speakInstead: "ਇਸ ਦੀ ਬਜਾਏ ਬੋਲੋ",
    typePlaceholder: "ਦੱਸੋ ਤੁਸੀਂ ਕਿਵੇਂ ਮਹਿਸੂਸ ਕਰ ਰਹੇ ਹੋ",
    micBlocked: "ਮਾਈਕ੍ਰੋਫ਼ੋਨ ਉਪਲਬਧ ਨਹੀਂ ਹੈ। ਤੁਸੀਂ ਲਿਖ ਕੇ ਦੱਸ ਸਕਦੇ ਹੋ।",
    checking: "ਤੁਹਾਡੀ ਰਿਕਾਰਡਿੰਗ ਸੁਣੀ ਜਾ ਰਹੀ ਹੈ…",
    heardTitle: "ਕੀ ਤੁਸੀਂ ਇਹੀ ਕਿਹਾ?",
    heardHint: "ਜੋ ਗਲਤ ਹੈ ਉਸਨੂੰ ਠੀਕ ਕਰੋ, ਫਿਰ ਅੱਗੇ ਦਬਾਓ।",
    unclear: "ਅਸੀਂ ਠੀਕ ਤਰ੍ਹਾਂ ਸਮਝ ਨਹੀਂ ਸਕੇ। ਕਿਰਪਾ ਕਰਕੇ ਦੁਬਾਰਾ ਰਿਕਾਰਡ ਕਰੋ ਜਾਂ ਲਿਖ ਕੇ ਦੱਸੋ।",
    next: "ਅੱਗੇ",
    back: "ਪਿੱਛੇ",
    skip: "ਛੱਡੋ",
    whereTitle: "ਤੁਹਾਨੂੰ ਕਿੱਥੇ ਮਹਿਸੂਸ ਹੁੰਦਾ ਹੈ?",
    whereHint: "ਹਰ ਉਸ ਥਾਂ ਨੂੰ ਦਬਾਓ ਜਿੱਥੇ ਦਰਦ ਹੈ ਜਾਂ ਕੁਝ ਵੱਖਰਾ ਲੱਗਦਾ ਹੈ।",
    sideFront: "ਸਾਹਮਣੇ",
    sideBack: "ਪਿੱਠ",
    nothingSelected: "ਹਾਲੇ ਕੁਝ ਨਹੀਂ ਚੁਣਿਆ",
    reviewTitle: "ਭੇਜਣ ਲਈ ਤਿਆਰ?",
    yourWords: "ਤੁਹਾਡੇ ਸ਼ਬਦ",
    recording: "ਆਵਾਜ਼ ਦੀ ਰਿਕਾਰਡਿੰਗ",
    areas: "ਥਾਵਾਂ",
    none: "ਕੋਈ ਨਹੀਂ",
    send: "ਮੇਰੀ ਦੇਖਭਾਲ ਟੀਮ ਨੂੰ ਭੇਜੋ",
    sending: "ਭੇਜਿਆ ਜਾ ਰਿਹਾ ਹੈ…",
    sentTitle: "ਤੁਹਾਡੀ ਦੇਖਭਾਲ ਟੀਮ ਨੂੰ ਤੁਹਾਡੀ ਜਾਣਕਾਰੀ ਮਿਲ ਗਈ ਹੈ",
    sentBody: "ਤੁਹਾਡੀ ਟੀਮ ਦਾ ਕੋਈ ਮੈਂਬਰ ਤੁਹਾਨੂੰ ਦੇਖਣ ਆਵੇਗਾ। ਧੰਨਵਾਦ।",
    another: "ਹੋਰ ਜਾਣਕਾਰੀ ਭੇਜੋ",
    error: "ਇਹ ਭੇਜਿਆ ਨਹੀਂ ਜਾ ਸਕਿਆ। ਕਿਰਪਾ ਕਰਕੇ ਆਪਣੀ ਨਰਸ ਨੂੰ ਦੱਸੋ।",
    notFound: "ਇਹ ਟੈਬਲੇਟ ਕਿਸੇ ਬਿਸਤਰੇ ਨਾਲ ਨਹੀਂ ਜੁੜਿਆ। ਕਿਰਪਾ ਕਰਕੇ ਆਪਣੀ ਨਰਸ ਨੂੰ ਦੱਸੋ।",
    emptyReport: "ਪਹਿਲਾਂ ਦੱਸੋ ਤੁਸੀਂ ਕਿਵੇਂ ਮਹਿਸੂਸ ਕਰ ਰਹੇ ਹੋ ਜਾਂ ਕੋਈ ਥਾਂ ਚੁਣੋ।",
    messagesTitle: "ਤੁਹਾਡੀ ਦੇਖਭਾਲ ਟੀਮ ਦੇ ਸੁਨੇਹੇ",
    newMessage: "ਤੁਹਾਡੀ ਦੇਖਭਾਲ ਟੀਮ ਵੱਲੋਂ ਨਵਾਂ ਸੁਨੇਹਾ ਆਇਆ ਹੈ",
    openMessages: "ਖੋਲ੍ਹੋ",
    readAloud: "ਪੜ੍ਹ ਕੇ ਸੁਣਾਓ",
    playRecording: "ਰਿਕਾਰਡਿੰਗ ਸੁਣੋ",
    close: "ਬੰਦ ਕਰੋ",
    clear: "ਸਾਫ਼ ਕਰੋ",
    latestUpdateTitle: "ਤੁਹਾਡੀ ਦੇਖਭਾਲ ਟੀਮ ਦਾ ਤਾਜ਼ਾ ਸੁਨੇਹਾ",
    noMessagesYet: "ਜਦੋਂ ਤੁਹਾਡੇ ਡਾਕਟਰ ਜਾਂ ਨਰਸ ਕੋਈ ਸੁਨੇਹਾ ਜਾਂ ਆਵਾਜ਼ ਭੇਜਣਗੇ, ਤਾਂ ਉਹ ਇੱਥੇ ਦਿਖਾਈ ਦੇਵੇਗਾ।",
    historyTitle: "ਗੱਲਬਾਤ ਦਾ ਰਿਕਾਰਡ",
    historyEmpty: "ਤੁਹਾਡਾ ਭੇਜਿਆ ਹਰ ਅਪਡੇਟ ਅਤੇ ਟੀਮ ਦਾ ਹਰ ਸੁਨੇਹਾ ਇੱਥੇ ਸਮੇਂ ਸਮੇਤ ਦਰਜ ਹੋਵੇਗਾ।",
    viewHistory: "ਰਿਕਾਰਡ ਦੇਖੋ",
    filterAll: "ਸਾਰੇ",
    filterTeam: "ਦੇਖਭਾਲ ਟੀਮ",
    filterYou: "ਤੁਸੀਂ ਭੇਜਿਆ",
    youSent: "ਤੁਸੀਂ ਭੇਜਿਆ",
    receivedByTeam: "ਦੇਖਭਾਲ ਟੀਮ ਨੂੰ ਮਿਲ ਗਿਆ",
    seenAt: "{time} 'ਤੇ ਦੇਖਿਆ ਗਿਆ",
    latestBadge: "ਤਾਜ਼ਾ",
    regions: {
      head: "ਸਿਰ",
      jaw_neck: "ਜਬਾੜਾ ਅਤੇ ਗਰਦਨ",
      chest_center: "ਛਾਤੀ ਦਾ ਵਿਚਕਾਰ",
      chest_left: "ਛਾਤੀ ਦਾ ਖੱਬਾ ਪਾਸਾ",
      chest_right: "ਛਾਤੀ ਦਾ ਸੱਜਾ ਪਾਸਾ",
      shoulder_left: "ਖੱਬਾ ਮੋਢਾ",
      shoulder_right: "ਸੱਜਾ ਮੋਢਾ",
      arm_left: "ਖੱਬੀ ਬਾਂਹ",
      arm_right: "ਸੱਜੀ ਬਾਂਹ",
      upper_abdomen: "ਪੇਟ ਦਾ ਉੱਪਰਲਾ ਹਿੱਸਾ",
      lower_abdomen: "ਪੇਟ ਦਾ ਹੇਠਲਾ ਹਿੱਸਾ",
      neck_back: "ਗਰਦਨ ਦਾ ਪਿਛਲਾ ਹਿੱਸਾ",
      back_upper_left: "ਪਿੱਠ ਦਾ ਉੱਪਰਲਾ ਖੱਬਾ ਹਿੱਸਾ",
      back_upper_right: "ਪਿੱਠ ਦਾ ਉੱਪਰਲਾ ਸੱਜਾ ਹਿੱਸਾ",
      back_lower: "ਪਿੱਠ ਦਾ ਹੇਠਲਾ ਹਿੱਸਾ",
    },
  },
};
