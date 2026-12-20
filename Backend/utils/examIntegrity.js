const CANONICAL_OPTIONS = ['A', 'B', 'C', 'D'];

function shuffleArray(list) {
  const copy = [...list];
  for (let i = copy.length - 1; i > 0; i -= 1) {
    const j = Math.floor(Math.random() * (i + 1));
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  return copy;
}

/**
 * Official exam pool capacity rule:
 * requiredPool = questionsPerCandidate * expectedCandidates
 * (Strictly enforced on OFFICIAL exams so concurrent candidates get zero overlap.)
 */
function computeRequiredPoolSize(questionsPerCandidate, expectedCandidates) {
  const perCand = Math.max(1, Math.floor(Number(questionsPerCandidate) || 1));
  const candidates = Math.max(1, Math.floor(Number(expectedCandidates) || 1));
  return perCand * candidates;
}

/**
 * Dynamic recommended duration based on question counts & types (MCQ vs SHORT_ANSWER).
 */
function computeRecommendedDuration({
  mcqCount = 0,
  shortAnswerCount = 0,
  minutesPerMcq = 1.5,
  minutesPerShortAnswer = 5,
} = {}) {
  const mcq = Math.max(0, Number(mcqCount) || 0);
  const short = Math.max(0, Number(shortAnswerCount) || 0);
  const mMcq = Math.max(0.1, Number(minutesPerMcq) || 1.5);
  const mShort = Math.max(0.1, Number(minutesPerShortAnswer) || 5);
  return Math.max(1, Math.ceil(mcq * mMcq + short * mShort));
}

function buildOptionOrderMap(questions, shouldShuffleOptions = true) {
  if (!shouldShuffleOptions) return null;
  const map = {};
  for (const q of questions) {
    if (q.type === 'MCQ') {
      map[String(q.id)] = shuffleArray(CANONICAL_OPTIONS);
    }
  }
  return map;
}

function normalizePerm(optionOrderMap, questionId) {
  if (!optionOrderMap || typeof optionOrderMap !== 'object') return null;
  const perm = optionOrderMap[String(questionId)];
  if (!Array.isArray(perm) || perm.length !== 4) return null;
  return perm;
}

/**
 * Translate a candidate-displayed option slot ('A'..'D') back to canonical DB key ('A'..'D').
 */
function mapDisplayToCanonical(optionOrderMap, questionId, displayOption) {
  if (!displayOption) return null;
  const upper = String(displayOption).toUpperCase();
  const slotIdx = CANONICAL_OPTIONS.indexOf(upper);
  if (slotIdx === -1) return null;
  const perm = normalizePerm(optionOrderMap, questionId);
  return perm ? perm[slotIdx] : upper;
}

/**
 * Translate a canonical DB key ('A'..'D') to the candidate-displayed slot ('A'..'D').
 */
function mapCanonicalToDisplay(optionOrderMap, questionId, canonicalOption) {
  if (!canonicalOption) return null;
  const upper = String(canonicalOption).toUpperCase();
  const perm = normalizePerm(optionOrderMap, questionId);
  if (!perm) return upper;
  const slotIdx = perm.indexOf(upper);
  return slotIdx === -1 ? upper : CANONICAL_OPTIONS[slotIdx];
}

function projectShuffledQuestionOptions(question, optionOrderMap) {
  const perm = normalizePerm(optionOrderMap, question.id) || CANONICAL_OPTIONS;
  const sourceFa = {
    A: question.optionA,
    B: question.optionB,
    C: question.optionC,
    D: question.optionD,
  };
  const sourceEn = {
    A: question.optionAEn,
    B: question.optionBEn,
    C: question.optionCEn,
    D: question.optionDEn,
  };

  return {
    optionA: sourceFa[perm[0]] ?? null,
    optionB: sourceFa[perm[1]] ?? null,
    optionC: sourceFa[perm[2]] ?? null,
    optionD: sourceFa[perm[3]] ?? null,
    optionAEn: sourceEn[perm[0]] ?? null,
    optionBEn: sourceEn[perm[1]] ?? null,
    optionCEn: sourceEn[perm[2]] ?? null,
    optionDEn: sourceEn[perm[3]] ?? null,
  };
}

function getEffectiveReleaseAt(exam) {
  if (!exam || exam.mode !== 'OFFICIAL') return null;
  if (exam.resultsReleaseAt) return new Date(exam.resultsReleaseAt);
  if (exam.showAnswersAfterClose !== false && exam.closesAt) return new Date(exam.closesAt);
  return null;
}

function isAnswerKeyReleased(exam, viewerUser = null, nowMs = Date.now()) {
  if (!exam || exam.mode !== 'OFFICIAL') return true;
  if (
    viewerUser &&
    (viewerUser.isAdmin ||
      viewerUser.permissions?.includes('grading.view_queue') ||
      viewerUser.permissions?.includes('exams.manage'))
  ) {
    return true;
  }
  const releaseAt = getEffectiveReleaseAt(exam);
  if (!releaseAt) return true;
  return nowMs >= releaseAt.getTime();
}

/**
 * Prioritize lowest exposure questions, balanced by subjectId with random tie-breaking.
 */
function pickBalancedByExposure(candidates, count, exposureCounts = new Map()) {
  if (count <= 0 || candidates.length === 0) return [];

  // Annotate with random tie-breaker and current exposure count
  const scored = candidates.map((q) => ({
    q,
    exposure: exposureCounts.get(q.id) || 0,
    rand: Math.random(),
  }));

  // Group by subjectId, sorting each subject's bucket by (exposure ASC, rand ASC)
  const bySubject = new Map();
  for (const item of scored) {
    const key = item.q.subjectId || 0;
    if (!bySubject.has(key)) bySubject.set(key, []);
    bySubject.get(key).push(item);
  }
  for (const bucket of bySubject.values()) {
    bucket.sort((a, b) => a.exposure - b.exposure || a.rand - b.rand);
  }

  // Round-robin across subjects (preferring subjects whose next item has lowest exposure)
  const picked = [];
  while (picked.length < count) {
    const availableSubjects = [];
    for (const [subjId, bucket] of bySubject.entries()) {
      if (bucket.length > 0) {
        availableSubjects.push({ subjId, next: bucket[0] });
      }
    }
    if (availableSubjects.length === 0) break;

    // Group by minimum exposure among head items, shuffle randomly within that tier
    const minExp = Math.min(...availableSubjects.map((s) => s.next.exposure));
    const tier = shuffleArray(availableSubjects.filter((s) => s.next.exposure === minExp));
    for (const entry of tier) {
      if (picked.length >= count) break;
      const bucket = bySubject.get(entry.subjId);
      const item = bucket.shift();
      if (item) picked.push(item.q);
    }
  }

  return picked;
}

/**
 * Select a balanced non-repeating question set for an attempt.
 * Honors optional mcqCount / shortAnswerCount quotas, lowest-exposure sorting,
 * and strict exclusion of already-seen question IDs (for makeup / non-repeating draws).
 */
function selectBalancedQuestions({
  pool,
  totalCount,
  mcqCount = null,
  shortAnswerCount = null,
  exposureCounts = new Map(),
  excludedIds = new Set(),
  strictExclude = false,
  shuffleFinal = true,
}) {
  const uniquePool = [];
  const seenInPool = new Set();
  for (const q of pool) {
    if (!seenInPool.has(q.id)) {
      seenInPool.add(q.id);
      uniquePool.push(q);
    }
  }

  const freshPool = uniquePool.filter((q) => !excludedIds.has(q.id));
  const targetTotal = Math.max(1, Number(totalCount) || 1);
  const hasTypeQuota =
    (mcqCount !== null && mcqCount !== undefined && Number(mcqCount) > 0) ||
    (shortAnswerCount !== null && shortAnswerCount !== undefined && Number(shortAnswerCount) > 0);

  if (strictExclude && freshPool.length < targetTotal) {
    return { ok: false, available: freshPool.length, required: targetTotal, picked: [] };
  }

  const candidatePool = strictExclude
    ? freshPool
    : freshPool.length >= targetTotal
      ? freshPool
      : [...freshPool, ...uniquePool.filter((q) => excludedIds.has(q.id))];

  let picked = [];
  if (hasTypeQuota) {
    const reqMcq = Math.max(0, Number(mcqCount) || 0);
    const reqShort = Math.max(0, Number(shortAnswerCount) || 0);
    const effectiveTotal = reqMcq + reqShort || targetTotal;

    const freshMcqs = candidatePool.filter((q) => q.type === 'MCQ');
    const freshShorts = candidatePool.filter((q) => q.type === 'SHORT_ANSWER');

    if (strictExclude && (freshMcqs.length < reqMcq || freshShorts.length < reqShort)) {
      return {
        ok: false,
        available: freshPool.length,
        required: effectiveTotal,
        availableMcq: freshMcqs.length,
        requiredMcq: reqMcq,
        availableShort: freshShorts.length,
        requiredShort: reqShort,
        picked: [],
      };
    }

    const chosenMcqs = pickBalancedByExposure(freshMcqs, reqMcq, exposureCounts);
    const chosenShorts = pickBalancedByExposure(freshShorts, reqShort, exposureCounts);
    picked = [...chosenMcqs, ...chosenShorts];

    // Top up if pool didn't strictly satisfy split counts in non-strict legacy fallback
    if (!strictExclude && picked.length < effectiveTotal) {
      const pickedIds = new Set(picked.map((q) => q.id));
      const extras = candidatePool.filter((q) => !pickedIds.has(q.id));
      picked.push(...pickBalancedByExposure(extras, effectiveTotal - picked.length, exposureCounts));
    }
  } else {
    picked = pickBalancedByExposure(candidatePool, targetTotal, exposureCounts);
  }

  if (shuffleFinal) {
    picked = shuffleArray(picked);
  }

  return { ok: true, available: freshPool.length, required: targetTotal, picked };
}

function getAttemptQuestionIds(attempt) {
  if (Array.isArray(attempt?.questionOrder) && attempt.questionOrder.length > 0) {
    return attempt.questionOrder.map(Number).filter((id) => Number.isInteger(id) && id > 0);
  }
  return null;
}

module.exports = {
  CANONICAL_OPTIONS,
  shuffleArray,
  computeRequiredPoolSize,
  computeRecommendedDuration,
  buildOptionOrderMap,
  mapDisplayToCanonical,
  mapCanonicalToDisplay,
  projectShuffledQuestionOptions,
  getEffectiveReleaseAt,
  isAnswerKeyReleased,
  selectBalancedQuestions,
  getAttemptQuestionIds,
};
