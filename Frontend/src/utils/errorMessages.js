export function translateApiError(err, t) {
  if (!err) return '';
  const code = err.code;
  const details = err.details || {};

  if (code) {
    const key = `errors.${code}`;
    const translated = t(key, {
      defaultValue: '__MISSING__',
      questions: details.questions ?? 0,
      questionGroups: details.questionGroups ?? 0,
      exams: details.exams ?? 0,
      users: details.users ?? 0,
      activeQuestions: details.activeQuestions ?? 0,
      remainingDays: details.remainingDays ?? 0,
      available: details.available ?? 0,
      required: details.required ?? 0,
      perCandidate: details.perCandidate ?? details.questionsPerCandidate ?? 0,
      questionsPerCandidate: details.questionsPerCandidate ?? 0,
      expectedCandidates: details.expectedCandidates ?? 0,
    });
    if (translated && translated !== '__MISSING__') {
      return translated;
    }
  }

  return err.message || t('errors.GENERIC');
}
