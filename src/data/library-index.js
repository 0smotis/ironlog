const LIB = {};
LIB_RAW.forEach(([name, bodyPart, category, type]) => {
  const id = 'b_' + name.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/(^-|-$)/g, '');
  LIB[id] = { id, name, bodyPart, category, type, builtin: true };
});
const BODY_PARTS = ['Chest', 'Back', 'Shoulders', 'Biceps', 'Triceps', 'Forearms', 'Quads', 'Hamstrings', 'Glutes', 'Calves', 'Core', 'Skills', 'Full Body', 'Cardio', 'Mobility'];
const CATEGORIES = ['Barbell', 'Dumbbell', 'Machine', 'Cable', 'Bodyweight', 'Rings', 'Parallettes', 'Kettlebell', 'Band', 'Cardio', 'Other'];
const EX_TYPES = { wr: 'Weight & reps', bw: 'Bodyweight reps', bww: 'Weighted bodyweight', abw: 'Assisted bodyweight', dur: 'Duration', dd: 'Distance & duration', reps: 'Reps only' };
const MEASURE_TYPES = [['weight', 'Body weight', 'lb'], ['bodyfat', 'Body fat', '%'], ['neck', 'Neck', 'in'], ['shoulders', 'Shoulders', 'in'], ['chest', 'Chest', 'in'], ['bicepL', 'Left bicep', 'in'], ['bicepR', 'Right bicep', 'in'], ['forearmL', 'Left forearm', 'in'], ['forearmR', 'Right forearm', 'in'], ['waist', 'Waist', 'in'], ['hips', 'Hips', 'in'], ['thighL', 'Left thigh', 'in'], ['thighR', 'Right thigh', 'in'], ['calfL', 'Left calf', 'in'], ['calfR', 'Right calf', 'in']];

