import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import {
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  FileSpreadsheet,
  FolderCog,
  LayoutGrid,
  Layers,
  List,
  Pencil,
  Plus,
  RotateCcw,
  Sparkles,
  Trash2,
  X,
} from 'lucide-react';
import AppShell from '../../components/layout/AppShell';
import GlassModal from '../../components/common/GlassModal';
import { useAuth } from '../../context/AuthContext';
import { useTheme } from '../../context/themecontext';
import { Link, useNavigate } from '../../lib/router';
import { apiRequest } from '../../services/api';
import { translateApiError } from '../../utils/errorMessages';
import { formatFieldLabel } from './questionUtils';

export default function QuestionBankPage() {
  const { t } = useTranslation();
  const { user, hasPermission } = useAuth();
  const { isRtl } = useTheme();
  const navigate = useNavigate();

  const [fields, setFields] = useState([]);
  const [groups, setGroups] = useState([]);
  const [questions, setQuestions] = useState([]);
  const [totalCount, setTotalCount] = useState(0);
  const [selectedIds, setSelectedIds] = useState([]);
  const [collapsedBuckets, setCollapsedBuckets] = useState({});

  const isFieldLocked = Boolean(user && !user.isAdmin && user.fieldId);
  const [filterField, setFilterField] = useState(isFieldLocked ? String(user.fieldId) : '');
  const [filterGroup, setFilterGroup] = useState('');
  const [filterYear, setFilterYear] = useState('');
  const [filterStatus, setFilterStatus] = useState('ACTIVE'); // 'ACTIVE' | 'ALL' | 'PUBLISHED' | 'DRAFT' | 'ARCHIVED'
  const [search, setSearch] = useState('');
  const [viewMode, setViewMode] = useState('grouped'); // 'grouped' | 'flat'

  // Modals
  const [deleteTarget, setDeleteTarget] = useState(null);
  const [deleteMode, setDeleteMode] = useState('archive'); // 'archive' | 'permanent'
  const [deleteStep, setDeleteStep] = useState(1); // 1 or 2 (irreversible warning)
  const [deleteRetentionDays, setDeleteRetentionDays] = useState(14);
  const [deleteError, setDeleteError] = useState('');
  const [deleteBusy, setDeleteBusy] = useState(false);
  const [showCleanupModal, setShowCleanupModal] = useState(false);
  const [cleanupMode, setCleanupMode] = useState('year'); // 'selected' | 'year' | 'group' | 'archived'
  const [cleanupAction, setCleanupAction] = useState('archive'); // 'archive' | 'permanent'
  const [cleanupRetentionDays, setCleanupRetentionDays] = useState(14);
  const [cleanupYear, setCleanupYear] = useState('1403');
  const [cleanupGroupId, setCleanupGroupId] = useState('');
  const [cleanupFieldId, setCleanupFieldId] = useState('');
  const [cleanupBusy, setCleanupBusy] = useState(false);
  const [cleanupError, setCleanupError] = useState('');

  const [showExamModal, setShowExamModal] = useState(false);
  const [examBusy, setExamBusy] = useState(false);
  const [examError, setExamError] = useState('');
  const [examForm, setExamForm] = useState({
    titleFa: '',
    titleEn: '',
    questionGroupId: '',
    fieldId: '',
    durationMinutes: 45,
    negativeRatio: 3,
    examDateLabelFa: '',
    examDateLabelEn: '',
    preRegistrationOpen: true,
  });

  const [loading, setLoading] = useState(false);
  const [statusMsg, setStatusMsg] = useState('');
  const [error, setError] = useState('');

  const loadTaxonomy = useCallback(() => {
    apiRequest('/api/exams/taxonomy')
      .then((res) => setFields(res.fields || []))
      .catch(() => {});
  }, []);

  const loadGroups = useCallback(() => {
    const params = new URLSearchParams();
    if (filterField) params.set('fieldId', filterField);
    apiRequest(`/api/questions/groups?${params.toString()}`)
      .then((res) => setGroups(res.groups || []))
      .catch(() => setGroups([]));
  }, [filterField]);

  const loadQuestions = useCallback(() => {
    setLoading(true);
    const params = new URLSearchParams();
    params.set('limit', '100');
    if (filterField) params.set('fieldId', filterField);
    if (filterGroup) params.set('groupId', filterGroup);
    if (filterYear.trim()) params.set('year', filterYear.trim());
    if (search.trim()) params.set('search', search.trim());
    if (filterStatus === 'ACTIVE') {
      params.set('excludeArchived', 'true');
    } else if (filterStatus !== 'ALL') {
      params.set('status', filterStatus);
    }

    apiRequest(`/api/questions?${params.toString()}`)
      .then((res) => {
        setQuestions(res.items || []);
        setTotalCount(Number(res.total || 0));
      })
      .catch((err) => setError(translateApiError(err, t)))
      .finally(() => setLoading(false));
  }, [filterField, filterGroup, filterYear, filterStatus, search]);

  useEffect(() => {
    loadTaxonomy();
  }, [loadTaxonomy]);

  useEffect(() => {
    if (user && !user.isAdmin && user.fieldId) {
      setFilterField(String(user.fieldId));
      setCleanupFieldId(String(user.fieldId));
    }
  }, [user]);

  useEffect(() => {
    loadGroups();
  }, [loadGroups]);

  useEffect(() => {
    loadQuestions();
  }, [loadQuestions]);

  const availableFields = isFieldLocked
    ? fields.filter((f) => f.id === Number(user.fieldId))
    : fields;

  const selectedFieldObj = filterField
    ? availableFields.find((f) => String(f.id) === String(filterField))
    : null;
  const selectedGroupObj = filterGroup && filterGroup !== 'none'
    ? groups.find((g) => String(g.id) === String(filterGroup))
    : null;

  const hasActiveFilters = Boolean(
    (!isFieldLocked && filterField) ||
      filterGroup ||
      filterYear.trim() ||
      filterStatus !== 'ACTIVE' ||
      search.trim(),
  );

  const clearAllFilters = () => {
    if (!isFieldLocked) setFilterField('');
    setFilterGroup('');
    setFilterYear('');
    setFilterStatus('ACTIVE');
    setSearch('');
  };

  // Group visible questions by Field + Group (so the bank feels structured and clean)
  const questionBuckets = useMemo(() => {
    const map = new Map();
    for (const q of questions) {
      const fId = q.field?.id || 0;
      const gId = q.group?.id || 0;
      const key = `${fId}:${gId}`;
      if (!map.has(key)) {
        map.set(key, {
          key,
          field: q.field,
          group: q.group,
          items: [],
          years: new Set(),
        });
      }
      const bucket = map.get(key);
      bucket.items.push(q);
      if (q.year) bucket.years.add(q.year);
    }
    return Array.from(map.values()).sort((a, b) => {
      const fDiff = (a.field?.id || 0) - (b.field?.id || 0);
      if (fDiff !== 0) return fDiff;
      return (b.group?.year || 0) - (a.group?.year || 0);
    });
  }, [questions]);

  const toggleSelectAllVisible = () => {
    const visibleIds = questions.map((q) => q.id);
    const allSelected = visibleIds.length > 0 && visibleIds.every((id) => selectedIds.includes(id));
    if (allSelected) {
      setSelectedIds((prev) => prev.filter((id) => !visibleIds.includes(id)));
    } else {
      setSelectedIds((prev) => Array.from(new Set([...prev, ...visibleIds])));
    }
  };

  const handleConfirmDeleteSingle = async () => {
    if (!deleteTarget || deleteBusy) return;
    if (deleteMode === 'permanent' && user?.isAdmin && deleteStep === 1) {
      setDeleteStep(2);
      return;
    }
    setDeleteBusy(true);
    setDeleteError('');
    setError('');
    setStatusMsg('');
    try {
      const qs =
        deleteMode === 'permanent'
          ? 'mode=permanent'
          : `mode=archive&retentionDays=${deleteRetentionDays}`;
      await apiRequest(`/api/questions/${deleteTarget.id}?${qs}`, { method: 'DELETE' });
      setDeleteTarget(null);
      setDeleteStep(1);
      setSelectedIds((prev) => prev.filter((id) => id !== deleteTarget.id));
      setStatusMsg(
        deleteMode === 'permanent'
          ? `✓ ${t('archive.purged_ok')}`
          : `✓ ${t('archive.archived_ok', { days: deleteRetentionDays })}`,
      );
      loadQuestions();
      loadGroups();
      loadTaxonomy();
    } catch (err) {
      setDeleteError(translateApiError(err, t));
    } finally {
      setDeleteBusy(false);
    }
  };

  const openCleanupModal = (preset = {}) => {
    setCleanupError('');
    setCleanupAction('archive');
    setCleanupMode(preset.mode || (selectedIds.length > 0 ? 'selected' : 'year'));
    if (preset.year) setCleanupYear(String(preset.year));
    if (preset.groupId !== undefined) setCleanupGroupId(String(preset.groupId));
    setCleanupFieldId(isFieldLocked ? String(user.fieldId) : preset.fieldId !== undefined ? String(preset.fieldId) : filterField || '');
    setShowCleanupModal(true);
  };

  const handleRunBulkCleanup = async (e) => {
    e.preventDefault();
    if (cleanupBusy) return;
    setCleanupError('');
    setError('');
    setStatusMsg('');

    const payload = {
      mode: user?.isAdmin ? cleanupAction : 'archive',
      retentionDays: Number(cleanupRetentionDays) || 14,
    };
    if (cleanupFieldId) payload.fieldId = Number(cleanupFieldId);

    if (cleanupMode === 'selected') {
      if (selectedIds.length === 0) return;
      payload.questionIds = selectedIds;
    } else if (cleanupMode === 'year') {
      const y = Number(cleanupYear);
      if (!Number.isInteger(y) || y < 1370 || y > 1420) {
        setCleanupError(t('errors.INVALID_ID'));
        return;
      }
      payload.year = y;
    } else if (cleanupMode === 'group') {
      if (!cleanupGroupId) {
        setCleanupError(t('questions.group_label'));
        return;
      }
      payload.groupId = cleanupGroupId === 'none' ? 'none' : Number(cleanupGroupId);
    } else if (cleanupMode === 'archived') {
      payload.onlyArchived = true;
    }

    setCleanupBusy(true);
    try {
      const res = await apiRequest('/api/questions/bulk-delete', {
        method: 'POST',
        body: payload,
      });
      setShowCleanupModal(false);
      setSelectedIds([]);
      setStatusMsg(
        payload.mode === 'archive'
          ? `✓ ${t('archive.bulk_archived_ok', {
              count: res.archivedCount,
              days: res.retentionDays || cleanupRetentionDays,
            })}`
          : `✓ ${t('questions.cleanup_result', {
              matched: res.matchedCount,
              deleted: res.deletedCount,
              archived: res.archivedCount,
            })}`,
      );
      loadQuestions();
      loadGroups();
      loadTaxonomy();
    } catch (err) {
      setCleanupError(translateApiError(err, t));
    } finally {
      setCleanupBusy(false);
    }
  };

  const openExamFromGroup = (group) => {
    setExamError('');
    setExamForm({
      titleFa: group.titleFa,
      titleEn: group.titleEn,
      questionGroupId: String(group.id),
      fieldId: String(group.field?.id || group.fieldId || filterField || ''),
      durationMinutes: 45,
      negativeRatio: 3,
      examDateLabelFa: group.examDateLabelFa || '',
      examDateLabelEn: group.examDateLabelEn || '',
      preRegistrationOpen: true,
    });
    setShowExamModal(true);
  };

  const openExamFromSelected = () => {
    setExamError('');
    const firstSelected = questions.find((q) => selectedIds.includes(q.id));
    setExamForm({
      titleFa: '',
      titleEn: '',
      questionGroupId: '',
      fieldId: String(firstSelected?.field?.id || filterField || availableFields[0]?.id || ''),
      durationMinutes: 45,
      negativeRatio: 3,
      examDateLabelFa: '',
      examDateLabelEn: '',
      preRegistrationOpen: true,
    });
    setShowExamModal(true);
  };

  const handleCreateOfficialExam = async (e) => {
    e.preventDefault();
    if (examBusy) return;
    setExamError('');
    setStatusMsg('');
    setExamBusy(true);
    try {
      const groupObj = groups.find((g) => g.id === Number(examForm.questionGroupId));
      const fieldId = Number(examForm.fieldId || groupObj?.fieldId || filterField || availableFields[0]?.id);
      await apiRequest('/api/exams/official', {
        method: 'POST',
        body: {
          titleFa: examForm.titleFa,
          titleEn: examForm.titleEn,
          fieldId,
          questionGroupId: examForm.questionGroupId ? Number(examForm.questionGroupId) : null,
          questionIds: examForm.questionGroupId ? [] : selectedIds,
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
      setExamError(translateApiError(err, t));
    } finally {
      setExamBusy(false);
    }
  };

  const canCreate = hasPermission('questions.create');
  const canUpdate = hasPermission('questions.update');
  const canDelete = hasPermission('questions.delete');
  const canImport = hasPermission('questions.import');
  const canCreateExam = hasPermission('exams.create');
  const canManageStructure =
    canCreate || canUpdate || canCreateExam || hasPermission('exams.manage');

  const renderQuestionRow = (q) => {
    const checked = selectedIds.includes(q.id);
    return (
      <div
        key={q.id}
        className={`glass-card-subtle p-3.5 sm:p-4 flex flex-col sm:flex-row sm:items-start justify-between gap-3 ${
          checked ? 'ring-1 ring-[var(--primary)] bg-[var(--primary-soft)]' : ''
        }`}
      >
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
              <span className="glass-badge !bg-teal-500/10 !text-[var(--primary)]">
                {isRtl ? q.subject?.nameFa : q.subject?.nameEn}
              </span>
              {viewMode === 'flat' && q.group && (
                <span className="glass-badge !bg-amber-500/15 !text-amber-400">
                  {isRtl ? q.group.examDateLabelFa || q.group.titleFa : q.group.examDateLabelEn || q.group.titleEn}
                </span>
              )}
              {viewMode === 'flat' && q.field?.code && (
                <span className="text-[11px] px-2 py-0.5 rounded-md bg-sky-500/15 text-sky-400">
                  #{q.field.code}
                </span>
              )}
              <span className="text-[var(--text-muted)]">
                {t(`exam.${q.difficulty}`)} • {q.year} • {q.type}
              </span>
              <span
                className={`text-[10px] px-2 py-0.5 rounded-full font-semibold ${
                  q.status === 'ARCHIVED'
                    ? 'bg-red-500/15 text-red-400'
                    : q.status === 'DRAFT'
                      ? 'bg-amber-500/15 text-amber-400'
                      : 'bg-emerald-500/15 text-emerald-500'
                }`}
              >
                {q.status}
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

        <div className="flex items-center gap-2 shrink-0 self-end sm:self-start">
          {canUpdate && (
            <button
              type="button"
              onClick={() => navigate(`/questions/design?edit=${q.id}`)}
              className="glass-button !py-1.5 !px-3 text-xs whitespace-nowrap"
            >
              <Pencil className="w-3.5 h-3.5 text-[var(--primary)]" />
              <span>{t('edit')}</span>
            </button>
          )}
          {canDelete && (
            <button
              type="button"
              onClick={() => {
                setDeleteMode('archive');
                setDeleteStep(1);
                setDeleteError('');
                setDeleteTarget(q);
              }}
              className="glass-button !py-1.5 !px-3 text-xs whitespace-nowrap text-amber-500 hover:!border-amber-500/40"
            >
              <Trash2 className="w-3.5 h-3.5" />
              <span>{user?.isAdmin ? t('delete') : t('archive.send_to_archive')}</span>
            </button>
          )}
        </div>
      </div>
    );
  };

  const allVisibleSelected =
    questions.length > 0 && questions.every((q) => selectedIds.includes(q.id));

  return (
    <AppShell title={t('menu.questions_bank')}>
      {/* Clean Quick Navigation Header */}
      <div className="glass-panel p-4 flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2.5 text-sm">
          <Layers className="w-4 h-4 text-[var(--primary)]" />
          <span className="font-bold">{t('menu.questions_bank')}</span>
          <span className="glass-badge text-xs">
            {totalCount} {t('exam.questions_unit')}
          </span>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {canCreate && (
            <Link to="/questions/design" className="glass-button primary !py-2 !px-3.5 text-xs whitespace-nowrap">
              <Plus className="w-4 h-4" />
              <span>{t('questions.go_design')}</span>
            </Link>
          )}
          {canImport && (
            <Link
              to="/questions/design?tab=import"
              className="glass-button !py-2 !px-3 text-xs whitespace-nowrap"
            >
              <FileSpreadsheet className="w-3.5 h-3.5 text-sky-400" />
              <span>{t('questions.tab_import')}</span>
            </Link>
          )}
          {canManageStructure && (
            <Link
              to="/questions/design?tab=structure"
              className="glass-button !py-2 !px-3 text-xs whitespace-nowrap"
            >
              <FolderCog className="w-3.5 h-3.5 text-amber-400" />
              <span>{t('questions.tab_structure')}</span>
            </Link>
          )}
          {canDelete && (
            <button
              type="button"
              onClick={() => openCleanupModal()}
              className="glass-button !py-2 !px-3 text-xs whitespace-nowrap text-red-500 !border-red-500/35 !bg-red-500/10 hover:!bg-red-500/15"
            >
              <Trash2 className="w-3.5 h-3.5" />
              <span>{t('questions.bulk_cleanup')}</span>
            </button>
          )}
        </div>
      </div>

      {/* Filters Toolbar */}
      <div className="glass-panel p-4 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-2">
            <select
              className="glass-input !w-auto !py-2 text-xs sm:text-sm"
              value={filterField}
              onChange={(e) => {
                setFilterField(e.target.value);
                setFilterGroup('');
              }}
              disabled={isFieldLocked}
            >
              {!isFieldLocked && <option value="">{t('questions.all_fields')}</option>}
              {availableFields.map((f) => (
                <option key={f.id} value={f.id}>
                  {formatFieldLabel(f, isRtl)}
                </option>
              ))}
            </select>

            <select
              className="glass-input !w-auto !py-2 text-xs sm:text-sm"
              value={filterGroup}
              onChange={(e) => setFilterGroup(e.target.value)}
            >
              <option value="">{t('questions.all_groups')}</option>
              <option value="none">{t('questions.ungrouped')}</option>
              {groups.map((g) => (
                <option key={g.id} value={g.id}>
                  {isRtl ? g.titleFa : g.titleEn} ({g.year})
                </option>
              ))}
            </select>

            <div className="relative">
              <input
                type="number"
                min="1370"
                max="1420"
                className={`glass-input !w-32 !py-2 text-xs sm:text-sm [appearance:textfield] [&::-webkit-outer-spin-button]:appearance-none [&::-webkit-inner-spin-button]:appearance-none ${
                  filterYear ? '!pe-8' : ''
                }`}
                placeholder={t('questions.year')}
                value={filterYear}
                onChange={(e) => setFilterYear(e.target.value)}
              />
              {filterYear && (
                <button
                  type="button"
                  onClick={() => setFilterYear('')}
                  aria-label={t('clear_filter')}
                  className="absolute top-1/2 -translate-y-1/2 end-2 p-0.5 rounded-md text-[var(--text-muted)] hover:text-red-500 cursor-pointer"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              )}
            </div>

            <select
              className="glass-input !w-auto !py-2 text-xs sm:text-sm"
              value={filterStatus}
              onChange={(e) => setFilterStatus(e.target.value)}
            >
              <option value="ACTIVE">{t('questions.status_active')}</option>
              <option value="PUBLISHED">{t('questions.status_published')}</option>
              <option value="DRAFT">{t('questions.status_draft')}</option>
              <option value="ARCHIVED">{t('questions.status_archived')}</option>
              <option value="ALL">{t('questions.status_all')}</option>
            </select>

            <div className="relative">
              <input
                type="text"
                className={`glass-input !w-44 sm:!w-56 !py-2 text-xs sm:text-sm ${search ? '!pe-8' : ''}`}
                placeholder={t('search')}
                value={search}
                onChange={(e) => setSearch(e.target.value)}
              />
              {search && (
                <button
                  type="button"
                  onClick={() => setSearch('')}
                  aria-label={t('clear_filter')}
                  className="absolute top-1/2 -translate-y-1/2 end-2.5 p-0.5 rounded-md text-[var(--text-muted)] hover:text-red-500 cursor-pointer"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              )}
            </div>

            {hasActiveFilters && (
              <button
                type="button"
                onClick={clearAllFilters}
                className="glass-button !py-2 !px-3 text-xs whitespace-nowrap !border-red-500/35 !text-red-500 !bg-red-500/10 hover:!bg-red-500/15"
              >
                <RotateCcw className="w-3.5 h-3.5" />
                <span>{t('clear_filters')}</span>
              </button>
            )}
          </div>

          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={() => setViewMode('grouped')}
              className={`glass-button !py-1.5 !px-2.5 text-xs ${viewMode === 'grouped' ? 'primary' : ''}`}
              title={t('questions.grouped_view')}
            >
              <LayoutGrid className="w-3.5 h-3.5" />
              <span className="hidden sm:inline">{t('questions.grouped_view')}</span>
            </button>
            <button
              type="button"
              onClick={() => setViewMode('flat')}
              className={`glass-button !py-1.5 !px-2.5 text-xs ${viewMode === 'flat' ? 'primary' : ''}`}
              title={t('questions.flat_view')}
            >
              <List className="w-3.5 h-3.5" />
              <span className="hidden sm:inline">{t('questions.flat_view')}</span>
            </button>
          </div>
        </div>

        {/* Active Filter Chips */}
        {hasActiveFilters && (
          <div className="flex flex-wrap items-center gap-2 pt-2 border-t border-[var(--glass-border-strong)] text-xs">
            <span className="text-[var(--text-muted)]">{t('filters.active')}:</span>
            {!isFieldLocked && filterField && (
              <button
                type="button"
                onClick={() => {
                  setFilterField('');
                  setFilterGroup('');
                }}
                className="glass-badge cursor-pointer hover:!border-red-500/40 hover:!text-red-500"
              >
                <span>
                  {t('filters.field')}: {selectedFieldObj ? formatFieldLabel(selectedFieldObj, isRtl) : filterField}
                </span>
                <X className="w-3 h-3" />
              </button>
            )}
            {filterGroup && (
              <button
                type="button"
                onClick={() => setFilterGroup('')}
                className="glass-badge !bg-amber-500/15 !text-amber-500 cursor-pointer hover:!border-red-500/40 hover:!text-red-500"
              >
                <span>
                  {t('filters.group')}:{' '}
                  {filterGroup === 'none'
                    ? t('questions.ungrouped')
                    : selectedGroupObj
                      ? isRtl ? selectedGroupObj.titleFa : selectedGroupObj.titleEn
                      : `#${filterGroup}`}
                </span>
                <X className="w-3 h-3" />
              </button>
            )}
            {filterYear.trim() && (
              <button
                type="button"
                onClick={() => setFilterYear('')}
                className="glass-badge !bg-sky-500/15 !text-sky-400 cursor-pointer hover:!border-red-500/40 hover:!text-red-500"
              >
                <span>
                  {t('filters.year')}: {filterYear.trim()}
                </span>
                <X className="w-3 h-3" />
              </button>
            )}
            {filterStatus !== 'ACTIVE' && (
              <button
                type="button"
                onClick={() => setFilterStatus('ACTIVE')}
                className="glass-badge cursor-pointer hover:!border-red-500/40 hover:!text-red-500"
              >
                <span>
                  {t('status')}: {filterStatus}
                </span>
                <X className="w-3 h-3" />
              </button>
            )}
            {search.trim() && (
              <button
                type="button"
                onClick={() => setSearch('')}
                className="glass-badge cursor-pointer hover:!border-red-500/40 hover:!text-red-500"
              >
                <span>
                  {t('filters.search')}: {search.trim()}
                </span>
                <X className="w-3 h-3" />
              </button>
            )}
          </div>
        )}

        {/* Selection Bar */}
        {questions.length > 0 && (
          <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-[var(--glass-border-strong)] text-xs">
            <label className="flex items-center gap-2 cursor-pointer select-none">
              <input
                type="checkbox"
                checked={allVisibleSelected}
                onChange={toggleSelectAllVisible}
                className="accent-[var(--primary)]"
              />
              <span>{t('questions.select_all_visible')}</span>
            </label>

            {selectedIds.length > 0 && (
              <div className="flex flex-wrap items-center gap-2">
                <span className="glass-badge">{t('questions.selected_count', { count: selectedIds.length })}</span>
                {canCreateExam && (
                  <button
                    type="button"
                    onClick={openExamFromSelected}
                    className="glass-button primary !py-1.5 !px-3 text-xs whitespace-nowrap"
                  >
                    <Sparkles className="w-3.5 h-3.5" />
                    <span>{t('questions.create_exam')}</span>
                  </button>
                )}
                {canDelete && (
                  <button
                    type="button"
                    onClick={() => openCleanupModal({ mode: 'selected' })}
                    className="glass-button !py-1.5 !px-3 text-xs whitespace-nowrap text-red-500 !border-red-500/35 !bg-red-500/10"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                    <span>{t('questions.delete_selected')}</span>
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => setSelectedIds([])}
                  className="text-[var(--text-muted)] hover:text-[var(--text-main)] underline cursor-pointer"
                >
                  {t('questions.clear_selection')}
                </button>
              </div>
            )}
          </div>
        )}
      </div>

      {error && (
        <div dir="auto" className="p-3 rounded-xl bg-red-500/15 border border-red-500/30 text-red-500 text-sm">
          {error}
        </div>
      )}
      {statusMsg && (
        <div className="p-3 rounded-xl bg-emerald-500/15 border border-emerald-500/30 text-emerald-500 text-sm">
          {statusMsg}
        </div>
      )}

      {/* Question Listing (Grouped or Flat) */}
      {loading ? (
        <div className="glass-panel p-6 text-sm text-[var(--text-muted)]">{t('loading')}</div>
      ) : questions.length === 0 ? (
        <div className="glass-panel p-8 flex flex-col items-center gap-3 text-sm text-[var(--text-muted)]">
          <span>{t('no_data')}</span>
          {hasActiveFilters && (
            <button
              type="button"
              onClick={clearAllFilters}
              className="glass-button !py-1.5 !px-3 text-xs whitespace-nowrap !border-red-500/35 !text-red-500 !bg-red-500/10"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              <span>{t('clear_filters')}</span>
            </button>
          )}
        </div>
      ) : viewMode === 'flat' ? (
        <div className="glass-panel p-4 space-y-3">{questions.map(renderQuestionRow)}</div>
      ) : (
        <div className="space-y-4">
          {questionBuckets.map((bucket) => {
            const isCollapsed = Boolean(collapsedBuckets[bucket.key]);
            const CollapseIcon = isCollapsed ? (isRtl ? ChevronLeft : ChevronRight) : ChevronDown;
            const groupTitle = bucket.group
              ? isRtl ? bucket.group.titleFa : bucket.group.titleEn
              : t('questions.ungrouped');

            return (
              <div key={bucket.key} className="glass-panel p-4 space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2 pb-2 border-b border-[var(--glass-border-strong)]">
                  <button
                    type="button"
                    onClick={() =>
                      setCollapsedBuckets((prev) => ({ ...prev, [bucket.key]: !prev[bucket.key] }))
                    }
                    className="flex flex-wrap items-center gap-2 text-start cursor-pointer"
                  >
                    <CollapseIcon className="w-4 h-4 text-[var(--primary)] shrink-0" />
                    <span className="font-bold text-sm sm:text-base">{groupTitle}</span>
                    {bucket.field && (
                      <span className="glass-badge !bg-sky-500/15 !text-sky-400 text-[11px]">
                        {formatFieldLabel(bucket.field, isRtl)}
                      </span>
                    )}
                    {bucket.group?.examDateLabelFa && (
                      <span className="glass-badge !bg-amber-500/15 !text-amber-400 text-[11px]">
                        {isRtl ? bucket.group.examDateLabelFa : bucket.group.examDateLabelEn || bucket.group.examDateLabelFa}
                      </span>
                    )}
                    <span className="text-xs text-[var(--text-muted)]">
                      ({bucket.items.length} {t('exam.questions_unit')})
                    </span>
                  </button>

                  <div className="flex flex-wrap items-center gap-2">
                    {canCreateExam && bucket.group && (
                      <button
                        type="button"
                        onClick={() => openExamFromGroup({ ...bucket.group, field: bucket.field })}
                        className="glass-button !py-1.5 !px-2.5 text-xs whitespace-nowrap"
                      >
                        <Sparkles className="w-3.5 h-3.5 text-[var(--primary)]" />
                        <span>{t('questions.create_exam_from_group')}</span>
                      </button>
                    )}
                    {canDelete && (
                      <button
                        type="button"
                        onClick={() =>
                          openCleanupModal({
                            mode: 'group',
                            groupId: bucket.group ? String(bucket.group.id) : 'none',
                            fieldId: bucket.field?.id ? String(bucket.field.id) : '',
                          })
                        }
                        className="glass-button !py-1.5 !px-2.5 text-xs whitespace-nowrap text-red-500 hover:!border-red-500/40"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                        <span>{t('questions.cleanup_group')}</span>
                      </button>
                    )}
                  </div>
                </div>

                {!isCollapsed && <div className="space-y-2.5">{bucket.items.map(renderQuestionRow)}</div>}
              </div>
            );
          })}
        </div>
      )}

      {/* Single Question Multi-Stage Archive / Delete Modal */}
      <GlassModal
        open={Boolean(deleteTarget)}
        title={
          deleteStep === 2
            ? t('archive.physical_delete_title')
            : deleteMode === 'permanent'
              ? t('archive.step_badge', { step: 1 })
              : t('archive.archive_stage_title')
        }
        onClose={() => {
          if (!deleteBusy) {
            setDeleteTarget(null);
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
                {t('questions.confirm_delete_question', { id: deleteTarget?.id || '' })}
              </p>
              <p className="text-xs text-[var(--text-soft)] leading-relaxed">
                {t('archive.archive_stage_desc')}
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
              )}
            </>
          )}

          <div className="flex items-center justify-end gap-2 pt-2">
            <button
              type="button"
              disabled={deleteBusy}
              onClick={() => {
                setDeleteTarget(null);
                setDeleteStep(1);
              }}
              className="glass-button"
            >
              {t('cancel')}
            </button>
            <button
              type="button"
              disabled={deleteBusy}
              onClick={handleConfirmDeleteSingle}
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

      {/* Bulk Cleanup / Delete Modal */}
      <GlassModal
        open={showCleanupModal}
        title={t('questions.bulk_cleanup_title')}
        onClose={() => {
          if (!cleanupBusy) setShowCleanupModal(false);
        }}
      >
        <form onSubmit={handleRunBulkCleanup} className="space-y-3">
          <p className="text-xs text-[var(--text-muted)] leading-relaxed">{t('questions.bulk_cleanup_hint')}</p>

          {cleanupError && (
            <div dir="auto" className="p-2.5 rounded-xl bg-red-500/15 border border-red-500/30 text-red-500 text-xs">
              {cleanupError}
            </div>
          )}

          {user?.isAdmin ? (
            <div className="grid sm:grid-cols-2 gap-2">
              <select
                className="glass-input text-xs"
                value={cleanupAction}
                onChange={(e) => setCleanupAction(e.target.value)}
              >
                <option value="archive">{t('archive.mode_archive')}</option>
                <option value="permanent">{t('archive.mode_permanent')}</option>
              </select>
              {cleanupAction === 'archive' && (
                <select
                  className="glass-input text-xs"
                  value={cleanupRetentionDays}
                  onChange={(e) => setCleanupRetentionDays(Number(e.target.value))}
                >
                  <option value={7}>{t('archive.days_option', { count: 7 })}</option>
                  <option value={10}>{t('archive.days_option', { count: 10 })}</option>
                  <option value={14}>{t('archive.days_option', { count: 14 })}</option>
                </select>
              )}
            </div>
          ) : (
            <div className="p-2.5 rounded-xl bg-amber-500/10 border border-amber-500/25 text-xs text-amber-500">
              {t('archive.designer_rule_note')}
            </div>
          )}

          <div className="grid grid-cols-2 gap-2 text-xs">
            <button
              type="button"
              disabled={selectedIds.length === 0}
              onClick={() => setCleanupMode('selected')}
              className={`glass-button !py-2 text-xs ${cleanupMode === 'selected' ? 'primary' : ''}`}
            >
              {t('questions.cleanup_mode_selected', { count: selectedIds.length })}
            </button>
            <button
              type="button"
              onClick={() => setCleanupMode('year')}
              className={`glass-button !py-2 text-xs ${cleanupMode === 'year' ? 'primary' : ''}`}
            >
              {t('questions.cleanup_mode_year')}
            </button>
            <button
              type="button"
              onClick={() => setCleanupMode('group')}
              className={`glass-button !py-2 text-xs ${cleanupMode === 'group' ? 'primary' : ''}`}
            >
              {t('questions.cleanup_mode_group')}
            </button>
            <button
              type="button"
              onClick={() => setCleanupMode('archived')}
              className={`glass-button !py-2 text-xs ${cleanupMode === 'archived' ? 'primary' : ''}`}
            >
              {t('questions.cleanup_mode_archived')}
            </button>
          </div>

          {!isFieldLocked && cleanupMode !== 'selected' && (
            <div className="space-y-1">
              <label className="text-xs text-[var(--text-muted)]">{t('filters.field')}</label>
              <select
                className="glass-input"
                value={cleanupFieldId}
                onChange={(e) => setCleanupFieldId(e.target.value)}
              >
                <option value="">{t('questions.all_fields')}</option>
                {availableFields.map((f) => (
                  <option key={f.id} value={f.id}>
                    {formatFieldLabel(f, isRtl)}
                  </option>
                ))}
              </select>
            </div>
          )}

          {cleanupMode === 'year' && (
            <div className="space-y-1">
              <label className="text-xs text-[var(--text-muted)]">{t('questions.year')}</label>
              <input
                type="number"
                min="1370"
                max="1420"
                className="glass-input"
                value={cleanupYear}
                onChange={(e) => setCleanupYear(e.target.value)}
                required
              />
            </div>
          )}

          {cleanupMode === 'group' && (
            <div className="space-y-1">
              <label className="text-xs text-[var(--text-muted)]">{t('questions.group_label')}</label>
              <select
                className="glass-input"
                value={cleanupGroupId}
                onChange={(e) => setCleanupGroupId(e.target.value)}
                required
              >
                <option value="">—</option>
                <option value="none">{t('questions.ungrouped')}</option>
                {groups.map((g) => (
                  <option key={g.id} value={g.id}>
                    {isRtl ? g.titleFa : g.titleEn} ({g.year})
                  </option>
                ))}
              </select>
            </div>
          )}

          <div className="flex items-center justify-end gap-2 pt-2">
            <button
              type="button"
              disabled={cleanupBusy}
              onClick={() => setShowCleanupModal(false)}
              className="glass-button"
            >
              {t('cancel')}
            </button>
            <button
              type="submit"
              disabled={cleanupBusy || (cleanupMode === 'selected' && selectedIds.length === 0)}
              className="glass-button !bg-red-600 !text-white !border-red-500 hover:!bg-red-700"
            >
              <Trash2 className="w-4 h-4" />
              <span>{t('questions.cleanup_confirm_btn')}</span>
            </button>
          </div>
        </form>
      </GlassModal>

      {/* Create Official Exam Modal */}
      <GlassModal
        open={showExamModal}
        title={t('questions.create_exam_from_group')}
        onClose={() => {
          if (!examBusy) setShowExamModal(false);
        }}
      >
        <form onSubmit={handleCreateOfficialExam} className="space-y-3">
          {examError && (
            <div className="p-2.5 rounded-xl bg-red-500/15 border border-red-500/30 text-red-500 text-xs">
              {examError}
            </div>
          )}
          <input
            className="glass-input"
            placeholder="عنوان فارسی آزمون"
            value={examForm.titleFa}
            onChange={(e) => setExamForm({ ...examForm, titleFa: e.target.value })}
            required
          />
          <input
            dir="ltr"
            className="glass-input"
            placeholder="English Exam Title"
            value={examForm.titleEn}
            onChange={(e) => setExamForm({ ...examForm, titleEn: e.target.value })}
            required
          />
          <div className="grid grid-cols-2 gap-2">
            <input
              type="number"
              min="5"
              max="300"
              className="glass-input"
              placeholder={t('exam.duration_minutes')}
              value={examForm.durationMinutes}
              onChange={(e) => setExamForm({ ...examForm, durationMinutes: e.target.value })}
              required
            />
            <input
              type="number"
              min="0"
              max="5"
              className="glass-input"
              placeholder={t('exam.negative_ratio')}
              value={examForm.negativeRatio}
              onChange={(e) => setExamForm({ ...examForm, negativeRatio: e.target.value })}
              required
            />
          </div>
          <div className="grid grid-cols-2 gap-2">
            <input
              className="glass-input"
              placeholder={t('questions.date_label_fa')}
              value={examForm.examDateLabelFa}
              onChange={(e) => setExamForm({ ...examForm, examDateLabelFa: e.target.value })}
            />
            <input
              dir="ltr"
              className="glass-input"
              placeholder={t('questions.date_label_en')}
              value={examForm.examDateLabelEn}
              onChange={(e) => setExamForm({ ...examForm, examDateLabelEn: e.target.value })}
            />
          </div>
          <label className="flex items-center gap-2 text-xs cursor-pointer">
            <input
              type="checkbox"
              checked={examForm.preRegistrationOpen}
              onChange={(e) => setExamForm({ ...examForm, preRegistrationOpen: e.target.checked })}
              className="accent-[var(--primary)]"
            />
            <span>{t('questions.enable_prereg')}</span>
          </label>
          <div className="flex items-center justify-end gap-2 pt-2">
            <button type="button" disabled={examBusy} onClick={() => setShowExamModal(false)} className="glass-button">
              {t('cancel')}
            </button>
            <button type="submit" disabled={examBusy} className="glass-button primary">
              {t('create')}
            </button>
          </div>
        </form>
      </GlassModal>
    </AppShell>
  );
}
