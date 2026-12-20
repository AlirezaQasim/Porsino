const test = require('node:test');
const assert = require('node:assert/strict');
const { calculatePercentage, evaluateAttempt } = require('../utils/scoring');
const { generateOtpCode, hashOtp, verifyOtpHash } = require('../utils/otp');
const { BASE_ROLES, ROLE_PERMISSION_PRESETS } = require('../config/rbacCatalog');
const { dedupeLatestAnswers } = require('../services/examService');

test('Konkoor negative marking percentage (3 wrong = 1 correct penalty)', () => {
  // 10 questions: 7 correct, 3 wrong => (7*3 - 3) / (10*3) = 18/30 = 60%
  const pct = calculatePercentage({ correct: 7, wrong: 3, total: 10, negativeRatio: 3 });
  assert.equal(pct, 60);

  // All wrong => -33.33%
  const worst = calculatePercentage({ correct: 0, wrong: 10, total: 10, negativeRatio: 3 });
  assert.equal(worst, -33.33);

  // No negative marking
  const raw = calculatePercentage({ correct: 7, wrong: 3, total: 10, negativeRatio: 0 });
  assert.equal(raw, 70);
});

test('evaluateAttempt computes subject weights, topics, and strength/weakness buckets', () => {
  const examQuestions = [
    {
      weight: 1,
      question: {
        id: 1,
        subjectId: 10,
        topicId: 100,
        type: 'MCQ',
        correctOption: 'A',
        subject: { id: 10, nameFa: 'ساختمان داده', nameEn: 'Data Structures', coefficient: 2 },
        topic: { id: 100, nameFa: 'درخت', nameEn: 'Trees' },
      },
    },
    {
      weight: 1,
      question: {
        id: 2,
        subjectId: 10,
        topicId: 100,
        type: 'MCQ',
        correctOption: 'B',
        subject: { id: 10, nameFa: 'ساختمان داده', nameEn: 'Data Structures', coefficient: 2 },
        topic: { id: 100, nameFa: 'درخت', nameEn: 'Trees' },
      },
    },
    {
      weight: 1,
      question: {
        id: 3,
        subjectId: 20,
        topicId: 200,
        type: 'MCQ',
        correctOption: 'C',
        subject: { id: 20, nameFa: 'شبکه', nameEn: 'Networks', coefficient: 1 },
        topic: { id: 200, nameFa: 'TCP', nameEn: 'TCP' },
      },
    },
  ];

  const answers = new Map([
    [1, { id: 501, questionId: 1, selectedOption: 'A' }],
    [2, { id: 502, questionId: 2, selectedOption: 'B' }],
    [3, { id: 503, questionId: 3, selectedOption: 'D' }],
  ]);

  const res = evaluateAttempt({ examQuestions, answersByQuestionId: answers, negativeRatio: 3 });
  assert.equal(res.totalQuestions, 3);
  assert.equal(res.correctCount, 2);
  assert.equal(res.wrongCount, 1);
  assert.equal(res.blankCount, 0);
  // Subject 10 = 100% (coeff 2), Subject 20 = -33.33% (coeff 1) => weighted = (200 - 33.33)/3 = 55.56
  assert.equal(res.negativePercentage, 55.56);
  assert.equal(res.strengths.length, 1);
  assert.equal(res.weaknesses.length, 1);
});

test('OTP generation and HMAC verification are strictly bound to email & purpose', () => {
  const code = generateOtpCode();
  assert.match(code, /^\d{6}$/);

  const hash = hashOtp('TestUser@Gmail.com', 'LOGIN', code);
  assert.equal(verifyOtpHash('testuser@gmail.com', 'LOGIN', code, hash), true);
  assert.equal(verifyOtpHash('testuser@gmail.com', 'RESET_PASSWORD', code, hash), false);
  assert.equal(verifyOtpHash('other@gmail.com', 'LOGIN', code, hash), false);
  assert.equal(verifyOtpHash('testuser@gmail.com', 'LOGIN', '000000', hash), false);
});

test('RBAC catalog defines exactly the 5 required core roles', () => {
  const codes = BASE_ROLES.map((r) => r.code);
  assert.deepEqual(codes, ['ADMIN', 'QUESTION_DESIGNER', 'GRADER', 'STUDENT', 'SUPPORT']);
  assert.ok(ROLE_PERMISSION_PRESETS.ADMIN.includes('rbac.update'));
  assert.equal(ROLE_PERMISSION_PRESETS.STUDENT.includes('rbac.update'), false);
  assert.equal(ROLE_PERMISSION_PRESETS.SUPPORT.includes('questions.update'), false);
  assert.equal(ROLE_PERMISSION_PRESETS.GRADER.includes('exams.take'), false);
  assert.equal(ROLE_PERMISSION_PRESETS.GRADER.includes('questions.view'), false);
  assert.equal(ROLE_PERMISSION_PRESETS.QUESTION_DESIGNER.includes('exams.take'), false);
  assert.equal(ROLE_PERMISSION_PRESETS.SUPPORT.includes('exams.take'), false);
});

test('dedupeLatestAnswers keeps latest timestamp per question and clamps future clocks', () => {
  const future = new Date(Date.now() + 60 * 60 * 1000).toISOString();
  const earlier = '2026-01-01T10:00:00.000Z';
  const later = '2026-01-01T10:01:00.000Z';

  const result = dedupeLatestAnswers([
    { questionId: 5, selectedOption: 'A', updatedAt: later },
    { questionId: 5, selectedOption: 'B', updatedAt: earlier },
    { questionId: 8, selectedOption: 'C', updatedAt: future },
  ]);

  assert.equal(result.length, 2);
  const q5 = result.find((x) => x.questionId === 5);
  const q8 = result.find((x) => x.questionId === 8);
  assert.equal(q5.selectedOption, 'A');
  assert.equal(q8.selectedOption, 'C');
  assert.ok(q8.updatedAtMs <= Date.now());
});
