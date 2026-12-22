import React, { useState, useEffect, useRef, useCallback, useMemo } from 'react';
import { Edit, Trash2, Save, X, Plus, Link as LinkIcon, ExternalLink, Upload, Download, ChevronRight, User, Shield, FileArchive, FileSpreadsheet, Search } from 'lucide-react';
import { useNavigate, useLocation } from 'react-router-dom';
import toast from 'react-hot-toast';
import useCSFStore from '../stores/csfStore';
import useArtifactStore, { ARTIFACT_HEALTH_VALUES, ARTIFACT_TYPE_VALUES, ARTIFACT_CSV_HEADERS } from '../stores/artifactStore';
import useUserStore from '../stores/userStore';
import useControlsStore from '../stores/controlsStore';
import useAssessmentsStore from '../stores/assessmentsStore';
import useSort from '../hooks/useSort';
import useRowSelection from '../hooks/useRowSelection';
import { SCOPE_ALL, SCOPE_UNASSIGNED, filterByScope, resolveScopeStamp, defaultScope } from '../utils/assessmentScope';
import { extractArtifactsFromProfile } from '../updateArtifactLinks';
import BulkDeleteBar from '../components/BulkDeleteBar';
import EmptyState from '../components/EmptyState';
import { sanitizeExternalUrl } from '../utils/externalLinks';

const Artifacts = () => {
  const navigate = useNavigate();
  const location = useLocation();
  const data = useCSFStore((state) => state.data);
  const artifacts = useArtifactStore((state) => state.artifacts);
  const setArtifacts = useArtifactStore((state) => state.setArtifacts);
  const addArtifact = useArtifactStore((state) => state.addArtifact);
  const updateArtifact = useArtifactStore((state) => state.updateArtifact);
  const deleteArtifact = useArtifactStore((state) => state.deleteArtifact);
  const users = useUserStore((state) => state.users);
  const getControlsByRequirement = useControlsStore((state) => state.getControlsByRequirement);
  const assessments = useAssessmentsStore((state) => state.assessments);
  const currentAssessmentId = useAssessmentsStore((state) => state.currentAssessmentId);

  // Assessment scope (issue #297): page-local — never mutates the app-wide
  // current assessment. Defaults to the assessment being worked; follows when
  // the user switches assessments in the status bar.
  const [scopeFilter, setScopeFilter] = useState(() => defaultScope(currentAssessmentId));
  useEffect(() => {
    setScopeFilter(defaultScope(currentAssessmentId));
  }, [currentAssessmentId]);
  const scopedArtifacts = useMemo(
    () => filterByScope(artifacts, scopeFilter, {
      knownAssessmentIds: assessments.map(a => a.id)
    }),
    [artifacts, scopeFilter, assessments]
  );

  // Issue #357: search artifact name and assignee. ID is included so a
  // pasted AR- number still finds the row.
  const [searchTerm, setSearchTerm] = useState('');
  const searchedArtifacts = useMemo(() => {
    const q = searchTerm.trim().toLowerCase();
    if (!q) return scopedArtifacts;
    return scopedArtifacts.filter((artifact) => {
      const assignee = users.find(u => String(u.id) === String(artifact.assigneeId));
      const haystack = [
        artifact.name,
        artifact.artifactId,
        artifact.id,
        assignee?.name,
        assignee ? '' : 'unassigned'
      ].filter(Boolean).join(' ').toLowerCase();
      return haystack.includes(q);
    });
  }, [scopedArtifacts, searchTerm, users]);

  const [formData, setFormData] = useState({
    id: null,
    artifactId: '',
    name: '',
    description: '',
    link: '',
    externalUrl: '',
    jiraKey: '',
    type: 'Document',
    status: 'ACTIVE',
    health: '',
    controlId: '',
    assigneeId: null,
    reporterId: null,
    priority: 'Medium',
    linkedSubcategoryIds: []
  });
  const [editMode, setEditMode] = useState(false);
  const [errors, setErrors] = useState({});
  const [selectedArtifact, setSelectedArtifact] = useState(null);
  const [dropdownOpen, setDropdownOpen] = useState(false);
  const dropdownRef = useRef(null);

  // Sorting (over the scoped, searched list — issues #297 and #357)
  const { sort, sortedData, handleSort } = useSort(searchedArtifacts);

  // Row selection for bulk actions. Keyed on the rows actually rendered, so
  // changing the assessment scope drops the rows that left the view out of the
  // selection instead of leaving them queued for an invisible delete.
  const {
    selectedIds,
    selectedCount,
    isSelected,
    toggle: toggleSelection,
    toggleAll,
    clear: clearSelection,
    allSelected,
    someSelected
  } = useRowSelection(sortedData);

  // Get linked controls for the selected artifact, scoped to the ARTIFACT's
  // own assessment (issue #299): derived chips follow the record's scope, not
  // the page filter. An unassigned artifact fails open; demo controls only
  // decorate demo-assessment artifacts.
  const linkedControls = useMemo(() => {
    if (!selectedArtifact?.linkedSubcategoryIds?.length) return [];
    const controlsSet = new Set();
    const controls = [];
    selectedArtifact.linkedSubcategoryIds.forEach(reqId => {
      const reqControls = filterByScope(
        getControlsByRequirement(reqId),
        selectedArtifact.assessmentId || SCOPE_ALL
      );
      reqControls.forEach(ctrl => {
        if (!controlsSet.has(ctrl.controlId)) {
          controlsSet.add(ctrl.controlId);
          controls.push(ctrl);
        }
      });
    });
    return controls;
  }, [selectedArtifact, getControlsByRequirement]);

  // Handle click outside to close dropdown
  useEffect(() => {
    const handleClickOutside = (event) => {
      if (dropdownRef.current && !dropdownRef.current.contains(event.target)) {
        setDropdownOpen(false);
      }
    };

    document.addEventListener('mousedown', handleClickOutside);
    return () => {
      document.removeEventListener('mousedown', handleClickOutside);
    };
  }, []);

  // Keyboard shortcut: 'n' to create new artifact
  useEffect(() => {
    const handleNewItem = () => {
      resetForm();
      setSelectedArtifact(null);
      setEditMode(true);
    };
    window.addEventListener('keyboard-new-item', handleNewItem);
    return () => window.removeEventListener('keyboard-new-item', handleNewItem);
  }, []);

  // File input ref for CSV import
  const fileInputRef = useRef(null);

  // Load artifacts from localStorage or profile data on component mount
  useEffect(() => {
    const storedArtifacts = localStorage.getItem('artifacts');
    const isFirstTimeDownload = !localStorage.getItem('hasDownloaded');

    if (storedArtifacts && !isFirstTimeDownload) {
      setArtifacts(JSON.parse(storedArtifacts));
    } else if (data && data.length > 0) {
      // Extract artifacts from profile data
      const extractedArtifacts = extractArtifactsFromProfile(data);
      if (extractedArtifacts.length > 0) {
        setArtifacts(extractedArtifacts);
      }
    }
  }, [data, setArtifacts]);

  // Handle CSV import - uses store's importArtifactsCSV (same as Settings Jira import)
  const handleImportCSV = useCallback(async (event) => {
    const file = event.target.files?.[0];
    if (!file) return;

    try {
      const text = await file.text();
      const count = await useArtifactStore.getState().importArtifactsCSV(text, useUserStore);
      toast.success(`Imported ${count} artifacts`);
    } catch (err) {
      console.error('Artifact CSV import error:', err);
      toast.error('Import failed. Please verify the CSV file and try again.');
    }

    event.target.value = '';
  }, []);

  // Handle CSV export — the STANDARD artifact CSV (issue #306). This page used
  // to emit the Jira AR import shape, which has no Artifact ID column at all
  // and so could not carry the fields this issue added. The Jira shape is still
  // available under Settings → Artifacts (Jira AR Project). The standard CSV is
  // also what this page's own Import reads, so export → import now round-trips.
  const handleExportCSV = useCallback(() => {
    try {
      useArtifactStore.getState().exportArtifactsCSV(useUserStore);
      toast.success('Artifacts exported to CSV');
    } catch (err) {
      console.error('Artifact CSV export error:', err);
      toast.error('Export failed. Please try again.');
    }
  }, []);

  // Download a CSV template. Headers come from the store's canonical list —
  // the same one the exporter unparses against — so the template can never
  // drift from the real import format.
  const handleDownloadTemplate = useCallback(() => {
    const sampleRow = {
      'Artifact ID': 'AR-001',
      'Artifact Name': 'Quarterly Access Review Report',
      'Type': 'Report',
      'Status': 'ACTIVE',
      'Health': 'Healthy',
      'Priority': 'Medium',
      'Control ID': 'PR.AA-05 Ex1',
      'Assessment ID': '',
      'Artifact Link': 'https://example.sharepoint.com/evidence/access-review-q1.pdf',
      'External Ticket Link': 'https://example.atlassian.net/browse/EV-42',
      'Description': 'Signed quarterly privileged access review covering all production systems.',
      'Linked Subcategories': 'PR.AA-05; PR.AA-01',
      'Assignee': 'Owner Name <owner@example.com>',
      'Reporter': 'Auditor Name <auditor@example.com>',
      'Created Date': '',
      'Last Updated': '',
      'Linked Evaluation IDs': '',
      'Compliance Requirement': '',
      'Ticket ID': 'EV-42'
    };

    const csv = [
      ARTIFACT_CSV_HEADERS.join(','),
      ARTIFACT_CSV_HEADERS.map(h => `"${sampleRow[h] || ''}"`).join(',')
    ].join('\n');

    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = 'artifacts_template.csv';
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
    toast.success('Template downloaded');
  }, []);

  // Extract all subcategory IDs from the data
  const subcategoryIds = data ? [...new Set(data.map(item => item.ID))].filter(Boolean).sort() : [];

  // Form validation
  const validateForm = () => {
    const newErrors = {};

    if (!formData.name.trim()) {
      newErrors.name = 'Name is required';
    }

    setErrors(newErrors);
    return Object.keys(newErrors).length === 0;
  };

  // Handle form input changes
  const handleChange = (e) => {
    const { name, value } = e.target;
    const nextValue = (name === 'assigneeId' || name === 'reporterId')
      ? (value === '' ? null : Number(value))
      : value;
    setFormData({
      ...formData,
      [name]: nextValue
    });
  };

  // Handle subcategory ID selection
  const handleSubcategoryIdChange = (subcategoryId) => {
    const updatedIds = [...formData.linkedSubcategoryIds];

    if (updatedIds.includes(subcategoryId)) {
      const index = updatedIds.indexOf(subcategoryId);
      updatedIds.splice(index, 1);
    } else {
      updatedIds.push(subcategoryId);
    }

    setFormData({
      ...formData,
      linkedSubcategoryIds: updatedIds
    });
  };

  // Handle form submission
  const handleSubmit = (e) => {
    e.preventDefault();

    if (!validateForm()) {
      return;
    }

    if (editMode) {
      updateArtifact(formData.id, formData);
      // Re-read from the store rather than reusing formData: updateArtifact
      // stamps lastModified INSIDE the store, so formData still carries the
      // pre-save value. Before issue #306 nothing rendered lastModified and
      // the stale copy was invisible; now the panel would show yesterday's
      // date next to a list row showing today's.
      const saved = useArtifactStore.getState().getArtifactById(formData.id);
      setSelectedArtifact(saved || { ...formData });
      if (saved) setFormData({ ...saved, linkedSubcategoryIds: saved.linkedSubcategoryIds || [] });
      toast.success('Artifact updated');
    } else {
      const newArtifact = {
        ...formData,
        artifactId: formData.artifactId || `AR-${artifacts.length + 1}`,
        status: formData.status || 'ACTIVE',
        priority: formData.priority || 'Medium',
        // Stamp into the active scope (issue #297): a concrete scope selection
        // wins, else the app-wide current assessment, else null (unassigned)
        assessmentId: resolveScopeStamp(scopeFilter, currentAssessmentId),
        createdAt: new Date().toISOString(),
        updatedAt: new Date().toISOString()
      };
      addArtifact(newArtifact);
      toast.success('Artifact added');
    }

    setEditMode(false);
  };

  // Handle edit artifact
  const handleEdit = (artifact) => {
    setFormData({
      ...artifact,
      linkedSubcategoryIds: artifact.linkedSubcategoryIds || []
    });
    setEditMode(true);
    setSelectedArtifact(artifact);
  };

  // Handle delete artifact
  const handleDelete = (id) => {
    if (window.confirm('Are you sure you want to delete this artifact?')) {
      deleteArtifact(id);
      toast.success('Artifact deleted');

      if (selectedArtifact && selectedArtifact.id === id) {
        setSelectedArtifact(null);
        resetForm();
      }
    }
  };

  // Delete every selected artifact behind a single confirmation. The ids come
  // from the selection hook, which has already intersected them with the rows
  // on screen — nothing hidden by the scope filter can be caught up in this.
  const handleBulkDelete = () => {
    if (selectedCount === 0) return;
    const noun = selectedCount === 1 ? 'artifact' : 'artifacts';
    if (!window.confirm(`Delete ${selectedCount} ${noun}? This cannot be undone.`)) return;

    const doomed = new Set(selectedIds);
    selectedIds.forEach(id => deleteArtifact(id));
    clearSelection();
    toast.success(`${selectedCount} ${noun} deleted`);

    // The detail panel is a view onto one of the rows we just removed; leaving
    // it open would render a record that no longer exists.
    if (selectedArtifact && doomed.has(selectedArtifact.id)) {
      setSelectedArtifact(null);
      resetForm();
    }
  };

  // Reset form
  const resetForm = () => {
    setFormData({
      id: null,
      artifactId: '',
      name: '',
      description: '',
      link: '',
      externalUrl: '',
      jiraKey: '',
      type: 'Document',
      status: 'ACTIVE',
      health: '',
      controlId: '',
      assigneeId: null,
      reporterId: null,
      priority: 'Medium',
      linkedSubcategoryIds: []
    });
    setEditMode(false);
    setErrors({});
    setDropdownOpen(false);
  };

  // Handle view artifact details
  const handleViewDetails = (artifact) => {
    setSelectedArtifact(artifact);
    setEditMode(false);
    setFormData({
      ...artifact,
      linkedSubcategoryIds: artifact.linkedSubcategoryIds || []
    });
  };

  // Deep-link: open an artifact's detail when navigated here with router state
  // (e.g. clicking a linked-artifact chip in Assessments/Controls)
  useEffect(() => {
    const targetId = location.state?.artifactId;
    if (!targetId) return;
    const target = artifacts.find(a => a.id === targetId);
    if (target) {
      setSelectedArtifact(target);
      setEditMode(false);
      setFormData({
        ...target,
        linkedSubcategoryIds: target.linkedSubcategoryIds || []
      });
      // If the active scope hides the deep-linked artifact, widen the
      // page-local scope so it is visible (issue #297)
      if (filterByScope([target], scopeFilter).length === 0) {
        setScopeFilter(target.assessmentId || SCOPE_ALL);
      }
    }
    // Clear the state so refresh/back doesn't re-trigger the selection
    navigate(location.pathname, { replace: true, state: null });
  }, [location.state, location.pathname, artifacts, navigate, scopeFilter]);

  // Get status badge style
  const getStatusStyle = (status) => {
    switch (status) {
      case 'ACTIVE':
        return 'bg-green-100 text-green-700 dark:bg-green-600 dark:text-white';
      case 'ARCHIVED':
        return 'bg-gray-100 text-gray-600 dark:bg-gray-600 dark:text-gray-200';
      case 'PENDING':
        return 'bg-yellow-100 text-yellow-700 dark:bg-yellow-600 dark:text-white';
      default:
        return 'bg-green-100 text-green-700 dark:bg-green-600 dark:text-white';
    }
  };

  // Evidence-health badge style (issue #306). Health is a judgement about the
  // evidence; status above is the record's lifecycle. They are independent.
  const getHealthStyle = (health) => {
    switch (health) {
      case 'Healthy':
        return 'bg-green-100 text-green-700 dark:bg-green-600 dark:text-white';
      case 'Needs Remediation':
        return 'bg-yellow-100 text-yellow-700 dark:bg-yellow-600 dark:text-white';
      default:
        return 'bg-gray-100 text-gray-600 dark:bg-gray-600 dark:text-gray-200';
    }
  };

  // Render an ISO timestamp as a plain date. Anything unparseable renders as
  // an em-dash rather than "Invalid Date" — imported CSVs carry whatever the
  // source tool wrote in the Last Updated column.
  const formatUpdatedDate = (value) => {
    if (!value) return '—';
    const parsed = new Date(value);
    if (Number.isNaN(parsed.getTime())) return '—';
    return parsed.toISOString().split('T')[0];
  };

  // Get user by ID
  const getUserById = (userId) => {
    return users.find(u => u.id === userId);
  };

  return (
    <div className="flex flex-col h-full bg-gray-50 dark:bg-gray-900">
      {/* Header - Jira style */}
      <div className="bg-white dark:bg-gray-800 border-b dark:border-gray-700 px-6 py-4">
        <div className="flex items-center justify-between gap-4 flex-wrap">
          <div>
            <h1 className="text-xl font-bold text-gray-900 dark:text-white">Artifacts</h1>
            <p className="text-sm text-gray-500 dark:text-gray-400 whitespace-nowrap">
              {searchTerm.trim()
                ? `${searchedArtifacts.length} of ${scopedArtifacts.length} items`
                : `${scopedArtifacts.length} items`}
              {scopeFilter !== SCOPE_ALL ? ` · ${artifacts.length} total` : ''}
            </p>
          </div>
          <div className="flex items-center gap-3 flex-wrap">
            <div className="relative">
              <Search size={14} className="absolute left-2 top-1/2 -translate-y-1/2 text-gray-400 pointer-events-none" />
              <input
                type="search"
                value={searchTerm}
                onChange={(e) => setSearchTerm(e.target.value)}
                placeholder="Search name or assignee…"
                aria-label="Search artifacts by name or assignee"
                className="pl-7 pr-2 py-1.5 text-sm border border-gray-300 dark:border-gray-600 rounded bg-white dark:bg-gray-800 text-gray-900 dark:text-gray-100"
              />
            </div>
            {/* Assessment scope (issue #297) */}
            <select
              value={scopeFilter}
              onChange={(e) => setScopeFilter(e.target.value)}
              className="text-sm border border-gray-300 dark:border-gray-600 rounded px-2 py-1.5 bg-white dark:bg-gray-800 text-gray-700 dark:text-gray-300"
              title="Show artifacts for one assessment"
              aria-label="Assessment scope"
            >
              <option value={SCOPE_ALL}>All assessments</option>
              {assessments.map(a => (
                <option key={a.id} value={a.id}>{a.name}</option>
              ))}
              <option value={SCOPE_UNASSIGNED}>Unassigned only</option>
            </select>
            <input
              type="file"
              accept=".csv"
              ref={fileInputRef}
              onChange={handleImportCSV}
              className="hidden"
            />
            <button
              onClick={() => fileInputRef.current.click()}
              className="flex items-center gap-2 text-gray-600 dark:text-gray-300 hover:bg-gray-100 dark:hover:bg-gray-700 py-2 px-3 rounded text-sm"
              title="Import artifacts from CSV"
            >
              <Upload size={16} />
              Import
            </button>
            <button
              onClick={handleDownloadTemplate}
              className="flex items-center gap-2 text-gray-600 dark:text-gray-300 hover:bg-gray-100 dark:hover:bg-gray-700 py-2 px-3 rounded text-sm"
              title="Download a CSV template matching the import format"
            >
              <FileSpreadsheet size={16} />
              Template
            </button>
            <button
              onClick={handleExportCSV}
              className="flex items-center gap-2 text-gray-600 dark:text-gray-300 hover:bg-gray-100 dark:hover:bg-gray-700 py-2 px-3 rounded text-sm"
              title="Export artifacts to CSV"
            >
              <Download size={16} />
              Export
            </button>
            <button
              onClick={() => {
                resetForm();
                setSelectedArtifact(null);
                setEditMode(true);
              }}
              className="flex items-center gap-2 bg-blue-600 hover:bg-blue-700 text-white py-2 px-4 rounded text-sm"
            >
              <Plus size={16} />
              Create
            </button>
          </div>
        </div>
      </div>

      {/* Main content - Two column layout */}
      <div className="flex flex-1 min-h-0 overflow-hidden">
        {/* Left - Table */}
        <div className={`${selectedArtifact || editMode ? 'w-1/2' : 'w-full'} overflow-auto border-r dark:border-gray-700`}>
          <BulkDeleteBar
            count={selectedCount}
            onDelete={handleBulkDelete}
            onClear={clearSelection}
            noun="artifact"
          />
          {/* Column headers */}
          {/* min-w-max belongs on the STICKY wrapper, not only on the inner
              row: a block child of an overflow-auto container is sized to the
              container's client width, so the grey background and border would
              stop at the first viewport-width while ~1300px of columns scroll
              past — rows would slide under a transparent header. */}
          <div className="sticky top-0 z-10 bg-gray-50 dark:bg-gray-800 border-b dark:border-gray-700 min-w-max">
            <div className="flex items-center gap-3 px-4 py-2 text-xs font-medium text-gray-500 dark:text-gray-400 min-w-max">
              <div className="w-8 flex-shrink-0">
                <input
                  type="checkbox"
                  className="w-4 h-4 rounded border-gray-300 dark:border-gray-600"
                  checked={allSelected}
                  onChange={toggleAll}
                  disabled={sortedData.length === 0}
                  // React has no `indeterminate` prop — a partial selection
                  // would otherwise draw an empty box, which reads as
                  // "nothing is selected" while the bar says three are.
                  ref={(el) => { if (el) el.indeterminate = someSelected; }}
                  aria-checked={someSelected ? 'mixed' : allSelected}
                  aria-label="Select all artifacts"
                  title="Select all artifacts"
                />
              </div>
              <div className="w-56 flex-shrink-0">ID</div>
              <div className="w-64 flex-shrink-0">Artifact Name</div>
              <div className="w-28 flex-shrink-0">Assignee</div>
              <div className="w-28 flex-shrink-0">Reporter</div>
              <div className="w-24 flex-shrink-0">Status</div>
              <div className="w-36 flex-shrink-0">Health</div>
              <div className="w-28 flex-shrink-0">Updated</div>
              <div className="w-20 flex-shrink-0">Priority</div>
            </div>
          </div>

          {/* Table rows */}
          <div className="divide-y divide-gray-100 dark:divide-gray-700 bg-white dark:bg-gray-900">
            {sortedData.length > 0 ? (
              sortedData.map((artifact) => {
                const assignee = getUserById(artifact.assigneeId);
                const reporter = getUserById(artifact.reporterId);

                return (
                  <div
                    key={artifact.id}
                    className={`flex items-center gap-3 px-4 py-3 cursor-pointer hover:bg-gray-50 dark:hover:bg-gray-800 transition-colors min-w-max ${selectedArtifact?.id === artifact.id ? 'bg-blue-50 dark:bg-blue-900/30' : ''
                      }`}
                    onClick={() => handleViewDetails(artifact)}
                  >
                    {/* Checkbox */}
                    <div className="w-8 flex-shrink-0">
                      <input
                        type="checkbox"
                        className="w-4 h-4 rounded border-gray-300 dark:border-gray-600"
                        checked={isSelected(artifact.id)}
                        onChange={() => toggleSelection(artifact.id)}
                        onClick={(e) => e.stopPropagation()}
                        aria-label={`Select ${artifact.name || artifact.artifactId || artifact.id}`}
                      />
                    </div>

                    {/* ID */}
                    <div className="w-56 min-w-0 flex-shrink-0">
                      <span className="text-sm font-medium text-blue-600 dark:text-blue-400 hover:underline truncate block">
                        {artifact.artifactId || `AR-${artifact.id}`}
                      </span>
                    </div>

                    {/* Artifact Name (renamed from Summary — issue #306) */}
                    <div className="w-64 min-w-0 flex-shrink-0">
                      <p className="text-sm text-gray-900 dark:text-white truncate">{artifact.name}</p>
                    </div>

                    {/* Assignee */}
                    <div className="w-28 min-w-0 flex-shrink-0">
                      {assignee ? (
                        <div className="flex items-center gap-1.5 min-w-0" title={assignee.name}>
                          <div className="w-6 h-6 rounded-full bg-blue-500 flex items-center justify-center text-white text-xs font-medium flex-shrink-0">
                            {assignee.name.split(' ').map(n => n[0]).join('').substring(0, 2).toUpperCase()}
                          </div>
                          <span className="text-sm text-gray-700 dark:text-gray-300 truncate">{assignee.name}</span>
                        </div>
                      ) : (
                        <div className="flex items-center gap-1.5 text-gray-400">
                          <User size={16} />
                          <span className="text-sm">Unassigned</span>
                        </div>
                      )}
                    </div>

                    {/* Reporter */}
                    <div className="w-28 min-w-0 flex-shrink-0">
                      {reporter ? (
                        <div className="flex items-center gap-1.5 min-w-0" title={reporter.name}>
                          <div className="w-6 h-6 rounded-full bg-purple-500 flex items-center justify-center text-white text-xs font-medium flex-shrink-0">
                            {reporter.name.split(' ').map(n => n[0]).join('').substring(0, 2).toUpperCase()}
                          </div>
                          <span className="text-sm text-gray-700 dark:text-gray-300 truncate">{reporter.name}</span>
                        </div>
                      ) : (
                        <span className="text-sm text-gray-400">-</span>
                      )}
                    </div>

                    {/* Status */}
                    <div className="w-24 flex-shrink-0">
                      <span className={`inline-flex items-center px-2 py-0.5 rounded text-xs font-medium ${getStatusStyle(artifact.status || 'ACTIVE')}`}>
                        {artifact.status || 'ACTIVE'}
                        <ChevronRight size={12} className="ml-1 rotate-90" />
                      </span>
                    </div>

                    {/* Health (issue #306) */}
                    <div className="w-36 flex-shrink-0">
                      {artifact.health ? (
                        <span className={`inline-flex items-center px-2 py-0.5 rounded text-xs font-medium ${getHealthStyle(artifact.health)}`}>
                          {artifact.health}
                        </span>
                      ) : (
                        <span className="text-sm text-gray-400 dark:text-gray-500">Not set</span>
                      )}
                    </div>

                    {/* Last Updated (issue #306) */}
                    <div className="w-28 flex-shrink-0">
                      <span className="text-sm text-gray-600 dark:text-gray-400">
                        {formatUpdatedDate(artifact.lastModified)}
                      </span>
                    </div>

                    {/* Priority */}
                    <div className="w-20 flex-shrink-0">
                      <span className="text-sm text-gray-600 dark:text-gray-400">{artifact.priority || 'Medium'}</span>
                    </div>
                  </div>
                );
              })
            ) : (
              <EmptyState
                icon={FileArchive}
                title={searchTerm.trim()
                  ? 'No artifacts match this search'
                  : artifacts.length > 0 ? 'No artifacts in this scope' : 'No artifacts linked'}
                description={searchTerm.trim()
                  ? 'Try a different artifact name or assignee, or clear the search to see the full list.'
                  : artifacts.length > 0
                    ? 'This assessment has no artifacts yet. Switch the scope selector to All assessments to see everything.'
                    : 'Add artifacts to document evidence for your controls.'}
                actionLabel={searchTerm.trim() ? 'Clear search' : 'Add an Artifact'}
                onAction={() => {
                  if (searchTerm.trim()) {
                    setSearchTerm('');
                    return;
                  }
                  resetForm();
                  setSelectedArtifact(null);
                  setEditMode(true);
                }}
              />
            )}
          </div>
        </div>

        {/* Right - Detail Panel */}
        {(selectedArtifact || editMode) && (
          <div className="w-1/2 overflow-auto bg-white dark:bg-gray-900">
            <div className="p-6">
              {/* Detail Header */}
              <div className="flex items-center justify-between mb-6">
                <div className="flex items-center gap-2">
                  <span className="text-sm text-blue-600 dark:text-blue-400 font-medium">
                    {editMode && !selectedArtifact ? 'New Artifact' : formData.artifactId || `AR-${formData.id}`}
                  </span>
                </div>
                <div className="flex items-center gap-2">
                  {!editMode && selectedArtifact && (
                    <>
                      <button
                        onClick={() => setEditMode(true)}
                        className="p-2 text-gray-500 hover:text-gray-700 dark:text-gray-400 dark:hover:text-gray-200"
                        title="Edit"
                      >
                        <Edit size={16} />
                      </button>
                      <button
                        onClick={() => handleDelete(selectedArtifact.id)}
                        className="p-2 text-gray-500 hover:text-red-600 dark:text-gray-400 dark:hover:text-red-400"
                        title="Delete"
                      >
                        <Trash2 size={16} />
                      </button>
                    </>
                  )}
                  <button
                    onClick={() => {
                      setSelectedArtifact(null);
                      resetForm();
                    }}
                    className="p-2 text-gray-500 hover:text-gray-700 dark:text-gray-400 dark:hover:text-gray-200"
                    title="Close"
                  >
                    <X size={16} />
                  </button>
                </div>
              </div>

              {/* Title */}
              <div className="mb-6">
                {editMode ? (
                  <input
                    type="text"
                    name="name"
                    value={formData.name}
                    onChange={handleChange}
                    className={`w-full text-xl font-semibold text-gray-900 dark:text-white bg-transparent border-b-2 ${errors.name ? 'border-red-500' : 'border-transparent hover:border-gray-300 dark:hover:border-gray-600 focus:border-blue-500'} pb-1 focus:outline-none`}
                    placeholder="Enter artifact name"
                  />
                ) : (
                  <h1 className="text-xl font-semibold text-gray-900 dark:text-white">{selectedArtifact?.name}</h1>
                )}
                {errors.name && <p className="text-red-500 text-xs mt-1">{errors.name}</p>}
              </div>

              {/* Status and Actions */}
              <div className="flex items-center gap-3 mb-6">
                {editMode ? (
                  <select
                    name="status"
                    value={formData.status || 'ACTIVE'}
                    onChange={handleChange}
                    className={`px-3 py-1.5 rounded text-sm font-medium ${getStatusStyle(formData.status || 'ACTIVE')} border-none cursor-pointer`}
                  >
                    <option value="ACTIVE">ACTIVE</option>
                    <option value="PENDING">PENDING</option>
                    <option value="ARCHIVED">ARCHIVED</option>
                  </select>
                ) : (
                  <span className={`inline-flex items-center px-3 py-1.5 rounded text-sm font-medium ${getStatusStyle(selectedArtifact?.status || 'ACTIVE')}`}>
                    {selectedArtifact?.status || 'ACTIVE'}
                    <ChevronRight size={14} className="ml-1 rotate-90" />
                  </span>
                )}

                {/* Evidence health (issue #306) — independent of the lifecycle
                    status to its left */}
                {editMode ? (
                  <select
                    name="health"
                    value={formData.health || ''}
                    onChange={handleChange}
                    className={`px-3 py-1.5 rounded text-sm font-medium ${getHealthStyle(formData.health)} border-none cursor-pointer`}
                    aria-label="Health"
                  >
                    <option value="">Health: not set</option>
                    {ARTIFACT_HEALTH_VALUES.map((value) => (
                      <option key={value} value={value}>{value}</option>
                    ))}
                  </select>
                ) : (
                  <span className={`inline-flex items-center px-3 py-1.5 rounded text-sm font-medium ${getHealthStyle(selectedArtifact?.health)}`}>
                    {selectedArtifact?.health || 'Health: not set'}
                  </span>
                )}
              </div>

              {/* Key details section */}
              <div className="mb-6">
                <h3 className="text-sm font-semibold text-gray-700 dark:text-gray-300 mb-4 flex items-center gap-2">
                  <ChevronRight size={16} className="rotate-90" />
                  Key details
                </h3>

                {/* Artifact ID (issue #306): editable while creating, shown
                    read-only afterwards — the ID is the record's identity and
                    the CSV import key, so it is not something to retype later */}
                <div className="mb-4">
                  <label className="text-sm text-gray-500 dark:text-gray-400 block mb-1">Artifact ID</label>
                  {editMode && !selectedArtifact ? (
                    <input
                      type="text"
                      name="artifactId"
                      value={formData.artifactId || ''}
                      onChange={handleChange}
                      className="w-full p-2 text-sm border dark:border-gray-600 rounded bg-white dark:bg-gray-700 dark:text-white"
                      placeholder={`AR-${artifacts.length + 1}`}
                    />
                  ) : (
                    <span className="text-sm font-mono text-gray-700 dark:text-gray-300">
                      {selectedArtifact?.artifactId || formData.artifactId || '—'}
                    </span>
                  )}
                </div>

                {/* Type: a first-class field on every artifact and a column in
                    the CSV since long before this, but it had no panel surface
                    — the user could neither read nor set the evidence type the
                    export was carrying. */}
                <div className="mb-4">
                  <label className="text-sm text-gray-500 dark:text-gray-400 block mb-1" htmlFor="artifact-type">Type</label>
                  {editMode ? (
                    <select
                      id="artifact-type"
                      name="type"
                      value={formData.type || 'Document'}
                      onChange={handleChange}
                      className="w-full p-2 text-sm border dark:border-gray-600 rounded bg-white dark:bg-gray-700 dark:text-white"
                    >
                      {ARTIFACT_TYPE_VALUES.map((value) => (
                        <option key={value} value={value}>{value}</option>
                      ))}
                      {formData.type && !ARTIFACT_TYPE_VALUES.includes(formData.type) && (
                        <option value={formData.type}>{formData.type}</option>
                      )}
                    </select>
                  ) : (
                    <span className="text-sm text-gray-700 dark:text-gray-300">
                      {selectedArtifact?.type || 'Document'}
                    </span>
                  )}
                </div>

                {/* Control ID (issue #306): the control this evidence supports.
                    Already a first-class field in the store and the CSV; it had
                    no panel until now. */}
                <div className="mb-4">
                  <label className="text-sm text-gray-500 dark:text-gray-400 block mb-1">Control ID</label>
                  {editMode ? (
                    <input
                      type="text"
                      name="controlId"
                      value={formData.controlId || ''}
                      onChange={handleChange}
                      className="w-full p-2 text-sm border dark:border-gray-600 rounded bg-white dark:bg-gray-700 dark:text-white"
                      placeholder="e.g. CTL-001 or PR.AA-01 Ex1"
                    />
                  ) : (
                    <span className="text-sm font-mono text-gray-700 dark:text-gray-300">
                      {selectedArtifact?.controlId || 'None'}
                    </span>
                  )}
                </div>

                {/* Last Updated (issue #306): derived from the record, never
                    hand-edited — the store stamps it on every write */}
                <div className="mb-4">
                  <label className="text-sm text-gray-500 dark:text-gray-400 block mb-1">Last Updated</label>
                  <span className="text-sm text-gray-700 dark:text-gray-300">
                    {formatUpdatedDate(selectedArtifact?.lastModified)}
                  </span>
                </div>

                {/* Assessment scope (issue #297): visible + reassignable, so an
                    imported or mis-scoped artifact is never stranded */}
                <div className="mb-4">
                  <label className="text-sm text-gray-500 dark:text-gray-400 block mb-1">Assessment</label>
                  {editMode ? (
                    <select
                      name="assessmentId"
                      value={formData.assessmentId || ''}
                      onChange={(e) => setFormData({ ...formData, assessmentId: e.target.value || null })}
                      className="w-full p-2 text-sm border dark:border-gray-600 rounded bg-white dark:bg-gray-700 dark:text-white"
                      aria-label="Assessment"
                    >
                      <option value="">Unassigned (all scopes)</option>
                      {assessments.map(a => (
                        <option key={a.id} value={a.id}>{a.name}</option>
                      ))}
                      {formData.assessmentId && !assessments.some(a => a.id === formData.assessmentId) && (
                        <option value={formData.assessmentId}>{formData.assessmentId} (not found)</option>
                      )}
                    </select>
                  ) : (
                    <span className="text-sm text-gray-700 dark:text-gray-300">
                      {assessments.find(a => a.id === selectedArtifact?.assessmentId)?.name
                        || (selectedArtifact?.assessmentId ? `${selectedArtifact.assessmentId} (not found)` : 'Unassigned')}
                    </span>
                  )}
                </div>

                {/* Artifact Link — points at the evidence itself. Distinct
                    from External Ticket Link below, which points at the ticket
                    tracking this artifact in Jira/ServiceNow. */}
                <div className="mb-4">
                  <label className="text-sm text-gray-500 dark:text-gray-400 block mb-1">Artifact Link</label>
                  {editMode ? (
                    <input
                      type="text"
                      name="link"
                      value={formData.link || ''}
                      onChange={handleChange}
                      className="w-full p-2 text-sm border dark:border-gray-600 rounded bg-white dark:bg-gray-700 dark:text-white"
                      placeholder="https://... (ticket, Google Drive, SharePoint, or other document link)"
                    />
                  ) : selectedArtifact?.link ? (
                    sanitizeExternalUrl(selectedArtifact.link) ? (
                      <a
                        href={sanitizeExternalUrl(selectedArtifact.link)}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="text-sm text-blue-600 dark:text-blue-400 hover:underline flex items-center gap-1"
                      >
                        <LinkIcon size={14} />
                        {selectedArtifact.link}
                      </a>
                    ) : (
                      <p className="text-sm text-gray-700 dark:text-gray-300 break-all">
                        {selectedArtifact.link}
                        <span className="text-xs text-gray-400 ml-1">(only http/https URLs render as links)</span>
                      </p>
                    )
                  ) : (
                    <p className="text-sm text-gray-400 dark:text-gray-500">No link provided</p>
                  )}
                </div>

                {/* External Ticket Link */}
                <div className="mb-4">
                  <label className="text-sm text-gray-500 dark:text-gray-400 block mb-1">External Ticket Link</label>
                  {editMode ? (
                    <input
                      type="url"
                      name="externalUrl"
                      value={formData.externalUrl || ''}
                      onChange={handleChange}
                      className="w-full p-2 text-sm border dark:border-gray-600 rounded bg-white dark:bg-gray-700 dark:text-white"
                      placeholder="https://... (ticket in Jira, ServiceNow, etc.)"
                    />
                  ) : selectedArtifact?.externalUrl ? (
                    sanitizeExternalUrl(selectedArtifact.externalUrl) ? (
                      <a
                        href={sanitizeExternalUrl(selectedArtifact.externalUrl)}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="text-sm text-blue-600 dark:text-blue-400 hover:underline flex items-center gap-1 break-all"
                      >
                        <ExternalLink size={14} />
                        {selectedArtifact.externalUrl}
                      </a>
                    ) : (
                      <p className="text-sm text-gray-700 dark:text-gray-300 break-all">
                        {selectedArtifact.externalUrl}
                        <span className="text-xs text-gray-400 ml-1">(only http/https URLs render as links)</span>
                      </p>
                    )
                  ) : (
                    <p className="text-sm text-gray-400 dark:text-gray-500">No external ticket linked</p>
                  )}
                </div>

                {/* Ticket ID */}
                <div className="mb-4">
                  <label className="text-sm text-gray-500 dark:text-gray-400 block mb-1">Ticket ID</label>
                  {editMode ? (
                    <input
                      type="text"
                      name="jiraKey"
                      value={formData.jiraKey || ''}
                      onChange={handleChange}
                      className="w-full p-2 text-sm border dark:border-gray-600 rounded bg-white dark:bg-gray-700 dark:text-white"
                      placeholder="e.g., EV-42"
                    />
                  ) : (
                    <p className="text-sm text-gray-700 dark:text-gray-300">
                      {selectedArtifact?.jiraKey || '-'}
                    </p>
                  )}
                </div>

                {/* Description */}
                <div className="mb-4">
                  <label className="text-sm text-gray-500 dark:text-gray-400 block mb-1">Description</label>
                  {editMode ? (
                    <textarea
                      name="description"
                      value={formData.description || ''}
                      onChange={handleChange}
                      rows={3}
                      className="w-full p-2 text-sm border dark:border-gray-600 rounded bg-white dark:bg-gray-700 dark:text-white"
                      placeholder="Add a description..."
                    />
                  ) : (
                    <p className="text-sm text-gray-700 dark:text-gray-300 whitespace-pre-wrap">
                      {selectedArtifact?.description || 'Add a description...'}
                    </p>
                  )}
                </div>

                {/* Linked Subcategories */}
                <div className="mb-4">
                  <label className="text-sm text-gray-500 dark:text-gray-400 block mb-1">Linked Subcategories</label>
                  {editMode ? (
                    <div className="relative" ref={dropdownRef}>
                      <div
                        className="w-full p-2 border dark:border-gray-600 rounded flex items-center flex-wrap gap-1 min-h-[42px] cursor-pointer bg-white dark:bg-gray-700"
                        onClick={() => setDropdownOpen(prev => !prev)}
                      >
                        {formData.linkedSubcategoryIds?.length > 0 ? (
                          formData.linkedSubcategoryIds.map(id => (
                            <span key={id} className="px-2 py-1 bg-blue-600 text-white rounded-full text-xs flex items-center gap-1">
                              {id}
                              <button
                                onClick={(e) => {
                                  e.stopPropagation();
                                  handleSubcategoryIdChange(id);
                                }}
                                className="text-blue-100 hover:text-white"
                              >
                                <X size={12} />
                              </button>
                            </span>
                          ))
                        ) : (
                          <span className="text-gray-400 dark:text-gray-500 text-sm">Select subcategories</span>
                        )}
                      </div>
                      {dropdownOpen && (
                        <div className="absolute z-10 mt-1 w-full bg-white dark:bg-gray-800 border dark:border-gray-600 rounded shadow-lg max-h-40 overflow-y-auto">
                          {subcategoryIds.length > 0 ? (
                            subcategoryIds.map(id => (
                              <div
                                key={id}
                                className={`p-2 hover:bg-gray-100 dark:hover:bg-gray-700 cursor-pointer text-sm ${formData.linkedSubcategoryIds?.includes(id) ? 'bg-blue-50 dark:bg-blue-900/30' : ''
                                  }`}
                                onClick={() => handleSubcategoryIdChange(id)}
                              >
                                {id}
                              </div>
                            ))
                          ) : (
                            <p className="p-2 text-gray-500 text-sm">No subcategories available</p>
                          )}
                        </div>
                      )}
                    </div>
                  ) : (
                    <div className="flex flex-wrap gap-1">
                      {selectedArtifact?.linkedSubcategoryIds?.length > 0 ? (
                        selectedArtifact.linkedSubcategoryIds.map(id => (
                          <span key={id} className="px-2 py-1 bg-blue-600 text-white rounded-full text-xs">
                            {id}
                          </span>
                        ))
                      ) : (
                        <span className="text-sm text-gray-400 dark:text-gray-500">No subcategories linked</span>
                      )}
                    </div>
                  )}
                </div>

                {/* Linked Controls */}
                <div className="mb-4">
                  <label className="text-sm text-gray-500 dark:text-gray-400 block mb-1 flex items-center gap-1">
                    <Shield size={14} />
                    Linked Controls
                  </label>
                  <div className="flex flex-wrap gap-1">
                    {linkedControls.length > 0 ? (
                      linkedControls.map(ctrl => (
                        <button
                          key={ctrl.controlId}
                          onClick={() => navigate(`/controls?selected=${encodeURIComponent(ctrl.controlId)}`)}
                          className="px-2 py-1 bg-emerald-600 hover:bg-emerald-700 text-white rounded-full text-xs flex items-center gap-1 transition-colors"
                          title={ctrl.implementationDescription || 'View control'}
                        >
                          <Shield size={10} />
                          {ctrl.controlId}
                        </button>
                      ))
                    ) : (
                      <span className="text-sm text-gray-400 dark:text-gray-500">No controls linked to these requirements</span>
                    )}
                  </div>
                </div>
              </div>

              {/* Details section */}
              <div>
                <h3 className="text-sm font-semibold text-gray-700 dark:text-gray-300 mb-4 flex items-center gap-2">
                  <ChevronRight size={16} className="rotate-90" />
                  Details
                </h3>

                <div className="space-y-4">
                  {/* Assignee */}
                  <div className="flex items-center justify-between">
                    <span className="text-sm text-gray-500 dark:text-gray-400">Assignee</span>
                    {editMode ? (
                      <select
                        name="assigneeId"
                        value={formData.assigneeId || ''}
                        onChange={handleChange}
                        className="p-1 text-sm border dark:border-gray-600 rounded bg-white dark:bg-gray-700 dark:text-white"
                      >
                        <option value="">Unassigned</option>
                        {users.map(user => (
                          <option key={user.id} value={user.id}>{user.name}</option>
                        ))}
                      </select>
                    ) : (
                      <span className="text-sm text-gray-700 dark:text-gray-300">
                        {getUserById(selectedArtifact?.assigneeId)?.name || 'Unassigned'}
                      </span>
                    )}
                  </div>

                  {/* Reporter */}
                  <div className="flex items-center justify-between">
                    <span className="text-sm text-gray-500 dark:text-gray-400">Reporter</span>
                    {editMode ? (
                      <select
                        name="reporterId"
                        value={formData.reporterId || ''}
                        onChange={handleChange}
                        className="p-1 text-sm border dark:border-gray-600 rounded bg-white dark:bg-gray-700 dark:text-white"
                      >
                        <option value="">None</option>
                        {users.map(user => (
                          <option key={user.id} value={user.id}>{user.name}</option>
                        ))}
                      </select>
                    ) : (
                      <span className="text-sm text-gray-700 dark:text-gray-300">
                        {getUserById(selectedArtifact?.reporterId)?.name || 'None'}
                      </span>
                    )}
                  </div>

                  {/* Priority */}
                  <div className="flex items-center justify-between">
                    <span className="text-sm text-gray-500 dark:text-gray-400">Priority</span>
                    {editMode ? (
                      <select
                        name="priority"
                        value={formData.priority || 'Medium'}
                        onChange={handleChange}
                        className="p-1 text-sm border dark:border-gray-600 rounded bg-white dark:bg-gray-700 dark:text-white"
                      >
                        <option value="High">High</option>
                        <option value="Medium">Medium</option>
                        <option value="Low">Low</option>
                      </select>
                    ) : (
                      <span className="text-sm text-gray-700 dark:text-gray-300">{selectedArtifact?.priority || 'Medium'}</span>
                    )}
                  </div>

                  {/* Artifact ID moved into Key details above (issue #306) —
                      it is shown for every artifact now, not just new ones. */}
                </div>
              </div>

              {/* Save/Cancel buttons for edit mode */}
              {editMode && (
                <div className="flex gap-2 mt-6 pt-4 border-t dark:border-gray-700">
                  <button
                    onClick={handleSubmit}
                    className="flex items-center gap-2 bg-blue-600 hover:bg-blue-700 text-white py-2 px-4 rounded text-sm"
                  >
                    <Save size={16} />
                    {selectedArtifact ? 'Save Changes' : 'Create Artifact'}
                  </button>
                  <button
                    onClick={() => {
                      if (selectedArtifact) {
                        setEditMode(false);
                        setFormData({
                          ...selectedArtifact,
                          linkedSubcategoryIds: selectedArtifact.linkedSubcategoryIds || []
                        });
                      } else {
                        setSelectedArtifact(null);
                        resetForm();
                      }
                    }}
                    className="flex items-center gap-2 bg-gray-200 hover:bg-gray-300 dark:bg-gray-700 dark:hover:bg-gray-600 text-gray-700 dark:text-gray-300 py-2 px-4 rounded text-sm"
                  >
                    <X size={16} />
                    Cancel
                  </button>
                </div>
              )}
            </div>
          </div>
        )}
      </div>
    </div>
  );
};

export default Artifacts;
