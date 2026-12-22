export type PillarId =
  | 'coran'
  | 'hadiths'
  | 'arabe'
  | 'quiz'
  | 'douas'
  | 'priere'
  | 'ramadan'
  | 'sira'
  | 'zakat'
  | 'studio';

export interface PillarDefinition {
  id: PillarId;
  order: number;
  title: string;
  shortTitle: string;
  subtitle: string;
  image: string;
  imageAlt: string;
  accent: 'emerald' | 'gold' | 'jade';
  rangeLabel: string;
}

export interface FeatureCatalogItem {
  id: number;
  badge: string;
  pillarId: PillarId;
  title: string;
  description: string;
}

export const PILLARS: PillarDefinition[] = [
  {
    id: 'coran',
    order: 1,
    title: 'Coran & Récitation',
    shortTitle: 'Coran',
    subtitle: 'Mushaf, Hifz, Tajwid & Tafsîr IA',
    image: '/images/card-quran.png',
    imageAlt: 'Coran 3D vert émeraude et or posé sur un pupitre en bois sculpté',
    accent: 'emerald',
    rangeLabel: '#01 – #10',
  },
  {
    id: 'hadiths',
    order: 2,
    title: 'Bibliothèque & Hadiths',
    shortTitle: 'Hadiths',
    subtitle: 'Recueils authentiques & érudition',
    image: '/images/card-hadith.png',
    imageAlt: 'Livre islamique 3D illuminé ouvert sur un pupitre en bois',
    accent: 'gold',
    rangeLabel: '#11 – #20',
  },
  {
    id: 'arabe',
    order: 3,
    title: "Apprendre l'Arabe",
    shortTitle: 'Arabe',
    subtitle: 'Alphabet, voyelles, racines & calligraphie',
    image: '/images/card-arabic.png',
    imageAlt: 'Lettre arabe Alif sculptée en 3D émeraude et or',
    accent: 'jade',
    rangeLabel: '#21 – #30',
  },
  {
    id: 'quiz',
    order: 4,
    title: 'Quiz Noor Quest',
    shortTitle: 'Quiz',
    subtitle: 'Défis chrono, campagnes & rangs',
    image: '/images/card-trophy.png',
    imageAlt: 'Trophée métallique 3D doré brillant',
    accent: 'gold',
    rangeLabel: '#31 – #40',
  },
  {
    id: 'douas',
    order: 5,
    title: "Dou'as & Adhkar",
    shortTitle: "Dou'as",
    subtitle: 'Tasbih 3D, invocations & 99 Noms',
    image: '/images/card-tasbih.png',
    imageAlt: 'Chapelet Tasbih 3D en perles émeraude et nacre dorée',
    accent: 'emerald',
    rangeLabel: '#41 – #50',
  },
  {
    id: 'priere',
    order: 6,
    title: 'Prière & Qibla',
    shortTitle: 'Prière',
    subtitle: 'Horaires, boussole Qibla & guides',
    image: '/images/card-qibla.png',
    imageAlt: 'Boussole Qibla 3D dorée avec aiguille lumineuse émeraude',
    accent: 'gold',
    rangeLabel: '#51 – #60',
  },
  {
    id: 'ramadan',
    order: 7,
    title: 'Ramadan & Hajj',
    shortTitle: 'Ramadan',
    subtitle: 'Calendrier Hégirien, jeûne & pèlerinage',
    image: '/images/card-ramadan.png',
    imageAlt: 'Croissant de lune doré 3D et lanterne lumineuse de Ramadan',
    accent: 'gold',
    rangeLabel: '#61 – #70',
  },
  {
    id: 'sira',
    order: 8,
    title: 'Histoire & Sîra',
    shortTitle: 'Sîra',
    subtitle: 'Vie prophétique, cités sacrées & patrimoine',
    image: '/images/card-sira.png',
    imageAlt: 'Mosquée historique 3D illuminée avec coupole émeraude et minarets',
    accent: 'emerald',
    rangeLabel: '#71 – #80',
  },
  {
    id: 'zakat',
    order: 9,
    title: 'Zakat & Famille',
    shortTitle: 'Zakat',
    subtitle: 'Calculateurs, éthique & vie quotidienne',
    image: '/images/card-zakat.png',
    imageAlt: 'Balance dorée 3D symbole de justice et de Zakat',
    accent: 'gold',
    rangeLabel: '#81 – #90',
  },
  {
    id: 'studio',
    order: 10,
    title: 'Studio Créateur',
    shortTitle: 'Studio',
    subtitle: 'Recherche 100 outils, création & personnalisation',
    image: '/images/card-studio.png',
    imageAlt: 'Orbe cristallin 3D lumineux émeraude et or',
    accent: 'jade',
    rangeLabel: '#91 – #100',
  },
];

const RAW_FEATURES: Array<[number, PillarId, string, string]> = [
  // Pilier 1 — Coran & Récitation (1–10)
  [1, 'coran', 'Lecteur Mushaf complet', 'Navigation fluide par sourate, juz et page avec calligraphie arabe claire et traduction française.'],
  [2, 'coran', 'Mode Hifz (Mémorisation)', 'Masquage progressif des versets et révision espacée pour ancrer durablement chaque passage.'],
  [3, 'coran', 'Planificateur de Khatma', 'Découpage automatique d’un objectif de lecture complète selon ton rythme quotidien.'],
  [4, 'coran', 'Coach Tajwid interactif', 'Mise en couleur des règles de récitation et repères phonétiques pas à pas.'],
  [5, 'coran', 'Tafsir IA verset par verset', 'Éclairage contextuel et exégèse synthétique pour chaque ayah sélectionnée.'],
  [6, 'coran', 'Répétiteur audio en boucle A-B', 'Répétition ciblée d’un segment de versets pour perfectionner prononciation et fluidité.'],
  [7, 'coran', 'Recherche thématique Coran', 'Exploration instantanée des versets classés par thèmes spirituels, éthiques et pratiques.'],
  [8, 'coran', 'Causes de la Révélation (Asbab an-Nuzul)', 'Contexte historique authentifié entourant la révélation des sourates et versets majeurs.'],
  [9, 'coran', 'Verset du Jour partageable HD', 'Mise en page lumineuse haute définition d’un verset choisi prêt à être sauvegardé.'],
  [10, 'coran', 'Carnet de notes & favoris coraniques', 'Espace personnel pour annoter, classer et retrouver tes versets médités.'],

  // Pilier 2 — Bibliothèque & Hadiths (11–20)
  [11, 'hadiths', 'Explorateur Sahih Al-Bukhari', 'Parcours structuré par livres et chapitres du recueil authentique d’Al-Bukhari.'],
  [12, 'hadiths', 'Explorateur Sahih Muslim', 'Consultation thématique des narrations authentifiées du Sahih Muslim avec références.'],
  [13, 'hadiths', 'Les 40 Hadiths An-Nawawi', 'Étude guidée des quarante fondements prophétiques commentés en français clair.'],
  [14, 'hadiths', 'Riyad As-Salihin par chapitre', 'Les Jardins des Vertueux organisés par vertus du cœur et comportements quotidiens.'],
  [15, 'hadiths', "Vérificateur d'authenticité IA", 'Identification rapide de la source, du degré d’authenticité et des chaînes connues.'],
  [16, 'hadiths', 'Fiches des Compagnons (Sahaba)', 'Portraits biographiques et enseignements marquants des hommes et femmes autour du Prophète ﷺ.'],
  [17, 'hadiths', 'Encyclopédie des Hadiths Qudsi', 'Compilation commentée des paroles sacrées rapportées par le Messager ﷺ.'],
  [18, 'hadiths', 'Résumeur de livres islamiques IA', 'Synthèses structurées des grands ouvrages classiques de spiritualité et de jurisprudence.'],
  [19, 'hadiths', 'Lexique des termes islamiques', 'Dictionnaire précis et accessible des notions arabes essentielles du patrimoine islamique.'],
  [20, 'hadiths', 'Générateur de cartes Hadith HD', 'Création de visuels élégants combinant calligraphie arabe, traduction et référence exacte.'],

  // Pilier 3 — Apprendre l'Arabe (21–30)
  [21, 'arabe', 'Alphabet arabe interactif', 'Découverte des 28 lettres dans leurs formes isolée, initiale, médiane et finale.'],
  [22, 'arabe', 'Maîtrise des voyelles (Harakaat)', 'Entraînement pratique sur la fatha, kasra, damma, soukoun, chadda et tanwin.'],
  [23, 'arabe', 'Flashcards 300 mots du Coran', 'Cartes mémoire intelligentes couvrant le vocabulaire le plus fréquent du texte coranique.'],
  [24, 'arabe', 'Analyseur de racines trilitères', 'Décomposition des mots arabes vers leur racine à trois lettres et leurs dérivés clés.'],
  [25, 'arabe', 'Atelier de calligraphie guidée', 'Apprentissage du tracé harmonieux des lettres arabes avec repères de direction.'],
  [26, 'arabe', "Points d'articulation (Makharij)", 'Schémas précis de prononciation pour distinguer chaque consonne arabe avec justesse.'],
  [27, 'arabe', "Dialogues d'arabe quotidien", 'Situations usuelles de conversation avec transcription phonétique et traduction.'],
  [28, 'arabe', 'Grammaire simplifiée (Nahw & Sarf)', 'Fiches visuelles claires sur la structure de la phrase et la morphologie arabe.'],
  [29, 'arabe', 'Dictée & reconnaissance visuelle', 'Exercices progressifs de lecture rapide et d’identification des mots vocalisés.'],
  [30, 'arabe', "Suivi de maîtrise de l'arabe (%)", 'Indicateur consolidé de progression sur l’alphabet, le vocabulaire et la lecture.'],

  // Pilier 4 — Quiz Noor Quest (31–40)
  [31, 'quiz', 'Campagne Histoire & Sîra', 'Parcours scénarisé par chapitres pour tester tes connaissances de la vie prophétique.'],
  [32, 'quiz', 'Défi Chrono 60 secondes', 'Série rapide de questions pour mesurer réflexes et précision sous pression.'],
  [33, 'quiz', 'Générateur de Quiz IA sur mesure', 'Création instantanée de questionnaires adaptés à ton niveau et au sujet souhaité.'],
  [34, 'quiz', 'Quiz « Devine la Sourate »', 'Reconnais la sourate correspondante à partir d’un extrait, d’un thème ou d’un indice.'],
  [35, 'quiz', 'Quiz Histoires des Prophètes', 'Questions ludiques et éducatives sur les récits coraniques des Messagers.'],
  [36, 'quiz', 'Quiz Compagnons & Héros', 'Teste ta connaissance des grandes figures historiques et savantes de l’Islam.'],
  [37, 'quiz', 'Quiz Géographie Sacrée', 'Exploration des lieux emblématiques, mosquées historiques et routes de la Sîra.'],
  [38, 'quiz', 'Mode Survie 3 Vies', 'Enchaîne les bonnes réponses le plus loin possible sans perdre tes trois cœurs.'],
  [39, 'quiz', 'Défi quotidien (+50 XP)', 'Nouvelle série journalière récompensée en points d’expérience et maintien de flamme.'],
  [40, 'quiz', 'Certificats & Rangs de progression', 'Paliers honorifiques et diplômes visuels célébrant chaque cap d’apprentissage.'],

  // Pilier 5 — Dou'as & Adhkar (41–50)
  [41, 'douas', 'Adhkar du matin', 'Récitations authentiques de l’aube avec compteur intégré et traduction fluide.'],
  [42, 'douas', 'Adhkar du soir', 'Invocations apaisantes de fin de journée pour clore le jour dans la sérénité.'],
  [43, 'douas', 'Tasbih digital 3D interactif', 'Chapelet lumineux tactile avec cycles de 33, 99 ou personnalisés.'],
  [44, 'douas', 'Dou’as coraniques (Rabbana)', 'Les invocations tirées directement du Coran accompagnées de leur sens profond.'],
  [45, 'douas', "Dou'as selon l'émotion", 'Sélection bienveillante d’invocations pour la paix, la gratitude, l’épreuve ou l’espoir.'],
  [46, 'douas', 'Dou’as de la prière', 'Formules d’ouverture, d’inclinaison, de prosternation et d’après-salât.'],
  [47, 'douas', 'Dou’as voyage, maison & sommeil', 'Invocations prophétiques dédiées aux déplacements, au foyer et au repos nocturne.'],
  [48, 'douas', "Les 99 Noms d'Allah (Asma ul-Husna)", 'Méditation structurée sur chaque Nom divin, sa calligraphie et sa signification.'],
  [49, 'douas', "Assistant IA « Trouver ma Dou'a »", 'Recherche guidée de l’invocation la plus adaptée à ta situation du moment.'],
  [50, 'douas', 'Journal de gratitude spirituelle', 'Carnet intime pour noter tes bienfaits quotidiens et intentions de cœur.'],

  // Pilier 6 — Prière & Qibla (51–60)
  [51, 'priere', 'Horaires de prière temps réel', 'Calcul précis des cinq prières quotidiennes avec compte à rebours vers la prochaine.'],
  [52, 'priere', 'Boussole Qibla interactive', 'Orientation précise vers La Mecque avec repère d’azimut et alignement visuel.'],
  [53, 'priere', 'Guide des ablutions (Wudu & Tayammum)', 'Étapes illustrées et conditions de validité des ablutions majeures, mineures et sèches.'],
  [54, 'priere', 'Guide pas-à-pas des 5 prières', 'Séquence complète des postures, récitations et nombre d’unités pour chaque prière.'],
  [55, 'priere', 'Tracker quotidien des 5 prières', 'Suivi apaisant de ta régularité quotidienne et historique hebdomadaire.'],
  [56, 'priere', 'Calculateur de prières ratées (Qada)', 'Planification bienveillante pour rattraper progressivement ses prières manquées.'],
  [57, 'priere', 'Checklist Sunnah du Vendredi', 'Rappel structuré des actes méritoires du Jumu‘a, de Sourate Al-Kahf aux salutations.'],
  [58, 'priere', "Guide prière d'Istikhara", 'Méthode authentique et invocation complète de la prière de consultation.'],
  [59, 'priere', 'Guide prière nocturne (Tahajjud)', 'Repères sur le dernier tiers de la nuit et conseils pour installer une routine nocturne.'],
  [60, 'priere', 'Rappels des temps méritoires', 'Notifications douces pour Duha, le vendredi avant Maghrib et les moments d’exaucement.'],

  // Pilier 7 — Ramadan & Hajj (61–70)
  [61, 'ramadan', 'Calendrier Hégirien synchronisé', 'Correspondance quotidienne entre calendrier lunaire islamique et calendrier grégorien.'],
  [62, 'ramadan', 'Compte à rebours Ramadan & Aïd', 'Suivi élégant des jours restants avant le mois béni et les deux fêtes de l’Aïd.'],
  [63, 'ramadan', 'Tracker Ramadan 30 jours', 'Tableau de bord quotidien du jeûne, des lectures et des actes de bienfaisance.'],
  [64, 'ramadan', 'Programme des 10 dernières nuits', 'Feuille de route spirituelle dédiée à la recherche de Laylat al-Qadr.'],
  [65, 'ramadan', 'Suivi des jours blancs (Ayyam al-Beed)', 'Repérage automatique des 13e, 14e et 15e jours de chaque mois lunaire.'],
  [66, 'ramadan', 'Suivi du jeûne surérogatoire', 'Organisation des jeûnes du lundi, jeudi, Shawwâl, ‘Ashûrâ et ‘Arafah.'],
  [67, 'ramadan', 'Guide complet de la Omra', 'Rites détaillés de l’Ihrâm au Tawâf et au Sa‘y avec invocations dédiées.'],
  [68, 'ramadan', 'Guide jour par jour du Hajj', 'Itinéraire clair de Mina à ‘Arafah et Muzdalifah étape par étape.'],
  [69, 'ramadan', "Dates historiques clés de l'Islam", 'Repères chronologiques des événements marquants tout au long de l’année hégirienne.'],
  [70, 'ramadan', 'Objectifs spirituels mensuels', 'Définition d’intentions mensuelles mesurables et bilan de fin de mois.'],

  // Pilier 8 — Histoire & Sîra (71–80)
  [71, 'sira', 'Frise chronologique de la Sîra', 'Ligne du temps interactive retraçant les grandes périodes de la vie du Prophète ﷺ.'],
  [72, 'sira', 'Découverte de La Mecque', 'Histoire sacrée de la Kaaba, de Zamzam et des lieux fondateurs mecquois.'],
  [73, 'sira', 'Découverte de Médine', 'Récit de l’Hégire, de la Mosquée du Prophète et de la société médinoise.'],
  [74, 'sira', "Histoire d'Al-Quds (Al-Aqsa)", 'Patrimoine spirituel et historique de Jérusalem et du Voyage Nocturne.'],
  [75, 'sira', "L'Âge d'Or scientifique islamique", 'Contributions majeures en astronomie, médecine, optique, algèbre et architecture.'],
  [76, 'sira', 'Chronologie des 25 Prophètes', 'Parcours clair des vingt-cinq prophètes mentionnés dans le Saint Coran.'],
  [77, 'sira', 'Grandes mosquées du monde', 'Exploration architecturale et culturelle des chefs-d’œuvre sacrés à travers les continents.'],
  [78, 'sira', 'Cartes narratives des événements clés', 'Fiches illustrées résumant Badr, le Pacte d’Al-Hudaybiyya et le Pèlerinage d’Adieu.'],
  [79, 'sira', 'Mode Conteur IA historique', 'Narration vivante et sourcée des grands épisodes de l’histoire islamique.'],
  [80, 'sira', 'Arbre généalogique des Prophètes', 'Visualisation claire des lignées prophétiques d’Adam à Muhammad ﷺ.'],

  // Pilier 9 — Zakat & Famille (81–90)
  [81, 'zakat', 'Calculateur Zakat al-Mal', 'Estimation transparente du Nisab et du montant annuel dû sur l’épargne et les actifs.'],
  [82, 'zakat', 'Calculateur Zakat al-Fitr', 'Calcul rapide selon le nombre de membres du foyer avant la prière de l’Aïd.'],
  [83, 'zakat', "Guide d'héritage islamique (Mirath)", 'Introduction pédagogique aux parts successorales et principes de justice familiale.'],
  [84, 'zakat', 'Éthique & finance islamique', 'Repères essentiels sur les transactions licites, le partage des risques et la transparence.'],
  [85, 'zakat', "Guide de l'étiquette (Adab)", 'Noblesse de caractère, respect des parents, hospitalité et courtoisie au quotidien.'],
  [86, 'zakat', 'Histoires du soir pour enfants', 'Récits doux et éducatifs inspirés du patrimoine prophétique pour les plus jeunes.'],
  [87, 'zakat', 'Suivi des aumônes (Sadaqah)', 'Journal confidentiel de tes dons ponctuels et projets de charité durable.'],
  [88, 'zakat', 'Guide famille & mariage (Sunnah)', 'Conseils d’harmonie conjugale, d’éducation bienveillante et de sérénité au foyer.'],
  [89, 'zakat', 'Médecine prophétique (Tibb an-Nabawi)', 'Présentation des recommandations traditionnelles autour de l’hygiène de vie et du miel.'],
  [90, 'zakat', 'Assistant IA questions du quotidien', 'Réponses claires et nuancées pour les situations pratiques de la vie courante.'],

  // Pilier 10 — Studio Créateur & Profil (91–100)
  [91, 'studio', 'Recherche universelle 100 Outils', 'Accès instantané par mot-clé ou pilier à l’ensemble des cent fonctionnalités Noor AI.'],
  [92, 'studio', 'Système XP, Flammes & 20 Badges', 'Progression gamifiée valorisant constance, apprentissage et accomplissements spirituels.'],
  [93, 'studio', 'Analytiques personnelles', 'Vue synthétique de ton temps de lecture, tes progrès en arabe et ta régularité.'],
  [94, 'studio', 'Mode Focus spirituel (Pomodoro)', 'Minuterie sereine pour sessions dédiées à la révision du Coran ou à l’étude.'],
  [95, 'studio', 'Générateur IA de scripts TikTok/Shorts', 'Structuration de courts rappels inspirants et sourcés pour les formats verticaux.'],
  [96, 'studio', 'Créateur de cartes de rappel 9:16', 'Mise en page lumineuse au format story pour partager une sagesse ou un verset.'],
  [97, 'studio', 'Synthèse vocale (écoute audio)', 'Lecture vocale fluide des explications, résumés et traductions françaises.'],
  [98, 'studio', 'Export & sauvegarde JSON', 'Archivage sécurisé et portabilité complète de tes notes, favoris et progressions.'],
  [99, 'studio', 'Personnalisation visuelle 3D', 'Réglage fin de l’ambiance lumineuse, des anneaux orbitaux et de la densité d’étoiles.'],
  [100, 'studio', 'Mode hors-ligne résilient', 'Accès continu aux ressources essentielles et favoris même sans connexion réseau.'],
];

export const FEATURES_CATALOG: FeatureCatalogItem[] = RAW_FEATURES.map(
  ([id, pillarId, title, description]) => ({
    id,
    badge: `#${String(id).padStart(2, '0')}`,
    pillarId,
    title,
    description,
  })
);

export function getPillarById(pillarId: PillarId): PillarDefinition {
  return PILLARS.find((p) => p.id === pillarId) ?? PILLARS[0];
}

export function getFeaturesByPillar(pillarId: PillarId): FeatureCatalogItem[] {
  return FEATURES_CATALOG.filter((f) => f.pillarId === pillarId);
}

export function getFeatureById(id: number): FeatureCatalogItem | undefined {
  return FEATURES_CATALOG.find((f) => f.id === id);
}
