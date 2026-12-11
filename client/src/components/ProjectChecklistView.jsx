import { Fragment, useEffect, useMemo, useState } from 'react';
import {
  addChecklistChildInTree,
  checklistHasNestedItems,
  checklistTreeMatchesQuery,
  countChecklistBoard,
  countChecklistSubtree,
  createBlankChecklistBoard,
  createTemplateFromBoard,
  cycleChecklistItemStatusInTree,
  deleteChecklistItemInTree,
  findChecklistItemInTree,
  indentChecklistItemInTree,
  instantiateChecklistTemplate,
  makeChecklistId,
  moveChecklistItemInTree,
  outdentChecklistItemInTree,
  parseOutlineToChecklistNodes,
  parseOutlineToChecklistSections,
  reorderChecklistSiblingsInTree,
  setAllChecklistCollapsedInTree,
  tallyChecklistItems,
  updateChecklistItemInTree,
} from '../services/taskApi.js';
import { AutoWrapInput } from './AutoWrapInput.jsx';

const STATUS_META = {
  not_started: {
    label: 'Not Started',
    icon: '',
    pillClass: 'is-not-started',
  },
  in_progress: {
    label: 'In Progress',
    icon: 'schedule',
    pillClass: 'is-in-progress',
  },
  completed: {
    label: 'Completed',
    icon: 'check',
    pillClass: 'is-completed',
  },
};

function countSubtreeNodes(node) {
  if (!node) return 0;
  const children = Array.isArray(node.children) ? node.children : [];
  return 1 + children.reduce((sum, child) => sum + countSubtreeNodes(child), 0);
}

function itemMatchesFilter(item, statusFilter, normalizedQuery) {
  if (!item) return false;
  const children = Array.isArray(item.children) ? item.children : [];
  const matchesStatus = statusFilter === 'all' || item.status === statusFilter;
  const matchesQuery =
    !normalizedQuery ||
    String(item.title || '').toLowerCase().includes(normalizedQuery) ||
    String(item.note || '').toLowerCase().includes(normalizedQuery);

  if (matchesStatus && matchesQuery) return true;
  return children.some((child) => itemMatchesFilter(child, statusFilter, normalizedQuery));
}

function hasAnyCollapsedBranch(items) {
  for (const item of items || []) {
    if (!item) continue;
    const children = Array.isArray(item.children) ? item.children : [];
    if (children.length > 0 && item.collapsed) return true;
    if (children.length > 0 && hasAnyCollapsedBranch(children)) return true;
  }
  return false;
}

export function ProjectChecklistView({
  project,
  checklistId = null,
  templates = [],
  onSelectChecklist,
  onUpdateProjectChecklists,
  onUpdateChecklistTemplates,
  onNotify,
}) {
  const boards = Array.isArray(project?.checklists) ? project.checklists : [];

  const activeBoard = useMemo(() => {
    if (boards.length === 0) return null;
    if (checklistId) {
      const matched = boards.find((b) => b.id === checklistId);
      if (matched) return matched;
    }
    return boards[0];
  }, [boards, checklistId]);

  const [statusFilter, setStatusFilter] = useState('all'); // 'all' | 'not_started' | 'in_progress' | 'completed'
  const [searchQuery, setSearchQuery] = useState('');
  const [activeOutlineSectionId, setActiveOutlineSectionId] = useState(null);
  const [editingBoardTitle, setEditingBoardTitle] = useState(false);
  const [boardTitleDraft, setBoardTitleDraft] = useState('');

  // Section inline creation & rename
  const [addingSection, setAddingSection] = useState(false);
  const [newSectionTitle, setNewSectionTitle] = useState('');
  const [editingSectionId, setEditingSectionId] = useState(null);
  const [sectionTitleDraft, setSectionTitleDraft] = useState('');

  // Per-section root quick-add drafts: { [sectionId]: string }
  const [sectionDrafts, setSectionDrafts] = useState({});

  // Inline child composer: { sectionId, parentId }
  const [childComposerTarget, setChildComposerTarget] = useState(null);
  const [childDraftTitle, setChildDraftTitle] = useState('');

  // Per-item inline editing & popovers
  const [editingItemId, setEditingItemId] = useState(null);
  const [itemTitleDraft, setItemTitleDraft] = useState('');
  const [editingNoteItemId, setEditingNoteItemId] = useState(null);
  const [itemNoteDraft, setItemNoteDraft] = useState('');
  const [openItemMenuId, setOpenItemMenuId] = useState(null);
  const [openSectionMenuId, setOpenSectionMenuId] = useState(null);

  // Drag state within same sibling group
  const [dragState, setDragState] = useState(null); // { sectionId, parentId, itemId }
  const [dragOverItemId, setDragOverItemId] = useState(null);

  // Inline Bulk Add / Multi-Point Outline Importer
  const [bulkPanelOpen, setBulkPanelOpen] = useState(false);
  const [bulkMode, setBulkMode] = useState('sections'); // 'sections' | 'section' | 'parent'
  const [bulkTargetSectionId, setBulkTargetSectionId] = useState('');
  const [bulkTargetParentId, setBulkTargetParentId] = useState(null);
  const [bulkSectionTitleDraft, setBulkSectionTitleDraft] = useState('');
  const [bulkText, setBulkText] = useState('');

  // Modals
  const [newBoardModalOpen, setNewBoardModalOpen] = useState(false);
  const [newBoardTitle, setNewBoardTitle] = useState('');
  const [templateModalOpen, setTemplateModalOpen] = useState(false);
  const [selectedTemplateId, setSelectedTemplateId] = useState('');
  const [templateBoardTitle, setTemplateBoardTitle] = useState('');
  const [saveTplModalOpen, setSaveTplModalOpen] = useState(false);
  const [saveTplName, setSaveTplName] = useState('');
  const [saveTplDesc, setSaveTplDesc] = useState('');
  const [confirmState, setConfirmState] = useState(null); // { kind: 'board' | 'section', id, title, itemCount }

  useEffect(() => {
    setEditingBoardTitle(false);
    setEditingSectionId(null);
    setEditingItemId(null);
    setEditingNoteItemId(null);
    setOpenItemMenuId(null);
    setOpenSectionMenuId(null);
    setChildComposerTarget(null);
    setChildDraftTitle('');
    setBulkPanelOpen(false);
    setBulkText('');
    setBulkSectionTitleDraft('');
    setStatusFilter('all');
    setSearchQuery('');
    setActiveOutlineSectionId(activeBoard?.sections?.[0]?.id || null);
  }, [activeBoard?.id]);

  // Dismiss open popovers on outside click or Escape
  useEffect(() => {
    if (!openItemMenuId && !openSectionMenuId) return undefined;

    function handleDocClick(e) {
      if (e.target.closest?.('.chk-popover-anchor')) return;
      setOpenItemMenuId(null);
      setOpenSectionMenuId(null);
    }

    function handleKeyDown(e) {
      if (e.key === 'Escape') {
        setOpenItemMenuId(null);
        setOpenSectionMenuId(null);
      }
    }

    document.addEventListener('mousedown', handleDocClick);
    document.addEventListener('keydown', handleKeyDown);
    return () => {
      document.removeEventListener('mousedown', handleDocClick);
      document.removeEventListener('keydown', handleKeyDown);
    };
  }, [openItemMenuId, openSectionMenuId]);

  const boardStats = useMemo(() => countChecklistBoard(activeBoard), [activeBoard]);
  const boardHasNested = useMemo(() => {
    if (!activeBoard) return false;
    return (activeBoard.sections || []).some((sec) => checklistHasNestedItems(sec.items));
  }, [activeBoard]);
  const boardHasCollapsed = useMemo(() => {
    if (!activeBoard) return false;
    return (activeBoard.sections || []).some((sec) => hasAnyCollapsedBranch(sec.items));
  }, [activeBoard]);

  const normalizedQuery = searchQuery.trim().toLowerCase();
  const isFiltering = statusFilter !== 'all' || normalizedQuery.length > 0;

  const bulkTargetParentTitle = useMemo(() => {
    if (!activeBoard || !bulkTargetSectionId || !bulkTargetParentId) return '';
    const sec = (activeBoard.sections || []).find((s) => s.id === bulkTargetSectionId);
    if (!sec) return '';
    return findChecklistItemInTree(sec.items || [], bulkTargetParentId)?.title || '';
  }, [activeBoard, bulkTargetSectionId, bulkTargetParentId]);

  const bulkPreview = useMemo(() => {
    if (!bulkPanelOpen || !bulkText.trim()) {
      return { sections: [], nodes: [], sectionCount: 0, pointCount: 0 };
    }
    if (bulkMode === 'sections') {
      const sections = parseOutlineToChecklistSections(
        bulkText,
        bulkSectionTitleDraft.trim() || 'New Section'
      );
      const pointCount = sections.reduce(
        (sum, sec) => sum + (sec.items || []).reduce((s, it) => s + countSubtreeNodes(it), 0),
        0
      );
      return { sections, nodes: [], sectionCount: sections.length, pointCount };
    }
    const nodes = parseOutlineToChecklistNodes(bulkText);
    const pointCount = nodes.reduce((sum, it) => sum + countSubtreeNodes(it), 0);
    return { sections: [], nodes, sectionCount: 0, pointCount };
  }, [bulkPanelOpen, bulkMode, bulkText, bulkSectionTitleDraft]);

  function openBulkPanel(mode = 'sections', sectionId = null, parentId = null) {
    const firstSectionId = activeBoard?.sections?.[0]?.id || '';
    setOpenItemMenuId(null);
    setOpenSectionMenuId(null);
    setBulkMode(mode);
    setBulkTargetSectionId(sectionId || firstSectionId);
    setBulkTargetParentId(parentId);
    setBulkPanelOpen(true);
    requestAnimationFrame(() => {
      document.querySelector('.chk-bulk-card')?.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
    });
  }

  function handleApplyBulkOutline(e) {
    e?.preventDefault();
    if (!activeBoard || !bulkText.trim()) return;

    if (bulkMode === 'sections') {
      const createdSections = parseOutlineToChecklistSections(
        bulkText,
        bulkSectionTitleDraft.trim() || 'New Section'
      );
      if (createdSections.length === 0) return;
      updateActiveBoard((b) => ({
        ...b,
        sections: [...(b.sections || []), ...createdSections],
      }));
      setActiveOutlineSectionId(createdSections[0].id);
      const ptsCount = createdSections.reduce(
        (sum, sec) => sum + (sec.items || []).reduce((s, it) => s + countSubtreeNodes(it), 0),
        0
      );
      onNotify?.(
        `Added ${createdSections.length} ${
          createdSections.length === 1 ? 'section' : 'sections'
        } with ${ptsCount} ${ptsCount === 1 ? 'point' : 'points'}`
      );
    } else {
      const nodes = parseOutlineToChecklistNodes(bulkText);
      if (nodes.length === 0) return;
      const targetSecId = bulkTargetSectionId || activeBoard.sections?.[0]?.id;
      if (!targetSecId) return;
      const parentId = bulkMode === 'parent' ? bulkTargetParentId : null;
      updateActiveBoard((b) => ({
        ...b,
        sections: (b.sections || []).map((s) =>
          s.id === targetSecId
            ? { ...s, collapsed: false, items: addChecklistChildInTree(s.items || [], parentId, nodes) }
            : s
        ),
      }));
      const ptsCount = nodes.reduce((sum, it) => sum + countSubtreeNodes(it), 0);
      onNotify?.(`Added ${ptsCount} ${ptsCount === 1 ? 'point' : 'points'}`);
    }

    setBulkText('');
    setBulkSectionTitleDraft('');
    setBulkPanelOpen(false);
  }

  function handlePasteIntoNewSection(e) {
    const text = e.clipboardData?.getData('text/plain');
    if (!text || !text.includes('\n') || !activeBoard) return;
    const createdSections = parseOutlineToChecklistSections(text, 'New Section');
    if (createdSections.length === 0) return;
    e.preventDefault();
    updateActiveBoard((b) => ({
      ...b,
      sections: [...(b.sections || []), ...createdSections],
    }));
    setActiveOutlineSectionId(createdSections[0].id);
    setNewSectionTitle('');
    setAddingSection(false);
    const ptsCount = createdSections.reduce(
      (sum, sec) => sum + (sec.items || []).reduce((s, it) => s + countSubtreeNodes(it), 0),
      0
    );
    onNotify?.(
      `Created ${createdSections.length} ${
        createdSections.length === 1 ? 'section' : 'sections'
      } with ${ptsCount} ${ptsCount === 1 ? 'point' : 'points'}`
    );
  }

  function renderPreviewNodes(nodes, depth = 0) {
    return nodes.map((node) => (
      <Fragment key={node.id}>
        <div className="chk-bulk-preview-item" style={{ '--chk-depth': depth }}>
          <span className="chk-bulk-preview-dot" aria-hidden="true" />
          <span className="chk-bulk-preview-text">{node.title}</span>
          {Array.isArray(node.children) && node.children.length > 0 && (
            <span className="chk-bulk-preview-count chk-num">{node.children.length}</span>
          )}
        </div>
        {Array.isArray(node.children) &&
          node.children.length > 0 &&
          renderPreviewNodes(node.children, depth + 1)}
      </Fragment>
    ));
  }

  function commitBoards(nextBoards, trashEntries = []) {
    onUpdateProjectChecklists?.(project.id, nextBoards, trashEntries);
  }

  function updateActiveBoard(updater) {
    if (!activeBoard) return;
    const nextBoards = boards.map((b) => (b.id === activeBoard.id ? updater(b) : b));
    commitBoards(nextBoards);
  }

  // Board actions
  function handleCreateBlankBoard(e) {
    e?.preventDefault();
    const title = newBoardTitle.trim() || `Checklist ${boards.length + 1}`;
    const created = createBlankChecklistBoard(title);
    commitBoards([...boards, created]);
    setNewBoardTitle('');
    setNewBoardModalOpen(false);
    onSelectChecklist?.(created.id);
    onNotify?.(`Created "${created.title}"`);
  }

  function handleQuickCreateBlank() {
    const created = createBlankChecklistBoard('Checklist');
    commitBoards([...boards, created]);
    onSelectChecklist?.(created.id);
    onNotify?.('Created checklist');
  }

  function handleOpenTemplateModal() {
    const first = templates[0];
    setSelectedTemplateId(first?.id || '');
    setTemplateBoardTitle(first?.name || '');
    setTemplateModalOpen(true);
  }

  function handleInstantiateTemplate(e) {
    e?.preventDefault();
    const tpl = templates.find((t) => t.id === selectedTemplateId) || templates[0];
    if (!tpl) return;
    const created = instantiateChecklistTemplate(
      tpl,
      templateBoardTitle.trim() || tpl.name
    );
    commitBoards([...boards, created]);
    setTemplateModalOpen(false);
    onSelectChecklist?.(created.id);
    onNotify?.(`Created "${created.title}" from template`);
  }

  function handleDeleteCustomTemplate(templateId) {
    const target = templates.find((t) => t.id === templateId);
    if (!target || target.builtIn) return;
    const next = templates.filter((t) => t.id !== templateId);
    onUpdateChecklistTemplates?.(next);
    if (selectedTemplateId === templateId) {
      const fallback = next[0];
      setSelectedTemplateId(fallback?.id || '');
      setTemplateBoardTitle(fallback?.name || '');
    }
    onNotify?.(`Deleted template "${target.name}"`);
  }

  function handleOpenSaveTemplate() {
    if (!activeBoard) return;
    setSaveTplName(activeBoard.title);
    setSaveTplDesc('');
    setSaveTplModalOpen(true);
  }

  function handleSaveAsTemplate(e) {
    e?.preventDefault();
    if (!activeBoard) return;
    const name = saveTplName.trim();
    if (!name) return;
    const tpl = createTemplateFromBoard(activeBoard, name, saveTplDesc);
    onUpdateChecklistTemplates?.([...templates, tpl]);
    setSaveTplModalOpen(false);
    onNotify?.(`Saved template "${tpl.name}"`);
  }

  function commitBoardRename() {
    setEditingBoardTitle(false);
    const trimmed = boardTitleDraft.trim();
    if (!activeBoard || !trimmed || trimmed === activeBoard.title) return;
    updateActiveBoard((b) => ({ ...b, title: trimmed }));
  }

  function handleToggleAllBranches() {
    if (!activeBoard) return;
    const shouldCollapse = !boardHasCollapsed;
    updateActiveBoard((b) => ({
      ...b,
      sections: (b.sections || []).map((s) => ({
        ...s,
        collapsed: false,
        items: setAllChecklistCollapsedInTree(s.items || [], shouldCollapse),
      })),
    }));
  }

  function handleConfirmDelete() {
    if (!confirmState) return;
    const now = new Date().toISOString();

    if (confirmState.kind === 'board') {
      const targetBoard = boards.find((b) => b.id === confirmState.id);
      if (!targetBoard) {
        setConfirmState(null);
        return;
      }
      const nextBoards = boards.filter((b) => b.id !== targetBoard.id);
      const trashEntry = {
        id: makeChecklistId('trash'),
        type: 'checklist',
        title: targetBoard.title,
        projectId: project.id,
        projectTitle: project.title,
        checklistId: targetBoard.id,
        sectionId: '',
        deletedAt: now,
        data: targetBoard,
      };
      commitBoards(nextBoards, [trashEntry]);
      setConfirmState(null);
      if (nextBoards.length > 0) {
        onSelectChecklist?.(nextBoards[0].id);
      } else {
        onSelectChecklist?.(null);
      }
      onNotify?.(`Moved "${targetBoard.title}" to Trash`);
      return;
    }

    if (confirmState.kind === 'section' && activeBoard) {
      const targetSec = (activeBoard.sections || []).find((s) => s.id === confirmState.id);
      if (!targetSec) {
        setConfirmState(null);
        return;
      }
      const trashEntries = (targetSec.items || []).map((item) => ({
        id: makeChecklistId('trash'),
        type: 'checklist-item',
        title: item.title,
        projectId: project.id,
        projectTitle: project.title,
        checklistId: activeBoard.id,
        sectionId: targetSec.id,
        deletedAt: now,
        data: item,
      }));
      const nextBoards = boards.map((b) =>
        b.id === activeBoard.id
          ? { ...b, sections: (b.sections || []).filter((s) => s.id !== targetSec.id) }
          : b
      );
      commitBoards(nextBoards, trashEntries);
      setConfirmState(null);
      onNotify?.(
        `Deleted "${targetSec.title}" (${trashEntries.length} ${
          trashEntries.length === 1 ? 'point' : 'points'
        } moved to Trash)`
      );
    }
  }

  // Section actions
  function handleCreateSection(e) {
    e?.preventDefault();
    const title = newSectionTitle.trim();
    if (!title || !activeBoard) return;
    const sec = {
      id: makeChecklistId('sec'),
      title,
      collapsed: false,
      items: [],
    };
    updateActiveBoard((b) => ({ ...b, sections: [...(b.sections || []), sec] }));
    setNewSectionTitle('');
    setAddingSection(false);
    setActiveOutlineSectionId(sec.id);
  }

  function handleJumpToSection(section) {
    setActiveOutlineSectionId(section.id);
    if (section.collapsed) {
      updateActiveBoard((b) => ({
        ...b,
        sections: (b.sections || []).map((s) =>
          s.id === section.id ? { ...s, collapsed: false } : s
        ),
      }));
    }
    const el = document.getElementById(`chk-sec-${section.id}`);
    el?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  }

  function handleToggleSectionCollapse(sectionId) {
    updateActiveBoard((b) => ({
      ...b,
      sections: (b.sections || []).map((s) =>
        s.id === sectionId ? { ...s, collapsed: !s.collapsed } : s
      ),
    }));
  }

  function commitSectionRename(sectionId) {
    setEditingSectionId(null);
    const trimmed = sectionTitleDraft.trim();
    if (!trimmed) return;
    updateActiveBoard((b) => ({
      ...b,
      sections: (b.sections || []).map((s) =>
        s.id === sectionId ? { ...s, title: trimmed } : s
      ),
    }));
  }

  function handleMoveSection(sectionId, direction) {
    if (!activeBoard) return;
    const secs = [...(activeBoard.sections || [])];
    const idx = secs.findIndex((s) => s.id === sectionId);
    const targetIdx = idx + direction;
    if (idx === -1 || targetIdx < 0 || targetIdx >= secs.length) return;
    const [moved] = secs.splice(idx, 1);
    secs.splice(targetIdx, 0, moved);
    updateActiveBoard((b) => ({ ...b, sections: secs }));
  }

  function handleRequestDeleteSection(sec) {
    const items = sec.items || [];
    if (items.length === 0) {
      updateActiveBoard((b) => ({
        ...b,
        sections: (b.sections || []).filter((s) => s.id !== sec.id),
      }));
      return;
    }
    const totalCount = items.reduce((sum, it) => sum + countSubtreeNodes(it), 0);
    setConfirmState({
      kind: 'section',
      id: sec.id,
      title: sec.title,
      itemCount: totalCount,
    });
  }

  // Recursive Item Actions
  function getSectionDraft(sectionId) {
    return sectionDrafts[sectionId] || '';
  }

  function setSectionDraft(sectionId, title) {
    setSectionDrafts((prev) => ({
      ...prev,
      [sectionId]: title,
    }));
  }

  function handleAddRootItem(sectionId) {
    const title = String(getSectionDraft(sectionId) || '').trim();
    if (!title || !activeBoard) return;
    const newItem = {
      id: makeChecklistId('item'),
      title,
      status: 'not_started',
      note: '',
      collapsed: false,
      children: [],
      createdAt: new Date().toISOString(),
    };
    updateActiveBoard((b) => ({
      ...b,
      sections: (b.sections || []).map((s) =>
        s.id === sectionId
          ? { ...s, collapsed: false, items: addChecklistChildInTree(s.items || [], null, newItem) }
          : s
      ),
    }));
    setSectionDraft(sectionId, '');
  }

  function handleAddChildItem(sectionId, parentId) {
    const title = String(childDraftTitle || '').trim();
    if (!title || !activeBoard) return;
    const newItem = {
      id: makeChecklistId('item'),
      title,
      status: 'not_started',
      note: '',
      collapsed: false,
      children: [],
      createdAt: new Date().toISOString(),
    };
    updateActiveBoard((b) => ({
      ...b,
      sections: (b.sections || []).map((s) =>
        s.id === sectionId
          ? { ...s, collapsed: false, items: addChecklistChildInTree(s.items || [], parentId, newItem) }
          : s
      ),
    }));
    setChildDraftTitle('');
  }

  function handlePasteOutline(e, sectionId, parentId = null) {
    const text = e.clipboardData?.getData('text/plain');
    if (!text || !text.includes('\n')) return;
    const nodes = parseOutlineToChecklistNodes(text);
    if (nodes.length === 0) return;

    e.preventDefault();
    updateActiveBoard((b) => ({
      ...b,
      sections: (b.sections || []).map((s) =>
        s.id === sectionId
          ? { ...s, collapsed: false, items: addChecklistChildInTree(s.items || [], parentId, nodes) }
          : s
      ),
    }));

    const totalAdded = nodes.reduce((sum, n) => sum + countSubtreeNodes(n), 0);
    if (parentId) {
      setChildDraftTitle('');
    } else {
      setSectionDraft(sectionId, '');
    }
    onNotify?.(`Added ${totalAdded} ${totalAdded === 1 ? 'point' : 'points'} from outline`);
  }

  function handleCycleItemStatus(sectionId, itemId) {
    updateActiveBoard((b) => ({
      ...b,
      sections: (b.sections || []).map((s) =>
        s.id === sectionId
          ? { ...s, items: cycleChecklistItemStatusInTree(s.items || [], itemId) }
          : s
      ),
    }));
  }

  function handleUpdateItem(sectionId, itemId, patch) {
    updateActiveBoard((b) => ({
      ...b,
      sections: (b.sections || []).map((s) =>
        s.id === sectionId
          ? { ...s, items: updateChecklistItemInTree(s.items || [], itemId, patch) }
          : s
      ),
    }));
  }

  function handleToggleBranchCollapse(sectionId, item) {
    handleUpdateItem(sectionId, item.id, { collapsed: !item.collapsed });
  }

  function handleDeleteItem(sectionId, item, parentItemId = null) {
    if (!activeBoard) return;
    let removedItem = item;
    const nextBoards = boards.map((b) => {
      if (b.id !== activeBoard.id) return b;
      return {
        ...b,
        sections: (b.sections || []).map((s) => {
          if (s.id !== sectionId) return s;
          const res = deleteChecklistItemInTree(s.items || [], item.id);
          if (res.removed) removedItem = res.removed;
          return { ...s, items: res.items };
        }),
      };
    });

    const trashEntry = {
      id: makeChecklistId('trash'),
      type: 'checklist-item',
      title: removedItem.title,
      projectId: project.id,
      projectTitle: project.title,
      checklistId: activeBoard.id,
      sectionId,
      ...(parentItemId ? { parentItemId } : {}),
      deletedAt: new Date().toISOString(),
      data: removedItem,
    };
    commitBoards(nextBoards, [trashEntry]);
    onNotify?.(`Moved "${removedItem.title}" to Trash`);
  }

  function handleMoveItem(sectionId, itemId, direction) {
    updateActiveBoard((b) => ({
      ...b,
      sections: (b.sections || []).map((s) =>
        s.id === sectionId
          ? { ...s, items: moveChecklistItemInTree(s.items || [], itemId, direction) }
          : s
      ),
    }));
  }

  function handleIndentItem(sectionId, itemId) {
    updateActiveBoard((b) => ({
      ...b,
      sections: (b.sections || []).map((s) =>
        s.id === sectionId
          ? { ...s, items: indentChecklistItemInTree(s.items || [], itemId) }
          : s
      ),
    }));
    setOpenItemMenuId(null);
  }

  function handleOutdentItem(sectionId, itemId) {
    updateActiveBoard((b) => ({
      ...b,
      sections: (b.sections || []).map((s) =>
        s.id === sectionId
          ? { ...s, items: outdentChecklistItemInTree(s.items || [], itemId) }
          : s
      ),
    }));
    setOpenItemMenuId(null);
  }

  function handleDropItemOnTarget(targetSectionId, targetParentId, targetItemId) {
    if (
      !dragState ||
      dragState.sectionId !== targetSectionId ||
      dragState.parentId !== targetParentId ||
      dragState.itemId === targetItemId
    ) {
      setDragState(null);
      setDragOverItemId(null);
      return;
    }
    updateActiveBoard((b) => ({
      ...b,
      sections: (b.sections || []).map((s) =>
        s.id === targetSectionId
          ? {
              ...s,
              items: reorderChecklistSiblingsInTree(
                s.items || [],
                dragState.itemId,
                targetItemId
              ),
            }
          : s
      ),
    }));
    setDragState(null);
    setDragOverItemId(null);
  }

  function handleMoveItemToSection(fromSectionId, itemId, toSectionId) {
    if (!toSectionId || fromSectionId === toSectionId) return;
    let movedItem = null;
    updateActiveBoard((b) => {
      const removed = (b.sections || []).map((s) => {
        if (s.id !== fromSectionId) return s;
        const res = deleteChecklistItemInTree(s.items || [], itemId);
        if (res.removed) movedItem = res.removed;
        return { ...s, items: res.items };
      });
      if (!movedItem) return b;
      return {
        ...b,
        sections: removed.map((s) =>
          s.id === toSectionId
            ? { ...s, collapsed: false, items: [...(s.items || []), movedItem] }
            : s
        ),
      };
    });
    setOpenItemMenuId(null);
  }

  function openChildComposer(sectionId, parentItem) {
    setOpenItemMenuId(null);
    setOpenSectionMenuId(null);
    if (parentItem.collapsed) {
      handleUpdateItem(sectionId, parentItem.id, { collapsed: false });
    }
    setChildComposerTarget({ sectionId, parentId: parentItem.id });
    setChildDraftTitle('');
  }

  function renderChecklistTree(section, nodes, depth = 0, parentId = null) {
    const visibleNodes = isFiltering
      ? nodes.filter((n) => itemMatchesFilter(n, statusFilter, normalizedQuery))
      : nodes;

    const otherSections = (activeBoard?.sections || []).filter((s) => s.id !== section.id);

    return visibleNodes.map((item, idx) => {
      const meta = STATUS_META[item.status] || STATUS_META.not_started;
      const children = Array.isArray(item.children) ? item.children : [];
      const hasChildren = children.length > 0;
      const isExpanded = isFiltering ? true : !item.collapsed;
      const subStats = hasChildren ? countChecklistSubtree(item) : null;
      const isDragging = dragState?.itemId === item.id;
      const isDragOver =
        dragOverItemId === item.id &&
        dragState?.sectionId === section.id &&
        dragState?.parentId === parentId;
      const isMenuOpen = openItemMenuId === item.id;
      const isAddingChildHere =
        childComposerTarget?.sectionId === section.id &&
        childComposerTarget?.parentId === item.id;

      return (
        <Fragment key={item.id}>
          <div
            className={`chk-item-row ${meta.pillClass} ${
              hasChildren ? 'is-parent' : 'is-leaf'
            } ${depth > 0 ? 'is-nested' : ''} ${isDragging ? 'is-dragging' : ''} ${
              isDragOver ? 'is-drag-over' : ''
            } ${isMenuOpen ? 'has-open-popover' : ''}`}
            style={{ '--chk-depth': depth }}
            draggable={!isFiltering}
            onDragStart={(e) => {
              e.stopPropagation();
              setDragState({ sectionId: section.id, parentId, itemId: item.id });
            }}
            onDragOver={(e) => {
              if (
                !isFiltering &&
                dragState?.sectionId === section.id &&
                dragState?.parentId === parentId
              ) {
                e.preventDefault();
                e.stopPropagation();
                setDragOverItemId(item.id);
              }
            }}
            onDragLeave={() => {
              if (dragOverItemId === item.id) setDragOverItemId(null);
            }}
            onDrop={(e) => {
              e.stopPropagation();
              handleDropItemOnTarget(section.id, parentId, item.id);
            }}
            onDragEnd={() => {
              setDragState(null);
              setDragOverItemId(null);
            }}
          >
            {depth > 0 && (
              <div className="chk-tree-guides" aria-hidden="true">
                {Array.from({ length: depth }).map((_, levelIdx) => (
                  <span
                    key={levelIdx}
                    className={`chk-tree-guide-line ${
                      levelIdx === depth - 1 ? 'is-current' : ''
                    }`}
                    style={{ '--guide-level': levelIdx }}
                  />
                ))}
              </div>
            )}

            <div className="chk-item-main">
              {hasChildren ? (
                <button
                  type="button"
                  className={`chk-branch-toggle ${isExpanded ? 'is-open' : ''}`}
                  onClick={() => handleToggleBranchCollapse(section.id, item)}
                  aria-label={isExpanded ? `Collapse "${item.title}"` : `Expand "${item.title}"`}
                  aria-expanded={isExpanded}
                  title={isExpanded ? 'Collapse sub-points' : 'Expand sub-points'}
                >
                  <span className="material-symbols-outlined" style={{ fontSize: 15 }}>
                    chevron_right
                  </span>
                </button>
              ) : (
                <span className="chk-branch-spacer" aria-hidden="true" />
              )}

              <button
                type="button"
                className={`chk-state-btn ${meta.pillClass}`}
                onClick={() => handleCycleItemStatus(section.id, item.id)}
                aria-label={`Cycle status for "${item.title}" (currently ${meta.label})`}
                title={`${meta.label} — click to advance`}
              >
                {meta.icon && (
                  <span className="material-symbols-outlined" style={{ fontSize: 12 }}>
                    {meta.icon}
                  </span>
                )}
              </button>

              <div className="chk-item-body">
                {editingItemId === item.id ? (
                  <input
                    type="text"
                    className="chk-item-title-input"
                    value={itemTitleDraft}
                    onChange={(e) => setItemTitleDraft(e.target.value)}
                    onBlur={() => {
                      const trimmed = itemTitleDraft.trim();
                      setEditingItemId(null);
                      if (trimmed && trimmed !== item.title) {
                        handleUpdateItem(section.id, item.id, {
                          title: trimmed,
                        });
                      }
                    }}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter') e.currentTarget.blur();
                      if (e.key === 'Escape') setEditingItemId(null);
                    }}
                    autoFocus
                  />
                ) : (
                  <div className="chk-item-inline">
                    <button
                      type="button"
                      className={`chk-item-title ${meta.pillClass} ${
                        hasChildren ? 'is-parent' : ''
                      }`}
                      onClick={() => {
                        setItemTitleDraft(item.title);
                        setEditingItemId(item.id);
                      }}
                      title="Click to edit title"
                    >
                      {item.title}
                    </button>

                    {item.note ? (
                      <button
                        type="button"
                        className="chk-item-note"
                        onClick={() => {
                          setItemNoteDraft(item.note || '');
                          setEditingNoteItemId(item.id);
                        }}
                        title="Click to edit note"
                      >
                        — {item.note}
                      </button>
                    ) : (
                      <button
                        type="button"
                        className="chk-item-note-add"
                        onClick={() => {
                          setItemNoteDraft('');
                          setEditingNoteItemId(item.id);
                        }}
                      >
                        + note
                      </button>
                    )}
                  </div>
                )}

                {editingNoteItemId === item.id && (
                  <input
                    type="text"
                    className="chk-item-note-input"
                    placeholder="Add concise study hint or note..."
                    value={itemNoteDraft}
                    onChange={(e) => setItemNoteDraft(e.target.value)}
                    onBlur={() => {
                      setEditingNoteItemId(null);
                      handleUpdateItem(section.id, item.id, {
                        note: itemNoteDraft.trim(),
                      });
                    }}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter') e.currentTarget.blur();
                      if (e.key === 'Escape') setEditingNoteItemId(null);
                    }}
                    autoFocus
                  />
                )}
              </div>
            </div>

            <div className="chk-item-meta">
              {subStats && (
                <span
                  className={`chk-subtree-badge chk-num ${
                    subStats.pct === 100 ? 'is-done' : ''
                  }`}
                  title={`${subStats.completedItems} of ${subStats.totalItems} sub-points completed`}
                >
                  <span>
                    {subStats.completedItems}/{subStats.totalItems}
                  </span>
                  <span className="chk-subtree-bar" aria-hidden="true">
                    <span
                      className="chk-subtree-fill"
                      style={{ width: `${subStats.pct}%` }}
                    />
                  </span>
                </span>
              )}

              <button
                type="button"
                className={`chk-icon-btn sm chk-row-add-child-btn ${
                  isAddingChildHere ? 'is-active' : ''
                }`}
                onClick={() => {
                  if (isAddingChildHere) {
                    setChildComposerTarget(null);
                    setChildDraftTitle('');
                  } else {
                    openChildComposer(section.id, item);
                  }
                }}
                aria-label={`Add sub-point inside "${item.title}"`}
                title="Add sub-point"
              >
                <span className="material-symbols-outlined" style={{ fontSize: 15 }}>
                  subdirectory_arrow_right
                </span>
              </button>

              <button
                type="button"
                className={`chk-status-pill ${meta.pillClass}`}
                onClick={() => handleCycleItemStatus(section.id, item.id)}
                title="Click to cycle status"
              >
                <span className={`chk-status-dot ${meta.pillClass}`} />
                {meta.label}
              </button>

              <div className="chk-row-menu-wrap chk-popover-anchor">
                <button
                  type="button"
                  className="chk-icon-btn sm chk-row-more-btn"
                  aria-label={`Actions for "${item.title}"`}
                  aria-expanded={isMenuOpen}
                  onClick={() => {
                    setOpenSectionMenuId(null);
                    setOpenItemMenuId(isMenuOpen ? null : item.id);
                  }}
                >
                  <span className="material-symbols-outlined" style={{ fontSize: 15 }}>
                    more_vert
                  </span>
                </button>

                {isMenuOpen && (
                  <div className="chk-menu-popover" role="menu">
                    <button
                      type="button"
                      className="chk-menu-item"
                      onClick={() => openChildComposer(section.id, item)}
                    >
                      <span className="material-symbols-outlined" style={{ fontSize: 14 }}>
                        subdirectory_arrow_right
                      </span>
                      Add sub-point
                    </button>
                    <button
                      type="button"
                      className="chk-menu-item"
                      onClick={() => openBulkPanel('parent', section.id, item.id)}
                    >
                      <span className="material-symbols-outlined" style={{ fontSize: 14 }}>
                        playlist_add
                      </span>
                      Bulk add sub-points...
                    </button>
                    <button
                      type="button"
                      className="chk-menu-item"
                      onClick={() => {
                        setItemTitleDraft(item.title);
                        setEditingItemId(item.id);
                        setOpenItemMenuId(null);
                      }}
                    >
                      <span className="material-symbols-outlined" style={{ fontSize: 14 }}>
                        edit
                      </span>
                      Edit point
                    </button>
                    <button
                      type="button"
                      className="chk-menu-item"
                      onClick={() => {
                        setItemNoteDraft(item.note || '');
                        setEditingNoteItemId(item.id);
                        setOpenItemMenuId(null);
                      }}
                    >
                      <span className="material-symbols-outlined" style={{ fontSize: 14 }}>
                        notes
                      </span>
                      {item.note ? 'Edit note' : 'Add note'}
                    </button>

                    {!isFiltering && (
                      <>
                        <div className="chk-menu-divider" />
                        <button
                          type="button"
                          className="chk-menu-item"
                          disabled={idx === 0}
                          onClick={() => handleIndentItem(section.id, item.id)}
                        >
                          <span className="material-symbols-outlined" style={{ fontSize: 14 }}>
                            format_indent_increase
                          </span>
                          Indent under above
                        </button>
                        <button
                          type="button"
                          className="chk-menu-item"
                          disabled={depth === 0}
                          onClick={() => handleOutdentItem(section.id, item.id)}
                        >
                          <span className="material-symbols-outlined" style={{ fontSize: 14 }}>
                            format_indent_decrease
                          </span>
                          Move out a level
                        </button>
                        <button
                          type="button"
                          className="chk-menu-item"
                          disabled={idx === 0}
                          onClick={() => {
                            handleMoveItem(section.id, item.id, -1);
                            setOpenItemMenuId(null);
                          }}
                        >
                          <span className="material-symbols-outlined" style={{ fontSize: 14 }}>
                            arrow_upward
                          </span>
                          Move up
                        </button>
                        <button
                          type="button"
                          className="chk-menu-item"
                          disabled={idx === visibleNodes.length - 1}
                          onClick={() => {
                            handleMoveItem(section.id, item.id, 1);
                            setOpenItemMenuId(null);
                          }}
                        >
                          <span className="material-symbols-outlined" style={{ fontSize: 14 }}>
                            arrow_downward
                          </span>
                          Move down
                        </button>
                      </>
                    )}

                    {otherSections.length > 0 && <div className="chk-menu-divider" />}
                    {otherSections.map((targetSec) => (
                      <button
                        key={targetSec.id}
                        type="button"
                        className="chk-menu-item"
                        onClick={() =>
                          handleMoveItemToSection(section.id, item.id, targetSec.id)
                        }
                      >
                        <span className="material-symbols-outlined" style={{ fontSize: 14 }}>
                          drive_file_move
                        </span>
                        Move to {targetSec.title}
                      </button>
                    ))}
                    <div className="chk-menu-divider" />
                    <button
                      type="button"
                      className="chk-menu-item danger"
                      onClick={() => {
                        setOpenItemMenuId(null);
                        handleDeleteItem(section.id, item, parentId);
                      }}
                    >
                      <span className="material-symbols-outlined" style={{ fontSize: 14 }}>
                        delete_outline
                      </span>
                      Move to Trash
                    </button>
                  </div>
                )}
              </div>
            </div>
          </div>

          {hasChildren &&
            isExpanded &&
            renderChecklistTree(section, children, depth + 1, item.id)}

          {isAddingChildHere && (
            <div
              className="chk-child-composer-row"
              style={{ '--chk-depth': depth + 1 }}
            >
              <div className="chk-tree-guides" aria-hidden="true">
                {Array.from({ length: depth + 1 }).map((_, levelIdx) => (
                  <span
                    key={levelIdx}
                    className={`chk-tree-guide-line ${
                      levelIdx === depth ? 'is-current' : ''
                    }`}
                    style={{ '--guide-level': levelIdx }}
                  />
                ))}
              </div>
              <span
                className="material-symbols-outlined chk-add-plus"
                style={{ fontSize: 15 }}
              >
                subdirectory_arrow_right
              </span>
              <AutoWrapInput
                value={childDraftTitle}
                onChange={(e) => setChildDraftTitle(e.target.value)}
                onSubmit={() => handleAddChildItem(section.id, item.id)}
                onCancel={() => {
                  setChildComposerTarget(null);
                  setChildDraftTitle('');
                }}
                onPaste={(e) => handlePasteOutline(e, section.id, item.id)}
                placeholder={`Add sub-point to "${item.title}" (or paste multi-line outline)...`}
                className="chk-add-input"
                autoFocus
              />
              <div className="chk-child-composer-actions">
                <button
                  type="button"
                  className="chk-add-submit"
                  onClick={() => handleAddChildItem(section.id, item.id)}
                >
                  Add
                </button>
                <button
                  type="button"
                  className="chk-rail-btn-inline"
                  onClick={() => {
                    setChildComposerTarget(null);
                    setChildDraftTitle('');
                  }}
                >
                  Done
                </button>
              </div>
            </div>
          )}
        </Fragment>
      );
    });
  }

  const completedSegPct =
    boardStats.totalItems === 0
      ? 0
      : (boardStats.completedItems / boardStats.totalItems) * 100;
  const inProgressSegPct =
    boardStats.totalItems === 0
      ? 0
      : (boardStats.inProgressItems / boardStats.totalItems) * 100;

  return (
    <div className="chk-stage">
      {boards.length === 0 ? (
        <section className="chk-empty-card" aria-label="Empty project checklist onboarding">
          <div className="chk-empty-hero">
            <div className="chk-empty-hero-left">
              <div className="chk-empty-icon">
                <span className="material-symbols-outlined" style={{ fontSize: 22 }}>
                  fact_check
                </span>
              </div>
              <div className="chk-empty-copy">
                <h1 className="chk-empty-title">Start a Project Checklist</h1>
                <p className="chk-empty-desc">
                  Organize syllabus topics, nested sub-points at any depth, and 3-state progress
                  separately from your daily To-dos.
                </p>
              </div>
            </div>

            <div className="chk-empty-actions">
              <button
                type="button"
                className="chk-btn-primary"
                onClick={handleQuickCreateBlank}
              >
                <span className="material-symbols-outlined" style={{ fontSize: 16 }}>
                  add
                </span>
                Create Blank Checklist
              </button>
              <button
                type="button"
                className="chk-btn-secondary"
                onClick={handleOpenTemplateModal}
              >
                <span className="material-symbols-outlined" style={{ fontSize: 16 }}>
                  library_add
                </span>
                Browse Templates...
              </button>
            </div>
          </div>

          <div className="chk-empty-templates">
            <div className="chk-empty-tpl-bar">
              <span className="chk-empty-tpl-heading">Quick-start templates</span>
              <div className="chk-empty-legend" aria-label="Checklist progress model">
                <span className="chk-status-pill is-not-started">
                  <span className="chk-status-dot is-not-started" />
                  Not Started
                </span>
                <span className="chk-status-pill is-in-progress">
                  <span className="chk-status-dot is-in-progress" />
                  In Progress
                </span>
                <span className="chk-status-pill is-completed">
                  <span className="chk-status-dot is-completed" />
                  Completed
                </span>
              </div>
            </div>

            <div className="chk-empty-tpl-grid">
              {templates.map((tpl) => {
                const secs = Array.isArray(tpl.sections) ? tpl.sections : [];
                const totalItems = secs.reduce(
                  (s, sec) => s + tallyChecklistItems(sec.items || []).totalItems,
                  0
                );
                return (
                  <button
                    key={tpl.id}
                    type="button"
                    className="chk-empty-tpl-card"
                    onClick={() => {
                      setSelectedTemplateId(tpl.id);
                      setTemplateBoardTitle(tpl.name);
                      setTemplateModalOpen(true);
                    }}
                  >
                    <div className="chk-empty-tpl-top">
                      <span className="chk-empty-tpl-name">{tpl.name}</span>
                      <span className="chk-empty-tpl-pts chk-num">
                        {secs.length} {secs.length === 1 ? 'section' : 'sections'} · {totalItems}{' '}
                        {totalItems === 1 ? 'item' : 'items'}
                      </span>
                    </div>
                    {tpl.description && <p className="chk-empty-tpl-desc">{tpl.description}</p>}
                    <div className="chk-empty-tpl-foot">
                      <div className="chk-empty-tpl-tags">
                        {secs.slice(0, 3).map((sec) => (
                          <span key={sec.title} className="chk-empty-tpl-tag">
                            {sec.title}
                          </span>
                        ))}
                      </div>
                      <span className="chk-empty-tpl-cta">
                        Use template
                        <span className="material-symbols-outlined" style={{ fontSize: 14 }}>
                          arrow_forward
                        </span>
                      </span>
                    </div>
                  </button>
                );
              })}
            </div>
          </div>
        </section>
      ) : (
        <div className="chk-split-shell">
          {/* Left Focused Topic Deck */}
          <main className="chk-deck-col">
            {activeBoard && (
              <section className="chk-macro-card" aria-label="Checklist progress summary">
                <div className="chk-macro-top">
                  <div className="chk-macro-title-row">
                    {editingBoardTitle ? (
                      <input
                        type="text"
                        className="chk-inline-title-input"
                        value={boardTitleDraft}
                        onChange={(e) => setBoardTitleDraft(e.target.value)}
                        onBlur={commitBoardRename}
                        onKeyDown={(e) => {
                          if (e.key === 'Enter') commitBoardRename();
                          if (e.key === 'Escape') setEditingBoardTitle(false);
                        }}
                        autoFocus
                      />
                    ) : (
                      <h1
                        className="chk-macro-title"
                        onClick={() => {
                          setBoardTitleDraft(activeBoard.title);
                          setEditingBoardTitle(true);
                        }}
                        title="Click to rename checklist"
                      >
                        {activeBoard.title}
                      </h1>
                    )}
                    <button
                      type="button"
                      className="chk-icon-btn sm"
                      title="Rename checklist"
                      aria-label="Rename checklist"
                      onClick={() => {
                        setBoardTitleDraft(activeBoard.title);
                        setEditingBoardTitle(true);
                      }}
                    >
                      <span className="material-symbols-outlined" style={{ fontSize: 14 }}>
                        edit
                      </span>
                    </button>
                    <button
                      type="button"
                      className="chk-icon-btn sm danger"
                      title="Move checklist to Trash"
                      aria-label="Delete checklist"
                      onClick={() =>
                        setConfirmState({
                          kind: 'board',
                          id: activeBoard.id,
                          title: activeBoard.title,
                          itemCount: boardStats.totalItems,
                        })
                      }
                    >
                      <span className="material-symbols-outlined" style={{ fontSize: 14 }}>
                        delete
                      </span>
                    </button>
                  </div>

                  <div className="chk-macro-score">
                    <strong className="chk-num">
                      {boardStats.completedItems} / {boardStats.totalItems}
                    </strong>
                    <span className="chk-macro-pct chk-num">{boardStats.pct}%</span>
                  </div>
                </div>

                <div
                  className="chk-progress-track"
                  role="progressbar"
                  aria-valuenow={boardStats.pct}
                  aria-valuemin={0}
                  aria-valuemax={100}
                  aria-label={`${boardStats.completedItems} of ${boardStats.totalItems} checklist items completed`}
                >
                  <div
                    className="chk-progress-done"
                    style={{ width: `${completedSegPct}%` }}
                    title={`${boardStats.completedItems} Completed`}
                  />
                  <div
                    className="chk-progress-wip"
                    style={{ width: `${inProgressSegPct}%` }}
                    title={`${boardStats.inProgressItems} In Progress`}
                  />
                </div>

                <div className="chk-macro-bottom">
                  <div className="chk-macro-legend">
                    <span className="chk-legend-item chk-num">
                      <span className="chk-legend-dot done" />
                      {boardStats.completedItems} Done
                    </span>
                    <span className="chk-legend-item chk-num">
                      <span className="chk-legend-dot wip" />
                      {boardStats.inProgressItems} In Progress
                    </span>
                    <span className="chk-legend-item chk-num">
                      <span className="chk-legend-dot todo" />
                      {boardStats.notStartedItems} Left
                    </span>
                  </div>

                  <div className="chk-macro-controls">
                    <div className="chk-search-box">
                      <span
                        className="material-symbols-outlined chk-search-ico"
                        style={{ fontSize: 14 }}
                      >
                        search
                      </span>
                      <input
                        type="text"
                        className="chk-search-input"
                        placeholder="Search points..."
                        value={searchQuery}
                        onChange={(e) => setSearchQuery(e.target.value)}
                        aria-label="Search checklist points"
                      />
                      {searchQuery && (
                        <button
                          type="button"
                          className="chk-search-clear"
                          onClick={() => setSearchQuery('')}
                          aria-label="Clear search"
                        >
                          <span className="material-symbols-outlined" style={{ fontSize: 13 }}>
                            close
                          </span>
                        </button>
                      )}
                    </div>

                    {boardHasNested && (
                      <button
                        type="button"
                        className="chk-filter-chip"
                        onClick={handleToggleAllBranches}
                        title={
                          boardHasCollapsed ? 'Expand all nested items' : 'Collapse all nested items'
                        }
                      >
                        <span
                          className="material-symbols-outlined"
                          style={{ fontSize: 13, marginRight: 3 }}
                        >
                          {boardHasCollapsed ? 'unfold_more' : 'unfold_less'}
                        </span>
                        {boardHasCollapsed ? 'Expand all' : 'Collapse all'}
                      </button>
                    )}

                    <button
                      type="button"
                      className={`chk-filter-chip chk-bulk-trigger ${
                        bulkPanelOpen ? 'active' : ''
                      }`}
                      onClick={() =>
                        bulkPanelOpen
                          ? setBulkPanelOpen(false)
                          : openBulkPanel('sections', activeBoard.sections?.[0]?.id || '', null)
                      }
                      title="Paste or type multiple sections and nested points at once"
                    >
                      <span
                        className="material-symbols-outlined"
                        style={{ fontSize: 14, marginRight: 3 }}
                      >
                        playlist_add
                      </span>
                      Bulk add
                    </button>

                    <div className="chk-filter-chips" role="group" aria-label="Filter items by status">
                      {[
                        { id: 'all', label: `All (${boardStats.totalItems})` },
                        { id: 'not_started', label: `Not Started (${boardStats.notStartedItems})` },
                        { id: 'in_progress', label: `In Progress (${boardStats.inProgressItems})` },
                        { id: 'completed', label: `Completed (${boardStats.completedItems})` },
                      ].map((chip) => (
                        <button
                          key={chip.id}
                          type="button"
                          className={`chk-filter-chip chk-num ${
                            statusFilter === chip.id ? 'active' : ''
                          }`}
                          onClick={() => setStatusFilter(chip.id)}
                        >
                          {chip.label}
                        </button>
                      ))}
                    </div>
                  </div>
                </div>
              </section>
            )}

            {activeBoard && bulkPanelOpen && (
              <section className="chk-bulk-card" aria-label="Add multiple checklist points">
                <div className="chk-bulk-head">
                  <div className="chk-bulk-title-wrap">
                    <span
                      className="material-symbols-outlined"
                      style={{ fontSize: 17, color: 'var(--primary)' }}
                    >
                      playlist_add
                    </span>
                    <h2 className="chk-bulk-title">Add multiple points</h2>
                  </div>

                  <div className="chk-bulk-target-bar">
                    <div className="chk-bulk-mode-pills" role="group" aria-label="Bulk add target">
                      <button
                        type="button"
                        className={`chk-filter-chip ${bulkMode === 'sections' ? 'active' : ''}`}
                        onClick={() => {
                          setBulkMode('sections');
                          setBulkTargetParentId(null);
                        }}
                      >
                        New section(s)
                      </button>
                      {(activeBoard.sections || []).length > 0 && (
                        <button
                          type="button"
                          className={`chk-filter-chip ${bulkMode === 'section' ? 'active' : ''}`}
                          onClick={() => {
                            setBulkMode('section');
                            setBulkTargetParentId(null);
                            if (!bulkTargetSectionId) {
                              setBulkTargetSectionId(activeBoard.sections[0].id);
                            }
                          }}
                        >
                          Into section
                        </button>
                      )}
                      {bulkTargetParentId && bulkTargetParentTitle && (
                        <button
                          type="button"
                          className={`chk-filter-chip ${bulkMode === 'parent' ? 'active' : ''}`}
                          onClick={() => setBulkMode('parent')}
                        >
                          Under “{bulkTargetParentTitle}”
                        </button>
                      )}
                    </div>

                    {bulkMode === 'section' && (activeBoard.sections || []).length > 0 && (
                      <select
                        className="chk-bulk-select"
                        value={bulkTargetSectionId}
                        onChange={(e) => setBulkTargetSectionId(e.target.value)}
                        aria-label="Target section"
                      >
                        {(activeBoard.sections || []).map((sec) => (
                          <option key={sec.id} value={sec.id}>
                            {sec.title}
                          </option>
                        ))}
                      </select>
                    )}

                    <button
                      type="button"
                      className="chk-icon-btn sm"
                      onClick={() => setBulkPanelOpen(false)}
                      aria-label="Close bulk add panel"
                    >
                      <span className="material-symbols-outlined" style={{ fontSize: 16 }}>
                        close
                      </span>
                    </button>
                  </div>
                </div>

                <form onSubmit={handleApplyBulkOutline}>
                  {bulkMode === 'sections' && (
                    <div className="chk-bulk-sec-name-row">
                      <input
                        type="text"
                        className="chk-bulk-sec-name-input"
                        placeholder="Optional section name (leave blank if first line is a heading like 2. Conditional statements and loops)"
                        value={bulkSectionTitleDraft}
                        onChange={(e) => setBulkSectionTitleDraft(e.target.value)}
                      />
                    </div>
                  )}

                  <div className="chk-bulk-grid">
                    <div className="chk-bulk-input-col">
                      <textarea
                        className="chk-bulk-textarea"
                        value={bulkText}
                        onChange={(e) => setBulkText(e.target.value)}
                        onKeyDown={(e) => {
                          if ((e.ctrlKey || e.metaKey) && e.key === 'Enter') {
                            e.preventDefault();
                            handleApplyBulkOutline();
                          } else if (e.key === 'Escape') {
                            setBulkPanelOpen(false);
                          }
                        }}
                        placeholder={`Paste or type multiple lines, e.g.:\n2. Conditional statements and loops\n- if, elif, else\n- Nested conditions\n  - Guard clauses\n- for loops\n- while loops`}
                        autoFocus
                      />
                      <div className="chk-bulk-hint">
                        <span>
                          Use &ldquo;1. Title&rdquo; or &ldquo;Title:&rdquo; for sections or
                          parents; &ldquo;-&rdquo; bullets and indentation nest points at any depth.
                        </span>
                        <span className="chk-num">Ctrl+Enter to add</span>
                      </div>
                    </div>

                    <div className="chk-bulk-preview-col" aria-live="polite">
                      <div className="chk-bulk-preview-head">
                        <span>Live Preview</span>
                        <span className="chk-num">
                          {bulkMode === 'sections'
                            ? `${bulkPreview.sectionCount} ${
                                bulkPreview.sectionCount === 1 ? 'section' : 'sections'
                              } · ${bulkPreview.pointCount} ${
                                bulkPreview.pointCount === 1 ? 'point' : 'points'
                              }`
                            : `${bulkPreview.pointCount} ${
                                bulkPreview.pointCount === 1 ? 'point' : 'points'
                              }`}
                        </span>
                      </div>

                      <div className="chk-bulk-preview-body">
                        {bulkPreview.pointCount === 0 && bulkPreview.sectionCount === 0 ? (
                          <div className="chk-bulk-preview-empty">
                            Paste an outline or list on the left to preview sections and nested
                            parent/child points before adding.
                          </div>
                        ) : bulkMode === 'sections' ? (
                          bulkPreview.sections.map((sec) => (
                            <div key={sec.id} className="chk-bulk-preview-sec">
                              <div className="chk-bulk-preview-sec-title">
                                <span
                                  className="material-symbols-outlined"
                                  style={{ fontSize: 13, color: 'var(--primary)' }}
                                >
                                  folder_open
                                </span>
                                <span>{sec.title}</span>
                                <span className="chk-bulk-preview-count chk-num">
                                  {(sec.items || []).length}
                                </span>
                              </div>
                              <div className="chk-bulk-preview-tree">
                                {renderPreviewNodes(sec.items || [], 0)}
                              </div>
                            </div>
                          ))
                        ) : (
                          <div className="chk-bulk-preview-tree">
                            {renderPreviewNodes(bulkPreview.nodes || [], 0)}
                          </div>
                        )}
                      </div>
                    </div>
                  </div>

                  <div className="chk-bulk-foot">
                    <button
                      type="button"
                      className="chk-rail-btn-inline"
                      onClick={() => setBulkPanelOpen(false)}
                    >
                      Cancel
                    </button>
                    <button
                      type="submit"
                      className="chk-btn-primary"
                      disabled={
                        bulkMode === 'sections'
                          ? bulkPreview.sectionCount === 0
                          : bulkPreview.pointCount === 0
                      }
                    >
                      <span className="material-symbols-outlined" style={{ fontSize: 15 }}>
                        check
                      </span>
                      {bulkMode === 'sections'
                        ? `Create ${bulkPreview.sectionCount || 0} ${
                            bulkPreview.sectionCount === 1 ? 'section' : 'sections'
                          } · ${bulkPreview.pointCount || 0} points`
                        : `Add ${bulkPreview.pointCount || 0} ${
                            bulkPreview.pointCount === 1 ? 'point' : 'points'
                          }`}
                    </button>
                  </div>
                </form>
              </section>
            )}

            {activeBoard && (
              <div className="chk-sections">
                {(activeBoard.sections || []).map((section, secIndex) => {
                  const secItems = Array.isArray(section.items) ? section.items : [];
                  const secStats = tallyChecklistItems(secItems);
                  const visibleRootItems = isFiltering
                    ? secItems.filter((it) =>
                        itemMatchesFilter(it, statusFilter, normalizedQuery)
                      )
                    : secItems;
                  const draftTitle = getSectionDraft(section.id);
                  const isSectionMenuOpen = openSectionMenuId === section.id;

                  return (
                    <section
                      key={section.id}
                      id={`chk-sec-${section.id}`}
                      className="chk-section-card"
                    >
                      <div className="chk-section-head">
                        <div className="chk-section-left">
                          <button
                            type="button"
                            className="chk-icon-btn sm"
                            onClick={() => handleToggleSectionCollapse(section.id)}
                            aria-label={section.collapsed ? 'Expand section' : 'Collapse section'}
                          >
                            <span className="material-symbols-outlined" style={{ fontSize: 16 }}>
                              {section.collapsed ? 'chevron_right' : 'expand_more'}
                            </span>
                          </button>

                          {editingSectionId === section.id ? (
                            <input
                              type="text"
                              className="chk-section-title-input"
                              value={sectionTitleDraft}
                              onChange={(e) => setSectionTitleDraft(e.target.value)}
                              onBlur={() => commitSectionRename(section.id)}
                              onKeyDown={(e) => {
                                if (e.key === 'Enter') commitSectionRename(section.id);
                                if (e.key === 'Escape') setEditingSectionId(null);
                              }}
                              autoFocus
                            />
                          ) : (
                            <h2
                              className="chk-section-title"
                              onClick={() => {
                                setSectionTitleDraft(section.title);
                                setEditingSectionId(section.id);
                              }}
                              title="Click to rename section"
                            >
                              {section.title}
                            </h2>
                          )}

                          <span className="chk-section-pts chk-num">
                            {secStats.completedItems}/{secStats.totalItems}
                          </span>
                        </div>

                        <div className="chk-section-actions chk-popover-anchor">
                          <button
                            type="button"
                            className="chk-icon-btn sm"
                            aria-label={`Section options for "${section.title}"`}
                            aria-expanded={isSectionMenuOpen}
                            onClick={() => {
                              setOpenItemMenuId(null);
                              setOpenSectionMenuId(isSectionMenuOpen ? null : section.id);
                            }}
                          >
                            <span className="material-symbols-outlined" style={{ fontSize: 16 }}>
                              more_vert
                            </span>
                          </button>

                          {isSectionMenuOpen && (
                            <div className="chk-menu-popover" role="menu">
                              <button
                                type="button"
                                className="chk-menu-item"
                                onClick={() => openBulkPanel('section', section.id, null)}
                              >
                                <span className="material-symbols-outlined" style={{ fontSize: 14 }}>
                                  playlist_add
                                </span>
                                Bulk add points...
                              </button>
                              <button
                                type="button"
                                className="chk-menu-item"
                                onClick={() => {
                                  setSectionTitleDraft(section.title);
                                  setEditingSectionId(section.id);
                                  setOpenSectionMenuId(null);
                                }}
                              >
                                <span className="material-symbols-outlined" style={{ fontSize: 14 }}>
                                  edit
                                </span>
                                Rename section
                              </button>
                              <button
                                type="button"
                                className="chk-menu-item"
                                disabled={secIndex === 0}
                                onClick={() => {
                                  handleMoveSection(section.id, -1);
                                  setOpenSectionMenuId(null);
                                }}
                              >
                                <span className="material-symbols-outlined" style={{ fontSize: 14 }}>
                                  arrow_upward
                                </span>
                                Move section up
                              </button>
                              <button
                                type="button"
                                className="chk-menu-item"
                                disabled={secIndex === (activeBoard.sections || []).length - 1}
                                onClick={() => {
                                  handleMoveSection(section.id, 1);
                                  setOpenSectionMenuId(null);
                                }}
                              >
                                <span className="material-symbols-outlined" style={{ fontSize: 14 }}>
                                  arrow_downward
                                </span>
                                Move section down
                              </button>
                              <button
                                type="button"
                                className="chk-menu-item danger"
                                onClick={() => {
                                  setOpenSectionMenuId(null);
                                  handleRequestDeleteSection(section);
                                }}
                              >
                                <span className="material-symbols-outlined" style={{ fontSize: 14 }}>
                                  delete_outline
                                </span>
                                Delete section
                              </button>
                            </div>
                          )}
                        </div>
                      </div>

                      {!section.collapsed && (
                        <>
                          <div className="chk-items-list">
                            {visibleRootItems.length === 0 ? (
                              <div className="chk-section-empty">
                                {secItems.length === 0
                                  ? 'No topic points yet — add a point or paste a nested outline below.'
                                  : normalizedQuery && !checklistTreeMatchesQuery(secItems, normalizedQuery)
                                  ? `No points matching "${searchQuery.trim()}".`
                                  : `No points matching "${STATUS_META[statusFilter]?.label || statusFilter}".`}
                              </div>
                            ) : (
                              renderChecklistTree(section, secItems, 0, null)
                            )}
                          </div>

                          {/* Compact Inline Quick-Add Row (supports single entry & multi-line outline paste) */}
                          <div className="chk-add-row">
                            <span
                              className="material-symbols-outlined chk-add-plus"
                              style={{ fontSize: 15 }}
                            >
                              add
                            </span>
                            <AutoWrapInput
                              value={draftTitle}
                              onChange={(e) => setSectionDraft(section.id, e.target.value)}
                              onSubmit={() => handleAddRootItem(section.id)}
                              onPaste={(e) => handlePasteOutline(e, section.id, null)}
                              placeholder={`Add topic point to ${section.title} (or paste an outline)...`}
                              className="chk-add-input"
                            />
                            <button
                              type="button"
                              className="chk-icon-btn sm"
                              onClick={() => openBulkPanel('section', section.id, null)}
                              title={`Bulk add multiple points to ${section.title}`}
                              aria-label={`Bulk add multiple points to ${section.title}`}
                            >
                              <span className="material-symbols-outlined" style={{ fontSize: 16 }}>
                                playlist_add
                              </span>
                            </button>
                            <button
                              type="button"
                              className="chk-add-submit"
                              onClick={() => handleAddRootItem(section.id)}
                            >
                              Add
                            </button>
                          </div>
                        </>
                      )}
                    </section>
                  );
                })}

                {addingSection && (
                  <form className="chk-add-section-form" onSubmit={handleCreateSection}>
                    <input
                      type="text"
                      className="chk-add-section-input"
                      placeholder="New section title (or paste a full section + bullets)"
                      value={newSectionTitle}
                      onChange={(e) => setNewSectionTitle(e.target.value)}
                      onPaste={handlePasteIntoNewSection}
                      autoFocus
                    />
                    <button type="submit" className="chk-add-submit">
                      Add Section
                    </button>
                    <button
                      type="button"
                      className="chk-rail-btn-inline"
                      onClick={() => {
                        setAddingSection(false);
                        setNewSectionTitle('');
                      }}
                    >
                      Cancel
                    </button>
                  </form>
                )}
              </div>
            )}
          </main>

          {/* Right Checklist Boards & Section Outline Panel */}
          <aside className="chk-right-rail" aria-label="Checklist boards and section outline">
            <div className="chk-rail-block">
              <div className="chk-rail-hdr">
                <span>Checklist Boards</span>
                <button
                  type="button"
                  className="chk-rail-new-btn"
                  onClick={() => {
                    setNewBoardTitle('');
                    setNewBoardModalOpen(true);
                  }}
                >
                  + New
                </button>
              </div>
              <div className="chk-rail-boards" role="tablist" aria-label="Project checklist boards">
                {boards.map((board) => {
                  const stats = countChecklistBoard(board);
                  const isSelected = activeBoard?.id === board.id;
                  const fillColor =
                    stats.pct >= 100
                      ? 'var(--success)'
                      : stats.completedItems > 0
                      ? 'var(--success)'
                      : stats.inProgressItems > 0
                      ? 'var(--secondary-container)'
                      : 'var(--primary)';
                  return (
                    <button
                      key={board.id}
                      type="button"
                      role="tab"
                      aria-selected={isSelected}
                      className={`chk-rail-board ${isSelected ? 'active' : ''}`}
                      onClick={() => onSelectChecklist?.(board.id)}
                    >
                      <div className="chk-rail-board-top">
                        <span className="chk-rail-board-name">{board.title}</span>
                        <span className="chk-rail-board-pts chk-num">
                          {stats.completedItems}/{stats.totalItems}
                        </span>
                      </div>
                      <div className="chk-rail-mini-bar">
                        <div
                          className="chk-rail-mini-fill"
                          style={{
                            width: `${stats.pct}%`,
                            background: fillColor,
                          }}
                        />
                      </div>
                    </button>
                  );
                })}
              </div>
            </div>

            {activeBoard && (
              <div className="chk-rail-block">
                <div className="chk-rail-hdr">
                  <span>Section Outline</span>
                </div>
                <div className="chk-rail-outline">
                  {(activeBoard.sections || []).map((section) => {
                    const secStats = tallyChecklistItems(section.items || []);
                    const isFocused = activeOutlineSectionId === section.id;
                    const isAllDone =
                      secStats.totalItems > 0 &&
                      secStats.completedItems === secStats.totalItems;
                    return (
                      <button
                        key={section.id}
                        type="button"
                        className={`chk-outline-link ${isFocused ? 'active' : ''}`}
                        onClick={() => handleJumpToSection(section)}
                      >
                        <span className="chk-outline-name">{section.title}</span>
                        <span
                          className={`chk-outline-pts chk-num ${
                            isAllDone || (isFocused && secStats.completedItems > 0) ? 'done' : ''
                          }`}
                        >
                          {secStats.completedItems}/{secStats.totalItems}
                        </span>
                      </button>
                    );
                  })}
                  <button
                    type="button"
                    className="chk-outline-add-btn"
                    onClick={() => setAddingSection(true)}
                  >
                    + Add Section
                  </button>
                  <button
                    type="button"
                    className="chk-outline-add-btn"
                    onClick={() =>
                      openBulkPanel('sections', activeBoard.sections?.[0]?.id || '', null)
                    }
                  >
                    + Bulk Add Outline
                  </button>
                </div>
              </div>
            )}

            <div className="chk-rail-tools">
              <button type="button" className="chk-rail-tool-btn" onClick={handleOpenTemplateModal}>
                <span className="material-symbols-outlined" style={{ fontSize: 14 }}>
                  library_add
                </span>
                From Template...
              </button>
              <button type="button" className="chk-rail-tool-btn" onClick={handleOpenSaveTemplate}>
                <span className="material-symbols-outlined" style={{ fontSize: 14 }}>
                  bookmark_add
                </span>
                Save as Template
              </button>
            </div>
          </aside>
        </div>
      )}

      {/* New Blank Board Modal */}
      {newBoardModalOpen && (
        <div className="modal-backdrop" onClick={() => setNewBoardModalOpen(false)}>
          <div
            className="modal-panel"
            role="dialog"
            aria-modal="true"
            aria-label="New Checklist"
            onClick={(e) => e.stopPropagation()}
            style={{ maxWidth: 440 }}
          >
            <h2 style={{ marginTop: 0 }}>New Checklist</h2>
            <form onSubmit={handleCreateBlankBoard}>
              <label className="chk-modal-label">
                Checklist Name
                <input
                  type="text"
                  className="chk-modal-input"
                  placeholder="e.g. Python Fundamentals or Pre-Launch QA"
                  value={newBoardTitle}
                  onChange={(e) => setNewBoardTitle(e.target.value)}
                  autoFocus
                />
              </label>
              <div className="chk-modal-actions">
                <button
                  type="button"
                  className="btn btn-secondary btn-sm"
                  onClick={() => setNewBoardModalOpen(false)}
                >
                  Cancel
                </button>
                <button type="submit" className="btn btn-primary btn-sm">
                  Create Checklist
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* From Template Modal */}
      {templateModalOpen && (
        <div className="modal-backdrop" onClick={() => setTemplateModalOpen(false)}>
          <div
            className="modal-panel"
            role="dialog"
            aria-modal="true"
            aria-label="Create Checklist from Template"
            onClick={(e) => e.stopPropagation()}
            style={{ maxWidth: 560 }}
          >
            <h2 style={{ marginTop: 0 }}>Create from Template</h2>
            <form onSubmit={handleInstantiateTemplate}>
              <div className="chk-tpl-list">
                {templates.map((tpl) => {
                  const totalItems = (tpl.sections || []).reduce(
                    (s, sec) => s + tallyChecklistItems(sec.items || []).totalItems,
                    0
                  );
                  const isSel = selectedTemplateId === tpl.id;
                  return (
                    <div
                      key={tpl.id}
                      className={`chk-tpl-card ${isSel ? 'selected' : ''}`}
                      onClick={() => {
                        setSelectedTemplateId(tpl.id);
                        setTemplateBoardTitle(tpl.name);
                      }}
                    >
                      <div className="chk-tpl-head">
                        <div>
                          <strong>{tpl.name}</strong>
                          <span className="chk-tpl-badge">
                            {tpl.builtIn ? 'Built-in' : 'Custom'}
                          </span>
                        </div>
                        <div className="chk-tpl-right">
                          <span className="chk-tpl-pts chk-num">
                            {(tpl.sections || []).length} sections · {totalItems}{' '}
                            {totalItems === 1 ? 'item' : 'items'}
                          </span>
                          {!tpl.builtIn && (
                            <button
                              type="button"
                              className="chk-icon-btn danger"
                              title="Delete custom template"
                              onClick={(e) => {
                                e.stopPropagation();
                                handleDeleteCustomTemplate(tpl.id);
                              }}
                            >
                              <span className="material-symbols-outlined" style={{ fontSize: 16 }}>
                                delete
                              </span>
                            </button>
                          )}
                        </div>
                      </div>
                      {tpl.description && <div className="chk-tpl-desc">{tpl.description}</div>}
                    </div>
                  );
                })}
              </div>

              <label className="chk-modal-label" style={{ marginTop: 12 }}>
                New Checklist Title
                <input
                  type="text"
                  className="chk-modal-input"
                  value={templateBoardTitle}
                  onChange={(e) => setTemplateBoardTitle(e.target.value)}
                />
              </label>

              <div className="chk-modal-actions">
                <button
                  type="button"
                  className="btn btn-secondary btn-sm"
                  onClick={() => setTemplateModalOpen(false)}
                >
                  Cancel
                </button>
                <button type="submit" className="btn btn-primary btn-sm">
                  Create Checklist
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Save as Template Modal */}
      {saveTplModalOpen && (
        <div className="modal-backdrop" onClick={() => setSaveTplModalOpen(false)}>
          <div
            className="modal-panel"
            role="dialog"
            aria-modal="true"
            aria-label="Save Checklist as Template"
            onClick={(e) => e.stopPropagation()}
            style={{ maxWidth: 460 }}
          >
            <h2 style={{ marginTop: 0 }}>Save as Template</h2>
            <p style={{ marginTop: 0, fontSize: '0.85rem', color: 'var(--on-surface-variant)' }}>
              Saves all sections and nested sub-points with every item reset to Not Started.
            </p>
            <form onSubmit={handleSaveAsTemplate}>
              <label className="chk-modal-label">
                Template Name
                <input
                  type="text"
                  className="chk-modal-input"
                  value={saveTplName}
                  onChange={(e) => setSaveTplName(e.target.value)}
                  required
                  autoFocus
                />
              </label>
              <label className="chk-modal-label">
                Description (optional)
                <input
                  type="text"
                  className="chk-modal-input"
                  placeholder="e.g. Standard Python syllabus"
                  value={saveTplDesc}
                  onChange={(e) => setSaveTplDesc(e.target.value)}
                />
              </label>
              <div className="chk-modal-actions">
                <button
                  type="button"
                  className="btn btn-secondary btn-sm"
                  onClick={() => setSaveTplModalOpen(false)}
                >
                  Cancel
                </button>
                <button type="submit" className="btn btn-primary btn-sm">
                  Save Template
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Confirmation Modal (Board or Non-Empty Section Delete) */}
      {confirmState && (
        <div className="modal-backdrop" onClick={() => setConfirmState(null)}>
          <div
            className="modal-panel"
            role="dialog"
            aria-modal="true"
            aria-label="Confirm deletion"
            onClick={(e) => e.stopPropagation()}
            style={{ maxWidth: 440 }}
          >
            <h2 style={{ marginTop: 0 }}>
              {confirmState.kind === 'board' ? 'Move checklist to Trash?' : 'Delete section?'}
            </h2>
            <p style={{ fontSize: '0.9rem', color: 'var(--on-surface-variant)' }}>
              {confirmState.kind === 'board'
                ? `"${confirmState.title}" (${confirmState.itemCount} items) will stay in Trash for 30 days so you can restore it anytime.`
                : `"${confirmState.title}" has ${confirmState.itemCount} ${
                    confirmState.itemCount === 1 ? 'point' : 'points'
                  }. Deleting this section will move all its points to Trash.`}
            </p>
            <div className="chk-modal-actions">
              <button
                type="button"
                className="btn btn-secondary btn-sm"
                onClick={() => setConfirmState(null)}
              >
                Cancel
              </button>
              <button
                type="button"
                className="btn btn-primary btn-sm"
                style={{ background: 'var(--error)', borderColor: 'var(--error)' }}
                onClick={handleConfirmDelete}
              >
                Move to Trash
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
