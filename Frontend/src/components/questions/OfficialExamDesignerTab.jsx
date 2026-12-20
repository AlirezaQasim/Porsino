import React, { useCallback, useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import {
  AlertTriangle,
  CalendarClock,
  CheckCircle2,
  Clock,
  EyeOff,
  Pencil,
  Plus,
  ShieldCheck,
  Shuffle,
  Sparkles,
  Users,
} from 'lucide-react';
import { useTheme } from '../../context/themecontext';
import { apiRequest } from '../../services/api';
import { translateApiError } from '../../utils/errorMessages';
import { formatFieldLabel } from '../../pages/Questions/questionUtils';

function toLocalInputValue(iso) {
  if (!iso) return '';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '';
  const pad = (n) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

function toIsoOrNull(localVal) {
  if (!localVal) return null;
  const d = new Date(localVal);
  return Number.isNaN(d.getTime()) ? null : d.toISOString();
}

function createInitialForm(defaultFieldId = '') {
  return {
    titleFa: '',
    titleEn: '',
    descriptionFa: '',
    descriptionEn: '',
    fieldId: defaultFieldId ? String(defaultFieldId) : '',
    questionGroupId: '',
    makeupGroupId: '',
    assemblyMode: 'DYNAMIC_POOL',
    expectedCandidates: 10,
    mcqCount: 5,
    shortAnswerCount: 0,
    minutesPerMcq: 1.5,
    minutesPerShortAnswer: 5,
    durationMinutes: 8,
    durationTouched: false,
    negativeRatio: 3,
    maxAttempts: 1,
    shuffleQuestions: true,
    shuffleOptions: true,
    showAnswersAfterClose: true,
    preRegistrationOpen: true,
    examDateLabelFa: '',
    examDateLabelEn: '',
    opensAt: '',
    closesAt: '',
    resultsReleaseAt: '',
  };
}

export default function OfficialExamDesignerTab({ fields, groups, defaultFieldId = '' }) {
  const { t } = useTranslation();
  const { isRtl } = useTheme();

  const [exams, setExams] = useState([]);
  const [editingId, setEditingId] = useState(null);
  const [form, setForm] = useState(() => createInitialForm(defaultFieldId));
  const [poolStats, setPoolStats] = useState({ totalPublished: 0, mcqCount: 0, shortAnswerCount: 0, makeupPool: null });
  const [loadingExams, setLoadingExams] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');

  useEffect(() => {
    if (!form.fieldId && defaultFieldId) {
      setForm((prev) => ({ ...prev, fieldId: String(defaultFieldId) }));
    }
  }, [defaultFieldId, form.fieldId]);

  const loadExams = useCallback(() => {
    setLoadingExams(true);
    apiRequest('/api/exams/official')
      .then((res) => setExams(res.exams || []))
      .catch(() => setExams([]))
      .finally(() => setLoadingExams(false));
  }, []);

  useEffect(() => {
    loadExams();
  }, [loadExams]);

  useEffect(() => {
    if (!form.fieldId) return;
    const qs = new URLSearchParams({ fieldId: String(form.fieldId) });
    if (form.questionGroupId) qs.set('groupId', String(form.questionGroupId));
    if (form.makeupGroupId) qs.set('makeupGroupId', String(form.makeupGroupId));
    apiRequest(`/api/exams/pool-stats?${qs.toString()}`)
      .then((res) =>
        setPoolStats({
          totalPublished: res.totalPublished || 0,
          mcqCount: res.mcqCount || 0,
          shortAnswerCount: res.shortAnswerCount || 0,
          makeupPool: res.makeupPool || null,
        }),
      )
      .catch(() => setPoolStats({ totalPublished: 0, mcqCount: 0, shortAnswerCount: 0, makeupPool: null }));
  }, [form.fieldId, form.questionGroupId, form.makeupGroupId]);

  const mcqPerExam = Math.max(0, Number(form.mcqCount) || 0);
  const shortPerExam = Math.max(0, Number(form.shortAnswerCount) || 0);
  const perCandidate = Math.max(1, mcqPerExam + shortPerExam);
  const expectedCandidates = Math.max(1, Number(form.expectedCandidates) || 1);
  const requiredPool = perCandidate * expectedCandidates;
  const requiredMcqPool = mcqPerExam * expectedCandidates;
  const requiredShortPool = shortPerExam * expectedCandidates;
  const poolPct = Math.min(100, Math.round((poolStats.totalPublished / Math.max(1, requiredPool)) * 100));
  const totalReady = poolStats.totalPublished >= requiredPool;
  const mcqReady = mcqPerExam === 0 || poolStats.mcqCount >= requiredMcqPool;
  const shortReady = shortPerExam === 0 || poolStats.shortAnswerCount >= requiredShortPool;
  const canPublish = totalReady && mcqReady && shortReady;

  const recommendedDuration = Math.max(
    1,
    Math.ceil(
      mcqPerExam * Math.max(0.1, Number(form.minutesPerMcq) || 1.5) +
        shortPerExam * Math.max(0.1, Number(form.minutesPerShortAnswer) || 5),
    ),
  );

  // Auto-sync duration when question counts or weights change unless manually overridden
  useEffect(() => {
    if (!form.durationTouched) {
      setForm((prev) => ({ ...prev, durationMinutes: recommendedDuration }));
    }
  }, [recommendedDuration, form.durationTouched]);

  const fieldGroups = groups.filter((g) => String(g.fieldId) === String(form.fieldId));

  const handleEditExam = (exam) => {
    setError('');
    setNotice('');
    setEditingId(exam.id);
    const exMcq = exam.mcqCount ?? exam.questionsPerCandidate ?? exam.questionCount ?? 5;
    const exShort = exam.shortAnswerCount ?? 0;
    setForm({
      titleFa: exam.titleFa || '',
      titleEn: exam.titleEn || '',
      descriptionFa: exam.descriptionFa || '',
      descriptionEn: exam.descriptionEn || '',
      fieldId: String(exam.field?.id || defaultFieldId || ''),
      questionGroupId: exam.questionGroup?.id ? String(exam.questionGroup.id) : '',
      makeupGroupId: exam.makeupGroupId ? String(exam.makeupGroupId) : '',
      assemblyMode: exam.assemblyMode || 'DYNAMIC_POOL',
      expectedCandidates: exam.expectedCandidates || 10,
      mcqCount: exMcq,
      shortAnswerCount: exShort,
      minutesPerMcq: exam.minutesPerMcq ?? 1.5,
      minutesPerShortAnswer: exam.minutesPerShortAnswer ?? 5,
      durationMinutes: exam.durationMinutes || recommendedDuration,
      durationTouched: true,
      negativeRatio: exam.negativeRatio ?? 3,
      maxAttempts: exam.maxAttempts || 1,
      shuffleQuestions: exam.shuffleQuestions !== false,
      shuffleOptions: exam.shuffleOptions !== false,
      showAnswersAfterClose: exam.showAnswersAfterClose !== false,
      preRegistrationOpen: Boolean(exam.preRegistrationOpen),
      examDateLabelFa: exam.examDateLabelFa || '',
      examDateLabelEn: exam.examDateLabelEn || '',
      opensAt: toLocalInputValue(exam.opensAt),
      closesAt: toLocalInputValue(exam.closesAt),
      resultsReleaseAt: toLocalInputValue(exam.resultsReleaseAt),
    });
  };

  const resetForm = () => {
    setEditingId(null);
    setForm(createInitialForm(defaultFieldId || fields[0]?.id || ''));
    setError('');
  };

  const handleSubmit = async (publishNow) => {
    setError('');
    setNotice('');
    if (!form.fieldId || form.titleFa.trim().length < 3 || form.titleEn.trim().length < 3) {
      setError(t('official_designer.fill_required'));
      return;
    }
    if (mcqPerExam + shortPerExam < 1) {
      setError(t('official_designer.min_one_question'));
      return;
    }

    setBusy(true);
    try {
      const payload = {
        titleFa: form.titleFa.trim(),
        titleEn: form.titleEn.trim(),
        descriptionFa: form.descriptionFa.trim() || null,
        descriptionEn: form.descriptionEn.trim() || null,
        fieldId: Number(form.fieldId),
        questionGroupId: form.questionGroupId ? Number(form.questionGroupId) : null,
        makeupGroupId: form.makeupGroupId ? Number(form.makeupGroupId) : null,
        assemblyMode: form.assemblyMode,
        questionsPerCandidate: perCandidate,
        expectedCandidates,
        mcqCount: mcqPerExam,
        shortAnswerCount: shortPerExam,
        minutesPerMcq: Number(form.minutesPerMcq) || 1.5,
        minutesPerShortAnswer: Number(form.minutesPerShortAnswer) || 5,
        durationMinutes: Math.max(1, Number(form.durationMinutes) || recommendedDuration),
        negativeRatio: Number(form.negativeRatio),
        maxAttempts: Math.max(1, Number(form.maxAttempts) || 1),
        shuffleQuestions: Boolean(form.shuffleQuestions),
        shuffleOptions: Boolean(form.shuffleOptions),
        showAnswersAfterClose: Boolean(form.showAnswersAfterClose),
        preRegistrationOpen: Boolean(form.preRegistrationOpen),
        examDateLabelFa: form.examDateLabelFa.trim() || null,
        examDateLabelEn: form.examDateLabelEn.trim() || null,
        opensAt: toIsoOrNull(form.opensAt),
        closesAt: toIsoOrNull(form.closesAt),
        resultsReleaseAt: toIsoOrNull(form.resultsReleaseAt),
        isPublished: publishNow,
      };

      if (editingId) {
        await apiRequest(`/api/exams/official/${editingId}`, { method: 'PATCH', body: payload });
        setNotice(`✓ ${t('official_designer.updated_ok')}`);
      } else {
        await apiRequest('/api/exams/official', { method: 'POST', body: payload });
        setNotice(`✓ ${t(publishNow ? 'official_designer.published_ok' : 'official_designer.draft_ok')}`);
      }
      resetForm();
      loadExams();
    } catch (err) {
      setError(translateApiError(err, t));
    } finally {
      setBusy(false);
    }
  };

  const handleTogglePublish = async (exam) => {
    setError('');
    setNotice('');
    try {
      await apiRequest(`/api/exams/official/${exam.id}/publish`, {
        method: 'PATCH',
        body: { isPublished: !exam.isPublished },
      });
      loadExams();
    } catch (err) {
      setError(translateApiError(err, t));
    }
  };

  return (
    <div className="space-y-5">
      {/* Rule Explanation Banner */}
      <div className="glass-panel p-4 border border-[var(--primary)]/35 bg-[var(--primary-soft)] flex items-start gap-3">
        <ShieldCheck className="w-5 h-5 text-[var(--primary)] shrink-0 mt-0.5" />
        <div className="space-y-1 text-xs sm:text-sm">
          <div className="font-bold">{t('official_designer.rule_title')}</div>
          <p className="text-[var(--text-muted)] leading-relaxed">{t('official_designer.rule_desc')}</p>
        </div>
      </div>

      {error && (
        <div dir="auto" className="p-3 rounded-xl bg-red-500/15 border border-red-500/30 text-red-500 text-sm">
          {error}
        </div>
      )}
      {notice && (
        <div className="p-3 rounded-xl bg-emerald-500/15 border border-emerald-500/30 text-emerald-500 text-sm">
          {notice}
        </div>
      )}

      {/* Designer Form */}
      <div className="glass-panel-elevated p-5 sm:p-6 space-y-5">
        <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-[var(--glass-border-strong)]">
          <h2 className="font-bold text-base flex items-center gap-2">
            {editingId ? (
              <>
                <Pencil className="w-4 h-4 text-amber-400" />
                <span>{t('official_designer.edit_title', { id: editingId })}</span>
              </>
            ) : (
              <>
                <Plus className="w-4 h-4 text-[var(--primary)]" />
                <span>{t('official_designer.create_title')}</span>
              </>
            )}
          </h2>
          {editingId && (
            <button type="button" onClick={resetForm} className="glass-button !py-1.5 text-xs">
              {t('cancel')}
            </button>
          )}
        </div>

        <div className="grid md:grid-cols-2 gap-3.5">
          <div className="space-y-1">
            <label className="text-xs text-[var(--text-muted)]">{t('official_designer.title_fa')}</label>
            <input
              className="glass-input"
              value={form.titleFa}
              onChange={(e) => setForm({ ...form, titleFa: e.target.value })}
              placeholder={t('official_designer.title_fa_ph')}
            />
          </div>
          <div className="space-y-1">
            <label className="text-xs text-[var(--text-muted)]">{t('official_designer.title_en')}</label>
            <input
              dir="ltr"
              className="glass-input"
              value={form.titleEn}
              onChange={(e) => setForm({ ...form, titleEn: e.target.value })}
              placeholder="e.g. M.Sc. 1405 Simultaneous Official Exam"
            />
          </div>
          <textarea
            rows={2}
            className="glass-input"
            placeholder={t('official_designer.desc_fa_ph')}
            value={form.descriptionFa}
            onChange={(e) => setForm({ ...form, descriptionFa: e.target.value })}
          />
          <textarea
            rows={2}
            dir="ltr"
            className="glass-input"
            placeholder="English description (optional)"
            value={form.descriptionEn}
            onChange={(e) => setForm({ ...form, descriptionEn: e.target.value })}
          />
        </div>

        {/* Field & Pools */}
        <div className="grid sm:grid-cols-2 lg:grid-cols-4 gap-3">
          <div className="space-y-1">
            <label className="text-xs text-[var(--text-muted)]">{t('exam.select_field')}</label>
            <select
              className="glass-input"
              value={form.fieldId}
              onChange={(e) =>
                setForm({ ...form, fieldId: e.target.value, questionGroupId: '', makeupGroupId: '' })
              }
            >
              {fields.map((f) => (
                <option key={f.id} value={f.id}>
                  {formatFieldLabel(f, isRtl)}
                </option>
              ))}
            </select>
          </div>
          <div className="space-y-1">
            <label className="text-xs text-[var(--text-muted)]">{t('official_designer.primary_pool')}</label>
            <select
              className="glass-input"
              value={form.questionGroupId}
              onChange={(e) => setForm({ ...form, questionGroupId: e.target.value })}
            >
              <option value="">{t('official_designer.whole_field_pool')}</option>
              {fieldGroups.map((g) => (
                <option key={g.id} value={g.id}>
                  {isRtl ? g.titleFa : g.titleEn} ({g._count?.questions || 0})
                </option>
              ))}
            </select>
          </div>
          <div className="space-y-1">
            <label className="text-xs text-[var(--text-muted)]">{t('official_designer.makeup_pool')}</label>
            <select
              className="glass-input"
              value={form.makeupGroupId}
              onChange={(e) => setForm({ ...form, makeupGroupId: e.target.value })}
            >
              <option value="">{t('official_designer.makeup_pool_auto')}</option>
              {fieldGroups.map((g) => (
                <option key={g.id} value={g.id}>
                  {isRtl ? g.titleFa : g.titleEn} ({g._count?.questions || 0})
                </option>
              ))}
            </select>
          </div>
          <div className="space-y-1">
            <label className="text-xs text-[var(--text-muted)]">{t('official_designer.assembly_mode')}</label>
            <select
              className="glass-input"
              value={form.assemblyMode}
              onChange={(e) => setForm({ ...form, assemblyMode: e.target.value })}
            >
              <option value="DYNAMIC_POOL">{t('official_designer.mode_dynamic')}</option>
              <option value="FIXED">{t('official_designer.mode_fixed')}</option>
            </select>
          </div>
        </div>

        {/* Pool Capacity Rule Box */}
        <div className="glass-card-subtle p-4 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="font-bold text-sm flex items-center gap-2">
              <Users className="w-4 h-4 text-[var(--primary)]" />
              <span>{t('official_designer.pool_capacity_title')}</span>
            </div>
            <span
              className={`glass-badge text-xs ${
                canPublish ? '!bg-emerald-500/15 !text-emerald-400' : '!bg-amber-500/15 !text-amber-400'
              }`}
            >
              {canPublish ? (
                <CheckCircle2 className="w-3.5 h-3.5" />
              ) : (
                <AlertTriangle className="w-3.5 h-3.5" />
              )}
              <span>
                {poolStats.totalPublished} / {requiredPool}
              </span>
            </span>
          </div>

          <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
            <div className="space-y-1">
              <label className="text-xs text-[var(--text-muted)]">{t('official_designer.expected_candidates')}</label>
              <input
                type="number"
                min={1}
                max={500}
                className="glass-input"
                value={form.expectedCandidates}
                onChange={(e) => setForm({ ...form, expectedCandidates: e.target.value })}
              />
            </div>
            <div className="space-y-1">
              <label className="text-xs text-[var(--text-muted)]">{t('official_designer.mcq_per_exam')}</label>
              <input
                type="number"
                min={0}
                max={200}
                className="glass-input"
                value={form.mcqCount}
                onChange={(e) => setForm({ ...form, mcqCount: e.target.value, durationTouched: false })}
              />
            </div>
            <div className="space-y-1">
              <label className="text-xs text-[var(--text-muted)]">{t('official_designer.short_per_exam')}</label>
              <input
                type="number"
                min={0}
                max={100}
                className="glass-input"
                value={form.shortAnswerCount}
                onChange={(e) => setForm({ ...form, shortAnswerCount: e.target.value, durationTouched: false })}
              />
            </div>
            <div className="space-y-1">
              <label className="text-xs text-[var(--text-muted)]">{t('official_designer.required_formula')}</label>
              <div className="glass-input flex items-center justify-center font-extrabold text-[var(--primary)]" dir="ltr">
                {perCandidate} × {expectedCandidates} = {requiredPool}
              </div>
            </div>
          </div>

          {/* Progress Bar */}
          <div className="space-y-1.5">
            <div className="h-2.5 rounded-full bg-slate-500/20 overflow-hidden">
              <div
                className={`h-full transition-all duration-300 ${
                  canPublish ? 'bg-emerald-500' : 'bg-amber-500'
                }`}
                style={{ width: `${poolPct}%` }}
              />
            </div>
            <div className="flex flex-wrap justify-between gap-2 text-[11px] text-[var(--text-muted)]">
              <span className={mcqReady ? 'text-emerald-400' : 'text-amber-400'}>
                MCQ: {poolStats.mcqCount} / {requiredMcqPool}
              </span>
              <span className={shortReady ? 'text-emerald-400' : 'text-amber-400'}>
                {t('questions.type_short')}: {poolStats.shortAnswerCount} / {requiredShortPool}
              </span>
              {!canPublish && (
                <span className="text-amber-400 font-semibold">
                  {t('official_designer.pool_short_warning', {
                    needed: Math.max(0, requiredPool - poolStats.totalPublished),
                  })}
                </span>
              )}
            </div>
          </div>
        </div>

        {/* Dynamic Default Duration Calculator */}
        <div className="glass-card-subtle p-4 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="font-bold text-sm flex items-center gap-2">
              <Clock className="w-4 h-4 text-sky-400" />
              <span>{t('official_designer.duration_title')}</span>
            </div>
            <button
              type="button"
              onClick={() => setForm({ ...form, durationMinutes: recommendedDuration, durationTouched: false })}
              className="glass-button !py-1 !px-2.5 text-xs"
            >
              <Sparkles className="w-3.5 h-3.5 text-sky-400" />
              <span>{t('official_designer.apply_recommended', { min: recommendedDuration })}</span>
            </button>
          </div>
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
            <div className="space-y-1">
              <label className="text-xs text-[var(--text-muted)]">{t('official_designer.min_per_mcq')}</label>
              <input
                type="number"
                step="0.5"
                min="0.25"
                max="30"
                className="glass-input"
                value={form.minutesPerMcq}
                onChange={(e) => setForm({ ...form, minutesPerMcq: e.target.value, durationTouched: false })}
              />
            </div>
            <div className="space-y-1">
              <label className="text-xs text-[var(--text-muted)]">{t('official_designer.min_per_short')}</label>
              <input
                type="number"
                step="0.5"
                min="0.5"
                max="60"
                className="glass-input"
                value={form.minutesPerShortAnswer}
                onChange={(e) =>
                  setForm({ ...form, minutesPerShortAnswer: e.target.value, durationTouched: false })
                }
              />
            </div>
            <div className="space-y-1">
              <label className="text-xs text-[var(--text-muted)]">{t('exam.duration_minutes')}</label>
              <input
                type="number"
                min={1}
                max={480}
                className="glass-input font-bold"
                value={form.durationMinutes}
                onChange={(e) => setForm({ ...form, durationMinutes: e.target.value, durationTouched: true })}
              />
            </div>
            <div className="space-y-1">
              <label className="text-xs text-[var(--text-muted)]">{t('exam.negative_ratio')}</label>
              <select
                className="glass-input"
                value={form.negativeRatio}
                onChange={(e) => setForm({ ...form, negativeRatio: Number(e.target.value) })}
              >
                <option value={3}>{t('exam.ratio_3')}</option>
                <option value={0}>{t('exam.ratio_0')}</option>
              </select>
            </div>
          </div>
        </div>

        {/* Schedule, Deferred Answer Key & Anti-Cheat Controls */}
        <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-3">
          <div className="space-y-1">
            <label className="text-xs text-[var(--text-muted)] flex items-center gap-1">
              <CalendarClock className="w-3.5 h-3.5" />
              <span>{t('official_designer.opens_at')}</span>
            </label>
            <input
              type="datetime-local"
              dir="ltr"
              className="glass-input"
              value={form.opensAt}
              onChange={(e) => setForm({ ...form, opensAt: e.target.value })}
            />
          </div>
          <div className="space-y-1">
            <label className="text-xs text-[var(--text-muted)] flex items-center gap-1">
              <CalendarClock className="w-3.5 h-3.5" />
              <span>{t('official_designer.closes_at')}</span>
            </label>
            <input
              type="datetime-local"
              dir="ltr"
              className="glass-input"
              value={form.closesAt}
              onChange={(e) => setForm({ ...form, closesAt: e.target.value })}
            />
          </div>
          <div className="space-y-1">
            <label className="text-xs text-[var(--text-muted)] flex items-center gap-1">
              <EyeOff className="w-3.5 h-3.5 text-amber-400" />
              <span>{t('official_designer.results_release_at')}</span>
            </label>
            <input
              type="datetime-local"
              dir="ltr"
              className="glass-input"
              value={form.resultsReleaseAt}
              onChange={(e) => setForm({ ...form, resultsReleaseAt: e.target.value })}
            />
          </div>
          <input
            className="glass-input"
            placeholder={t('questions.date_label_fa')}
            value={form.examDateLabelFa}
            onChange={(e) => setForm({ ...form, examDateLabelFa: e.target.value })}
          />
          <input
            dir="ltr"
            className="glass-input"
            placeholder={t('questions.date_label_en')}
            value={form.examDateLabelEn}
            onChange={(e) => setForm({ ...form, examDateLabelEn: e.target.value })}
          />
          <div className="space-y-1">
            <label className="text-xs text-[var(--text-muted)]">{t('official_designer.max_attempts')}</label>
            <input
              type="number"
              min={1}
              max={5}
              className="glass-input"
              value={form.maxAttempts}
              onChange={(e) => setForm({ ...form, maxAttempts: e.target.value })}
            />
          </div>
        </div>

        <div className="flex flex-wrap gap-4 text-xs sm:text-sm">
          <label className="flex items-center gap-2 cursor-pointer">
            <input
              type="checkbox"
              className="accent-[var(--primary)]"
              checked={form.shuffleQuestions}
              onChange={(e) => setForm({ ...form, shuffleQuestions: e.target.checked })}
            />
            <Shuffle className="w-3.5 h-3.5 text-[var(--primary)]" />
            <span>{t('official_designer.shuffle_questions')}</span>
          </label>
          <label className="flex items-center gap-2 cursor-pointer">
            <input
              type="checkbox"
              className="accent-[var(--primary)]"
              checked={form.shuffleOptions}
              onChange={(e) => setForm({ ...form, shuffleOptions: e.target.checked })}
            />
            <span>{t('official_designer.shuffle_options')}</span>
          </label>
          <label className="flex items-center gap-2 cursor-pointer">
            <input
              type="checkbox"
              className="accent-amber-500"
              checked={form.showAnswersAfterClose}
              onChange={(e) => setForm({ ...form, showAnswersAfterClose: e.target.checked })}
            />
            <span>{t('official_designer.defer_key')}</span>
          </label>
          <label className="flex items-center gap-2 cursor-pointer">
            <input
              type="checkbox"
              className="accent-sky-500"
              checked={form.preRegistrationOpen}
              onChange={(e) => setForm({ ...form, preRegistrationOpen: e.target.checked })}
            />
            <span>{t('official_designer.enable_prereg')}</span>
          </label>
        </div>

        <div className="flex flex-wrap items-center justify-end gap-2 pt-2 border-t border-[var(--glass-border-strong)]">
          <button
            type="button"
            disabled={busy}
            onClick={() => handleSubmit(false)}
            className="glass-button"
          >
            <span>{t('official_designer.save_draft')}</span>
          </button>
          <button
            type="button"
            disabled={busy || !canPublish}
            title={!canPublish ? t('official_designer.pool_short_warning', { needed: Math.max(0, requiredPool - poolStats.totalPublished) }) : undefined}
            onClick={() => handleSubmit(true)}
            className="glass-button primary disabled:opacity-50"
          >
            <CheckCircle2 className="w-4 h-4" />
            <span>{t('official_designer.save_publish')}</span>
          </button>
        </div>
      </div>

      {/* Existing Official Exams List */}
      <div className="glass-panel p-5 space-y-3">
        <h3 className="font-bold text-sm sm:text-base">{t('official_designer.existing_exams')}</h3>
        {loadingExams ? (
          <div className="text-sm text-[var(--text-muted)]">{t('loading')}</div>
        ) : exams.length === 0 ? (
          <div className="text-sm text-[var(--text-muted)]">{t('no_data')}</div>
        ) : (
          <div className="space-y-2.5">
            {exams.map((ex) => (
              <div
                key={ex.id}
                className="glass-card-subtle p-4 flex flex-col lg:flex-row lg:items-center justify-between gap-3"
              >
                <div className="space-y-1.5 min-w-0">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className={`glass-badge text-[11px] ${ex.isPublished ? '!bg-emerald-500/15 !text-emerald-400' : '!bg-slate-500/20'}`}>
                      {ex.isPublished ? t('official_designer.status_published') : t('official_designer.status_draft')}
                    </span>
                    <span className="glass-badge text-[11px]">
                      {ex.assemblyMode === 'DYNAMIC_POOL' ? t('official_designer.mode_dynamic_short') : t('official_designer.mode_fixed_short')}
                    </span>
                    <span
                      className={`glass-badge text-[11px] ${
                        ex.poolReady ? '!bg-emerald-500/15 !text-emerald-400' : '!bg-amber-500/15 !text-amber-400'
                      }`}
                    >
                      {ex.availablePoolCount} / {ex.requiredPoolSize} ({ex.questionsPerCandidate}×{ex.expectedCandidates})
                    </span>
                    <span className="text-[11px] text-[var(--text-muted)]">
                      {ex.durationMinutes} {t('exam.minutes')}
                    </span>
                  </div>
                  <div className="font-bold text-sm">{isRtl ? ex.titleFa : ex.titleEn}</div>
                  <div className="text-xs text-[var(--text-muted)] flex flex-wrap gap-3">
                    <span>{isRtl ? ex.field?.nameFa : ex.field?.nameEn}</span>
                    {ex.resultsReleaseAt && (
                      <span className="text-amber-400">
                        {t('official_designer.key_release')}:{' '}
                        {new Date(ex.resultsReleaseAt).toLocaleString(isRtl ? 'fa-IR' : 'en-US')}
                      </span>
                    )}
                  </div>
                </div>
                <div className="flex flex-wrap items-center gap-2 shrink-0">
                  <button type="button" onClick={() => handleEditExam(ex)} className="glass-button !py-1.5 text-xs">
                    <Pencil className="w-3.5 h-3.5" />
                    <span>{t('edit')}</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => handleTogglePublish(ex)}
                    className={`glass-button !py-1.5 text-xs ${ex.isPublished ? '' : 'primary'}`}
                  >
                    {ex.isPublished ? t('official_designer.unpublish') : t('official_designer.publish')}
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
