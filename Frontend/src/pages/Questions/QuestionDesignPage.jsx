import React, { useCallback, useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import {
  BookOpen,
  BookPlus,
  Database,
  FileSpreadsheet,
  FolderCog,
  FolderPlus,
  Layers,
  Pencil,
  PenSquare,
  Plus,
  Save,
  ShieldCheck,
  Trash2,
  Upload,
} from 'lucide-react';
import AppShell from '../../components/layout/AppShell';
import GlassModal from '../../components/common/GlassModal';
import OfficialExamDesignerTab from '../../components/questions/OfficialExamDesignerTab';
import { useAuth } from '../../context/AuthContext';
import { useTheme } from '../../context/themecontext';
import { Link, useLocation, useNavigate } from '../../lib/router';
import { apiRequest } from '../../services/api';
import { translateApiError } from '../../utils/errorMessages';
import { formatFieldLabel } from './questionUtils';

const EMPTY_QUESTION = {
  fieldId: '',
  subjectId: '',
  groupId: '',
  type: 'MCQ',
  difficulty: 'MEDIUM',
  year: 1405,
  status: 'PUBLISHED',
  textFa: '',
  textEn: '',
  optionA: '',
  optionB: '',
  optionC: '',
  optionD: '',
  correctOption: 'A',
  sampleAnswerFa: '',
  explanationFa: '',
  explanationEn: '',
  sourceRef: '',
};

export default function QuestionDesignPage() {
  const { t } = useTranslation();
  const { user, hasPermission } = useAuth();
  const { isRtl } = useTheme();
  const { search: urlSearch } = useLocation();
  const navigate = useNavigate();

  const queryParams = new URLSearchParams(urlSearch || '');
  const editIdParam = queryParams.get('edit');
  const initialTab = editIdParam
    ? 'author'
    : ['import', 'structure', 'official_exam'].includes(queryParams.get('tab'))
      ? queryParams.get('tab')
      : 'author';

  const [tab, setTab] = useState(initialTab);
  const [fields, setFields] = useState([]);
  const [groups, setGroups] = useState([]);
  const [editingQuestionId, setEditingQuestionId] = useState(null);
  const [form, setForm] = useState(EMPTY_QUESTION);

  // Import state
  const [importFieldId, setImportFieldId] = useState('');
  const [importSubjectId, setImportSubjectId] = useState('');
  const [importGroupId, setImportGroupId] = useState('');
  const [importText, setImportText] = useState('');

  // Structure state
  const [structFieldFilter, setStructFieldFilter] = useState('');

  // Modals for Fields / Subjects / Groups CRUD
  const [fieldModal, setFieldModal] = useState(null); // { mode: 'create'|'edit', item?: Field }
  const [fieldForm, setFieldForm] = useState({
    code: '',
    nameFa: '',
    nameEn: '',
    initialSubjectFa: '',
    initialSubjectEn: '',
    initialSubjectCoefficient: 2,
  });
  const [fieldError, setFieldError] = useState('');

  const [subjectModal, setSubjectModal] = useState(null); // { mode: 'create'|'edit', fieldId, item?: Subject }
  const [subjectForm, setSubjectForm] = useState({
    nameFa: '',
    nameEn: '',
    coefficient: 2,
    defaultQuestionCount: 15,
  });
  const [subjectError, setSubjectError] = useState('');

  const [groupModal, setGroupModal] = useState(null); // { mode: 'create'|'edit', item?: Group }
  const [groupForm, setGroupForm] = useState({
    fieldId: '',
    titleFa: '',
    titleEn: '',
    year: 1405,
    examDateLabelFa: '',
    examDateLabelEn: '',
  });
  const [groupError, setGroupError] = useState('');

  const [confirmDelete, setConfirmDelete] = useState(null); // { kind: 'field'|'subject'|'group', item }
  const [deleteWithQuestions, setDeleteWithQuestions] = useState(true);
  const [deleteMode, setDeleteMode] = useState('archive'); // 'archive' | 'permanent'
  const [deleteStep, setDeleteStep] = useState(1); // 1 | 2
  const [deleteRetentionDays, setDeleteRetentionDays] = useState(14);
  const [deleteError, setDeleteError] = useState('');

  const [busy, setBusy] = useState(false);
  const [statusMsg, setStatusMsg] = useState('');
  const [error, setError] = useState('');

  const isFieldLocked = Boolean(user && !user.isAdmin && user.fieldId);
  const canCreateField = Boolean(
    user && (user.isAdmin || (!user.fieldId && (hasPermission('exams.manage') || hasPermission('exams.create')))),
  );
  const canManageSubjects = Boolean(
    user && (user.isAdmin || hasPermission('exams.manage') || hasPermission('exams.create') || hasPermission('questions.create')),
  );
  const canImport = hasPermission('questions.import');
  const canDelete = hasPermission('questions.delete');
  const canDesignOfficialExam = Boolean(
    user && (user.isAdmin || hasPermission('exams.create') || hasPermission('exams.manage')),
  );

  const loadTaxonomy = useCallback(
    (selectFieldId = null, selectSubjectId = null) =>
      apiRequest('/api/exams/taxonomy')
        .then((res) => {
          const list = res.fields || [];
          setFields(list);
          const explicit = selectFieldId ? list.find((f) => f.id === Number(selectFieldId)) : null;
          const preferred =
            explicit ||
            (!user?.isAdmin && user?.fieldId && list.find((f) => f.id === Number(user.fieldId))) ||
            list[0];
          if (preferred) {
            setForm((prev) => ({
              ...prev,
              fieldId: explicit ? String(explicit.id) : prev.fieldId || String(preferred.id),
              subjectId: selectSubjectId
                ? String(selectSubjectId)
                : explicit
                  ? String(explicit.subjects?.[0]?.id || '')
                  : prev.subjectId || String(preferred.subjects?.[0]?.id || ''),
            }));
            setImportFieldId((prev) => prev || String(preferred.id));
            setImportSubjectId((prev) => prev || String(preferred.subjects?.[0]?.id || ''));
          }
          return list;
        })
        .catch(() => []),
    [user],
  );

  const loadGroups = useCallback(() => {
    apiRequest('/api/questions/groups')
      .then((res) => setGroups(res.groups || []))
      .catch(() => setGroups([]));
  }, []);

  useEffect(() => {
    loadTaxonomy();
    loadGroups();
  }, [loadTaxonomy, loadGroups]);

  // Sync tab when URL search changes
  useEffect(() => {
    const qp = new URLSearchParams(urlSearch || '');
    const tParam = qp.get('tab');
    const eParam = qp.get('edit');
    if (eParam) {
      setTab('author');
    } else if (tParam === 'import' || tParam === 'structure' || tParam === 'author') {
      setTab(tParam);
    }
  }, [urlSearch]);

  // Load question when ?edit=<id> is provided
  useEffect(() => {
    if (!editIdParam) {
      setEditingQuestionId(null);
      return;
    }
    const id = Number(editIdParam);
    if (!Number.isInteger(id) || id <= 0) return;
    setError('');
    apiRequest(`/api/questions/${id}`)
      .then((res) => {
        const q = res.question;
        setEditingQuestionId(q.id);
        setForm({
          fieldId: String(q.fieldId || ''),
          subjectId: String(q.subjectId || ''),
          groupId: q.groupId ? String(q.groupId) : '',
          type: q.type || 'MCQ',
          difficulty: q.difficulty || 'MEDIUM',
          year: q.year || 1405,
          status: q.status || 'PUBLISHED',
          textFa: q.textFa || '',
          textEn: q.textEn || '',
          optionA: q.optionA || '',
          optionB: q.optionB || '',
          optionC: q.optionC || '',
          optionD: q.optionD || '',
          correctOption: q.correctOption || 'A',
          sampleAnswerFa: q.sampleAnswerFa || '',
          explanationFa: q.explanationFa || '',
          explanationEn: q.explanationEn || '',
          sourceRef: q.sourceRef || '',
        });
        setTab('author');
      })
      .catch((err) => setError(translateApiError(err, t)));
  }, [editIdParam]);

  const availableFields = isFieldLocked
    ? fields.filter((f) => f.id === Number(user.fieldId))
    : fields;
  const activeFieldObj = availableFields.find((f) => f.id === Number(form.fieldId)) || availableFields[0];
  const importFieldObj = availableFields.find((f) => f.id === Number(importFieldId)) || availableFields[0];

  const resetToNewQuestion = () => {
    setEditingQuestionId(null);
    setForm((prev) => ({
      ...EMPTY_QUESTION,
      fieldId: prev.fieldId || String(availableFields[0]?.id || ''),
      subjectId: prev.subjectId || String(activeFieldObj?.subjects?.[0]?.id || ''),
      year: prev.year || 1405,
    }));
    navigate('/questions/design');
  };

  const handleSaveQuestion = async (e, goBackToBank = false) => {
    e.preventDefault();
    if (busy) return;
    setError('');
    setStatusMsg('');
    setBusy(true);
    try {
      const payload = {
        fieldId: Number(form.fieldId),
        subjectId: Number(form.subjectId),
        groupId: form.groupId ? Number(form.groupId) : null,
        type: form.type,
        difficulty: form.difficulty,
        year: Number(form.year),
        status: form.status,
        textFa: form.textFa.trim(),
        textEn: form.textEn.trim() || null,
        explanationFa: form.explanationFa.trim(),
        explanationEn: form.explanationEn.trim() || null,
        sourceRef: form.sourceRef.trim() || null,
        ...(form.type === 'MCQ'
          ? {
              optionA: form.optionA.trim(),
              optionB: form.optionB.trim(),
              optionC: form.optionC.trim(),
              optionD: form.optionD.trim(),
              correctOption: form.correctOption,
            }
          : {
              sampleAnswerFa: form.sampleAnswerFa.trim() || null,
              correctOption: null,
            }),
      };

      if (editingQuestionId) {
        await apiRequest(`/api/questions/${editingQuestionId}`, { method: 'PATCH', body: payload });
        setStatusMsg(`✓ ${t('questions.question_updated')}`);
      } else {
        await apiRequest('/api/questions', { method: 'POST', body: payload });
        setStatusMsg(`✓ ${t('questions.question_saved')}`);
        setForm((prev) => ({
          ...EMPTY_QUESTION,
          fieldId: prev.fieldId,
          subjectId: prev.subjectId,
          groupId: prev.groupId,
          type: prev.type,
          difficulty: prev.difficulty,
          year: prev.year,
        }));
      }
      loadGroups();
      loadTaxonomy();
      if (goBackToBank) {
        navigate('/questions');
      }
    } catch (err) {
      setError(translateApiError(err, t));
    } finally {
      setBusy(false);
    }
  };

  const handleImportFile = (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => setImportText(String(reader.result || ''));
    reader.readAsText(file);
  };

  const handleBulkImport = async (e) => {
    e.preventDefault();
    if (busy || !importText.trim()) return;
    setError('');
    setStatusMsg('');
    setBusy(true);
    try {
      const trimmed = importText.trim();
      const targetGroupId = importGroupId ? Number(importGroupId) : null;
      const body = trimmed.startsWith('[')
        ? { questions: JSON.parse(trimmed), defaultGroupId: targetGroupId }
        : {
            csvText: trimmed,
            defaultFieldId: Number(importFieldId) || undefined,
            defaultSubjectId: Number(importSubjectId) || undefined,
            defaultGroupId: targetGroupId,
          };
      const res = await apiRequest('/api/questions/bulk-import', { method: 'POST', body });
      setImportText('');
      setStatusMsg(`✓ ${res.importedCount} ${t('exam.questions_unit')}`);
      loadGroups();
      loadTaxonomy();
    } catch (err) {
      setError(translateApiError(err, t));
    } finally {
      setBusy(false);
    }
  };

  // --- Structure Modals Handlers ---
  const openCreateField = () => {
    setFieldError('');
    setFieldForm({
      code: '',
      nameFa: '',
      nameEn: '',
      initialSubjectFa: '',
      initialSubjectEn: '',
      initialSubjectCoefficient: 2,
    });
    setFieldModal({ mode: 'create' });
  };

  const openEditField = (f) => {
    setFieldError('');
    setFieldForm({
      code: f.code || '',
      nameFa: f.nameFa || '',
      nameEn: f.nameEn || '',
      initialSubjectFa: '',
      initialSubjectEn: '',
      initialSubjectCoefficient: 2,
    });
    setFieldModal({ mode: 'edit', item: f });
  };

  const handleSubmitField = async (e) => {
    e.preventDefault();
    if (busy) return;
    setFieldError('');
    setBusy(true);
    try {
      if (fieldModal.mode === 'create') {
        const res = await apiRequest('/api/exams/fields', {
          method: 'POST',
          body: {
            code: fieldForm.code.trim(),
            nameFa: fieldForm.nameFa.trim(),
            nameEn: fieldForm.nameEn.trim(),
            ...(fieldForm.initialSubjectFa.trim()
              ? {
                  initialSubjectFa: fieldForm.initialSubjectFa.trim(),
                  initialSubjectEn: fieldForm.initialSubjectEn.trim() || undefined,
                  initialSubjectCoefficient: Number(fieldForm.initialSubjectCoefficient) || 2,
                }
              : {}),
          },
        });
        await loadTaxonomy(res.field.id, res.field.subjects?.[0]?.id || null);
        setStatusMsg(`✓ ${t('questions.field_created_ok')}`);
      } else {
        await apiRequest(`/api/exams/fields/${fieldModal.item.id}`, {
          method: 'PATCH',
          body: {
            code: fieldForm.code.trim(),
            nameFa: fieldForm.nameFa.trim(),
            nameEn: fieldForm.nameEn.trim(),
          },
        });
        await loadTaxonomy();
        loadGroups();
        setStatusMsg(`✓ ${t('questions.field_updated_ok')}`);
      }
      setFieldModal(null);
    } catch (err) {
      setFieldError(translateApiError(err, t));
    } finally {
      setBusy(false);
    }
  };

  const openCreateSubject = (targetFieldId) => {
    setSubjectError('');
    setSubjectForm({ nameFa: '', nameEn: '', coefficient: 2, defaultQuestionCount: 15 });
    setSubjectModal({ mode: 'create', fieldId: Number(targetFieldId) });
  };

  const openEditSubject = (subj, fieldId) => {
    setSubjectError('');
    setSubjectForm({
      nameFa: subj.nameFa || '',
      nameEn: subj.nameEn || '',
      coefficient: subj.coefficient || 1,
      defaultQuestionCount: subj.defaultQuestionCount || 15,
    });
    setSubjectModal({ mode: 'edit', fieldId: Number(fieldId), item: subj });
  };

  const handleSubmitSubject = async (e) => {
    e.preventDefault();
    if (busy) return;
    setSubjectError('');
    setBusy(true);
    try {
      if (subjectModal.mode === 'create') {
        const res = await apiRequest(`/api/exams/fields/${subjectModal.fieldId}/subjects`, {
          method: 'POST',
          body: {
            nameFa: subjectForm.nameFa.trim(),
            nameEn: subjectForm.nameEn.trim() || undefined,
            coefficient: Number(subjectForm.coefficient) || 1,
            defaultQuestionCount: Number(subjectForm.defaultQuestionCount) || 15,
          },
        });
        await loadTaxonomy(subjectModal.fieldId, res.subject.id);
        setStatusMsg(`✓ ${t('questions.subject_created_ok')}`);
      } else {
        await apiRequest(`/api/exams/subjects/${subjectModal.item.id}`, {
          method: 'PATCH',
          body: {
            nameFa: subjectForm.nameFa.trim(),
            nameEn: subjectForm.nameEn.trim() || subjectForm.nameFa.trim(),
            coefficient: Number(subjectForm.coefficient) || 1,
            defaultQuestionCount: Number(subjectForm.defaultQuestionCount) || 15,
          },
        });
        await loadTaxonomy();
        setStatusMsg(`✓ ${t('questions.subject_updated_ok')}`);
      }
      setSubjectModal(null);
    } catch (err) {
      setSubjectError(translateApiError(err, t));
    } finally {
      setBusy(false);
    }
  };

  const openCreateGroup = () => {
    setGroupError('');
    setGroupForm({
      fieldId: String(structFieldFilter || form.fieldId || availableFields[0]?.id || ''),
      titleFa: '',
      titleEn: '',
      year: 1405,
      examDateLabelFa: '',
      examDateLabelEn: '',
    });
    setGroupModal({ mode: 'create' });
  };

  const openEditGroup = (g) => {
    setGroupError('');
    setGroupForm({
      fieldId: String(g.fieldId || g.field?.id || ''),
      titleFa: g.titleFa || '',
      titleEn: g.titleEn || '',
      year: g.year || 1405,
      examDateLabelFa: g.examDateLabelFa || '',
      examDateLabelEn: g.examDateLabelEn || '',
    });
    setGroupModal({ mode: 'edit', item: g });
  };

  const handleSubmitGroup = async (e) => {
    e.preventDefault();
    if (busy) return;
    setGroupError('');
    setBusy(true);
    try {
      const payload = {
        fieldId: Number(groupForm.fieldId),
        titleFa: groupForm.titleFa.trim(),
        titleEn: groupForm.titleEn.trim(),
        year: Number(groupForm.year),
        examDateLabelFa: groupForm.examDateLabelFa.trim() || null,
        examDateLabelEn: groupForm.examDateLabelEn.trim() || null,
      };
      if (groupModal.mode === 'create') {
        await apiRequest('/api/questions/groups', { method: 'POST', body: payload });
        setStatusMsg('✓ ' + t('save'));
      } else {
        await apiRequest(`/api/questions/groups/${groupModal.item.id}`, { method: 'PATCH', body: payload });
        setStatusMsg(`✓ ${t('questions.group_updated_ok')}`);
      }
      setGroupModal(null);
      loadGroups();
      loadTaxonomy();
    } catch (err) {
      setGroupError(translateApiError(err, t));
    } finally {
      setBusy(false);
    }
  };

  const handleConfirmDeleteEntity = async () => {
    if (!confirmDelete || busy) return;
    if (deleteMode === 'permanent' && user?.isAdmin && deleteStep === 1) {
      setDeleteStep(2);
      return;
    }
    setDeleteError('');
    setBusy(true);
    try {
      const { kind, item } = confirmDelete;
      const modeQs =
        deleteMode === 'permanent'
          ? 'mode=permanent'
          : `mode=archive&retentionDays=${deleteRetentionDays}`;

      if (kind === 'field') {
        await apiRequest(
          `/api/exams/fields/${item.id}?${modeQs}&includeChildren=${deleteWithQuestions ? 'true' : 'false'}`,
          { method: 'DELETE' },
        );
        setStatusMsg(
          deleteMode === 'permanent'
            ? `✓ ${t('questions.field_deleted_ok')}`
            : `✓ ${t('archive.archived_ok', { days: deleteRetentionDays })}`,
        );
      } else if (kind === 'subject') {
        await apiRequest(
          `/api/exams/subjects/${item.id}?${modeQs}&includeChildren=${deleteWithQuestions ? 'true' : 'false'}`,
          { method: 'DELETE' },
        );
        setStatusMsg(
          deleteMode === 'permanent'
            ? `✓ ${t('questions.subject_deleted_ok')}`
            : `✓ ${t('archive.archived_ok', { days: deleteRetentionDays })}`,
        );
      } else if (kind === 'group') {
        await apiRequest(
          `/api/questions/groups/${item.id}?${modeQs}&deleteQuestions=${deleteWithQuestions ? 'true' : 'false'}`,
          { method: 'DELETE' },
        );
        setStatusMsg(
          deleteMode === 'permanent'
            ? `✓ ${t('questions.group_deleted_ok')}`
            : `✓ ${t('archive.archived_ok', { days: deleteRetentionDays })}`,
        );
      }
      setConfirmDelete(null);
      setDeleteStep(1);
      setDeleteWithQuestions(true);
      await loadTaxonomy();
      loadGroups();
    } catch (err) {
      setDeleteError(translateApiError(err, t));
    } finally {
      setBusy(false);
    }
  };

  const filteredStructFields = structFieldFilter
    ? availableFields.filter((f) => String(f.id) === String(structFieldFilter))
    : availableFields;
  const filteredStructGroups = structFieldFilter
    ? groups.filter((g) => String(g.fieldId) === String(structFieldFilter))
    : groups;

  return (
    <AppShell title={t('questions.design_title')}>
      {/* Top Clean Mode Switcher */}
      <div className="glass-panel p-3 flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => setTab('author')}
            className={`glass-button !py-2 !px-3.5 text-xs sm:text-sm ${tab === 'author' ? 'primary' : ''}`}
          >
            <PenSquare className="w-4 h-4" />
            <span>{t('questions.tab_author')}</span>
          </button>
          {canImport && (
            <button
              type="button"
              onClick={() => setTab('import')}
              className={`glass-button !py-2 !px-3.5 text-xs sm:text-sm ${tab === 'import' ? 'primary' : ''}`}
            >
              <FileSpreadsheet className="w-4 h-4" />
              <span>{t('questions.tab_import')}</span>
            </button>
          )}
          <button
            type="button"
            onClick={() => setTab('structure')}
            className={`glass-button !py-2 !px-3.5 text-xs sm:text-sm ${tab === 'structure' ? 'primary' : ''}`}
          >
            <FolderCog className="w-4 h-4" />
            <span>{t('questions.tab_structure')}</span>
          </button>
          {canDesignOfficialExam && (
            <button
              type="button"
              onClick={() => setTab('official_exam')}
              className={`glass-button !py-2 !px-3.5 text-xs sm:text-sm ${tab === 'official_exam' ? 'primary' : ''}`}
            >
              <ShieldCheck className="w-4 h-4" />
              <span>{t('official_designer.tab_label')}</span>
            </button>
          )}
        </div>

        <Link to="/questions" className="glass-button !py-2 !px-3.5 text-xs whitespace-nowrap">
          <Database className="w-3.5 h-3.5 text-[var(--primary)]" />
          <span>{t('questions.go_bank')}</span>
        </Link>
      </div>

      {error && (
        <div className="p-3 rounded-xl bg-red-500/15 border border-red-500/30 text-red-500 text-sm">{error}</div>
      )}
      {statusMsg && (
        <div className="p-3 rounded-xl bg-emerald-500/15 border border-emerald-500/30 text-emerald-500 text-sm">
          {statusMsg}
        </div>
      )}

      {/* TAB 1: Create / Edit Question */}
      {tab === 'author' && (
        <form onSubmit={(e) => handleSaveQuestion(e, false)} className="glass-panel-elevated p-5 sm:p-6 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-[var(--glass-border-strong)]">
            <h2 className="font-bold text-base flex items-center gap-2">
              {editingQuestionId ? (
                <>
                  <Pencil className="w-4 h-4 text-amber-400" />
                  <span>{t('questions.edit_question', { id: editingQuestionId })}</span>
                </>
              ) : (
                <>
                  <Plus className="w-4 h-4 text-[var(--primary)]" />
                  <span>{t('questions.add_question')}</span>
                </>
              )}
            </h2>

            <div className="flex flex-wrap items-center gap-2">
              {editingQuestionId && (
                <button
                  type="button"
                  onClick={resetToNewQuestion}
                  className="glass-button !py-1.5 !px-3 text-xs"
                >
                  {t('questions.cancel_edit')}
                </button>
              )}
              <div className="flex rounded-xl border border-[var(--glass-border-strong)] p-0.5 bg-slate-500/10">
                <button
                  type="button"
                  onClick={() => setForm((prev) => ({ ...prev, type: 'MCQ' }))}
                  className={`px-3 py-1 rounded-lg text-xs font-semibold cursor-pointer ${
                    form.type === 'MCQ' ? 'bg-[var(--primary)] text-white' : 'text-[var(--text-muted)]'
                  }`}
                >
                  {t('questions.type_mcq')}
                </button>
                <button
                  type="button"
                  onClick={() => setForm((prev) => ({ ...prev, type: 'SHORT_ANSWER' }))}
                  className={`px-3 py-1 rounded-lg text-xs font-semibold cursor-pointer ${
                    form.type === 'SHORT_ANSWER' ? 'bg-[var(--primary)] text-white' : 'text-[var(--text-muted)]'
                  }`}
                >
                  {t('questions.type_short')}
                </button>
              </div>
            </div>
          </div>

          <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-3">
            <div className="space-y-1">
              <label className="text-xs text-[var(--text-muted)]">{t('filters.field')}</label>
              <div className="flex items-center gap-1.5">
                <select
                  className="glass-input flex-1 min-w-0"
                  value={form.fieldId}
                  disabled={isFieldLocked}
                  onChange={(e) => {
                    const next = availableFields.find((f) => f.id === Number(e.target.value));
                    setForm({
                      ...form,
                      fieldId: e.target.value,
                      subjectId: String(next?.subjects?.[0]?.id || ''),
                      groupId: '',
                    });
                  }}
                  required
                >
                  {availableFields.map((f) => (
                    <option key={f.id} value={f.id}>
                      {formatFieldLabel(f, isRtl)}
                    </option>
                  ))}
                </select>
                {canCreateField && (
                  <button
                    type="button"
                    onClick={openCreateField}
                    title={t('questions.create_field')}
                    className="glass-button !p-2.5 shrink-0"
                  >
                    <BookPlus className="w-4 h-4 text-sky-400" />
                  </button>
                )}
              </div>
            </div>

            <div className="space-y-1">
              <label className="text-xs text-[var(--text-muted)]">{t('exam.select_subjects')}</label>
              <div className="flex items-center gap-1.5">
                <select
                  className="glass-input flex-1 min-w-0"
                  value={form.subjectId}
                  onChange={(e) => setForm({ ...form, subjectId: e.target.value })}
                  required
                >
                  {(!activeFieldObj?.subjects || activeFieldObj.subjects.length === 0) && (
                    <option value="">—</option>
                  )}
                  {activeFieldObj?.subjects?.map((s) => (
                    <option key={s.id} value={s.id}>
                      {isRtl ? s.nameFa : s.nameEn}
                    </option>
                  ))}
                </select>
                {canManageSubjects && activeFieldObj && (
                  <button
                    type="button"
                    onClick={() => openCreateSubject(activeFieldObj.id)}
                    title={t('questions.create_subject')}
                    className="glass-button !p-2.5 shrink-0"
                  >
                    <Plus className="w-4 h-4 text-[var(--primary)]" />
                  </button>
                )}
              </div>
            </div>

            <div className="space-y-1">
              <label className="text-xs text-[var(--text-muted)]">{t('questions.group_label')}</label>
              <div className="flex items-center gap-1.5">
                <select
                  className="glass-input flex-1 min-w-0"
                  value={form.groupId}
                  onChange={(e) => setForm({ ...form, groupId: e.target.value })}
                >
                  <option value="">{t('questions.ungrouped')}</option>
                  {groups
                    .filter((g) => !form.fieldId || g.fieldId === Number(form.fieldId))
                    .map((g) => (
                      <option key={g.id} value={g.id}>
                        {isRtl ? g.titleFa : g.titleEn} ({g.year})
                      </option>
                    ))}
                </select>
                <button
                  type="button"
                  onClick={openCreateGroup}
                  title={t('questions.create_group')}
                  className="glass-button !p-2.5 shrink-0"
                >
                  <FolderPlus className="w-4 h-4 text-amber-400" />
                </button>
              </div>
            </div>

            <div className="space-y-1">
              <label className="text-xs text-[var(--text-muted)]">{t('exam.select_difficulty')}</label>
              <select
                className="glass-input"
                value={form.difficulty}
                onChange={(e) => setForm({ ...form, difficulty: e.target.value })}
              >
                <option value="EASY">{t('exam.EASY')}</option>
                <option value="MEDIUM">{t('exam.MEDIUM')}</option>
                <option value="HARD">{t('exam.HARD')}</option>
              </select>
            </div>

            <div className="space-y-1">
              <label className="text-xs text-[var(--text-muted)]">{t('questions.year')}</label>
              <input
                type="number"
                min="1370"
                max="1420"
                className="glass-input"
                value={form.year}
                onChange={(e) => setForm({ ...form, year: e.target.value })}
                required
              />
            </div>

            <div className="space-y-1">
              <label className="text-xs text-[var(--text-muted)]">{t('status')}</label>
              <select
                className="glass-input"
                value={form.status}
                onChange={(e) => setForm({ ...form, status: e.target.value })}
              >
                <option value="PUBLISHED">{t('questions.status_published')}</option>
                <option value="DRAFT">{t('questions.status_draft')}</option>
                {editingQuestionId && <option value="ARCHIVED">{t('questions.status_archived')}</option>}
              </select>
            </div>
          </div>

          <div className="grid lg:grid-cols-2 gap-3">
            <textarea
              rows={3}
              className="glass-input"
              placeholder="صورت سوال (فارسی)..."
              value={form.textFa}
              onChange={(e) => setForm({ ...form, textFa: e.target.value })}
              required
            />
            <textarea
              rows={3}
              dir="ltr"
              className="glass-input"
              placeholder={t('questions.text_en_optional')}
              value={form.textEn}
              onChange={(e) => setForm({ ...form, textEn: e.target.value })}
            />
          </div>

          {form.type === 'MCQ' ? (
            <>
              <div className="grid sm:grid-cols-2 gap-3">
                <input
                  className="glass-input"
                  placeholder="Option A / گزینه الف"
                  value={form.optionA}
                  onChange={(e) => setForm({ ...form, optionA: e.target.value })}
                  required
                />
                <input
                  className="glass-input"
                  placeholder="Option B / گزینه ب"
                  value={form.optionB}
                  onChange={(e) => setForm({ ...form, optionB: e.target.value })}
                  required
                />
                <input
                  className="glass-input"
                  placeholder="Option C / گزینه ج"
                  value={form.optionC}
                  onChange={(e) => setForm({ ...form, optionC: e.target.value })}
                  required
                />
                <input
                  className="glass-input"
                  placeholder="Option D / گزینه د"
                  value={form.optionD}
                  onChange={(e) => setForm({ ...form, optionD: e.target.value })}
                  required
                />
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
            </>
          ) : (
            <div className="grid sm:grid-cols-3 gap-3">
              <textarea
                rows={3}
                className="glass-input sm:col-span-2"
                placeholder={t('questions.sample_answer_fa')}
                value={form.sampleAnswerFa}
                onChange={(e) => setForm({ ...form, sampleAnswerFa: e.target.value })}
              />
              <input
                className="glass-input h-fit"
                placeholder={t('questions.source')}
                value={form.sourceRef}
                onChange={(e) => setForm({ ...form, sourceRef: e.target.value })}
              />
            </div>
          )}

          <div className="grid lg:grid-cols-2 gap-3">
            <textarea
              rows={3}
              className="glass-input"
              placeholder={t('questions.explanation_fa')}
              value={form.explanationFa}
              onChange={(e) => setForm({ ...form, explanationFa: e.target.value })}
              required
            />
            <textarea
              rows={3}
              dir="ltr"
              className="glass-input"
              placeholder={t('questions.explanation_en_optional')}
              value={form.explanationEn}
              onChange={(e) => setForm({ ...form, explanationEn: e.target.value })}
            />
          </div>

          <div className="flex flex-wrap items-center gap-2 pt-2">
            <button type="submit" disabled={busy} className="glass-button primary">
              <Save className="w-4 h-4" />
              <span>{t('save')}</span>
            </button>
            <button
              type="button"
              disabled={busy}
              onClick={(e) => handleSaveQuestion(e, true)}
              className="glass-button"
            >
              <Database className="w-4 h-4 text-[var(--primary)]" />
              <span>{t('questions.save_and_view_bank')}</span>
            </button>
          </div>
        </form>
      )}

      {/* TAB 2: Bulk Import */}
      {tab === 'import' && canImport && (
        <form onSubmit={handleBulkImport} className="glass-panel-elevated p-5 sm:p-6 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-[var(--glass-border-strong)]">
            <h2 className="font-bold text-base flex items-center gap-2">
              <FileSpreadsheet className="w-4 h-4 text-sky-400" />
              <span>{t('questions.bulk_import')}</span>
            </h2>
            <label className="glass-button !py-1.5 !px-3 text-xs cursor-pointer">
              <Upload className="w-3.5 h-3.5" />
              <span>{t('questions.upload_file')}</span>
              <input type="file" accept=".json,.csv,.txt" onChange={handleImportFile} className="hidden" />
            </label>
          </div>

          <div className="grid sm:grid-cols-3 gap-3">
            <select
              className="glass-input"
              value={importFieldId}
              disabled={isFieldLocked}
              onChange={(e) => {
                const next = availableFields.find((f) => f.id === Number(e.target.value));
                setImportFieldId(e.target.value);
                setImportSubjectId(String(next?.subjects?.[0]?.id || ''));
                setImportGroupId('');
              }}
            >
              {availableFields.map((f) => (
                <option key={f.id} value={f.id}>
                  {formatFieldLabel(f, isRtl)}
                </option>
              ))}
            </select>
            <select
              className="glass-input"
              value={importSubjectId}
              onChange={(e) => setImportSubjectId(e.target.value)}
            >
              {importFieldObj?.subjects?.map((s) => (
                <option key={s.id} value={s.id}>
                  {isRtl ? s.nameFa : s.nameEn}
                </option>
              ))}
            </select>
            <select
              className="glass-input"
              value={importGroupId}
              onChange={(e) => setImportGroupId(e.target.value)}
            >
              <option value="">{t('questions.ungrouped')}</option>
              {groups
                .filter((g) => !importFieldId || g.fieldId === Number(importFieldId))
                .map((g) => (
                  <option key={g.id} value={g.id}>
                    {isRtl ? g.titleFa : g.titleEn} ({g.year})
                  </option>
                ))}
            </select>
          </div>

          <textarea
            rows={10}
            dir="ltr"
            className="glass-input font-mono text-xs"
            placeholder='[{"fieldId":1,"subjectId":1,"type":"MCQ","textFa":"...","optionA":"...","optionB":"...","optionC":"...","optionD":"...","correctOption":"A","explanationFa":"...","difficulty":"MEDIUM","year":1405}]'
            value={importText}
            onChange={(e) => setImportText(e.target.value)}
            required
          />

          <button type="submit" disabled={busy || !importText.trim()} className="glass-button primary">
            <FileSpreadsheet className="w-4 h-4" />
            <span>{t('create')}</span>
          </button>
        </form>
      )}

      {/* TAB 4: Official Exam Designer (Pool Rule + Duration + Schedule + Embargo) */}
      {tab === 'official_exam' && canDesignOfficialExam && (
        <OfficialExamDesignerTab
          fields={availableFields}
          groups={groups}
          defaultFieldId={user?.fieldId || availableFields[0]?.id || ''}
        />
      )}

      {/* TAB 3: Structure Management (Full CRUD for Fields, Subjects, Question Groups) */}
      {tab === 'structure' && (
        <div className="space-y-4">
          {!isFieldLocked && (
            <div className="glass-panel p-4 flex flex-wrap items-center justify-between gap-3">
              <div className="flex flex-wrap items-center gap-2">
                <span className="text-xs font-semibold text-[var(--text-muted)]">{t('filters.field')}:</span>
                <select
                  className="glass-input !w-auto !py-1.5 text-xs sm:text-sm"
                  value={structFieldFilter}
                  onChange={(e) => setStructFieldFilter(e.target.value)}
                >
                  <option value="">{t('questions.all_fields')}</option>
                  {availableFields.map((f) => (
                    <option key={f.id} value={f.id}>
                      {formatFieldLabel(f, isRtl)}
                    </option>
                  ))}
                </select>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                {canCreateField && (
                  <button type="button" onClick={openCreateField} className="glass-button primary !py-1.5 !px-3 text-xs">
                    <BookPlus className="w-3.5 h-3.5" />
                    <span>{t('questions.create_field')}</span>
                  </button>
                )}
                <button type="button" onClick={openCreateGroup} className="glass-button !py-1.5 !px-3 text-xs">
                  <FolderPlus className="w-3.5 h-3.5 text-amber-400" />
                  <span>{t('questions.create_group')}</span>
                </button>
              </div>
            </div>
          )}

          {/* Fields & Codes Section */}
          <div className="glass-panel p-5 space-y-3">
            <h2 className="font-bold text-sm sm:text-base flex items-center gap-2">
              <BookOpen className="w-4 h-4 text-sky-400" />
              <span>{t('questions.fields_section')}</span>
            </h2>
            <div className="grid md:grid-cols-2 gap-3">
              {filteredStructFields.map((f) => (
                <div key={f.id} className="glass-card-subtle p-4 space-y-3">
                  <div className="flex items-start justify-between gap-2">
                    <div className="space-y-1 min-w-0">
                      <div className="font-bold text-sm">{formatFieldLabel(f, isRtl)}</div>
                      <div className="text-xs text-[var(--text-muted)]" dir="ltr">
                        {f.nameEn} • code: {f.code || '—'}
                      </div>
                      <div className="text-[11px] text-[var(--text-soft)]">
                        {t('questions.counts_summary', {
                          questions: f.counts?.questions || 0,
                          groups: f.counts?.questionGroups || 0,
                          exams: f.counts?.exams || 0,
                        })}
                      </div>
                    </div>

                    {canCreateField && (
                      <div className="flex items-center gap-1.5 shrink-0">
                        <button
                          type="button"
                          onClick={() => openEditField(f)}
                          className="glass-button !p-2"
                          title={t('edit')}
                        >
                          <Pencil className="w-3.5 h-3.5 text-[var(--primary)]" />
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            setDeleteError('');
                            setDeleteMode('archive');
                            setDeleteStep(1);
                            setDeleteWithQuestions(true);
                            setConfirmDelete({ kind: 'field', item: f });
                          }}
                          className="glass-button !p-2 text-red-500"
                          title={t('delete')}
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    )}
                  </div>

                  {/* Subjects nested inside their Field */}
                  <div className="pt-2.5 border-t border-[var(--glass-border-strong)] space-y-2">
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-[11px] font-semibold text-[var(--text-muted)]">
                        {t('questions.subjects_section')} ({f.subjects?.length || 0})
                      </span>
                      {canManageSubjects && (
                        <button
                          type="button"
                          onClick={() => openCreateSubject(f.id)}
                          className="text-[11px] font-semibold text-[var(--primary)] inline-flex items-center gap-1 hover:underline cursor-pointer"
                        >
                          <Plus className="w-3 h-3" />
                          <span>{t('questions.create_subject')}</span>
                        </button>
                      )}
                    </div>

                    {(f.subjects || []).length === 0 ? (
                      <div className="text-xs text-[var(--text-soft)]">{t('no_data')}</div>
                    ) : (
                      <div className="space-y-1.5">
                        {f.subjects.map((s) => (
                          <div
                            key={s.id}
                            className="flex items-center justify-between gap-2 px-3 py-2 rounded-lg bg-slate-500/10 text-xs"
                          >
                            <div className="min-w-0">
                              <span className="font-semibold">{isRtl ? s.nameFa : s.nameEn}</span>
                              <span className="text-[var(--text-muted)] ms-2">
                                {t('questions.subject_coeff')}: {s.coefficient} • {s.totalQuestionCount ?? s.questionCount ?? 0}{' '}
                                {t('exam.questions_unit')}
                              </span>
                            </div>
                            <div className="flex items-center gap-1 shrink-0">
                              {canManageSubjects && (
                                <button
                                  type="button"
                                  onClick={() => openEditSubject(s, f.id)}
                                  className="p-1.5 rounded-md hover:bg-white/10 text-[var(--primary)] cursor-pointer"
                                  title={t('edit')}
                                >
                                  <Pencil className="w-3.5 h-3.5" />
                                </button>
                              )}
                              {canDelete && (
                                <button
                                  type="button"
                                  onClick={() => {
                                    setDeleteError('');
                                    setDeleteMode('archive');
                                    setDeleteStep(1);
                                    setDeleteWithQuestions(true);
                                    setConfirmDelete({ kind: 'subject', item: s });
                                  }}
                                  className="p-1.5 rounded-md hover:bg-red-500/15 text-red-500 cursor-pointer"
                                  title={t('delete')}
                                >
                                  <Trash2 className="w-3.5 h-3.5" />
                                </button>
                              )}
                            </div>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                </div>
              ))}
            </div>
          </div>

          {/* Question Groups / Cohorts Section */}
          <div className="glass-panel p-5 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h2 className="font-bold text-sm sm:text-base flex items-center gap-2">
                <Layers className="w-4 h-4 text-amber-400" />
                <span>{t('questions.groups_title')}</span>
              </h2>
              <button type="button" onClick={openCreateGroup} className="glass-button !py-1.5 !px-3 text-xs">
                <FolderPlus className="w-3.5 h-3.5 text-amber-400" />
                <span>{t('questions.create_group')}</span>
              </button>
            </div>

            {filteredStructGroups.length === 0 ? (
              <div className="text-xs text-[var(--text-muted)]">{t('no_data')}</div>
            ) : (
              <div className="grid md:grid-cols-2 lg:grid-cols-3 gap-3">
                {filteredStructGroups.map((g) => (
                  <div key={g.id} className="glass-card-subtle p-4 flex flex-col justify-between gap-3">
                    <div className="space-y-1">
                      <div className="font-bold text-sm">{isRtl ? g.titleFa : g.titleEn}</div>
                      <div className="text-xs text-sky-400">{formatFieldLabel(g.field, isRtl)}</div>
                      <div className="text-[11px] text-[var(--text-muted)]">
                        {isRtl ? g.examDateLabelFa || g.year : g.examDateLabelEn || g.year} • {g._count?.questions || 0}{' '}
                        {t('exam.questions_unit')} • {g._count?.exams || 0} {t('menu.exams')}
                      </div>
                    </div>
                    <div className="flex items-center justify-end gap-1.5 pt-2 border-t border-[var(--glass-border-strong)]">
                      {hasPermission('questions.update') && (
                        <button
                          type="button"
                          onClick={() => openEditGroup(g)}
                          className="glass-button !py-1.5 !px-2.5 text-xs"
                        >
                          <Pencil className="w-3.5 h-3.5 text-[var(--primary)]" />
                          <span>{t('edit')}</span>
                        </button>
                      )}
                      {canDelete && (
                        <button
                          type="button"
                          onClick={() => {
                            setDeleteError('');
                            setDeleteMode('archive');
                            setDeleteStep(1);
                            setDeleteWithQuestions(false);
                            setConfirmDelete({ kind: 'group', item: g });
                          }}
                          className="glass-button !py-1.5 !px-2.5 text-xs text-red-500"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                          <span>{t('delete')}</span>
                        </button>
                      )}
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}

      {/* Field Create/Edit Modal */}
      <GlassModal
        open={Boolean(fieldModal)}
        title={fieldModal?.mode === 'edit' ? t('questions.edit_field') : t('questions.create_field')}
        onClose={() => {
          if (!busy) setFieldModal(null);
        }}
      >
        <form onSubmit={handleSubmitField} className="space-y-3">
          {fieldError && (
            <div className="p-2.5 rounded-xl bg-red-500/15 border border-red-500/30 text-red-500 text-xs">
              {fieldError}
            </div>
          )}
          <div className="space-y-1">
            <label className="text-xs text-[var(--text-muted)]">{t('questions.field_code')}</label>
            <input
              dir="ltr"
              className="glass-input"
              placeholder={t('questions.field_code_placeholder')}
              value={fieldForm.code}
              onChange={(e) => setFieldForm({ ...fieldForm, code: e.target.value })}
              required
              autoFocus
            />
          </div>
          <div className="space-y-1">
            <label className="text-xs text-[var(--text-muted)]">{t('questions.field_name_fa')}</label>
            <input
              className="glass-input"
              value={fieldForm.nameFa}
              onChange={(e) => setFieldForm({ ...fieldForm, nameFa: e.target.value })}
              minLength={2}
              required
            />
          </div>
          <div className="space-y-1">
            <label className="text-xs text-[var(--text-muted)]">{t('questions.field_name_en')}</label>
            <input
              dir="ltr"
              className="glass-input"
              value={fieldForm.nameEn}
              onChange={(e) => setFieldForm({ ...fieldForm, nameEn: e.target.value })}
              minLength={2}
              required
            />
          </div>
          {fieldModal?.mode === 'create' && (
            <div className="pt-2 border-t border-[var(--glass-border-strong)] space-y-2">
              <input
                className="glass-input"
                placeholder={t('questions.initial_subject_fa')}
                value={fieldForm.initialSubjectFa}
                onChange={(e) => setFieldForm({ ...fieldForm, initialSubjectFa: e.target.value })}
              />
              <div className="grid grid-cols-3 gap-2">
                <input
                  dir="ltr"
                  className="glass-input col-span-2"
                  placeholder={t('questions.initial_subject_en')}
                  value={fieldForm.initialSubjectEn}
                  onChange={(e) => setFieldForm({ ...fieldForm, initialSubjectEn: e.target.value })}
                />
                <input
                  type="number"
                  min="1"
                  max="10"
                  className="glass-input"
                  placeholder={t('questions.subject_coeff')}
                  value={fieldForm.initialSubjectCoefficient}
                  onChange={(e) => setFieldForm({ ...fieldForm, initialSubjectCoefficient: e.target.value })}
                />
              </div>
            </div>
          )}
          <div className="flex items-center justify-end gap-2 pt-2">
            <button type="button" disabled={busy} onClick={() => setFieldModal(null)} className="glass-button">
              {t('cancel')}
            </button>
            <button type="submit" disabled={busy} className="glass-button primary">
              {t('save')}
            </button>
          </div>
        </form>
      </GlassModal>

      {/* Subject Create/Edit Modal */}
      <GlassModal
        open={Boolean(subjectModal)}
        title={subjectModal?.mode === 'edit' ? t('questions.edit_subject') : t('questions.create_subject')}
        onClose={() => {
          if (!busy) setSubjectModal(null);
        }}
      >
        <form onSubmit={handleSubmitSubject} className="space-y-3">
          {subjectError && (
            <div className="p-2.5 rounded-xl bg-red-500/15 border border-red-500/30 text-red-500 text-xs">
              {subjectError}
            </div>
          )}
          <input
            className="glass-input"
            placeholder={t('questions.subject_name_fa')}
            value={subjectForm.nameFa}
            onChange={(e) => setSubjectForm({ ...subjectForm, nameFa: e.target.value })}
            minLength={2}
            required
            autoFocus
          />
          <input
            dir="ltr"
            className="glass-input"
            placeholder={t('questions.subject_name_en')}
            value={subjectForm.nameEn}
            onChange={(e) => setSubjectForm({ ...subjectForm, nameEn: e.target.value })}
          />
          <div className="grid grid-cols-2 gap-2">
            <input
              type="number"
              min="1"
              max="10"
              className="glass-input"
              placeholder={t('questions.subject_coeff')}
              value={subjectForm.coefficient}
              onChange={(e) => setSubjectForm({ ...subjectForm, coefficient: e.target.value })}
              required
            />
            <input
              type="number"
              min="1"
              max="100"
              className="glass-input"
              placeholder={t('exam.question_count')}
              value={subjectForm.defaultQuestionCount}
              onChange={(e) => setSubjectForm({ ...subjectForm, defaultQuestionCount: e.target.value })}
              required
            />
          </div>
          <div className="flex items-center justify-end gap-2 pt-2">
            <button type="button" disabled={busy} onClick={() => setSubjectModal(null)} className="glass-button">
              {t('cancel')}
            </button>
            <button type="submit" disabled={busy} className="glass-button primary">
              {t('save')}
            </button>
          </div>
        </form>
      </GlassModal>

      {/* Group Create/Edit Modal */}
      <GlassModal
        open={Boolean(groupModal)}
        title={groupModal?.mode === 'edit' ? t('questions.edit_group') : t('questions.create_group')}
        onClose={() => {
          if (!busy) setGroupModal(null);
        }}
      >
        <form onSubmit={handleSubmitGroup} className="space-y-3">
          {groupError && (
            <div className="p-2.5 rounded-xl bg-red-500/15 border border-red-500/30 text-red-500 text-xs">
              {groupError}
            </div>
          )}
          <div className="grid grid-cols-3 gap-2">
            <select
              className="glass-input col-span-2"
              value={groupForm.fieldId}
              disabled={isFieldLocked}
              onChange={(e) => setGroupForm({ ...groupForm, fieldId: e.target.value })}
              required
            >
              {availableFields.map((f) => (
                <option key={f.id} value={f.id}>
                  {formatFieldLabel(f, isRtl)}
                </option>
              ))}
            </select>
            <input
              type="number"
              min="1370"
              max="1420"
              className="glass-input"
              placeholder={t('questions.year')}
              value={groupForm.year}
              onChange={(e) => setGroupForm({ ...groupForm, year: e.target.value })}
              required
            />
          </div>
          <input
            className="glass-input"
            placeholder="عنوان فارسی گروه"
            value={groupForm.titleFa}
            onChange={(e) => setGroupForm({ ...groupForm, titleFa: e.target.value })}
            required
          />
          <input
            dir="ltr"
            className="glass-input"
            placeholder="English Group Title"
            value={groupForm.titleEn}
            onChange={(e) => setGroupForm({ ...groupForm, titleEn: e.target.value })}
            required
          />
          <div className="grid grid-cols-2 gap-2">
            <input
              className="glass-input"
              placeholder={t('questions.date_label_fa')}
              value={groupForm.examDateLabelFa}
              onChange={(e) => setGroupForm({ ...groupForm, examDateLabelFa: e.target.value })}
            />
            <input
              dir="ltr"
              className="glass-input"
              placeholder={t('questions.date_label_en')}
              value={groupForm.examDateLabelEn}
              onChange={(e) => setGroupForm({ ...groupForm, examDateLabelEn: e.target.value })}
            />
          </div>
          <div className="flex items-center justify-end gap-2 pt-2">
            <button type="button" disabled={busy} onClick={() => setGroupModal(null)} className="glass-button">
              {t('cancel')}
            </button>
            <button type="submit" disabled={busy} className="glass-button primary">
              {t('save')}
            </button>
          </div>
        </form>
      </GlassModal>

      {/* Confirm Archive / Physical Delete Field / Subject / Group Modal */}
      <GlassModal
        open={Boolean(confirmDelete)}
        title={
          deleteStep === 2
            ? t('archive.physical_delete_title')
            : deleteMode === 'permanent'
              ? t('archive.step_badge', { step: 1 })
              : t('archive.archive_stage_title')
        }
        onClose={() => {
          if (!busy) {
            setConfirmDelete(null);
            setDeleteStep(1);
          }
        }}
      >
        <div className="space-y-3">
          {deleteError && (
            <div dir="auto" className="p-2.5 rounded-xl bg-red-500/15 border border-red-500/30 text-red-500 text-xs">
              {deleteError}
            </div>
          )}

          {deleteStep === 2 ? (
            <div className="p-3 rounded-xl bg-red-500/15 border border-red-500/35 text-red-500 text-xs leading-relaxed">
              {t('archive.physical_delete_desc')}
            </div>
          ) : (
            <>
              <p className="text-sm text-[var(--text-muted)]">
                {confirmDelete?.kind === 'field'
                  ? t('questions.confirm_delete_field', { title: formatFieldLabel(confirmDelete.item, isRtl) })
                  : confirmDelete?.kind === 'subject'
                    ? t('questions.confirm_delete_subject', {
                        title: isRtl ? confirmDelete.item.nameFa : confirmDelete.item.nameEn,
                      })
                    : t('questions.confirm_delete_group', {
                        title: isRtl ? confirmDelete?.item?.titleFa : confirmDelete?.item?.titleEn,
                      })}
              </p>

              {user?.isAdmin ? (
                <div className="space-y-1">
                  <label className="text-xs text-[var(--text-muted)]">{t('archive.action_mode')}</label>
                  <select
                    className="glass-input"
                    value={deleteMode}
                    onChange={(e) => {
                      setDeleteMode(e.target.value);
                      setDeleteStep(1);
                    }}
                  >
                    <option value="archive">{t('archive.mode_archive')}</option>
                    <option value="permanent">{t('archive.mode_permanent')}</option>
                  </select>
                </div>
              ) : (
                <div className="p-2.5 rounded-xl bg-amber-500/10 border border-amber-500/25 text-xs text-amber-500">
                  {t('archive.designer_rule_note')}
                </div>
              )}

              {deleteMode === 'archive' && (
                <>
                  <div className="space-y-1">
                    <label className="text-xs text-[var(--text-muted)]">{t('archive.retention_period')}</label>
                    <select
                      className="glass-input"
                      value={deleteRetentionDays}
                      onChange={(e) => setDeleteRetentionDays(Number(e.target.value))}
                    >
                      <option value={7}>{t('archive.days_option', { count: 7 })}</option>
                      <option value={10}>{t('archive.days_option', { count: 10 })}</option>
                      <option value={14}>{t('archive.days_option', { count: 14 })}</option>
                    </select>
                  </div>
                  <label className="flex items-start gap-2 text-xs text-[var(--text-muted)] cursor-pointer p-2.5 rounded-xl bg-amber-500/10 border border-amber-500/20">
                    <input
                      type="checkbox"
                      checked={deleteWithQuestions}
                      onChange={(e) => setDeleteWithQuestions(e.target.checked)}
                      className="mt-0.5 accent-amber-500"
                    />
                    <span>
                      {confirmDelete?.kind === 'field'
                        ? t('archive.cascade_field')
                        : confirmDelete?.kind === 'subject'
                          ? t('archive.cascade_subject')
                          : t('archive.cascade_group')}
                    </span>
                  </label>
                </>
              )}
            </>
          )}

          <div className="flex items-center justify-end gap-2 pt-2">
            <button
              type="button"
              disabled={busy}
              onClick={() => {
                setConfirmDelete(null);
                setDeleteStep(1);
              }}
              className="glass-button"
            >
              {t('cancel')}
            </button>
            <button
              type="button"
              disabled={busy}
              onClick={handleConfirmDeleteEntity}
              className={`glass-button ${
                deleteMode === 'permanent'
                  ? '!bg-red-600 !text-white !border-red-500 hover:!bg-red-700'
                  : 'primary'
              }`}
            >
              <Trash2 className="w-4 h-4" />
              <span>
                {deleteStep === 2
                  ? t('archive.confirm_permanent_btn')
                  : deleteMode === 'permanent'
                    ? t('archive.proceed_final_warning')
                    : t('archive.send_to_archive')}
              </span>
            </button>
          </div>
        </div>
      </GlassModal>
    </AppShell>
  );
}
