/**
 * Localized dialogue strings for Hindi/Hinglish ('hi'), Marathi ('mr'), and English ('en').
 * Every quantity and price is explicitly read back for low-literacy shopkeeper clarity.
 */

export const DIALOGUE_COPY = {
  hi: {
    greeting: 'Namaste! Bataiye, kya chahiye?',
    listeningPrompt: 'Sun raha hoon... Boliye kya saamaan aur kitna kilo chahiye.',
    silenceReprompt: 'Koi awaaz nahi aayi. Mic dabakar boliye, jaise "20 kilo chawal Friday tak".',
    lowConfidence: 'Awaaz saaf nahi aayi, dobara boliye.',
    helpText: 'Aap bol sakte hain: "20 kilo chawal aur 10 kilo cheeni Friday tak", confirm karne ke liye "Haan", badalne ke liye "Nahi, badlo", ya "Mera order kahan hai?".',
    cancelled: 'Theek hai, order radd kar diya gaya. Naya order bol sakte hain.',
    changePrompt: 'Theek hai, item card mein badlav karein ya naya order boliye.',
    noActiveOrder: 'Abhi koi active order nahi hai. Pehle saamaan boliye.',
    confirmReadback: (items, deadlineLabel) => {
      const list = items
        .map((it) => `${it.quantity} ${it.unit === 'kg' ? 'kilo' : it.unit} ${it.productId.replace('_', ' ')}`)
        .join(' aur ');
      return `Aapne ${list} maanga hai, ${deadlineLabel} tak. Kya yeh sahi hai? Haan ya Nahi boliye.`;
    },
    orderPlacedSpeech: (orderId, totalPayable, totalSavings) =>
      `Badhai ho! Aapka group order ${orderId} book ho gaya hai. Kul rakam ${Math.round(totalPayable)} rupaye aur aapki bachat ${Math.round(totalSavings)} rupaye hai.`,
    trackingNotifications: [
      'Group ban raha hai — aas-paas ke dukaandaar jud gaye hain.',
      'Order confirm ho gaya hai! Supplier maal taiyaar kar raha hai.',
      'Tempo nikal chuka hai! Itwari mandi se aapke area ki taraf aa raha hai.',
      'Maal dukaano par pahunch gaya hai! Dhanyavaad VyaparSetu chunn-ne ke liye.'
    ]
  },
  mr: {
    greeting: 'नमस्कार! सांगा, काय साहित्य पाहिजे?',
    listeningPrompt: 'ऐकत आहे... काय आणि किती किलो पाहिजे ते सांगा.',
    silenceReprompt: 'आवाज आला नाही. माईक दाबून बोला, उदा. "वीस किलो तांदूळ शुक्रवार पर्यंत".',
    lowConfidence: 'Awaaz saaf nahi aayi, dobara boliye. आवाज स्पष्ट आला नाही, पुन्हा बोला.',
    helpText: 'तुम्ही बोलू शकता: "20 किलो तांदूळ आणि 10 किलो साखर", पुष्टीसाठी "हो", बदलण्यासाठी "नाही, बदलो", किंवा "माझी ऑर्डर कुठे आहे?".',
    cancelled: 'ठीक आहे, ऑर्डर रद्द केली आहे. नवीन ऑर्डर सांगू शकता.',
    changePrompt: 'ठीक आहे, खालील यादीत बदल करा किंवा पुन्हा बोला.',
    noActiveOrder: 'सध्या कोणतीही चालू ऑर्डर नाही. आधी साहित्य सांगा.',
    confirmReadback: (items, deadlineLabel) => {
      const list = items
        .map((it) => `${it.quantity} ${it.unit === 'kg' ? 'किलो' : it.unit} ${it.productName.split(' (')[0]}`)
        .join(' आणि ');
      return `तुम्ही ${list} मागितले आहे, ${deadlineLabel} पर्यंत. बरोबर आहे का? हो किंवा नाही बोला.`;
    },
    orderPlacedSpeech: (orderId, totalPayable, totalSavings) =>
      `अभिनंदन! तुमची ग्रुप ऑर्डर ${orderId} बुक झाली आहे. एकूण रक्कम ${Math.round(totalPayable)} रुपये आणि तुमची बचत ${Math.round(totalSavings)} रुपये आहे.`,
    trackingNotifications: [
      'गट तयार होत आहे — जवळचे दुकानदार जोडले गेले आहेत.',
      'ऑर्डर कन्फर्म झाली आहे! व्यापारी माल पॅक करत आहे.',
      'टेम्पो निघाला आहे! तुमच्या दुकानाकडे येत आहे.',
      'माल दुकानावर पोहोचला आहे! व्यापारसेतू वापरल्याबद्दल धन्यवाद.'
    ]
  },
  en: {
    greeting: 'Namaste! Bataiye, kya chahiye?',
    listeningPrompt: 'Listening... Speak product, quantity, and delivery day.',
    silenceReprompt: 'Did not hear anything. Tap the mic and say e.g. "20 kg rice by Friday".',
    lowConfidence: 'Awaaz saaf nahi aayi, dobara boliye. Could not hear clearly, please repeat.',
    helpText: 'Say an order like "20 kilo chawal Friday tak", say "Haan" to confirm, "Nahi, badlo" to edit, or "Mera order kahan hai?" to track.',
    cancelled: 'Order cancelled. Tap the mic whenever you are ready to start again.',
    changePrompt: 'Okay, adjust quantities below or speak your updated order.',
    noActiveOrder: 'No active order yet. Speak or type an order first.',
    confirmReadback: (items, deadlineLabel) => {
      const list = items.map((it) => `${it.quantity} ${it.unit} ${it.productName}`).join(' and ');
      return `You requested ${list}, by ${deadlineLabel}. Is that right? Say Haan or Nahi.`;
    },
    orderPlacedSpeech: (orderId, totalPayable, totalSavings) =>
      `Confirmed! Group order ${orderId} is placed. Total payable is ₹${Math.round(totalPayable)} and you saved ₹${Math.round(totalSavings)}.`,
    trackingNotifications: [
      'Group forming — nearby kirana stores within 3 km are locked in.',
      'Confirmed — wholesale supplier has accepted the bulk order.',
      'Dispatched — shared tempo has left the wholesale market.',
      'Delivered — stock delivered to your shop doorstep!'
    ]
  }
};
