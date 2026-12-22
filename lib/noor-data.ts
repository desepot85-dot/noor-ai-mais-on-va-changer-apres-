export type SearchCategory = 'Coran' | 'Hadiths' | 'Sîra';

export interface FollowUpCard {
  title: string;
  subtitle: string;
  query: string;
}

export interface ScholarlyResponse {
  id: string;
  title: string;
  reference: string;
  arabic: string;
  explanation: string;
  followUps: [FollowUpCard, FollowUpCard];
  source?: 'gemini' | 'library';
}

export interface SuggestionItem {
  id: string;
  label: string;
  category: SearchCategory;
  icon: 'sparkle' | 'book' | 'mosque' | 'moon';
  query: string;
}

export type ModuleId =
  | 'coran'
  | 'hadiths'
  | 'arabe'
  | 'quiz'
  | 'douas'
  | 'calendrier';

export interface ModuleCardData {
  id: ModuleId;
  title: string;
  shortTitle: string;
  image: string;
  imageAlt: string;
  ctaLabel?: string;
  accent: 'emerald' | 'gold' | 'jade';
  subtitle: string;
}

export const HERO_SUGGESTIONS: SuggestionItem[] = [
  {
    id: 'an-nur',
    label: 'Explique le verset de la Lumière',
    category: 'Coran',
    icon: 'sparkle',
    query: 'Explique le verset de la Lumière (Sourate An-Nur, verset 35)',
  },
  {
    id: 'patience',
    label: 'Hadith authentique sur la patience',
    category: 'Hadiths',
    icon: 'book',
    query: 'Cite et explique un hadith authentique sur la patience',
  },
  {
    id: 'hegire',
    label: "Résumé captivant de l'Hégire",
    category: 'Sîra',
    icon: 'mosque',
    query: "Fais un résumé captivant de l'Hégire vers Médine",
  },
  {
    id: 'ramadan',
    label: 'Préparer mon programme Ramadan',
    category: 'Coran',
    icon: 'moon',
    query: 'Aide-moi à préparer un programme spirituel équilibré pour le Ramadan',
  },
];

export const SCHOLARLY_LIBRARY: Record<string, ScholarlyResponse> = {
  'an-nur': {
    id: 'an-nur',
    title: 'Verset de la Lumière (An-Nur, 35)',
    reference: 'Sourate An-Nur • Verset 35',
    arabic:
      'اللَّهُ نُورُ السَّمَاوَاتِ وَالْأَرْضِ ۚ مَثَلُ نُورِهِ كَمِشْكَاةٍ فِيهَا مِصْبَاحٌ',
    explanation:
      "Dieu est la Lumière des cieux et de la terre. Sa lumière dans le cœur du croyant ressemble à une niche abritant une lampe cristalline, alimentée par un olivier béni — lumière sur lumière, guidant vers la sérénité et la clarté intérieure.",
    followUps: [
      {
        title: 'Symbolique de la niche et de la lampe',
        subtitle: 'Tafsîr d’Ibn Kathîr sur les degrés de lumière',
        query: 'Explique la symbolique de la niche, du verre et de la lampe dans An-Nur 35',
      },
      {
        title: 'Invocation prophétique de la Lumière',
        subtitle: "Dou'a authentique pour demander la lumière du cœur",
        query: 'Quelle est l’invocation prophétique de la Lumière (Allâhumma ij‘al fî qalbî nûran) ?',
      },
    ],
    source: 'library',
  },
  patience: {
    id: 'patience',
    title: 'La Beauté de la Patience (As-Sabr)',
    reference: 'Sahîh Muslim • 2999',
    arabic:
      'عَجَبًا لِأَمْرِ الْمُؤْمِنِ إِنَّ أَمْرَهُ كُلَّهُ خَيْرٌ ۖ إِنْ أَصَابَتْهُ ضَرَّاءُ صَبَرَ فَكَانَ خَيْرًا لَهُ',
    explanation:
      "Le Prophète ﷺ enseigne que l'affaire du croyant est étonnante : tout en elle est un bien. S'il est touché par un bonheur, il remercie et c'est un bien pour lui ; s'il est éprouvé, il patiente avec dignité et c'est encore un bien pour lui.",
    followUps: [
      {
        title: 'Les trois formes de patience en Islam',
        subtitle: "Obéissance, retenue et sérénité face à l'épreuve",
        query: 'Quelles sont les trois catégories de patience enseignées par les savants ?',
      },
      {
        title: 'Versets coraniques sur la sérénité',
        subtitle: 'Sourate Ash-Sharh et la promesse de facilité',
        query: 'Explique la Sourate Ash-Sharh : avec la difficulté vient la facilité',
      },
    ],
    source: 'library',
  },
  hegire: {
    id: 'hegire',
    title: "L'Hégire vers Médine (622)",
    reference: 'Sîra Nabawiyya • La Grotte de Thawr',
    arabic:
      'إِذْ يَقُولُ لِصَاحِبِهِ لَا تَحْزَنْ إِنَّ اللَّهَ مَعَنَا',
    explanation:
      "Après treize années de persévérance à La Mecque, le Prophète ﷺ et Abû Bakr entreprirent la traversée vers Yathrib. Réfugiés dans la grotte de Thawr, la parole « Ne t'afflige pas, Dieu est avec nous » scella la naissance d'une cité fondée sur la fraternité et la paix.",
    followUps: [
      {
        title: 'La fraternisation entre Muhâjirûn et Ansâr',
        subtitle: "Comment Médine s'est unie dès l'arrivée du Prophète ﷺ",
        query: "Raconte la fraternisation entre les Émigrés et les Auxiliaires à Médine",
      },
      {
        title: 'La construction de la Mosquée du Prophète',
        subtitle: 'Premier cœur spirituel et communautaire de Médine',
        query: 'Quelle a été la première action du Prophète ﷺ en arrivant à Médine ?',
      },
    ],
    source: 'library',
  },
  ramadan: {
    id: 'ramadan',
    title: 'Programme Spirituel du Ramadan',
    reference: 'Sourate Al-Baqara • Verset 185',
    arabic:
      'شَهْرُ رَمَضَانَ الَّذِي أُنزِلَ فِيهِ الْقُرْآنُ هُدًى لِّلنَّاسِ',
    explanation:
      "Un programme équilibré repose sur quatre piliers quotidiens : 4 pages du Coran après chaque prière (1 Juz par jour), 10 minutes d'adhkar à l'aube et au Maghrib, une aumône discrète hebdomadaire et deux rak'ât de prière nocturne avant le Suhûr.",
    followUps: [
      {
        title: 'Plan de lecture : terminer le Coran en 30 jours',
        subtitle: 'Rythme doux de 4 pages par prière quotidienne',
        query: 'Donne-moi un planning simple pour lire tout le Coran pendant le Ramadan',
      },
      {
        title: 'Les dix dernières nuits & Laylat al-Qadr',
        subtitle: 'Invocations clés et organisation spirituelle',
        query: 'Comment profiter au mieux des dix dernières nuits du Ramadan ?',
      },
    ],
    source: 'library',
  },
  symbolique: {
    id: 'symbolique',
    title: 'La Niche, le Verre et la Lampe',
    reference: 'Tafsîr Ibn Kathîr • An-Nur, 35',
    arabic:
      'نُورٌ عَلَىٰ نُورٍ ۗ يَهْدِي اللَّهُ لِنُورِهِ مَن يَشَاءُ',
    explanation:
      "Les exégètes comparent la niche à la poitrine du croyant, le cristal pur à son cœur limpide, la lampe à la foi vivante et l'huile d'olive pure à la révélation qui l'illumine sans jamais s'éteindre — une harmonie entre nature pure et guidance divine.",
    followUps: [
      {
        title: 'Relire le verset complet An-Nur 35',
        subtitle: 'Retour au verset de la Lumière',
        query: 'Explique le verset de la Lumière (Sourate An-Nur, verset 35)',
      },
      {
        title: 'Hadith sur la pureté du cœur',
        subtitle: "La sagesse prophétique sur l'intention sincère",
        query: 'Cite et explique un hadith authentique sur la patience',
      },
    ],
    source: 'library',
  },
  invocation: {
    id: 'invocation',
    title: 'Invocation Prophétique de la Lumière',
    reference: 'Sahîh al-Bukhârî • 6316',
    arabic:
      'اللَّهُمَّ اجْعَلْ فِي قَلْبِي نُورًا، وَفِي لِسَانِي نُورًا، وَاجْعَلْ لِي نُورًا',
    explanation:
      "En marchant vers la prière de l'aube, le Prophète ﷺ implorait Dieu d'emplir son cœur, sa parole, son regard, son ouïe et chacun de ses pas de lumière — une prière d'alignement complet entre l'intérieur et les actes.",
    followUps: [
      {
        title: 'Verset de la Lumière (An-Nur, 35)',
        subtitle: 'Méditation sur la lumière divine dans le Coran',
        query: 'Explique le verset de la Lumière (Sourate An-Nur, verset 35)',
      },
      {
        title: 'Préparer mon programme Ramadan',
        subtitle: 'Rythme quotidien de lecture et invocations',
        query: 'Aide-moi à préparer un programme spirituel équilibré pour le Ramadan',
      },
    ],
    source: 'library',
  },
};

export const MODULE_CARDS: ModuleCardData[] = [
  {
    id: 'coran',
    title: 'Coran & Récitation',
    shortTitle: 'Coran',
    image: '/images/card-quran.png',
    imageAlt: 'Coran vert émeraude et or posé sur un pupitre en bois sculpté',
    accent: 'emerald',
    subtitle: 'Sourate An-Nur • Récitation apaisante',
  },
  {
    id: 'hadiths',
    title: 'Bibliothèque & Hadiths',
    shortTitle: 'Hadiths',
    image: '/images/card-hadith.png',
    imageAlt: 'Livre illuminé ouvert sur un lutrin en bois rayonnant de lumière dorée',
    accent: 'gold',
    subtitle: 'Recueils authentiques & Sîra',
  },
  {
    id: 'arabe',
    title: "Apprendre l'Arabe",
    shortTitle: 'Arabe',
    image: '/images/card-arabic.png',
    imageAlt: 'Lettre arabe Alif sculptée en verre émeraude et or',
    accent: 'jade',
    subtitle: 'Calligraphie, voyelles & racines',
  },
  {
    id: 'quiz',
    title: 'Quiz Noor Quest',
    shortTitle: 'Quiz',
    image: '/images/card-trophy.png',
    imageAlt: 'Trophée doré brillant avec étoile gravée',
    ctaLabel: 'Jouer',
    accent: 'gold',
    subtitle: 'Défis quotidiens • +50 XP',
  },
  {
    id: 'douas',
    title: "Dou'as & Adhkar",
    shortTitle: "Dou'as",
    image: '/images/card-tasbih.png',
    imageAlt: 'Chapelet Tasbih en perles de jade émeraude et nacre dorée',
    ctaLabel: 'Ouvrir',
    accent: 'emerald',
    subtitle: 'Tasbih interactif & invocations',
  },
  {
    id: 'calendrier',
    title: 'Calendrier & Ramadan',
    shortTitle: 'Calendrier',
    image: '/images/card-ramadan.png',
    imageAlt: 'Croissant de lune doré et lanterne de Ramadan illuminée',
    ctaLabel: 'Ouvrir',
    accent: 'gold',
    subtitle: 'Horaires de prière & suivi Hégirien',
  },
];

export interface QuranVerseItem {
  surah: string;
  number: string;
  arabic: string;
  transliteration: string;
  translation: string;
  durationSec: number;
}

export const QURAN_VERSES: QuranVerseItem[] = [];

export interface HadithItem {
  id: string;
  theme: 'Patience' | 'Miséricorde' | 'Science' | 'Intention';
  source: string;
  arabic: string;
  french: string;
  narrator: string;
}

export const HADITH_COLLECTION: HadithItem[] = [
  {
    id: 'h1',
    theme: 'Intention',
    source: 'Sahîh al-Bukhârî • 1',
    arabic: 'إِنَّمَا الأَعْمَالُ بِالنِّيَّاتِ، وَإِنَّمَا لِكُلِّ امْرِئٍ مَا نَوَى',
    french:
      "Les actes ne valent que par les intentions, et chacun n'obtiendra que ce qu'il a eu réellement l'intention de faire.",
    narrator: 'Rapporté par ‘Umar ibn al-Khattâb',
  },
  {
    id: 'h2',
    theme: 'Miséricorde',
    source: 'Sunan at-Tirmidhî • 1924',
    arabic: 'الرَّاحِمُونَ يَرْحَمُهُمُ الرَّحْمَٰنُ، ارْحَمُوا مَنْ فِي الْأَرْضِ يَرْحَمْكُمْ مَنْ فِي السَّمَاءِ',
    french:
      'Le Tout-Miséricordieux fait miséricorde aux miséricordieux. Soyez miséricordieux envers ceux qui sont sur terre, Celui qui est au ciel vous fera miséricorde.',
    narrator: 'Rapporté par ‘Abdullâh ibn ‘Amr',
  },
  {
    id: 'h3',
    theme: 'Science',
    source: 'Sahîh Muslim • 2699',
    arabic: 'مَنْ سَلَكَ طَرِيقًا يَلْتَمِسُ فِيهِ عِلْمًا، سَهَّلَ اللَّهُ لَهُ بِهِ طَرِيقًا إِلَى الْجَنَّةِ',
    french:
      'Celui qui emprunte un chemin par lequel il recherche une science, Dieu lui facilite par cela un chemin vers le Paradis.',
    narrator: 'Rapporté par Abû Hurayra',
  },
  {
    id: 'h4',
    theme: 'Patience',
    source: 'Sahîh Muslim • 2999',
    arabic: 'عَجَبًا لِأَمْرِ الْمُؤْمِنِ إِنَّ أَمْرَهُ كُلَّهُ خَيْرٌ',
    french:
      "L'affaire du croyant est merveilleuse : tout est un bien pour lui, par la gratitude dans l'aisance et la patience dans l'épreuve.",
    narrator: 'Rapporté par Suhayb ar-Rûmî',
  },
];

export interface ArabicLetterItem {
  id: string;
  letter: string;
  name: string;
  translit: string;
  exampleArabic: string;
  exampleMeaning: string;
  forms: { isolated: string; initial: string; medial: string; final: string };
}

export const ARABIC_LETTERS: ArabicLetterItem[] = [
  {
    id: 'alif',
    letter: 'أ',
    name: 'Alif',
    translit: 'A / Â',
    exampleArabic: 'أَمَان',
    exampleMeaning: 'Paix & sécurité',
    forms: { isolated: 'أ', initial: 'أ', medial: 'ـأ', final: 'ـأ' },
  },
  {
    id: 'nun',
    letter: 'ن',
    name: 'Nûn',
    translit: 'N',
    exampleArabic: 'نُور',
    exampleMeaning: 'Lumière (Noor)',
    forms: { isolated: 'ن', initial: 'نـ', medial: 'ـنـ', final: 'ـن' },
  },
  {
    id: 'sin',
    letter: 'س',
    name: 'Sîn',
    translit: 'S',
    exampleArabic: 'سَلَام',
    exampleMeaning: 'Paix (Salâm)',
    forms: { isolated: 'س', initial: 'سـ', medial: 'ـسـ', final: 'ـس' },
  },
  {
    id: 'ra',
    letter: 'ر',
    name: 'Râ',
    translit: 'R',
    exampleArabic: 'رَحْمَة',
    exampleMeaning: 'Miséricorde (Rahma)',
    forms: { isolated: 'ر', initial: 'ر', medial: 'ـر', final: 'ـر' },
  },
  {
    id: 'qaf',
    letter: 'ق',
    name: 'Qâf',
    translit: 'Q',
    exampleArabic: 'قَلْب',
    exampleMeaning: 'Cœur (Qalb)',
    forms: { isolated: 'ق', initial: 'قـ', medial: 'ـقـ', final: 'ـق' },
  },
];

export interface QuizQuestion {
  id: string;
  question: string;
  options: string[];
  correctIndex: number;
  explanation: string;
}

export const QUIZ_QUESTIONS: QuizQuestion[] = [
  {
    id: 'q1',
    question: 'Dans quelle sourate se trouve le célèbre Verset de la Lumière ?',
    options: ['Sourate Al-Baqara', 'Sourate An-Nur', 'Sourate Yâ-Sîn', 'Sourate Ar-Rahmân'],
    correctIndex: 1,
    explanation: 'Le Verset de la Lumière (Âyat an-Nûr) est le verset 35 de la Sourate An-Nur (24).',
  },
  {
    id: 'q2',
    question: "Quelle grotte abrita le Prophète ﷺ et Abû Bakr lors de l'Hégire ?",
    options: ['La grotte de Hirâ', 'La grotte de Thawr', 'La grotte de Qubâ', 'Le mont Uhud'],
    correctIndex: 1,
    explanation:
      "Ils séjournèrent trois nuits dans la grotte de Thawr, au sud de La Mecque, avant de prendre la route de Médine.",
  },
  {
    id: 'q3',
    question: 'Que signifie le mot arabe « نُور » (Nûr) ?',
    options: ['Sagesse', 'Patience', 'Lumière', 'Voyage'],
    correctIndex: 2,
    explanation: '« Nûr » signifie « Lumière » — symbole de clarté spirituelle et de guidance.',
  },
  {
    id: 'q4',
    question: 'Quel recueil débute par le hadith « Les actes ne valent que par les intentions » ?',
    options: ['Sahîh al-Bukhârî', 'Muwatta Mâlik', 'Sunan Abî Dâwûd', 'Musnad Ahmad'],
    correctIndex: 0,
    explanation: "L'imam al-Bukhârî ouvre son Sahîh par ce hadith fondateur rapporté par ‘Umar ibn al-Khattâb.",
  },
];

export interface DhikrItem {
  id: string;
  label: string;
  arabic: string;
  meaning: string;
  target: number;
}

export const DHIKR_ITEMS: DhikrItem[] = [
  {
    id: 'subhanallah',
    label: 'SubhânAllâh',
    arabic: 'سُبْحَانَ اللَّهِ',
    meaning: 'Gloire et pureté à Dieu',
    target: 33,
  },
  {
    id: 'alhamdulillah',
    label: 'Al-Hamdulillâh',
    arabic: 'الْحَمْدُ لِلَّهِ',
    meaning: 'Louange et gratitude à Dieu',
    target: 33,
  },
  {
    id: 'allahuakbar',
    label: 'Allâhu Akbar',
    arabic: 'اللَّهُ أَكْبَرُ',
    meaning: 'Dieu est le Plus Grand',
    target: 33,
  },
];

export interface PrayerTimeRow {
  name: string;
  time: string;
  arabic: string;
  isNext?: boolean;
}

export const PRAYER_SCHEDULE: PrayerTimeRow[] = [
  { name: 'Fajr', time: '06:18', arabic: 'الفجر' },
  { name: 'Dhuhr', time: '12:44', arabic: 'الظهر' },
  { name: 'Asr', time: '15:12', arabic: 'العصر' },
  { name: 'Maghrib', time: '17:36', arabic: 'المغرب', isNext: true },
  { name: 'Isha', time: '19:08', arabic: 'العشاء' },
];
