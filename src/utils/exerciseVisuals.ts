import type { EquipmentType, Exercise, MuscleGroup } from '../types';

export const MUSCLE_GROUPS: { id: MuscleGroup; label: string }[] = [
  { id: 'chest', label: 'Pecho' },
  { id: 'back', label: 'Espalda' },
  { id: 'shoulders', label: 'Hombros' },
  { id: 'biceps', label: 'Bíceps' },
  { id: 'triceps', label: 'Tríceps' },
  { id: 'forearms', label: 'Antebrazos' },
  { id: 'abs', label: 'Core / Abs' },
  { id: 'quadriceps', label: 'Cuádriceps' },
  { id: 'hamstrings', label: 'Isquios' },
  { id: 'glutes', label: 'Glúteos' },
  { id: 'calves', label: 'Gemelos' },
];

export const EQUIPMENT_OPTIONS: { id: EquipmentType; label: string }[] = [
  { id: 'barbell', label: 'Barra' },
  { id: 'dumbbell', label: 'Mancuerna' },
  { id: 'cable', label: 'Polea' },
  { id: 'machine', label: 'Máquina' },
  { id: 'kettlebell', label: 'Kettlebell' },
  { id: 'suspension', label: 'TRX / Anillas' },
  { id: 'bodyweight', label: 'Peso corporal' },
  { id: 'band', label: 'Banda' },
  { id: 'other', label: 'Otro' },
];

export function getEquipmentLabel(eq: EquipmentType): string {
  return EQUIPMENT_OPTIONS.find((e) => e.id === eq)?.label ?? eq;
}

export function normalizeSearch(str: string): string {
  return str
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .trim();
}

export function inferEquipment(
  exercise: Pick<Exercise, 'id' | 'name' | 'equipment'>
): EquipmentType {
  if (exercise.equipment) return exercise.equipment;
  const text = normalizeSearch(`${exercise.id} ${exercise.name}`);

  if (
    text.includes('trx') ||
    text.includes('suspension') ||
    text.includes('ring') ||
    text.includes('anilla')
  ) {
    return 'suspension';
  }
  if (text.includes('kettlebell') || text.includes('kb ')) {
    return 'kettlebell';
  }
  if (
    text.includes('polea') ||
    text.includes('cable') ||
    text.includes('face pull') ||
    text.includes('pallof') ||
    text.includes('triceps pushdown') ||
    text.includes('triceps-pushdown') ||
    text.includes('jalon')
  ) {
    return 'cable';
  }
  if (
    text.includes('palancas') ||
    text.includes('machine') ||
    text.includes('maquina') ||
    text.includes('leg press') ||
    text.includes('hack squat') ||
    text.includes('leg extension') ||
    text.includes('leg curl') ||
    text.includes('curl femoral') ||
    text.includes('hip abductor') ||
    text.includes('abductor') ||
    text.includes('pendulum') ||
    text.includes('seated calf')
  ) {
    return 'machine';
  }
  if (
    text.includes('barbell') ||
    text.includes('barra') ||
    text.includes('jm press') ||
    text.includes('snatch') ||
    text.includes('landmine') ||
    text.includes('hip thrust')
  ) {
    return 'barbell';
  }
  if (
    text.includes('dumbbell') ||
    text.includes('mancuerna') ||
    text.includes('one arm row') ||
    text.includes('one-arm') ||
    text.includes('bulgarian')
  ) {
    return 'dumbbell';
  }
  if (text.includes('band') || text.includes('goma') || text.includes('banda')) {
    return 'band';
  }
  if (
    text.includes('bodyweight') ||
    text.includes('plank') ||
    text.includes('plancha') ||
    text.includes('push up') ||
    text.includes('push-up') ||
    text.includes('flexion') ||
    text.includes('chin up') ||
    text.includes('chin-up') ||
    text.includes('pull up') ||
    text.includes('pull-up') ||
    text.includes('dominada') ||
    text.includes('bridge') ||
    text.includes('step up') ||
    text.includes('step-up') ||
    text.includes('split squat') ||
    text.includes('box jump') ||
    text.includes('copenhagen') ||
    text.includes('stir the pot')
  ) {
    return 'bodyweight';
  }
  if (
    text.includes('trineo') ||
    text.includes('sled') ||
    text.includes('farmer') ||
    text.includes('ball slam') ||
    text.includes('ab wheel')
  ) {
    return 'other';
  }
  return 'other';
}

export function matchesExerciseSearch(
  exercise: Exercise,
  normalizedQuery: string,
  extraTerms?: string[]
): boolean {
  if (!normalizedQuery) return true;
  const tokens = normalizedQuery.split(/\s+/).filter(Boolean);
  if (tokens.length === 0) return true;

  const muscleLabel = getMuscleGroupLabel(inferMuscleGroup(exercise));
  const equipmentLabel = getEquipmentLabel(inferEquipment(exercise));
  const haystack = normalizeSearch(
    [
      exercise.name,
      ...(exercise.aliases ?? []),
      ...(extraTerms ?? []),
      muscleLabel,
      equipmentLabel,
    ].join(' ')
  );

  return tokens.every((tok) => haystack.includes(tok));
}

const STANDARD_EXERCISE_MUSCLES: Record<string, MuscleGroup> = {
  'ab-wheel': 'abs',
  'back-extension-bodyweight': 'back',
  'ball-slams': 'abs',
  'bent-over-one-arm-row': 'back',
  'bicep-curl-cable': 'biceps',
  'bulgarian-split-squat': 'quadriceps',
  'chin-up': 'back',
  'copenhagen-plank': 'abs',
  'face-pull': 'shoulders',
  'glute-bridge': 'glutes',
  'hip-abductor': 'glutes',
  'hip-thrust': 'glutes',
  'incline-push-up': 'chest',
  'kettlebell-swing': 'glutes',
  'leg-extension': 'quadriceps',
  'leg-press': 'quadriceps',
  'lying-leg-curl': 'hamstrings',
  'pallof-press': 'abs',
  plank: 'abs',
  'push-up': 'chest',
  'ring-row': 'back',
  'seated-calf-raise': 'calves',
  'seated-calf-raise-leverage-machine': 'calves',
  'seated-leg-curl': 'hamstrings',
  'side-plank': 'abs',
  'single-leg-bridge': 'glutes',
  'single-leg-hip-thrust': 'glutes',
  'split-squat': 'quadriceps',
  'standing-calf-raise-bodyweight': 'calves',
  'step-up-bodyweight': 'quadriceps',
  'triceps-pushdown': 'triceps',
};

function mapTargetMuscleName(muscle: string): MuscleGroup | null {
  const m = muscle.toLowerCase();
  if (m.includes('quadricep')) return 'quadriceps';
  if (m.includes('hamstring')) return 'hamstrings';
  if (m.includes('glute')) return 'glutes';
  if (m.includes('pectoralis')) return 'chest';
  if (m.includes('latissimus') || m.includes('trapezius') || m.includes('erector')) {
    return 'back';
  }
  if (m.includes('deltoid') || m.includes('infraspinatus') || m.includes('teres')) {
    return 'shoulders';
  }
  if (m.includes('biceps') || m.includes('brachialis') || m.includes('brachioradialis')) {
    return 'biceps';
  }
  if (m.includes('triceps')) return 'triceps';
  if (m.includes('abdominis') || m.includes('oblique')) return 'abs';
  if (m.includes('gastrocnemius') || m.includes('soleus') || m.includes('tibialis')) {
    return 'calves';
  }
  if (m.includes('wrist')) return 'forearms';
  return null;
}

export function inferMuscleGroup(
  exercise: Pick<Exercise, 'id' | 'name' | 'muscleGroup' | 'targetMuscles'>
): MuscleGroup {
  if (exercise.muscleGroup) return exercise.muscleGroup;

  if (exercise.targetMuscles) {
    for (const tm of exercise.targetMuscles) {
      const mapped = mapTargetMuscleName(tm);
      if (mapped) return mapped;
    }
  }

  const known = STANDARD_EXERCISE_MUSCLES[exercise.id];
  if (known) return known;

  const text = `${exercise.id} ${exercise.name}`.toLowerCase();
  if (text.includes('calf') || text.includes('gemelo')) return 'calves';
  if (text.includes('femoral') || text.includes('leg curl') || text.includes('romanian')) {
    return 'hamstrings';
  }
  if (text.includes('glute') || text.includes('hip thrust') || text.includes('abductor') || text.includes('swing')) {
    return 'glutes';
  }
  if (text.includes('squat') || text.includes('leg') || text.includes('step up') || text.includes('trineo')) {
    return 'quadriceps';
  }
  if (text.includes('tricep')) return 'triceps';
  if (text.includes('bicep') || text.includes('curl')) return 'biceps';
  if (text.includes('plank') || text.includes('crunch') || text.includes('pallof') || text.includes('stir') || text.includes('ab ') || text.includes('madera')) {
    return 'abs';
  }
  if (text.includes('push up') || text.includes('flexion') || text.includes('pecho') || text.includes('banca') || text.includes('bench')) {
    return 'chest';
  }
  if (text.includes('row') || text.includes('remo') || text.includes('jalon') || text.includes('jalón') || text.includes('chin') || text.includes('pull up') || text.includes('dominada') || text.includes('deadlift')) {
    return 'back';
  }
  if (text.includes('shoulder') || text.includes('hombro') || text.includes('press') || text.includes('face pull') || text.includes('raise') || text.includes('diagonales') || text.includes('rotadores')) {
    return 'shoulders';
  }
  return 'back';
}

export function getMuscleGroupLabel(group: MuscleGroup): string {
  return MUSCLE_GROUPS.find((g) => g.id === group)?.label ?? group;
}

export function getMuscleIconSrc(group: MuscleGroup): string {
  const base = import.meta.env.BASE_URL || './';
  const prefix = base.endsWith('/') ? base : `${base}/`;
  return `${prefix}muscle-icons/${group}.svg`;
}

export function getExerciseImageSrc(
  exercise: Pick<Exercise, 'id' | 'name' | 'muscleGroup' | 'targetMuscles' | 'imageUrl'>
): string {
  const raw = exercise.imageUrl?.trim();
  if (raw) {
    if (/^(https?:|data:|\/)/i.test(raw)) {
      return raw;
    }
    const base = import.meta.env.BASE_URL || './';
    const prefix = base.endsWith('/') ? base : `${base}/`;
    return `${prefix}${raw.replace(/^\.\//, '')}`;
  }
  return getMuscleIconSrc(inferMuscleGroup(exercise));
}

export function compressImageFile(
  file: File,
  maxSize = 480,
  quality = 0.78
): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error('No se pudo leer la imagen.'));
    reader.onload = () => {
      const img = new Image();
      img.onerror = () => reject(new Error('Formato de imagen no válido.'));
      img.onload = () => {
        let { width, height } = img;
        if (width > maxSize || height > maxSize) {
          if (width >= height) {
            height = Math.round((height * maxSize) / width);
            width = maxSize;
          } else {
            width = Math.round((width * maxSize) / height);
            height = maxSize;
          }
        }
        const canvas = document.createElement('canvas');
        canvas.width = width;
        canvas.height = height;
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          reject(new Error('No se pudo procesar la imagen.'));
          return;
        }
        ctx.fillStyle = '#ffffff';
        ctx.fillRect(0, 0, width, height);
        ctx.drawImage(img, 0, 0, width, height);
        const dataUrl = canvas.toDataURL('image/jpeg', quality);
        resolve(dataUrl);
      };
      img.src = String(reader.result);
    };
    reader.readAsDataURL(file);
  });
}
