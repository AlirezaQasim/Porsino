import React, { useCallback, useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Archive, FileSpreadsheet, Plus, Sparkles } from 'lucide-react';
import AppShell from '../../components/layout/AppShell';
import { useAuth } from '../../context/AuthContext';
import { useTheme } from '../../context/themecontext';
import { apiRequest } from '../../services/api';

export default function QuestionBankPage() {
  const { t } = useTranslation();
  const { hasPermission } = useAuth();
  const { isRtl } = useTheme();

  const [fields, setFields] = useState([]);
  const [questions, setQuestions] = useState([]);
  const [selectedIds, setSelectedIds] = useState([]);
  const [filterField, setFilterField] = useState('');
  const [search, setSearch] = useState('');
  const [showAdd, setShowAdd] = useState(false);
  const [showImport, setShowImport] = useState(false);
  const [showExamModal, setShowExamModal] = useState(false);

  const [form, setForm] = useState({
    fieldId: '',
    subjectId: '',
    type: 'MCQ',
    textFa: '',
    optionA: '',
    optionB: '',
    optionC: '',
    optionD: '',
    correctOption: 'A',
    explanationFa: '',
    difficulty: 'MEDIUM',
    year: 1403,
    sourceRef: '',
  });
  const [importText, setImportText] = useState('');
  const [examForm, setExamForm] = useState({
    titleFa: '',
    titleEn: '',
    durationMinutes: 45,
    negativeRatio: 3,
  });

  const [statusMsg, setStatusMsg] = useState('');
  const [error, setError] = useState('');

  const loadQuestions = useCallback(() => {
    const params = new URLSearchParams();
    if (filterField) params.set('fieldId', filterField);
    if (search.trim()) params.set('search', search.trim());
    apiRequest(`/api/questions?${params.toString()}`)
      .then((res) => setQuestions(res.items || []))
      .catch((err) => setError(err.message));
  }, [filterField, search]);

  useEffect(() => {
    apiRequest('/api/exams/taxonomy')
      .then((res) => {
        const list = res.fields || [];
        setFields(list);
        if (list[0]) {
          setForm((prev) => ({
            ...prev,
            fieldId: list[0].id,
            subjectId: list[0].subjects[0]?.id || '',
          }));
        }
      })
      .catch(() => {});
  }, []);

  useEffect(() => {
    loadQuestions();
  }, [loadQuestions]);

  const activeFieldObj = fields.find((f) => f.id === Number(form.fieldId)) || fields[0];

  const handleCreateQuestion = async (e) => {
    e.preventDefault();
    setError('');
    setStatusMsg('');
    try {
      await apiRequest('/api/questions', {
        method: 'POST',
        body: {
          ...form,
          fieldId: Number(form.fieldId),
          subjectId: Number(form.subjectId),
          year: Number(form.year),
        },
      });
      setShowAdd(false);
      setStatusMsg('✓ ' + t('save'));
      loadQuestions();
    } catch (err) {
      setError(err.message);
    }
  };

  const handleBulkImport = async (e) => {
    e.preventDefault();
    setError('');
    setStatusMsg('');
    try {
      const trimmed = importText.trim();
      const body = trimmed.startsWith('[')
        ? { questions: JSON.parse(trimmed) }
        : {
            csvText: trimmed,
            defaultFieldId: Number(form.fieldId) || undefined,
            defaultSubjectId: Number(form.subjectId) || undefined,
          };
      const res = await apiRequest('/api/questions/bulk-import', { method: 'POST', body });
      setShowImport(false);
      setImportText('');
      setStatusMsg(`✓ ${res.importedCount}`);
      loadQuestions();
    } catch (err) {
      setError(err.message);
    }
  };

  const handleArchive = async (id) => {
    try {
      await apiRequest(`/api/questions/${id}`, { method: 'DELETE' });
      loadQuestions();
    } catch (err) {
      setError(err.message);
    }
  };

  const handleCreateOfficialExam = async (e) => {
    e.preventDefault();
    setError('');
    setStatusMsg('');
    try {
      const fieldId = Number(filterField || form.fieldId || fields[0]?.id);
      await apiRequest('/api/exams/official', {
        method: 'POST',
        body: {
          ...examForm,
          fieldId,
          durationMinutes: Number(examForm.durationMinutes),
          negativeRatio: Number(examForm.negativeRatio),
          questionIds: selectedIds,
          isPublished: true,
        },
      });
      setShowExamModal(false);
      setSelectedIds([]);
      setStatusMsg('✓ ' + t('exam.official_tab'));
    } catch (err) {
      setError(err.message);
    }
  };

  return (
    <AppShell title={t('questions.title')}>
      <div className="glass-panel p-4 flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2">
          <select
            className="glass-input !w-auto"
            value={filterField}
            onChange={(e) => setFilterField(e.target.value)}
          >
            <option value="">{t('exam.select_field')}</option>
            {fields.map((f) => (
              <option key={f.id} value={f.id}>
                {isRtl ? f.nameFa : f.nameEn}
              </option>
            ))}
          </select>
          <input
            type="text"
            className="glass-input !w-48 sm:!w-64"
            placeholder={t('search')}
            value={search}
            onChange={(e) => setSearch(e.target.value)}
          />
        </div>

        <div className="flex flex-wrap gap-2">
          {hasPermission('questions.create') && (
            <button type="button" onClick={() => setShowAdd((s) => !s)} className="glass-button primary !py-2">
              <Plus className="w-4 h-4" />
              <span>{t('questions.add_question')}</span>
            </button>
          )}
          {hasPermission('questions.import') && (
            <button type="button" onClick={() => setShowImport((s) => !s)} className="glass-button !py-2">
              <FileSpreadsheet className="w-4 h-4" />
              <span>{t('questions.bulk_import')}</span>
            </button>
          )}
          {hasPermission('exams.create') && selectedIds.length > 0 && (
            <button type="button" onClick={() => setShowExamModal((s) => !s)} className="glass-button primary !py-2">
              <Sparkles className="w-4 h-4" />
              <span>
                {t('questions.create_exam')} ({selectedIds.length})
              </span>
            </button>
          )}
        </div>
      </div>

      {error && (
        <div className="p-3 rounded-xl bg-red-500/15 border border-red-500/30 text-red-500 text-sm">{error}</div>
      )}
      {statusMsg && (
        <div className="p-3 rounded-xl bg-emerald-500/15 border border-emerald-500/30 text-emerald-500 text-sm">
          {statusMsg}
        </div>
      )}

      {showAdd && (
        <form onSubmit={handleCreateQuestion} className="glass-panel-elevated p-5 space-y-4">
          <h3 className="font-bold">{t('questions.add_question')}</h3>
          <div className="grid sm:grid-cols-4 gap-3">
            <select
              className="glass-input"
              value={form.fieldId}
              onChange={(e) => {
                const next = fields.find((f) => f.id === Number(e.target.value));
                setForm({ ...form, fieldId: e.target.value, subjectId: next?.subjects[0]?.id || '' });
              }}
            >
              {fields.map((f) => (
                <option key={f.id} value={f.id}>
                  {isRtl ? f.nameFa : f.nameEn}
                </option>
              ))}
            </select>

            <select
              className="glass-input"
              value={form.subjectId}
              onChange={(e) => setForm({ ...form, subjectId: e.target.value })}
            >
              {activeFieldObj?.subjects?.map((s) => (
                <option key={s.id} value={s.id}>
                  {isRtl ? s.nameFa : s.nameEn}
                </option>
              ))}
            </select>

            <select
              className="glass-input"
              value={form.difficulty}
              onChange={(e) => setForm({ ...form, difficulty: e.target.value })}
            >
              <option value="EASY">{t('exam.EASY')}</option>
              <option value="MEDIUM">{t('exam.MEDIUM')}</option>
              <option value="HARD">{t('exam.HARD')}</option>
            </select>

            <input
              type="number"
              className="glass-input"
              placeholder={t('questions.year')}
              value={form.year}
              onChange={(e) => setForm({ ...form, year: e.target.value })}
            />
          </div>

          <textarea
            rows={3}
            className="glass-input"
            placeholder="صورت سوال..."
            value={form.textFa}
            onChange={(e) => setForm({ ...form, textFa: e.target.value })}
            required
          />

          <div className="grid sm:grid-cols-2 gap-3">
            <input className="glass-input" placeholder="Option A / گزینه الف" value={form.optionA} onChange={(e) => setForm({ ...form, optionA: e.target.value })} required />
            <input className="glass-input" placeholder="Option B / گزینه ب" value={form.optionB} onChange={(e) => setForm({ ...form, optionB: e.target.value })} required />
            <input className="glass-input" placeholder="Option C / گزینه ج" value={form.optionC} onChange={(e) => setForm({ ...form, optionC: e.target.value })} required />
            <input className="glass-input" placeholder="Option D / گزینه د" value={form.optionD} onChange={(e) => setForm({ ...form, optionD: e.target.value })} required />
          </div>

          <div className="grid sm:grid-cols-3 gap-3">
            <select
              className="glass-input"
              value={form.correctOption}
              onChange={(e) => setForm({ ...form, correctOption: e.target.value })}
            >
              <option value="A">Key: A</option>
              <option value="B">Key: B</option>
              <option value="C">Key: C</option>
              <option value="D">Key: D</option>
            </select>
            <input
              className="glass-input sm:col-span-2"
              placeholder={t('questions.source')}
              value={form.sourceRef}
              onChange={(e) => setForm({ ...form, sourceRef: e.target.value })}
            />
          </div>

          <textarea
            rows={2}
            className="glass-input"
            placeholder={t('report.explanation')}
            value={form.explanationFa}
            onChange={(e) => setForm({ ...form, explanationFa: e.target.value })}
            required
          />

          <div className="flex gap-2">
            <button type="submit" className="glass-button primary">
              {t('save')}
            </button>
            <button type="button" onClick={() => setShowAdd(false)} className="glass-button">
              {t('cancel')}
            </button>
          </div>
        </form>
      )}

      {showImport && (
        <form onSubmit={handleBulkImport} className="glass-panel-elevated p-5 space-y-3">
          <h3 className="font-bold">{t('questions.bulk_import')}</h3>
          <p className="text-xs text-[var(--text-muted)]" dir="ltr">
            JSON array OR CSV header: textFa,optionA,optionB,optionC,optionD,correctOption,explanationFa,year
          </p>
          <textarea
            rows={5}
            dir="ltr"
            className="glass-input font-mono text-xs"
            value={importText}
            onChange={(e) => setImportText(e.target.value)}
            required
          />
          <div className="flex gap-2">
            <button type="submit" className="glass-button primary">
              {t('save')}
            </button>
            <button type="button" onClick={() => setShowImport(false)} className="glass-button">
              {t('cancel')}
            </button>
          </div>
        </form>
      )}

      {showExamModal && (
        <form onSubmit={handleCreateOfficialExam} className="glass-panel-elevated p-5 space-y-3">
          <h3 className="font-bold">{t('questions.create_exam')}</h3>
          <div className="grid sm:grid-cols-2 gap-3">
            <input
              className="glass-input"
              placeholder="عنوان فارسی آزمون جامع"
              value={examForm.titleFa}
              onChange={(e) => setExamForm({ ...examForm, titleFa: e.target.value })}
              required
            />
            <input
              className="glass-input"
              dir="ltr"
              placeholder="English Exam Title"
              value={examForm.titleEn}
              onChange={(e) => setExamForm({ ...examForm, titleEn: e.target.value })}
              required
            />
            <input
              type="number"
              className="glass-input"
              value={examForm.durationMinutes}
              onChange={(e) => setExamForm({ ...examForm, durationMinutes: e.target.value })}
            />
            <select
              className="glass-input"
              value={examForm.negativeRatio}
              onChange={(e) => setExamForm({ ...examForm, negativeRatio: e.target.value })}
            >
              <option value={3}>{t('exam.ratio_3')}</option>
              <option value={0}>{t('exam.ratio_0')}</option>
            </select>
          </div>
          <div className="flex gap-2">
            <button type="submit" className="glass-button primary">
              {t('create')}
            </button>
            <button type="button" onClick={() => setShowExamModal(false)} className="glass-button">
              {t('cancel')}
            </button>
          </div>
        </form>
      )}

      <div className="glass-panel p-4 space-y-3">
        {questions.length === 0 ? (
          <div className="text-sm text-[var(--text-muted)]">{t('no_data')}</div>
        ) : (
          questions.map((q) => {
            const checked = selectedIds.includes(q.id);
            return (
              <div key={q.id} className="glass-card-subtle p-4 flex flex-col sm:flex-row sm:items-start justify-between gap-3">
                <div className="flex items-start gap-3">
                  <input
                    type="checkbox"
                    checked={checked}
                    onChange={() =>
                      setSelectedIds((prev) =>
                        prev.includes(q.id) ? prev.filter((x) => x !== q.id) : [...prev, q.id],
                      )
                    }
                    className="mt-1 accent-[var(--primary)]"
                  />
                  <div className="space-y-1">
                    <div className="flex flex-wrap gap-2 text-xs">
                      <span className="glass-badge">#{q.id}</span>
                      <span className="glass-badge">{isRtl ? q.subject?.nameFa : q.subject?.nameEn}</span>
                      <span className="text-[var(--text-muted)]">
                        {t(`exam.${q.difficulty}`)} • {q.year} • {q.type} • {q.status}
                      </span>
                    </div>
                    <p className="text-sm font-medium whitespace-pre-line">{isRtl ? q.textFa : q.textEn || q.textFa}</p>
                    {q.correctOption && (
                      <div className="text-xs text-emerald-500">
                        {t('report.correct_answer')}: {q.correctOption}
                      </div>
                    )}
                  </div>
                </div>

                {hasPermission('questions.delete') && q.status !== 'ARCHIVED' && (
                  <button
                    type="button"
                    onClick={() => handleArchive(q.id)}
                    className="glass-button !py-1.5 !px-2.5 text-xs text-red-500 shrink-0"
                  >
                    <Archive className="w-3.5 h-3.5" />
                    <span>{t('delete')}</span>
                  </button>
                )}
              </div>
            );
          })
        )}
      </div>
    </AppShell>
  );
}
