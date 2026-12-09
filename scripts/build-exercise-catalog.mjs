import fs from 'node:fs';
import path from 'node:path';

const ROOT = process.cwd();
const OUT_PATH = path.join(ROOT, 'src', 'data', 'exerciseCatalog.json');
const FDB_URL =
  'https://raw.githubusercontent.com/yuhonas/free-exercise-db/main/dist/exercises.json';
const FDB_IMG_BASE =
  'https://raw.githubusercontent.com/yuhonas/free-exercise-db/main/exercises';

function slugify(str) {
  return str
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
}

function mapMuscle(primaryMuscles = []) {
  const m = (primaryMuscles[0] || '').toLowerCase();
  if (m === 'chest') return 'chest';
  if (m === 'lats' || m === 'middle back' || m === 'lower back' || m === 'traps') {
    return 'back';
  }
  if (m === 'shoulders' || m === 'neck') return 'shoulders';
  if (m === 'biceps') return 'biceps';
  if (m === 'triceps') return 'triceps';
  if (m === 'forearms') return 'forearms';
  if (m === 'abdominals') return 'abs';
  if (m === 'quadriceps') return 'quadriceps';
  if (m === 'hamstrings') return 'hamstrings';
  if (m === 'glutes' || m === 'abductors' || m === 'adductors') return 'glutes';
  if (m === 'calves') return 'calves';
  return 'back';
}

function mapEquipment(eq, name = '') {
  const low = (name || '').toLowerCase();
  if (low.includes('suspended') || low.includes('trx') || low.includes('straps') || low.includes('ring')) {
    return 'suspension';
  }
  switch (eq) {
    case 'barbell':
    case 'e-z curl bar':
      return 'barbell';
    case 'dumbbell':
      return 'dumbbell';
    case 'cable':
      return 'cable';
    case 'machine':
      return 'machine';
    case 'kettlebells':
      return 'kettlebell';
    case 'body only':
      return 'bodyweight';
    case 'bands':
      return 'band';
    default:
      return 'other';
  }
}

function detectUnilateral(name = '') {
  return /\b(one-arm|one arm|single-arm|single arm|single-leg|single leg|one-legged|unilateral|bulgarian|split squat|lunge|step-up|suitcase|windmill|concentration)\b/i.test(
    name
  );
}

function detectTimeTracking(name = '') {
  return /\b(plank|side bridge|wall sit|farmer'?s walk|carry|dead hang|hold|backward drag|sled)\b/i.test(
    name
  );
}

// Curated Spanish translations and bilingual aliases for core gym movements
const CURATED_FDB = {
  // Chest
  'Barbell_Bench_Press_-_Medium_Grip': {
    name: 'Press de Banca con Barra',
    aliases: ['bench press', 'press banca', 'pecho barra'],
  },
  'Barbell_Incline_Bench_Press_-_Medium_Grip': {
    name: 'Press Inclinado con Barra',
    aliases: ['incline bench press', 'pecho superior barra'],
  },
  'Dumbbell_Bench_Press': {
    name: 'Press de Banca con Mancuernas',
    aliases: ['dumbbell bench press', 'press plano mancuernas'],
  },
  'Incline_Dumbbell_Press': {
    name: 'Press Inclinado con Mancuernas',
    aliases: ['incline dumbbell press', 'pecho superior mancuernas'],
  },
  'Dumbbell_Flyes': {
    name: 'Aperturas con Mancuernas',
    aliases: ['dumbbell flyes', 'chest fly', 'pecho'],
  },
  'Incline_Dumbbell_Flyes': {
    name: 'Aperturas Inclinadas con Mancuernas',
    aliases: ['incline dumbbell flyes', 'pecho superior'],
  },
  'Cable_Crossover': {
    name: 'Cruce de Poleas',
    aliases: ['cable crossover', 'cable fly', 'aperturas polea'],
  },
  'Low_Cable_Crossover': {
    name: 'Cruce de Poleas desde Abajo',
    aliases: ['low cable crossover', 'pecho superior polea'],
  },
  'Butterfly': {
    name: 'Contractora / Peck Deck',
    aliases: ['pec deck', 'butterfly', 'aperturas maquina'],
  },
  'Leverage_Chest_Press': {
    name: 'Press de Pecho en Máquina de Palancas',
    aliases: ['leverage chest press', 'chest press machine'],
  },
  'Leverage_Incline_Chest_Press': {
    name: 'Press Inclinado en Máquina de Palancas',
    aliases: ['leverage incline chest press'],
  },
  'Machine_Bench_Press': {
    name: 'Press de Pecho en Máquina',
    aliases: ['machine chest press'],
  },
  'Dips_-_Chest_Version': {
    name: 'Fondos en Paralelas (Pecho)',
    aliases: ['chest dips', 'fondos paralelas'],
  },
  'Pushups': {
    name: 'Flexiones',
    aliases: ['push ups', 'pushups', 'lagartijas'],
  },
  'Decline_Push-Up': {
    name: 'Flexiones Declinadas',
    aliases: ['decline push up', 'pies elevados'],
  },
  'Incline_Push-Up': {
    name: 'Flexiones Inclinadas',
    aliases: ['incline push up'],
  },
  'Suspended_Push-Up': {
    name: 'Flexiones en TRX / Suspensión',
    aliases: ['trx push up', 'suspended push up'],
    equipment: 'suspension',
  },
  'Dumbbell_Floor_Press': {
    name: 'Floor Press con Mancuernas',
    aliases: ['dumbbell floor press'],
  },

  // Back
  'Barbell_Deadlift': {
    name: 'Peso Muerto Convencional con Barra',
    aliases: ['deadlift', 'peso muerto', 'convencional'],
  },
  'Sumo_Deadlift': {
    name: 'Peso Muerto Sumo',
    aliases: ['sumo deadlift'],
  },
  'Snatch_Deadlift': {
    name: 'Peso Muerto Agarre Snatch',
    aliases: ['snatch grip deadlift'],
  },
  'Bent_Over_Barbell_Row': {
    name: 'Remo con Barra Inclinado',
    aliases: ['barbell row', 'remo barra'],
  },
  'Bent_Over_Two-Dumbbell_Row': {
    name: 'Remo con Dos Mancuernas Inclinado',
    aliases: ['dumbbell row', 'remo mancuernas'],
  },
  'T-Bar_Row_with_Handle': {
    name: 'Remo en Punta / Barra T',
    aliases: ['t-bar row', 'remo t'],
  },
  'Lying_T-Bar_Row': {
    name: 'Remo en T con Apoyo en Pecho',
    aliases: ['chest supported t-bar row', 'remo palancas'],
  },
  'One-Arm_Dumbbell_Row': {
    name: 'Remo Unilateral con Mancuerna',
    aliases: ['one arm dumbbell row', 'remo a una mano'],
    unilateral: true,
  },
  'Dumbbell_Incline_Row': {
    name: 'Remo Apoyado en Banco Inclinado',
    aliases: ['chest supported dumbbell row', 'seal row'],
  },
  'Pullups': {
    name: 'Dominadas Pronas',
    aliases: ['pull ups', 'pull-ups', 'dominadas'],
  },
  'Chin-Up': {
    name: 'Dominadas Supinas',
    aliases: ['chin up', 'dominadas supinas'],
  },
  'Wide-Grip_Lat_Pulldown': {
    name: 'Jalón al Pecho Agarre Ancho',
    aliases: ['lat pulldown', 'jalon polea'],
  },
  'Close-Grip_Front_Lat_Pulldown': {
    name: 'Jalón al Pecho Agarre Estrecho',
    aliases: ['close grip lat pulldown', 'jalon cerrado'],
  },
  'V-Bar_Pulldown': {
    name: 'Jalón al Pecho con Triángulo (V-Bar)',
    aliases: ['v bar pulldown', 'jalon neutro'],
  },
  'One_Arm_Lat_Pulldown': {
    name: 'Jalón Unilateral en Polea',
    aliases: ['one arm lat pulldown', 'jalon a una mano'],
    unilateral: true,
  },
  'Seated_Cable_Rows': {
    name: 'Remo Sentado en Polea Baja (Gironda)',
    aliases: ['seated cable row', 'remo gironda', 'remo polea'],
  },
  'Straight-Arm_Pulldown': {
    name: 'Pullover en Polea Alta (Brazos Rectos)',
    aliases: ['straight arm pulldown', 'pullover polea'],
  },
  'Leverage_High_Row': {
    name: 'Remo Alto en Máquina de Palancas',
    aliases: ['high row machine'],
  },
  'Leverage_Iso_Row': {
    name: 'Remo Iso-Lateral en Máquina de Palancas',
    aliases: ['iso row machine'],
  },
  'Inverted_Row_with_Straps': {
    name: 'Remo Invertido en Anillas / TRX',
    aliases: ['ring row', 'inverted row', 'remo suspension'],
    equipment: 'suspension',
  },
  'Suspended_Row': {
    name: 'Remo en Suspensión (TRX)',
    aliases: ['trx row', 'suspended row'],
    equipment: 'suspension',
  },
  'Hyperextensions_Back_Extensions': {
    name: 'Extensión Lumbar en Banco (45°)',
    aliases: ['back extension', 'hyperextensions', 'hiperextensiones'],
  },
  'Barbell_Shrug': {
    name: 'Encogimientos de Trapecio con Barra',
    aliases: ['barbell shrug', 'trapecio'],
  },
  'Dumbbell_Shrug': {
    name: 'Encogimientos de Trapecio con Mancuernas',
    aliases: ['dumbbell shrug', 'trapecio'],
  },

  // Shoulders
  'Standing_Military_Press': {
    name: 'Press Militar de Pie con Barra',
    aliases: ['overhead press', 'ohp', 'military press'],
  },
  'Barbell_Shoulder_Press': {
    name: 'Press de Hombros Sentado con Barra',
    aliases: ['barbell shoulder press'],
  },
  'Dumbbell_Shoulder_Press': {
    name: 'Press de Hombros con Mancuernas',
    aliases: ['dumbbell shoulder press', 'press hombro'],
  },
  'Arnold_Dumbbell_Press': {
    name: 'Press Arnold con Mancuernas',
    aliases: ['arnold press'],
  },
  'Leverage_Shoulder_Press': {
    name: 'Press de Hombros en Máquina de Palancas',
    aliases: ['leverage shoulder press', 'shoulder press machine'],
  },
  'Landmine_Linear_Jammer': {
    name: 'Press Landmine con Barra',
    aliases: ['landmine press'],
  },
  'Side_Lateral_Raise': {
    name: 'Elevaciones Laterales con Mancuernas',
    aliases: ['lateral raise', 'elevaciones laterales'],
  },
  'Cable_Seated_Lateral_Raise': {
    name: 'Elevaciones Laterales en Polea',
    aliases: ['cable lateral raise', 'laterales polea'],
  },
  'Front_Dumbbell_Raise': {
    name: 'Elevaciones Frontales con Mancuernas',
    aliases: ['front raise'],
  },
  'Face_Pull': {
    name: 'Face Pull en Polea',
    aliases: ['face pull', 'deltoides posterior', 'rotadores'],
  },
  'Cable_Rear_Delt_Fly': {
    name: 'Pájaros en Polea (Deltoides Posterior)',
    aliases: ['rear delt cable fly', 'pajaros polea'],
  },
  'Seated_Bent-Over_Rear_Delt_Raise': {
    name: 'Pájaros con Mancuernas (Deltoides Posterior)',
    aliases: ['rear delt raise', 'pajaros mancuernas'],
  },
  'Reverse_Machine_Flyes': {
    name: 'Pájaros en Máquina (Peck Deck Inverso)',
    aliases: ['reverse pec deck', 'deltoides posterior maquina'],
  },
  'Upright_Barbell_Row': {
    name: 'Remo al Mentón con Barra',
    aliases: ['upright row'],
  },
  'External_Rotation_with_Band': {
    name: 'Rotación Externa de Hombro con Banda',
    aliases: ['external rotation band', 'manguito rotador'],
    unilateral: true,
  },
  'Band_Pull_Apart': {
    name: 'Band Pull-Apart (Separación con Banda)',
    aliases: ['band pull apart', 'deltoides posterior goma'],
  },
  'Kettlebell_Arnold_Press': {
    name: 'Press Arnold con Kettlebell',
    aliases: ['kettlebell press'],
    unilateral: true,
  },

  // Biceps
  'Barbell_Curl': {
    name: 'Curl de Bíceps con Barra',
    aliases: ['barbell curl', 'curl barra'],
  },
  'EZ-Bar_Curl': {
    name: 'Curl de Bíceps con Barra Z',
    aliases: ['ez bar curl', 'curl barra z'],
  },
  'Dumbbell_Bicep_Curl': {
    name: 'Curl de Bíceps con Mancuernas',
    aliases: ['dumbbell curl', 'curl mancuernas'],
  },
  'Hammer_Curls': {
    name: 'Curl Martillo con Mancuernas',
    aliases: ['hammer curl', 'curl martillo'],
  },
  'Incline_Dumbbell_Curl': {
    name: 'Curl de Bíceps en Banco Inclinado',
    aliases: ['incline dumbbell curl'],
  },
  'Concentration_Curls': {
    name: 'Curl Concentrado con Mancuerna',
    aliases: ['concentration curl'],
    unilateral: true,
  },
  'Preacher_Curl': {
    name: 'Curl en Banco Scott (Predicador)',
    aliases: ['preacher curl', 'banco scott'],
  },
  'Standing_Biceps_Cable_Curl': {
    name: 'Curl de Bíceps en Polea Baja',
    aliases: ['cable bicep curl', 'curl polea'],
  },
  'Cable_Hammer_Curls_-_Rope_Attachment': {
    name: 'Curl Martillo en Polea con Cuerda',
    aliases: ['cable hammer curl', 'curl cuerda'],
  },
  'Spider_Curl': {
    name: 'Spider Curl en Banco Inclinado',
    aliases: ['spider curl'],
  },

  // Triceps
  'Triceps_Pushdown': {
    name: 'Extensión de Tríceps en Polea (Barra)',
    aliases: ['triceps pushdown', 'jalon triceps'],
  },
  'Triceps_Pushdown_-_Rope_Attachment': {
    name: 'Extensión de Tríceps en Polea con Cuerda',
    aliases: ['rope pushdown', 'triceps cuerda'],
  },
  'Cable_Rope_Overhead_Triceps_Extension': {
    name: 'Extensión de Tríceps por Encima en Polea',
    aliases: ['overhead cable triceps extension', 'triceps tras nuca polea'],
  },
  'Lying_Triceps_Press': {
    name: 'Press Francés con Barra (Rompecráneos)',
    aliases: ['skull crusher', 'press frances'],
  },
  'EZ-Bar_Skullcrusher': {
    name: 'Press Francés con Barra Z',
    aliases: ['ez bar skullcrusher', 'press frances z'],
  },
  'JM_Press': {
    name: 'JM Press con Barra',
    aliases: ['jm press'],
  },
  'Close-Grip_Barbell_Bench_Press': {
    name: 'Press de Banca Agarre Estrecho',
    aliases: ['close grip bench press', 'banca cerrada triceps'],
  },
  'Dips_-_Triceps_Version': {
    name: 'Fondos de Tríceps en Paralelas',
    aliases: ['triceps dips', 'fondos paralelas'],
  },
  'Standing_Dumbbell_Triceps_Extension': {
    name: 'Extensión de Tríceps por Encima con Mancuerna',
    aliases: ['overhead dumbbell triceps extension', 'copa mancuerna'],
  },
  'Tricep_Dumbbell_Kickback': {
    name: 'Patada de Tríceps con Mancuerna',
    aliases: ['triceps kickback'],
    unilateral: true,
  },
  'Cable_One_Arm_Tricep_Extension': {
    name: 'Extensión de Tríceps Unilateral en Polea',
    aliases: ['one arm cable tricep extension'],
    unilateral: true,
  },

  // Forearms
  'Farmers_Walk': {
    name: 'Paseo del Granjero (Farmer Walk)',
    aliases: ['farmers walk', 'paseo granjero', 'agarre'],
    trackingType: 'time',
  },
  'Palms-Up_Barbell_Wrist_Curl_Over_A_Bench': {
    name: 'Curl de Muñeca Supino con Barra (Antebrazos)',
    aliases: ['wrist curl', 'antebrazos'],
  },
  'Palms-Down_Wrist_Curl_Over_A_Bench': {
    name: 'Extensión de Muñeca Prona (Antebrazos)',
    aliases: ['reverse wrist curl', 'antebrazos'],
  },
  'Reverse_Barbell_Curl': {
    name: 'Curl Inverso con Barra (Braquiorradial)',
    aliases: ['reverse curl', 'curl prono'],
  },

  // Quadriceps
  'Barbell_Squat': {
    name: 'Sentadilla Trasera con Barra',
    aliases: ['back squat', 'sentadilla barra'],
  },
  'Barbell_Full_Squat': {
    name: 'Sentadilla Profunda con Barra',
    aliases: ['deep squat', 'full squat'],
  },
  'Front_Barbell_Squat': {
    name: 'Sentadilla Frontal con Barra',
    aliases: ['front squat', 'sentadilla frontal'],
  },
  'Goblet_Squat': {
    name: 'Sentadilla Goblet (Kettlebell / Mancuerna)',
    aliases: ['goblet squat'],
  },
  'Hack_Squat': {
    name: 'Sentadilla Hack en Máquina',
    aliases: ['hack squat'],
  },
  'Leg_Press': {
    name: 'Prensa de Piernas (45°)',
    aliases: ['leg press', 'prensa'],
  },
  'Leg_Extensions': {
    name: 'Extensión de Cuádriceps en Máquina',
    aliases: ['leg extension', 'extensiones cuadriceps'],
  },
  'Split_Squat_with_Dumbbells': {
    name: 'Sentadilla Búlgara con Mancuernas',
    aliases: ['bulgarian split squat', 'sentadilla bulgara'],
    unilateral: true,
  },
  'Split_Squats': {
    name: 'Split Squat (Peso Corporal)',
    aliases: ['split squat', 'zancada estatica'],
    unilateral: true,
  },
  'Dumbbell_Lunges': {
    name: 'Zancadas con Mancuernas',
    aliases: ['dumbbell lunges', 'zancadas'],
    unilateral: true,
  },
  'Dumbbell_Step_Ups': {
    name: 'Subidas al Cajón con Mancuernas (Step-Up)',
    aliases: ['step ups', 'subidas cajon'],
    unilateral: true,
  },
  'Step-up_with_Knee_Raise': {
    name: 'Step-Up con Elevación de Rodilla',
    aliases: ['step up knee raise', 'subidas cajon'],
    unilateral: true,
  },
  'Front_Box_Jump': {
    name: 'Salto al Cajón (Box Jump)',
    aliases: ['box jump', 'pliometria'],
  },
  'Backward_Drag': {
    name: 'Arrastre de Trineo Marcha Atrás',
    aliases: ['sled drag', 'reverse sled', 'trineo'],
    trackingType: 'time',
  },

  // Hamstrings
  'Romanian_Deadlift': {
    name: 'Peso Muerto Rumano con Barra',
    aliases: ['romanian deadlift', 'rdl', 'peso muerto rumano'],
  },
  'Stiff-Legged_Barbell_Deadlift': {
    name: 'Peso Muerto Piernas Rígidas',
    aliases: ['stiff leg deadlift'],
  },
  'Lying_Leg_Curls': {
    name: 'Curl Femoral Tumbado en Máquina',
    aliases: ['lying leg curl', 'femoral tumbado'],
  },
  'Seated_Leg_Curl': {
    name: 'Curl Femoral Sentado en Máquina',
    aliases: ['seated leg curl', 'femoral sentado'],
  },
  'Glute_Ham_Raise': {
    name: 'Glute-Ham Raise (GHR)',
    aliases: ['ghr', 'glute ham raise'],
  },
  'Good_Morning': {
    name: 'Buenos Días con Barra',
    aliases: ['good morning'],
  },
  'Kettlebell_One-Legged_Deadlift': {
    name: 'Peso Muerto a Una Pierna con Kettlebell',
    aliases: ['single leg rdl', 'peso muerto unilateral'],
    unilateral: true,
  },

  // Glutes
  'Barbell_Hip_Thrust': {
    name: 'Hip Thrust con Barra',
    aliases: ['hip thrust', 'empuje de cadera'],
  },
  'Barbell_Glute_Bridge': {
    name: 'Puente de Glúteo con Barra',
    aliases: ['glute bridge'],
  },
  'Butt_Lift_Bridge': {
    name: 'Puente de Glúteo (Peso Corporal)',
    aliases: ['glute bridge bodyweight'],
  },
  'Single_Leg_Glute_Bridge': {
    name: 'Puente de Glúteo a Una Pierna',
    aliases: ['single leg glute bridge'],
    unilateral: true,
  },
  'Thigh_Abductor': {
    name: 'Abducción de Cadera en Máquina',
    aliases: ['hip abductor', 'abductores maquina'],
  },
  'Thigh_Adductor': {
    name: 'Aducción de Cadera en Máquina',
    aliases: ['hip adductor', 'aductores maquina'],
  },
  'One-Arm_Kettlebell_Swings': {
    name: 'Kettlebell Swing a Una Mano',
    aliases: ['kettlebell swing', 'swing kb'],
    unilateral: true,
  },
  'Pull_Through': {
    name: 'Pull-Through en Polea Baja',
    aliases: ['cable pull through', 'bisagra cadera'],
  },
  'Monster_Walk': {
    name: 'Monster Walk con Banda (Glúteo Medio)',
    aliases: ['monster walk', 'banda gluteo'],
  },

  // Calves
  'Standing_Calf_Raises': {
    name: 'Elevación de Talones de Pie en Máquina',
    aliases: ['standing calf raise', 'gemelos de pie'],
  },
  'Seated_Calf_Raise': {
    name: 'Elevación de Talones Sentado (Sóleo)',
    aliases: ['seated calf raise', 'gemelos sentado', 'soleo'],
  },
  'Calf_Press_On_The_Leg_Press_Machine': {
    name: 'Gemelos en Prensa de Piernas',
    aliases: ['calf press leg press'],
  },
  'Calf_Raise_On_A_Dumbbell': {
    name: 'Elevación de Talón Unilateral con Mancuerna',
    aliases: ['single leg calf raise', 'gemelo a una pierna'],
    unilateral: true,
  },

  // Abs / Core
  'Plank': {
    name: 'Plancha Abdominal',
    aliases: ['plank', 'plancha', 'core'],
    trackingType: 'time',
  },
  'Side_Bridge': {
    name: 'Plancha Lateral',
    aliases: ['side plank', 'side bridge', 'oblicuos'],
    trackingType: 'time',
    unilateral: true,
  },
  'Ab_Roller': {
    name: 'Rueda Abdominal (Ab Wheel)',
    aliases: ['ab wheel', 'ab roller'],
  },
  'Ab_Crunch_Machine': {
    name: 'Crunch Abdominal en Máquina',
    aliases: ['ab crunch machine'],
  },
  'Cable_Crunch': {
    name: 'Crunch en Polea Alta de Rodillas',
    aliases: ['cable crunch', 'abdominales polea'],
  },
  'Hanging_Leg_Raise': {
    name: 'Elevación de Piernas Colgado',
    aliases: ['hanging leg raise', 'abs colgado'],
  },
  'Pallof_Press': {
    name: 'Press Pallof Antirrotación (Polea)',
    aliases: ['pallof press', 'antirrotacion'],
    unilateral: true,
  },
  'Dead_Bug': {
    name: 'Dead Bug (Control Core)',
    aliases: ['dead bug', 'core'],
  },
  'Russian_Twist': {
    name: 'Giros Rusos (Russian Twist)',
    aliases: ['russian twist', 'oblicuos'],
  },
  'Overhead_Slam': {
    name: 'Lanzamiento de Balón Medicinal al Suelo (Ball Slam)',
    aliases: ['ball slams', 'medicine ball slam'],
  },
  'Kettlebell_Halo': {
    name: 'Kettlebell Halo (Movilidad y Core)',
    aliases: ['kettlebell halo'],
  },
  'Advanced_Kettlebell_Windmill': {
    name: 'Kettlebell Windmill (Molino)',
    aliases: ['kettlebell windmill'],
    unilateral: true,
  },
};

// Extra functional / gym machine / Budo exercises not well represented in free-exercise-db
const EXTRA_FUNCTIONAL = [
  {
    id: 'cat-trx-y-raise',
    name: 'TRX Y-Raise',
    defaultUnit: 'kg',
    trackingType: 'reps',
    unilateral: false,
    muscleGroup: 'shoulders',
    equipment: 'suspension',
    aliases: ['trx y raise', 'deltoides posterior', 'escapulas'],
    instructions: [
      'Agarra las asas del TRX en posición inclinada con los brazos extendidos al frente.',
      'Tira manteniendo los brazos casi rectos dibujando una Y por encima de la cabeza.',
      'Controla el descenso evitando arquear la zona lumbar.',
    ],
  },
  {
    id: 'cat-rotadores-externos-trx',
    name: 'Rotadores Externos en TRX',
    defaultUnit: 'kg',
    trackingType: 'reps',
    unilateral: false,
    muscleGroup: 'shoulders',
    equipment: 'suspension',
    aliases: ['external rotation trx', 'manguito rotador', 'hombro'],
    instructions: [
      'Inclínate hacia atrás con codos a 90° a la altura de los hombros.',
      'Rota externamente los antebrazos llevando los puños hacia atrás sin bajar los codos.',
      'Vuelve despacio manteniendo la tensión escapular.',
    ],
  },
  {
    id: 'cat-copenhagen-plank',
    name: 'Plancha Copenhague (Aductores)',
    defaultUnit: 'kg',
    trackingType: 'time',
    unilateral: true,
    muscleGroup: 'abs',
    equipment: 'bodyweight',
    aliases: ['copenhagen plank', 'aductores', 'core'],
    instructions: [
      'Apoya el antebrazo en el suelo y la pierna superior sobre un banco.',
      'Eleva la cadera alineando tronco y piernas y sostén la posición.',
      'Repite en ambos lados.',
    ],
  },
  {
    id: 'cat-inverted-plank',
    name: 'Plancha Invertida (Cadena Posterior)',
    defaultUnit: 'kg',
    trackingType: 'time',
    unilateral: false,
    muscleGroup: 'abs',
    equipment: 'bodyweight',
    aliases: ['inverted plank', 'reverse plank', 'plancha supina'],
    instructions: [
      'Siéntate con piernas estiradas y manos apoyadas detrás de la cadera.',
      'Eleva la pelvis apretando glúteos y abdomen hasta formar una línea recta.',
      'Mantén los hombros lejos de las orejas durante todo el tiempo.',
    ],
  },
  {
    id: 'cat-pendulum-squat',
    name: 'Sentadilla Péndulo en Máquina',
    defaultUnit: 'kg',
    trackingType: 'reps',
    unilateral: false,
    muscleGroup: 'quadriceps',
    equipment: 'machine',
    aliases: ['pendulum squat', 'sentadilla pendulo'],
    instructions: [
      'Ajusta el respaldo y apoya los pies ligeramente adelantados en la plataforma.',
      'Desciende de forma controlada buscando máxima flexión de rodilla sin despegar talones.',
      'Empuja fuerte manteniendo las rodillas alineadas.',
    ],
  },
  {
    id: 'cat-power-squat-palancas',
    name: 'Power Squat de Palancas',
    defaultUnit: 'kg',
    trackingType: 'reps',
    unilateral: false,
    muscleGroup: 'quadriceps',
    equipment: 'machine',
    aliases: ['power squat machine', 'leverage squat'],
    instructions: [
      'Coloca los hombros bajo las almohadillas y pies al ancho de hombros.',
      'Baja manteniendo el torso firme y sube sin bloquear bruscamente las rodillas.',
    ],
  },
  {
    id: 'cat-nordic-hamstring-curl',
    name: 'Curl Nórdico (Nordic Hamstring)',
    defaultUnit: 'kg',
    trackingType: 'reps',
    unilateral: false,
    muscleGroup: 'hamstrings',
    equipment: 'bodyweight',
    aliases: ['nordic curl', 'isquios excentrico'],
    instructions: [
      'Arrodíllate con los tobillos fijados y cadera extendida.',
      'Desciende frenando la caída todo lo posible con los isquiotibiales.',
      'Impúlsate suavemente con las manos para volver arriba.',
    ],
  },
  {
    id: 'cat-tibialis-raise',
    name: 'Elevación de Tibiales en Pared',
    defaultUnit: 'kg',
    trackingType: 'reps',
    unilateral: false,
    muscleGroup: 'calves',
    equipment: 'bodyweight',
    aliases: ['tibialis raise', 'tibial anterior', 'rodilla', 'budo'],
    instructions: [
      'Apoya la espalda en la pared con los pies adelantados un paso.',
      'Eleva las punteras hacia las espinillas manteniendo las rodillas rectas.',
      'Pausa 1 segundo arriba y baja controlado.',
    ],
  },
  {
    id: 'cat-cossack-squat',
    name: 'Sentadilla Cosaca (Cossack Squat)',
    defaultUnit: 'kg',
    trackingType: 'reps',
    unilateral: true,
    muscleGroup: 'quadriceps',
    equipment: 'bodyweight',
    aliases: ['cossack squat', 'movilidad cadera', 'budo'],
    instructions: [
      'Abre los pies más ancho que los hombros y traslada el peso hacia una pierna.',
      'Flexiona esa pierna manteniendo el talón apoyado mientras la otra queda estirada.',
      'Sube empujando el suelo y alterna de lado.',
    ],
  },
  {
    id: 'cat-bird-dog',
    name: 'Bird Dog (Estabilidad Lumbar)',
    defaultUnit: 'kg',
    trackingType: 'reps',
    unilateral: true,
    muscleGroup: 'abs',
    equipment: 'bodyweight',
    aliases: ['bird dog', 'core estabilidad'],
    instructions: [
      'En cuadrupedia neutra, extiende brazo derecho y pierna izquierda a la vez.',
      'Evita rotar la pelvis o arquear la zona lumbar; pausa 2 segundos y vuelve.',
    ],
  },
  {
    id: 'cat-kettlebell-turkish-get-up',
    name: 'Levantamiento Turco (Turkish Get-Up)',
    defaultUnit: 'kg',
    trackingType: 'reps',
    unilateral: true,
    muscleGroup: 'shoulders',
    equipment: 'kettlebell',
    aliases: ['turkish get up', 'tgu', 'kettlebell'],
    instructions: [
      'Tumbado boca arriba con la kettlebell bloqueada en vertical.',
      'Pasa por codo, mano, puente, rodilla y bipedestación manteniendo la mirada en la pesa.',
      'Invierte exactamente cada fase hasta volver al suelo.',
    ],
  },
  {
    id: 'cat-sled-push',
    name: 'Empuje de Trineo (Sled Push)',
    defaultUnit: 'kg',
    trackingType: 'time',
    unilateral: false,
    muscleGroup: 'quadriceps',
    equipment: 'other',
    aliases: ['sled push', 'prowler', 'trineo'],
    instructions: [
      'Inclina el tronco hacia adelante con brazos firmes y core activado.',
      'Empuja con zancadas potentes manteniendo los talones activos.',
    ],
  },
  {
    id: 'cat-stir-the-pot',
    name: 'Stir the Pot en Fitball',
    defaultUnit: 'kg',
    trackingType: 'time',
    unilateral: false,
    muscleGroup: 'abs',
    equipment: 'other',
    aliases: ['stir the pot', 'fitball', 'core'],
    instructions: [
      'Colócate en plancha con antebrazos apoyados sobre un fitball.',
      'Dibuja círculos lentos con los codos sin mover la cadera ni hundir la lumbar.',
    ],
  },
  {
    id: 'cat-pistol-squat-trx',
    name: 'Pistol Squat Asistida en TRX',
    defaultUnit: 'kg',
    trackingType: 'reps',
    unilateral: true,
    muscleGroup: 'quadriceps',
    equipment: 'suspension',
    aliases: ['pistol squat trx', 'sentadilla a una pierna'],
    instructions: [
      'Sujeta el TRX suavemente solo para equilibrarte.',
      'Baja a una pierna con la otra extendida al frente y sube empujando con el pie de apoyo.',
    ],
  },
  {
    id: 'cat-suitcase-carry',
    name: 'Paseo con Maleta (Suitcase Carry)',
    defaultUnit: 'kg',
    trackingType: 'time',
    unilateral: true,
    muscleGroup: 'abs',
    equipment: 'kettlebell',
    aliases: ['suitcase carry', 'antiflexion lateral', 'core'],
    instructions: [
      'Sostén una mancuerna o kettlebell pesada en una sola mano.',
      'Camina erguido evitando que el torso se incline hacia la carga.',
    ],
  },
  {
    id: 'cat-romanian-deadlift-dumbbells',
    name: 'Peso Muerto Rumano con Mancuernas',
    defaultUnit: 'kg',
    trackingType: 'reps',
    unilateral: false,
    muscleGroup: 'hamstrings',
    equipment: 'dumbbell',
    aliases: ['dumbbell rdl', 'rumano mancuernas', 'isquios'],
    instructions: [
      'Con mancuernas delante de los muslos y rodillas semidesbloqueadas, lleva la cadera atrás.',
      'Baja hasta sentir estiramiento en isquios manteniendo la espalda neutra y sube apretando glúteo.',
    ],
  },
  {
    id: 'cat-pendlay-row',
    name: 'Remo Pendlay con Barra',
    defaultUnit: 'kg',
    trackingType: 'reps',
    unilateral: false,
    muscleGroup: 'back',
    equipment: 'barbell',
    aliases: ['pendlay row', 'remo explosivo', 'espalda'],
    instructions: [
      'Con el torso casi paralelo al suelo y la barra apoyada en el suelo en cada repetición.',
      'Tira explosivamente hacia el abdomen bajo y vuelve a apoyar la barra con control.',
    ],
  },
];

function cleanExtraName(name) {
  return name.replace(/\s+/g, ' ').trim();
}

function buildEntryFromFdb(item, curated) {
  const name = curated?.name ?? cleanExtraName(item.name);
  const muscleGroup = curated?.muscleGroup ?? mapMuscle(item.primaryMuscles);
  const equipment = curated?.equipment ?? mapEquipment(item.equipment, item.name);
  const unilateral =
    curated?.unilateral !== undefined ? curated.unilateral : detectUnilateral(item.name);
  const trackingType =
    curated?.trackingType ?? (detectTimeTracking(item.name) ? 'time' : 'reps');

  const aliases = Array.from(
    new Set(
      [item.name, ...(curated?.aliases ?? [])]
        .map((s) => s.trim())
        .filter((s) => s && s.toLowerCase() !== name.toLowerCase())
    )
  );

  const imageUrl =
    Array.isArray(item.images) && item.images.length > 0
      ? `${FDB_IMG_BASE}/${item.images[0]}`
      : undefined;

  const instructions = Array.isArray(item.instructions)
    ? item.instructions
        .slice(0, 2)
        .map((s) => s.trim())
        .filter(Boolean)
    : undefined;

  const entry = {
    id: `cat-${slugify(item.id || name)}`,
    name,
    defaultUnit: 'kg',
    trackingType,
    unilateral,
    muscleGroup,
    equipment,
  };
  if (aliases.length > 0) entry.aliases = aliases;
  if (imageUrl) entry.imageUrl = imageUrl;
  if (Array.isArray(item.primaryMuscles) && item.primaryMuscles.length > 0) {
    entry.targetMuscles = item.primaryMuscles;
  }
  if (Array.isArray(item.secondaryMuscles) && item.secondaryMuscles.length > 0) {
    entry.synergistMuscles = item.secondaryMuscles;
  }
  if (instructions && instructions.length > 0) {
    entry.instructions = instructions;
  }
  return entry;
}

async function main() {
  console.log('Fetching free-exercise-db...');
  const res = await fetch(FDB_URL);
  if (!res.ok) throw new Error(`HTTP ${res.status} fetching ${FDB_URL}`);
  const fdb = await res.json();

  const fdbById = new Map(fdb.map((e) => [e.id, e]));
  const catalog = [];
  const usedIds = new Set();
  const usedFdbIds = new Set();
  const usedNormNames = new Set();

  const addEntry = (entry) => {
    const norm = slugify(entry.name);
    if (usedIds.has(entry.id) || usedNormNames.has(norm)) return false;
    usedIds.add(entry.id);
    usedNormNames.add(norm);
    catalog.push(entry);
    return true;
  };

  // 1. Add all curated FDB translations first
  for (const [fdbId, curated] of Object.entries(CURATED_FDB)) {
    const item = fdbById.get(fdbId);
    if (!item) {
      console.warn(`Warning: curated FDB id not found: ${fdbId}`);
      continue;
    }
    usedFdbIds.add(fdbId);
    addEntry(buildEntryFromFdb(item, curated));
  }

  // 2. Add curated extra functional/machine/Budo exercises
  for (const ex of EXTRA_FUNCTIONAL) {
    addEntry(ex);
  }

  // 3. Fill balanced extra strength/plyometric exercises per muscle group up to ~275
  const ALLOWED_CATS = new Set([
    'strength',
    'powerlifting',
    'plyometrics',
    'olympic weightlifting',
    'strongman',
  ]);

  const groupBuckets = new Map();
  for (const item of fdb) {
    if (usedFdbIds.has(item.id)) continue;
    if (!ALLOWED_CATS.has(item.category)) continue;
    if (!Array.isArray(item.images) || item.images.length === 0) continue;
    // Skip niche/stretch/foam-roll variants that clutter search
    if (/band|foam|ball/i.test(item.equipment || '') && item.equipment === 'foam roll') continue;
    const g = mapMuscle(item.primaryMuscles);
    if (!groupBuckets.has(g)) groupBuckets.set(g, []);
    groupBuckets.get(g).push(item);
  }

  // Round-robin across muscle groups prioritizing common gym equipment
  const eqPriority = {
    barbell: 0,
    dumbbell: 1,
    cable: 2,
    machine: 3,
    kettlebells: 4,
    'body only': 5,
    bands: 6,
    'e-z curl bar': 7,
    other: 8,
  };

  for (const list of groupBuckets.values()) {
    list.sort(
      (a, b) =>
        (eqPriority[a.equipment] ?? 9) - (eqPriority[b.equipment] ?? 9) ||
        a.name.localeCompare(b.name)
    );
  }

  const TARGET_TOTAL = 275;
  const groups = Array.from(groupBuckets.keys());
  let cursor = 0;
  let addedInPass = true;
  while (catalog.length < TARGET_TOTAL && addedInPass) {
    addedInPass = false;
    for (const g of groups) {
      if (catalog.length >= TARGET_TOTAL) break;
      const list = groupBuckets.get(g);
      while (list.length > 0) {
        const candidate = list.shift();
        if (addEntry(buildEntryFromFdb(candidate, null))) {
          addedInPass = true;
          break;
        }
      }
    }
    cursor += 1;
    if (cursor > 100) break;
  }

  catalog.sort((a, b) => a.name.localeCompare(b.name, 'es'));

  fs.mkdirSync(path.dirname(OUT_PATH), { recursive: true });
  fs.writeFileSync(OUT_PATH, JSON.stringify(catalog, null, 2) + '\n', 'utf8');

  const sizeKb = Math.round(fs.statSync(OUT_PATH).size / 1024);
  console.log(`Generated ${catalog.length} exercises in ${OUT_PATH} (${sizeKb} KB)`);
}

main();
