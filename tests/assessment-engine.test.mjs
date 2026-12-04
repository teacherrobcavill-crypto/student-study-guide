import test from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);

function loadEngine() {
  return require('../assets/assessment-engine.js');
}

const SAMPLE_QUESTIONS = [
  {
    id: 'q1',
    section: '1',
    sectionLabel: 'Transducers',
    type: 'mcq',
    typeLabel: 'Multiple Choice',
    prompt: 'Which mic requires +48V phantom power?',
    options: ['Dynamic', 'Condenser'],
    answer: 'Condenser',
    theory: 'Condenser mics need +48V for polarisation and impedance conversion.'
  },
  {
    id: 'q2',
    section: '1',
    sectionLabel: 'Transducers',
    type: 'tf',
    typeLabel: 'True / False',
    prompt: 'Omnidirectional mics suffer from strong proximity effect.',
    answer: 'False',
    theory: 'Pressure-operated omni mics exhibit zero proximity effect.'
  },
  {
    id: 'q3',
    section: '2',
    sectionLabel: 'Polar Patterns',
    type: 'multi',
    typeLabel: 'Multi-Select',
    prompt: 'Select two patterns with rear/side null points.',
    options: ['Omnidirectional', 'Cardioid', 'Figure-of-8'],
    answer: ['Cardioid', 'Figure-of-8'],
    theory: 'Cardioid has a 180° null; Figure-of-8 has 90°/270° nulls.'
  },
  {
    id: 'q4',
    section: '2',
    sectionLabel: 'Polar Patterns',
    type: 'fill',
    typeLabel: 'Fill-in-the-Blank',
    prompt: 'Complete the statement.',
    parts: [
      'A ',
      { key: 'b1', options: ['Cardioid', 'Omni'] },
      ' mic rejects sound best at ',
      { key: 'b2', options: ['90°', '180°'] },
      '.'
    ],
    answer: { b1: 'Cardioid', b2: '180°' },
    theory: 'Cardioid mics have their null at 180°.'
  },
  {
    id: 'q5',
    section: '3',
    sectionLabel: 'Signal Flow',
    type: 'order',
    typeLabel: 'Signal Flow Order',
    prompt: 'Order the recording chain.',
    items: ['Audio Interface', 'Microphone', 'DAW Track'],
    answer: ['Microphone', 'Audio Interface', 'DAW Track'],
    theory: 'Mic -> Interface -> DAW.'
  },
  {
    id: 'q6',
    section: '3',
    sectionLabel: 'Signal Flow',
    type: 'match',
    typeLabel: 'Click-to-Match',
    prompt: 'Match each pattern to its null angle.',
    left: ['Cardioid', 'Figure-of-8'],
    right: ['90° & 270°', '180°'],
    answer: { Cardioid: '180°', 'Figure-of-8': '90° & 270°' },
    theory: 'Cardioid null is rear; Fig-8 nulls are sides.'
  }
];

test('AssessmentEngine: isAnswered handles complete and partial states for all 6 types', () => {
  const engine = loadEngine();

  assert.equal(engine.isAnswered(SAMPLE_QUESTIONS[0], ''), false);
  assert.equal(engine.isAnswered(SAMPLE_QUESTIONS[0], 'Condenser'), true);

  assert.equal(engine.isAnswered(SAMPLE_QUESTIONS[1], null), false);
  assert.equal(engine.isAnswered(SAMPLE_QUESTIONS[1], 'False'), true);

  assert.equal(engine.isAnswered(SAMPLE_QUESTIONS[2], []), false);
  assert.equal(engine.isAnswered(SAMPLE_QUESTIONS[2], ['Cardioid']), true);

  assert.equal(engine.isAnswered(SAMPLE_QUESTIONS[3], { b1: 'Cardioid' }), false);
  assert.equal(engine.isAnswered(SAMPLE_QUESTIONS[3], { b1: 'Cardioid', b2: '180°' }), true);

  assert.equal(engine.isAnswered(SAMPLE_QUESTIONS[4], ['Microphone']), false);
  assert.equal(engine.isAnswered(SAMPLE_QUESTIONS[4], ['Microphone', 'Audio Interface', 'DAW Track']), true);

  assert.equal(engine.isAnswered(SAMPLE_QUESTIONS[5], { Cardioid: '180°' }), false);
  assert.equal(engine.isAnswered(SAMPLE_QUESTIONS[5], { Cardioid: '180°', 'Figure-of-8': '90° & 270°' }), true);
});

test('AssessmentEngine: checkCorrect, formatAnswer, and gradeQuestions work accurately across all 6 types', () => {
  const engine = loadEngine();

  const responses = {
    q1: 'Condenser',
    q2: 'False',
    q3: ['Figure-of-8', 'Cardioid'], // different order than q.answer should still be correct
    q4: { b1: 'Cardioid', b2: '90°' }, // wrong b2
    q5: ['Microphone', 'Audio Interface', 'DAW Track'],
    q6: { Cardioid: '180°', 'Figure-of-8': '90° & 270°' }
  };

  assert.equal(engine.checkCorrect(SAMPLE_QUESTIONS[2], responses.q3), true);
  assert.equal(engine.checkCorrect(SAMPLE_QUESTIONS[3], responses.q4), false);
  assert.equal(engine.formatAnswer(SAMPLE_QUESTIONS[0], undefined), '(Not answered)');
  assert.equal(engine.formatAnswer(SAMPLE_QUESTIONS[4], responses.q5), 'Microphone → Audio Interface → DAW Track');

  const sections = [
    { key: '1', title: 'Transducers' },
    { key: '2', title: 'Polar Patterns' },
    { key: '3', title: 'Signal Flow' }
  ];
  const result = engine.gradeQuestions(SAMPLE_QUESTIONS, responses, sections);

  assert.equal(result.score, 5);
  assert.equal(result.total, 6);
  assert.equal(result.pct, 83);
  assert.equal(result.answersDetail.q3.correct, true);
  assert.equal(result.answersDetail.q4.correct, false);
  assert.equal(result.answersDetail.q4.expected, '(1) Cardioid, (2) 180°');
  assert.deepEqual(result.sectionStats, [
    { key: '1', title: 'Transducers', score: 2, total: 2, pct: 100 },
    { key: '2', title: 'Polar Patterns', score: 1, total: 2, pct: 50 },
    { key: '3', title: 'Signal Flow', score: 2, total: 2, pct: 100 }
  ]);
});
