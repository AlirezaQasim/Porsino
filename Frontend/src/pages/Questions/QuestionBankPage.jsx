import React, { useCallback, useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Archive, Calendar, FileSpreadsheet, FolderPlus, Layers, Plus, Sparkles } from 'lucide-react';
import AppShell from '../../components/layout/AppShell';
import { useAuth } from '../../context/AuthContext';
import { useTheme } from '../../context/themecontext';
import { apiRequest } from '../../services/api';

export default function QuestionBankPage() {
  const { t } = useTranslation();
  const { user, hasPermission } = useAuth();
  const { isRtl } = useTheme();

  const [fields, setFields] = useState([]);
  const [groups, setGroups] = useState([]);
  const [questions, setQuestions] = useState([]);
  const [selectedIds, setSelectedIds] = useState([]);

  const [filterField, setFilterField] = useState(user && !user.isAdmin && user.fieldId ? String(user.fieldId) : '');
  const [filterGroup, setFilterGroup] = useState('');
  const [filterYear, setFilterYear] = useState('');
  const [search, setSearch] = useState('');

  const [showAdd, setShowAdd] = useState(false);
  const [showGroupForm, setShowGroupForm] = useState(false);
  const [showImport, setShowImport] = useState(false);
  const [showExamModal, setShowExamModal] = useState(false);

  const [groupForm, setGroupForm] = useState({
    fieldId: user?.fieldId ? String(user.fieldId) : '',
    titleFa: '',
    titleEn: '',
    year: 1405,
    examDateLabelFa: '',
    examDateLabelEn: '',
  });

  const [form, setForm] = useState({
    fieldId: user?.fieldId ? String(user.fieldId) : '',
    subjectId: '',
    groupId: '',
    type: 'MCQ',
    textFa: '',
    optionA: '',
    optionB: '',
    optionC: '',
    optionD: '',
    correctOption: 'A',
    explanationFa: '',
    difficulty: 'MEDIUM',
    year: 1405,
    sourceRef: '',
  });

  const [importText, setImportText] = useState('');
  const [importGroupId, setImportGroupId] = useState('');
  const [examForm, setExamForm] = useState({
    titleFa: '',
    titleEn: '',
    questionGroupId: '',
    durationMinutes: 45,
    negativeRatio: 3,
    examDateLabelFa: '',
    examDateLabelEn: '',
    preRegistrationOpen: true,
  });

  const [statusMsg, setStatusMsg] = useState('');
  const [error, setError] = useState('');

  const loadGroups = useCallback(() => {
    const params = new URLSearchParams();
    if (filterField) params.set('fieldId', filterField);
    apiRequest(`/api/questions/groups?${params.toString()}`)
      .then((res) => setGroups(res.groups || []))
      .catch(() => setGroups([]));
  }, [filterField]);

  const loadQuestions = useCallback(() => {
    const params = new URLSearchParams();
    if (filterField) params.set('fieldId', filterField);
    if (filterGroup) params.set('groupId', filterGroup);
    if (filterYear.trim()) params.set('year', filterYear.trim());
    if (search.trim()) params.set('search', search.trim());
    apiRequest(`/api/questions?${params.toString()}`)
      .then((res) => setQuestions(res.items || []))
      .catch((err) => setError(err.message));
  }, [filterField, filterGroup, filterYear, search]);

  useEffect(() => {
    apiRequest('/api/exams/taxonomy')
      .then((res) => {
        const list = res.fields || [];
        setFields(list);
        const preferredField =
          (!user?.isAdmin && user?.fieldId && list.find((f) => f.id === Number(user.fieldId))) || list[0];
        if (preferredField) {
          setForm((prev) => ({
            ...prev,
            fieldId: prev.fieldId || String(preferredField.id),
            subjectId: prev.subjectId || String(preferredField.subjects[0]?.id || ''),
          }));
          setGroupForm((prev) => ({
            ...prev,
            fieldId: prev.fieldId || String(preferredField.id),
          }));
        }
      })
      .catch(() => {});
  }, [user]);

  useEffect(() => {
    if (user && !user.isAdmin && user.fieldId) {
      const fid = String(user.fieldId);
      setFilterField(fid);
      setGroupForm((prev) => ({ ...prev, fieldId: fid }));
      setForm((prev) => ({ ...prev, fieldId: fid }));
    }
  }, [user]);

  useEffect(() => {
    loadGroups();
  }, [loadGroups]);

  useEffect(() => {
    loadQuestions();
  }, [loadQuestions]);

  const isFieldLocked = Boolean(user && !user.isAdmin && user.fieldId);
  const availableFields = isFieldLocked
    ? fields.filter((f) => f.id === Number(user.fieldId))
    : fields;
  const activeFieldObj = availableFields.find((f) => f.id === Number(form.fieldId)) || availableFields[0];

  const handleCreateGroup = async (e) => {
    e.preventDefault();
    setError('');
    setStatusMsg('');
    try {
      const res = await apiRequest('/api/questions/groups', {
        method: 'POST',
        body: {
          ...groupForm,
          fieldId: Number(groupForm.fieldId || availableFields[0]?.id),
          year: Number(groupForm.year),
        },
      });
      setShowGroupForm(false);
      setGroupForm((prev) => ({ ...prev, titleFa: '', titleEn: '', examDateLabelFa: '', examDateLabelEn: '' }));
      setStatusMsg(`✓ ${isRtl ? res.group.titleFa : res.group.titleEn}`);
      loadGroups();
    } catch (err) {
      setError(err.message);
    }
  };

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
          groupId: form.groupId ? Number(form.groupId) : null,
          year: Number(form.year),
        },
      });
      setShowAdd(false);
      setStatusMsg('✓ ' + t('save'));
      loadQuestions();
      loadGroups();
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
      const targetGroupId = importGroupId ? Number(importGroupId) : null;
      const body = trimmed.startsWith('[')
        ? { questions: JSON.parse(trimmed), defaultGroupId: targetGroupId }
        : {
            csvText: trimmed,
            defaultFieldId: Number(form.fieldId) || undefined,
            defaultSubjectId: Number(form.subjectId) || undefined,
            defaultGroupId: targetGroupId,
          };
      const res = await apiRequest('/api/questions/bulk-import', { method: 'POST', body });
      setShowImport(false);
      setImportText('');
      setStatusMsg(`✓ ${res.importedCount}`);
      loadQuestions();
      loadGroups();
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

  const openExamFromGroup = (group) => {
    setExamForm({
      titleFa: group.titleFa,
      titleEn: group.titleEn,
      questionGroupId: String(group.id),
      durationMinutes: 45,
      negativeRatio: 3,
      examDateLabelFa: group.examDateLabelFa || '',
      examDateLabelEn: group.examDateLabelEn || '',
      preRegistrationOpen: true,
    });
    setShowExamModal(true);
  };

  const handleCreateOfficialExam = async (e) => {
    e.preventDefault();
    setError('');
    setStatusMsg('');
    try {
      const groupObj = groups.find((g) => g.id === Number(examForm.questionGroupId));
      const fieldId = Number(groupObj?.fieldId || filterField || form.fieldId || availableFields[0]?.id);
      await apiRequest('/api/exams/official', {
        method: 'POST',
        body: {
          titleFa: examForm.titleFa,
          titleEn: examForm.titleEn,
          fieldId,
          questionGroupId: examForm.questionGroupId ? Number(examForm.questionGroupId) : null,
          questionIds: selectedIds,
          durationMinutes: Number(examForm.durationMinutes),
          negativeRatio: Number(examForm.negativeRatio),
          examDateLabelFa: examForm.examDateLabelFa || null,
          examDateLabelEn: examForm.examDateLabelEn || null,
          preRegistrationOpen: Boolean(examForm.preRegistrationOpen),
          isPublished: true,
        },
      });
      setShowExamModal(false);
      setSelectedIds([]);
      setStatusMsg('✓ ' + t('exam.official_tab'));
      loadGroups();
    } catch (err) {
      setError(err.message);
    }
  };

  return (
    <AppShell title={t('questions.title')}>
      {/* Question Groups / Exam Cohorts Bar */}
      <div className="glass-panel p-4 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="font-bold text-sm sm:text-base flex items-center gap-2">
            <Layers className="w-4 h-4 text-[var(--primary)]" />
            <span>{t('questions.groups_title')}</span>
          </h2>
          {hasPermission('questions.create') && (
            <button
              type="button"
              onClick={() => setShowGroupForm((s) => !s)}
              className="glass-button !py-1.5 !px-3 text-xs"
            >
              <FolderPlus className="w-3.5 h-3.5 text-[var(--primary)]" />
              <span>{t('questions.create_group')}</span>
            </button>
          )}
        </div>

        <div className="flex gap-2 overflow-x-auto pb-1">
          <button
            type="button"
            onClick={() => setFilterGroup('')}
            className={`glass-button !py-1.5 !px-3 text-xs shrink-0 ${filterGroup === '' ? 'primary' : ''}`}
          >
            {t('questions.all_groups')}
          </button>
          {groups.map((g) => {
            const active = filterGroup === String(g.id);
            return (
              <div
                key={g.id}
                className={`glass-card-subtle px-3 py-2 flex items-center gap-2.5 shrink-0 cursor-pointer transition-all ${
                  active ? 'ring-2 ring-[var(--primary)] bg-[var(--primary-soft)]' : ''
                }`}
                onClick={() => setFilterGroup(String(g.id))}
              >
                <div className="space-y-0.5">
                  <div className="text-xs font-bold whitespace-nowrap">{isRtl ? g.titleFa : g.titleEn}</div>
                  <div className="text-[10px] text-[var(--text-muted)] flex items-center gap-2">
                    <Calendar className="w-3 h-3" />
                    <span>{isRtl ? g.examDateLabelFa || g.year : g.examDateLabelEn || g.year}</span>
                    <span>• {g._count?.questions || 0} {t('exam.questions_unit')}</span>
                    {g.field?.code && <span>• #{g.field.code}</span>}
                  </div>
                </div>
                {hasPermission('exams.create') && (g._count?.questions || 0) > 0 && (
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      openExamFromGroup(g);
                    }}
                    title={t('questions.create_exam_from_group')}
                    className="glass-button !p-1.5 text-[var(--primary)]"
                  >
                    <Sparkles className="w-3.5 h-3.5" />
                  </button>
                )}
              </div>
            );
          })}
        </div>

        {showGroupForm && (
          <form onSubmit={handleCreateGroup} className="glass-card-subtle p-4 space-y-3 mt-2">
            <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-3">
              <select
                className="glass-input"
                value={groupForm.fieldId}
                onChange={(e) => setGroupForm({ ...groupForm, fieldId: e.target.value })}
                disabled={isFieldLocked}
              >
                {availableFields.map((f) => (
                  <option key={f.id} value={f.id}>
                    {isRtl ? f.nameFa : f.nameEn}
                  </option>
                ))}
              </select>
              <input
                type="number"
                className="glass-input"
                placeholder={t('questions.year')}
                value={groupForm.year}
                onChange={(e) => setGroupForm({ ...groupForm, year: e.target.value })}
                required
              />
              <input
                className="glass-input"
                placeholder={t('questions.date_label_fa')}
                value={groupForm.examDateLabelFa}
                onChange={(e) => setGroupForm({ ...groupForm, examDateLabelFa: e.target.value })}
              />
              <input
                className="glass-input"
                placeholder="عنوان فارسی گروه (مثلاً آزمون ارشد ۱۴۰۵ — مهندسی IT)"
                value={groupForm.titleFa}
                onChange={(e) => setGroupForm({ ...groupForm, titleFa: e.target.value })}
                required
              />
              <input
                className="glass-input"
                dir="ltr"
                placeholder="English Title (e.g. M.Sc. 1405 IT Exam)"
                value={groupForm.titleEn}
                onChange={(e) => setGroupForm({ ...groupForm, titleEn: e.target.value })}
                required
              />
              <input
                className="glass-input"
                dir="ltr"
                placeholder={t('questions.date_label_en')}
                value={groupForm.examDateLabelEn}
                onChange={(e) => setGroupForm({ ...groupForm, examDateLabelEn: e.target.value })}
              />
            </div>
            <div className="flex gap-2">
              <button type="submit" className="glass-button primary !py-2">
                {t('save')}
              </button>
              <button type="button" onClick={() => setShowGroupForm(false)} className="glass-button !py-2">
                {t('cancel')}
              </button>
            </div>
          </form>
        )}
      </div>

      {/* Filter & Actions Toolbar */}
      <div className="glass-panel p-4 flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2">
          <select
            className="glass-input !w-auto"
            value={filterField}
            onChange={(e) => {
              setFilterField(e.target.value);
              setFilterGroup('');
            }}
            disabled={isFieldLocked}
          >
            {!isFieldLocked && <option value="">{t('exam.select_field')}</option>}
            {availableFields.map((f) => (
              <option key={f.id} value={f.id}>
                {isRtl ? f.nameFa : f.nameEn}
              </option>
            ))}
          </select>

          <input
            type="number"
            className="glass-input !w-28"
            placeholder={t('questions.year')}
            value={filterYear}
            onChange={(e) => setFilterYear(e.target.value)}
          />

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
            <button
              type="button"
              onClick={() => {
                setExamForm((prev) => ({ ...prev, questionGroupId: filterGroup || '' }));
                setShowExamModal((s) => !s);
              }}
              className="glass-button primary !py-2"
            >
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
          <div className="grid sm:grid-cols-2 lg:grid-cols-5 gap-3">
            <select
              className="glass-input"
              value={form.fieldId}
              disabled={isFieldLocked}
              onChange={(e) => {
                const next = availableFields.find((f) => f.id === Number(e.target.value));
                setForm({ ...form, fieldId: e.target.value, subjectId: next?.subjects[0]?.id || '', groupId: '' });
              }}
            >
              {availableFields.map((f) => (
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
              value={form.groupId}
              onChange={(e) => setForm({ ...form, groupId: e.target.value })}
            >
              <option value="">{t('questions.ungrouped')}</option>
              {groups
                .filter((g) => !form.fieldId || g.fieldId === Number(form.fieldId))
                .map((g) => (
                  <option key={g.id} value={g.id}>
                    {isRtl ? g.titleFa : g.titleEn}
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
          <div className="grid sm:grid-cols-2 gap-3">
            <select
              className="glass-input"
              value={importGroupId}
              onChange={(e) => setImportGroupId(e.target.value)}
            >
              <option value="">{t('questions.ungrouped')}</option>
              {groups.map((g) => (
                <option key={g.id} value={g.id}>
                  {isRtl ? g.titleFa : g.titleEn}
                </option>
              ))}
            </select>
            <p className="text-xs text-[var(--text-muted)] self-center" dir="ltr">
              JSON array OR CSV: textFa,optionA..D,correctOption,explanationFa,year
            </p>
          </div>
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
          <h3 className="font-bold">
            {examForm.questionGroupId && selectedIds.length === 0
              ? t('questions.create_exam_from_group')
              : t('questions.create_exam')}
          </h3>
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
              className="glass-input"
              placeholder={t('questions.date_label_fa')}
              value={examForm.examDateLabelFa}
              onChange={(e) => setExamForm({ ...examForm, examDateLabelFa: e.target.value })}
            />
            <input
              className="glass-input"
              dir="ltr"
              placeholder={t('questions.date_label_en')}
              value={examForm.examDateLabelEn}
              onChange={(e) => setExamForm({ ...examForm, examDateLabelEn: e.target.value })}
            />
            <input
              type="number"
              className="glass-input"
              placeholder={t('exam.duration_minutes')}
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
          <label className="flex items-center gap-2 text-xs sm:text-sm cursor-pointer">
            <input
              type="checkbox"
              className="accent-[var(--primary)]"
              checked={examForm.preRegistrationOpen}
              onChange={(e) => setExamForm({ ...examForm, preRegistrationOpen: e.target.checked })}
            />
            <span>{t('questions.enable_prereg')}</span>
          </label>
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
                <div className="flex items-start gap-3 min-w-0">
                  <input
                    type="checkbox"
                    checked={checked}
                    onChange={() =>
                      setSelectedIds((prev) =>
                        prev.includes(q.id) ? prev.filter((x) => x !== q.id) : [...prev, q.id],
                      )
                    }
                    className="mt-1.5 shrink-0 accent-[var(--primary)]"
                  />
                  <div className="space-y-1.5 min-w-0">
                    <div className="flex flex-wrap items-center gap-1.5 text-xs">
                      <span className="glass-badge">#{q.id}</span>
                      <span className="glass-badge">{isRtl ? q.subject?.nameFa : q.subject?.nameEn}</span>
                      {q.group && (
                        <span className="glass-badge !bg-amber-500/15 !text-amber-400">
                          {isRtl ? q.group.examDateLabelFa || q.group.titleFa : q.group.examDateLabelEn || q.group.titleEn}
                        </span>
                      )}
                      {q.field?.code && (
                        <span className="text-[11px] px-2 py-0.5 rounded-md bg-sky-500/15 text-sky-400">
                          #{q.field.code}
                        </span>
                      )}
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
                    className="glass-button !py-1.5 !px-3 text-xs text-red-500 shrink-0 self-end sm:self-start"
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
