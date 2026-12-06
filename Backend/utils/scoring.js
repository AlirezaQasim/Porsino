/**
 * Official Konkoor Arshad exam scoring & analytical breakdown utility.
 * Supports negative marking (default 3 wrong = 1 correct penalty),
 * weighted subjects, topic mastery strengths/weaknesses, and manual short-answer scores.
 */

function round2(num) {
  return Math.round((Number(num) + Number.EPSILON) * 100) / 100;
}

function calculatePercentage({ correct, wrong, earnedFraction = null, total, negativeRatio = 3 }) {
  if (!total || total <= 0) return 0;
  const effectiveCorrect = earnedFraction !== null ? earnedFraction : correct;
  if (!negativeRatio || negativeRatio <= 0) {
    return round2((effectiveCorrect / total) * 100);
  }
  const adjustedPoints = effectiveCorrect * negativeRatio - wrong;
  return round2((adjustedPoints / (total * negativeRatio)) * 100);
}

function evaluateAttempt({ examQuestions, answersByQuestionId, negativeRatio = 3 }) {
  let correctCount = 0;
  let wrongCount = 0;
  let blankCount = 0;
  let totalPointsEarned = 0;
  let totalWeight = 0;
  let pendingManualCount = 0;

  const subjectMap = new Map();
  const topicMap = new Map();
  const answerUpdates = [];

  for (const eq of examQuestions) {
    const q = eq.question;
    const weight = Number(eq.weight || 1);
    const ans = answersByQuestionId.get(q.id);
    const subj = q.subject;
    const subjectCoeff = Number(subj?.coefficient || 1);

    if (!subjectMap.has(q.subjectId)) {
      subjectMap.set(q.subjectId, {
        subjectId: q.subjectId,
        nameFa: subj?.nameFa || '',
        nameEn: subj?.nameEn || '',
        coefficient: subjectCoeff,
        total: 0,
        correct: 0,
        wrong: 0,
        blank: 0,
        earnedFraction: 0,
      });
    }
    const subjBucket = subjectMap.get(q.subjectId);
    subjBucket.total += 1;

    let topicBucket = null;
    if (q.topicId && q.topic) {
      if (!topicMap.has(q.topicId)) {
        topicMap.set(q.topicId, {
          topicId: q.topicId,
          subjectId: q.subjectId,
          nameFa: q.topic.nameFa,
          nameEn: q.topic.nameEn,
          total: 0,
          correct: 0,
          wrong: 0,
          blank: 0,
          earnedFraction: 0,
        });
      }
      topicBucket = topicMap.get(q.topicId);
      topicBucket.total += 1;
    }

    if (q.type === 'MCQ') {
      const selected = ans?.selectedOption ? String(ans.selectedOption).toUpperCase() : null;
      const expected = q.correctOption ? String(q.correctOption).toUpperCase() : null;

      if (!selected) {
        blankCount += 1;
        subjBucket.blank += 1;
        if (topicBucket) topicBucket.blank += 1;
        if (ans) {
          answerUpdates.push({ id: ans.id, isCorrect: null });
        }
      } else if (selected === expected) {
        correctCount += 1;
        totalPointsEarned += weight;
        subjBucket.correct += 1;
        subjBucket.earnedFraction += 1;
        if (topicBucket) {
          topicBucket.correct += 1;
          topicBucket.earnedFraction += 1;
        }
        if (ans) {
          answerUpdates.push({ id: ans.id, isCorrect: true });
        }
      } else {
        wrongCount += 1;
        if (negativeRatio > 0) {
          totalPointsEarned -= weight / negativeRatio;
        }
        subjBucket.wrong += 1;
        if (topicBucket) topicBucket.wrong += 1;
        if (ans) {
          answerUpdates.push({ id: ans.id, isCorrect: false });
        }
      }
    } else {
      const hasText = Boolean(ans?.textAnswer && String(ans.textAnswer).trim().length > 0);
      if (!hasText) {
        blankCount += 1;
        subjBucket.blank += 1;
        if (topicBucket) topicBucket.blank += 1;
      } else if (ans.manualScore === null || ans.manualScore === undefined) {
        pendingManualCount += 1;
      } else {
        const fraction = Math.max(0, Math.min(1, Number(ans.manualScore)));
        totalPointsEarned += fraction * weight;
        subjBucket.earnedFraction += fraction;
        if (topicBucket) topicBucket.earnedFraction += fraction;
        if (fraction >= 0.6) {
          correctCount += 1;
          subjBucket.correct += 1;
          if (topicBucket) topicBucket.correct += 1;
        } else {
          wrongCount += 1;
          subjBucket.wrong += 1;
          if (topicBucket) topicBucket.wrong += 1;
        }
      }
    }

    totalWeight += weight;
  }

  const totalQuestions = examQuestions.length;
  const rawPercentage = totalQuestions > 0 ? round2((correctCount / totalQuestions) * 100) : 0;

  let weightedSum = 0;
  let coeffSum = 0;

  const bySubject = Array.from(subjectMap.values()).map((s) => {
    const rawPct = s.total > 0 ? round2((s.correct / s.total) * 100) : 0;
    const negPct = calculatePercentage({
      correct: s.correct,
      wrong: s.wrong,
      earnedFraction: s.earnedFraction,
      total: s.total,
      negativeRatio,
    });
    weightedSum += negPct * s.coefficient;
    coeffSum += s.coefficient;
    return {
      ...s,
      rawPercentage: rawPct,
      negativePercentage: negPct,
    };
  });

  const negativePercentage =
    coeffSum > 0
      ? round2(weightedSum / coeffSum)
      : totalWeight > 0
        ? round2((totalPointsEarned / totalWeight) * 100)
        : 0;

  const byTopic = Array.from(topicMap.values()).map((t) => ({
    ...t,
    percentage: calculatePercentage({
      correct: t.correct,
      wrong: t.wrong,
      earnedFraction: t.earnedFraction,
      total: t.total,
      negativeRatio,
    }),
  }));

  const strengths = byTopic.filter((t) => t.percentage >= 60).sort((a, b) => b.percentage - a.percentage);
  const weaknesses = byTopic.filter((t) => t.percentage < 40).sort((a, b) => a.percentage - b.percentage);

  return {
    totalQuestions,
    correctCount,
    wrongCount,
    blankCount,
    pendingManualCount,
    rawPercentage,
    negativePercentage,
    bySubject,
    byTopic,
    strengths,
    weaknesses,
    answerUpdates,
  };
}

module.exports = {
  round2,
  calculatePercentage,
  evaluateAttempt,
};
