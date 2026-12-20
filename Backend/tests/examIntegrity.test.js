const test = require('node:test');
const assert = require('node:assert/strict');
const {
  computeRequiredPoolSize,
  computeRecommendedDuration,
  buildOptionOrderMap,
  mapDisplayToCanonical,
  mapCanonicalToDisplay,
  projectShuffledQuestionOptions,
  isAnswerKeyReleased,
  selectBalancedQuestions,
} = require('../utils/examIntegrity');

test('computeRequiredPoolSize enforces official exam formula (perExam * expectedCandidates)', () => {
  assert.equal(computeRequiredPoolSize(5, 10), 50);
  assert.equal(computeRequiredPoolSize(10, 10), 100);
  assert.equal(computeRequiredPoolSize(8, 25), 200);
  assert.equal(computeRequiredPoolSize(0, 10), 10);
});

test('computeRecommendedDuration computes default time from MCQ and SHORT_ANSWER counts', () => {
  assert.equal(computeRecommendedDuration({ mcqCount: 10, shortAnswerCount: 0, minutesPerMcq: 1.5, minutesPerShortAnswer: 5 }), 15);
  assert.equal(computeRecommendedDuration({ mcqCount: 5, shortAnswerCount: 2, minutesPerMcq: 1.5, minutesPerShortAnswer: 5 }), 18);
  assert.equal(computeRecommendedDuration({ mcqCount: 0, shortAnswerCount: 3, minutesPerMcq: 1.5, minutesPerShortAnswer: 6 }), 18);
});

test('Option permutation map translates bidirectionally and projects shuffled option text', () => {
  const q = {
    id: 42,
    type: 'MCQ',
    optionA: 'الف',
    optionB: 'ب',
    optionC: 'ج',
    optionD: 'د',
    optionAEn: 'OptA',
    optionBEn: 'OptB',
    optionCEn: 'OptC',
    optionDEn: 'OptD',
  };
  const customMap = { 42: ['C', 'A', 'D', 'B'] };
  const projected = projectShuffledQuestionOptions(q, customMap);
  assert.equal(projected.optionA, 'ج');
  assert.equal(projected.optionB, 'الف');
  assert.equal(projected.optionC, 'د');
  assert.equal(projected.optionD, 'ب');
  assert.equal(projected.optionAEn, 'OptC');

  // Displayed slot A corresponds to canonical C and back
  assert.equal(mapDisplayToCanonical(customMap, 42, 'A'), 'C');
  assert.equal(mapCanonicalToDisplay(customMap, 42, 'C'), 'A');
  assert.equal(mapDisplayToCanonical(customMap, 42, 'D'), 'B');
  assert.equal(mapCanonicalToDisplay(customMap, 42, 'B'), 'D');

  const generated = buildOptionOrderMap([q], true);
  assert.equal(generated['42'].length, 4);
  assert.deepEqual([...generated['42']].sort(), ['A', 'B', 'C', 'D']);
  assert.equal(buildOptionOrderMap([q], false), null);
});

test('isAnswerKeyReleased withholds keys for OFFICIAL exams before release window', () => {
  const future = new Date(Date.now() + 3600_000).toISOString();
  const past = new Date(Date.now() - 3600_000).toISOString();
  const student = { id: 5, isAdmin: false, permissions: ['exams.take'] };
  const grader = { id: 3, isAdmin: false, permissions: ['grading.view_queue'] };

  assert.equal(isAnswerKeyReleased({ mode: 'CUSTOM', closesAt: future }, student), true);
  assert.equal(isAnswerKeyReleased({ mode: 'OFFICIAL', closesAt: future, showAnswersAfterClose: true }, student), false);
  assert.equal(isAnswerKeyReleased({ mode: 'OFFICIAL', closesAt: past, resultsReleaseAt: future }, student), false);
  assert.equal(isAnswerKeyReleased({ mode: 'OFFICIAL', closesAt: past, resultsReleaseAt: past }, student), true);
  // Staff can inspect before release
  assert.equal(isAnswerKeyReleased({ mode: 'OFFICIAL', closesAt: future, resultsReleaseAt: future }, grader), true);
});

test('selectBalancedQuestions produces 10 disjoint 5-question forms from a 50-question pool', () => {
  const pool = Array.from({ length: 50 }, (_, idx) => ({
    id: idx + 1,
    subjectId: (idx % 5) + 1,
    type: 'MCQ',
  }));
  const exposureCounts = new Map();
  const usedByOthers = new Set();

  for (let c = 0; c < 10; c += 1) {
    const res = selectBalancedQuestions({
      pool,
      totalCount: 5,
      exposureCounts,
      excludedIds: usedByOthers,
      strictExclude: true,
      shuffleFinal: true,
    });
    assert.equal(res.ok, true);
    assert.equal(res.picked.length, 5);
    for (const q of res.picked) {
      assert.equal(usedByOthers.has(q.id), false, `Duplicate question ${q.id} served on candidate ${c + 1}`);
      usedByOthers.add(q.id);
      exposureCounts.set(q.id, (exposureCounts.get(q.id) || 0) + 1);
    }
  }
  assert.equal(usedByOthers.size, 50);

  // Strict exclude rejects once pool exhausted
  const exhausted = selectBalancedQuestions({
    pool,
    totalCount: 5,
    exposureCounts,
    excludedIds: usedByOthers,
    strictExclude: true,
  });
  assert.equal(exhausted.ok, false);
  assert.equal(exhausted.available, 0);
  assert.equal(exhausted.required, 5);
});
