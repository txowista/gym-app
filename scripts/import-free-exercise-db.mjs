import fs from 'node:fs';
import path from 'node:path';
import { execFileSync } from 'node:child_process';

const ROOT = process.cwd();
const OUT_DIR = path.join(ROOT, 'public', 'exercise-images', 'fdb');
const SEED_EXERCISES_PATH = path.join(ROOT, 'public', 'seed-data', 'exercises.json');
const RAW_BASE = 'https://raw.githubusercontent.com/yuhonas/free-exercise-db/main/exercises';

const MAPPING = {
  'ab-wheel': 'Ab_Roller',
  'arrastre-de-trineo-marcha-atras': 'Backward_Drag',
  'back-extension-bodyweight': 'Hyperextensions_Back_Extensions',
  'ball-slams': 'Overhead_Slam',
  'bent-over-one-arm-row': 'One-Arm_Dumbbell_Row',
  'bicep-curl-cable': 'Standing_Biceps_Cable_Curl',
  'box-jump': 'Front_Box_Jump',
  'bulgarian-split-squat': 'Split_Squat_with_Dumbbells',
  'chest-supported-row-dumbbell': 'Dumbbell_Incline_Row',
  'chin-up': 'Chin-Up',
  'crunch-abdominal-de-palancas': 'Ab_Crunch_Machine',
  'curl-femoral-iso-lateral-de-palancas': 'Seated_Leg_Curl',
  'deadlift-snatch-grip': 'Snatch_Deadlift',
  'decline-push-up': 'Decline_Push-Up',
  'face-pull': 'Face_Pull',
  'farmer-walk': 'Farmers_Walk',
  'flexiones-en-trx': 'Suspended_Push-Up',
  'glute-bridge': 'Butt_Lift_Bridge',
  'hack-squat-machine': 'Hack_Squat',
  'high-row-machine': 'Leverage_High_Row',
  'hip-abductor': 'Thigh_Abductor',
  'hip-thrust': 'Barbell_Hip_Thrust',
  'incline-push-up': 'Incline_Push-Up',
  'jalon-unilateral-semi-arrodillado-en-polea': 'One_Arm_Lat_Pulldown',
  'jm-press-barbell': 'JM_Press',
  'kettlebell-swing': 'One-Arm_Kettlebell_Swings',
  'landmine-press': 'Landmine_Linear_Jammer',
  'leg-extension': 'Leg_Extensions',
  'leg-press': 'Leg_Press',
  'lying-leg-curl': 'Lying_Leg_Curls',
  'pallof-press': 'Pallof_Press',
  plank: 'Plank',
  'press-banca-tumbado-de-palancas': 'Leverage_Chest_Press',
  'press-de-hombros-de-palancas': 'Leverage_Shoulder_Press',
  'press-pecho-superior-de-palancas': 'Leverage_Incline_Chest_Press',
  'push-up': 'Pushups',
  'remo-en-t-de-palancas-con-apoyo': 'Lying_T-Bar_Row',
  'remo-rotacional-a-una-mano-suspension': 'Suspended_Row',
  'ring-row': 'Inverted_Row_with_Straps',
  'romanian-deadlift-kettlebell': 'Romanian_Deadlift',
  'seated-calf-raise': 'Seated_Calf_Raise',
  'seated-calf-raise-leverage-machine': 'Seated_Calf_Raise',
  'seated-leg-curl': 'Seated_Leg_Curl',
  'side-plank': 'Side_Bridge',
  'single-leg-bridge': 'Single_Leg_Glute_Bridge',
  'single-leg-hip-thrust': 'Single_Leg_Glute_Bridge',
  'split-squat': 'Split_Squats',
  'standing-calf-raise-bodyweight': 'Standing_Calf_Raises',
  'step-up-bodyweight': 'Step-up_with_Knee_Raise',
  'triceps-pushdown': 'Triceps_Pushdown',
};

async function downloadAndOptimize(fdbId) {
  const destPath = path.join(OUT_DIR, `${fdbId}.jpg`);
  if (fs.existsSync(destPath)) return destPath;

  const url = `${RAW_BASE}/${encodeURIComponent(fdbId)}/0.jpg`;
  const res = await fetch(url);
  if (!res.ok) {
    throw new Error(`HTTP ${res.status} fetching ${url}`);
  }
  const buf = Buffer.from(await res.arrayBuffer());
  const tmpPath = path.join(OUT_DIR, `${fdbId}.raw.jpg`);
  fs.writeFileSync(tmpPath, buf);

  try {
    execFileSync(
      'ffmpeg',
      [
        '-y',
        '-loglevel',
        'error',
        '-i',
        tmpPath,
        '-vf',
        "scale='min(480,iw)':'min(480,ih)':force_original_aspect_ratio=decrease",
        '-q:v',
        '5',
        destPath,
      ],
      { stdio: 'inherit' }
    );
  } finally {
    if (fs.existsSync(tmpPath)) fs.unlinkSync(tmpPath);
  }

  return destPath;
}

async function main() {
  fs.mkdirSync(OUT_DIR, { recursive: true });
  const exercises = JSON.parse(fs.readFileSync(SEED_EXERCISES_PATH, 'utf8'));

  const uniqueFdbIds = Array.from(new Set(Object.values(MAPPING)));
  const failures = [];

  for (const fdbId of uniqueFdbIds) {
    try {
      await downloadAndOptimize(fdbId);
    } catch (err) {
      failures.push({ fdbId, error: err instanceof Error ? err.message : String(err) });
    }
  }

  if (failures.length > 0) {
    console.error('Failures:', failures);
  }

  let linkedNew = 0;
  for (const ex of exercises) {
    // Keep existing custom user images untouched
    if (ex.imageUrl && !ex.imageUrl.startsWith('exercise-images/fdb/')) {
      continue;
    }
    const fdbId = MAPPING[ex.id];
    if (fdbId && fs.existsSync(path.join(OUT_DIR, `${fdbId}.jpg`))) {
      ex.imageUrl = `exercise-images/fdb/${fdbId}.jpg`;
      linkedNew += 1;
    }
  }

  fs.writeFileSync(
    SEED_EXERCISES_PATH,
    JSON.stringify(exercises, null, 2) + '\n',
    'utf8'
  );

  const files = fs.readdirSync(OUT_DIR).filter((f) => f.endsWith('.jpg'));
  const totalBytes = files.reduce(
    (acc, f) => acc + fs.statSync(path.join(OUT_DIR, f)).size,
    0
  );
  const withImage = exercises.filter((e) => Boolean(e.imageUrl));
  const withoutImage = exercises.filter((e) => !e.imageUrl);

  console.log('=== free-exercise-db Import Summary ===');
  console.log(`Downloaded/cached unique photos: ${files.length}/${uniqueFdbIds.length}`);
  console.log(`Total size in fdb/: ${Math.round(totalBytes / 1024)} KB`);
  console.log(`Linked in exercises.json: ${linkedNew} new (total with photo: ${withImage.length}/${exercises.length})`);
  console.log(`Remaining with muscle SVG (${withoutImage.length}): ${withoutImage.map((e) => e.name).join(', ')}`);
}

main();
