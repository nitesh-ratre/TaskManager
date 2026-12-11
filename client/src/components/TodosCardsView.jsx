import { useEffect, useMemo, useState } from 'react';
import {
  countListTodos,
  countProjectTodos,
  countSubtasksInTree,
  formatDateInputDisplay,
  getTransitRouteColor,
  parseDueDateValue,
  subtaskTreeMatchesQuery,
} from '../services/taskApi.js';
import { AutoWrapInput } from './AutoWrapInput.jsx';

function shortMemberName(member) {
  if (!member?.name) return '';
  const parts = member.name.trim().split(/\s+/);
  if (parts.length === 1) return parts[0];
  return `${parts[0]} ${parts[1][0]}.`;
}

function SubtaskTreeNode({
  subtask,
  depth = 1,
  projectId,
  listId,
  todoId,
  members = [],
  collapsedMap,
  onToggleCollapse,
  addingUnderKey,
  subtaskDraft,
  subtaskDueDate,
  onChangeSubtaskDraft,
  onChangeSubtaskDueDate,
  onStartAddUnder,
  onCancelAddUnder,
  onSubmitAddUnder,
  onToggleSubtask,
  onUpdateSubtask,
  onDeleteSubtask,
}) {
  const [editing, setEditing] = useState(false);
  const [editTitle, setEditTitle] = useState(subtask.title || '');

  useEffect(() => {
    setEditTitle(subtask.title || '');
  }, [subtask.id, subtask.title]);

  const children = Array.isArray(subtask.subtasks) ? subtask.subtasks : [];
  const hasChildren = children.length > 0;
  const isCollapsed = Boolean(collapsedMap[subtask.id]);
  const composerKey = `${todoId}::${subtask.id}`;
  const isAddingChild = addingUnderKey === composerKey;
  const assignee = members.find((m) => m.id === subtask.assigneeId);
  const childCounts = hasChildren ? countSubtasksInTree(children) : null;

  function commitEdit() {
    const trimmed = editTitle.trim();
    setEditing(false);
    if (!trimmed) {
      setEditTitle(subtask.title || '');
      return;
    }
    if (trimmed !== subtask.title) {
      onUpdateSubtask?.(projectId, listId, todoId, subtask.id, { title: trimmed });
    }
  }

  return (
    <div className="sheet-subtask-branch">
      <div className={`sheet-task-row sheet-subtask-row ${subtask.done ? 'is-done' : ''}`}>
        <div className="sheet-task-left">
          {hasChildren ? (
            <button
              type="button"
              className="sheet-expand-btn"
              onClick={() => onToggleCollapse(subtask.id)}
              aria-label={isCollapsed ? 'Expand nested sub-tasks' : 'Collapse nested sub-tasks'}
              title={isCollapsed ? 'Expand' : 'Collapse'}
            >
              <span className="material-symbols-outlined" style={{ fontSize: 15 }}>
                {isCollapsed ? 'chevron_right' : 'expand_more'}
              </span>
            </button>
          ) : (
            <span className="sheet-expand-spacer" aria-hidden="true" />
          )}

          <button
            type="button"
            className={`sheet-checkbox sub ${subtask.done ? 'checked' : ''}`}
            aria-label={`Mark "${subtask.title}" ${subtask.done ? 'incomplete' : 'complete'}`}
            onClick={() => onToggleSubtask?.(projectId, listId, todoId, subtask.id)}
          >
            {subtask.done && (
              <span className="material-symbols-outlined" style={{ fontSize: 12 }}>
                check
              </span>
            )}
          </button>

          {editing ? (
            <input
              type="text"
              className="sheet-inline-edit-input"
              value={editTitle}
              onChange={(e) => setEditTitle(e.target.value)}
              onBlur={commitEdit}
              onKeyDown={(e) => {
                if (e.key === 'Enter') {
                  e.preventDefault();
                  commitEdit();
                } else if (e.key === 'Escape') {
                  setEditTitle(subtask.title || '');
                  setEditing(false);
                }
              }}
              autoFocus
            />
          ) : (
            <button
              type="button"
              className={`sheet-task-title sub ${subtask.done ? 'done' : ''}`}
              onClick={() => setEditing(true)}
              title="Click to rename sub-task"
            >
              {subtask.title}
            </button>
          )}

          {hasChildren && (
            <span className="sheet-sub-count" title={`${childCounts.done} of ${childCounts.total} nested items done`}>
              {childCounts.done}/{childCounts.total}
            </span>
          )}
        </div>

        <div className="sheet-task-meta">
          {subtask.dueDate && <span className="sheet-date-chip">{subtask.dueDate}</span>}

          {assignee && (
            <span className="sheet-assignee" title={assignee.name}>
              <span className="sheet-avatar" style={{ background: assignee.color }}>
                {assignee.initials}
              </span>
              <span className="sheet-assignee-name">{shortMemberName(assignee)}</span>
            </span>
          )}

          <div className="sheet-row-hover-actions">
            <button
              type="button"
              className="sheet-row-icon-btn"
              onClick={() => onStartAddUnder(todoId, subtask.id)}
              title={`Add nested sub-task inside "${subtask.title}"`}
              aria-label={`Add nested sub-task inside ${subtask.title}`}
            >
              <span className="material-symbols-outlined" style={{ fontSize: 15 }}>
                subdirectory_arrow_right
              </span>
            </button>
            <button
              type="button"
              className="sheet-row-icon-btn danger"
              onClick={() => onDeleteSubtask?.(projectId, listId, todoId, subtask.id)}
              title="Delete sub-task"
              aria-label={`Delete sub-task ${subtask.title}`}
            >
              <span className="material-symbols-outlined" style={{ fontSize: 15 }}>
                close
              </span>
            </button>
          </div>
        </div>
      </div>

      {/* Inline nested subtask composer */}
      {isAddingChild && (
        <form
          className="sheet-subtask-composer"
          onSubmit={(e) => onSubmitAddUnder(e, listId, todoId, subtask.id)}
        >
          <AutoWrapInput
            className="sheet-composer-oneliner-input"
            placeholder={`Add nested sub-task under "${subtask.title}"...`}
            value={subtaskDraft}
            onChange={(e) => onChangeSubtaskDraft(e.target.value)}
            onSubmit={(e) => onSubmitAddUnder(e, listId, todoId, subtask.id)}
            onCancel={onCancelAddUnder}
            autoFocus
          />
          <input
            type="date"
            className="sheet-composer-date"
            value={subtaskDueDate}
            onChange={(e) => onChangeSubtaskDueDate(e.target.value)}
            title="Optional due date"
          />
          <button type="submit" className="btn btn-primary btn-xs">
            Add
          </button>
          <button
            type="button"
            className="sheet-row-icon-btn"
            onClick={onCancelAddUnder}
            aria-label="Cancel nested sub-task"
            title="Cancel"
          >
            <span className="material-symbols-outlined" style={{ fontSize: 16 }}>
              close
            </span>
          </button>
        </form>
      )}

      {/* Recursive children (subtask -> subtask -> ...) */}
      {hasChildren && !isCollapsed && (
        <div className="sheet-subtask-children" data-depth={depth}>
          {children.map((child) => (
            <SubtaskTreeNode
              key={child.id}
              subtask={child}
              depth={depth + 1}
              projectId={projectId}
              listId={listId}
              todoId={todoId}
              members={members}
              collapsedMap={collapsedMap}
              onToggleCollapse={onToggleCollapse}
              addingUnderKey={addingUnderKey}
              subtaskDraft={subtaskDraft}
              subtaskDueDate={subtaskDueDate}
              onChangeSubtaskDraft={onChangeSubtaskDraft}
              onChangeSubtaskDueDate={onChangeSubtaskDueDate}
              onStartAddUnder={onStartAddUnder}
              onCancelAddUnder={onCancelAddUnder}
              onSubmitAddUnder={onSubmitAddUnder}
              onToggleSubtask={onToggleSubtask}
              onUpdateSubtask={onUpdateSubtask}
              onDeleteSubtask={onDeleteSubtask}
            />
          ))}
        </div>
      )}
    </div>
  );
}

export function TodosCardsView({
  project,
  members = [],
  defaultAssigneeId = '',
  onBackHome,
  onOpenList,
  onToggleTodo,
  onToggleSubtask,
  onAddTodo,
  onAddSubtask,
  onUpdateSubtask,
  onDeleteTodo,
  onDeleteSubtask,
  onMoveTodo,
  onCreateList,
  onUpdateList,
  onDeleteList,
  onReorderLists,
  onOpenTaskDetail,
}) {
  const allLists = project.lists || [];
  const [viewMode, setViewMode] = useState('list'); // 'list' | 'cards'
  const [activeRailId, setActiveRailId] = useState('all'); // 'all' or specific listId
  const [showFilters, setShowFilters] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const [assigneeFilter, setAssigneeFilter] = useState('all');
  const [dueFilter, setDueFilter] = useState('all');

  // Pick & Drop state for tasks (rearrange within list OR move across lists)
  const [draggedTodo, setDraggedTodo] = useState(null); // { todoId, sourceListId }
  const [dropTarget, setDropTarget] = useState(null); // { listId, todoId, position: 'before' | 'after' | 'end' }

  // Pick & Drop state for rearranging lists
  const [draggedListId, setDraggedListId] = useState(null);
  const [listDropTarget, setListDropTarget] = useState(null); // { listId, position: 'before' | 'after' }

  // Inline "+ Add a to-do" composer per list
  const [addingTodoListId, setAddingTodoListId] = useState(null);
  const [newTodoTitle, setNewTodoTitle] = useState('');
  const [newTodoAssignee, setNewTodoAssignee] = useState(defaultAssigneeId);
  const [newTodoDueDate, setNewTodoDueDate] = useState('');

  useEffect(() => {
    if (!newTodoTitle.trim()) {
      setNewTodoAssignee(defaultAssigneeId);
    }
  }, [defaultAssigneeId]);

  // Inline nested subtask composer (works for task OR any nested subtask)
  const [addingUnderKey, setAddingUnderKey] = useState(null); // `${todoId}` or `${todoId}::${subtaskId}`
  const [subtaskDraft, setSubtaskDraft] = useState('');
  const [subtaskDueDate, setSubtaskDueDate] = useState('');

  // Collapse state for tasks & nested subtasks (expanded by default so hierarchy is visible)
  const [collapsedMap, setCollapsedMap] = useState({});

  // List "..." menu & modals
  const [openMenuListId, setOpenMenuListId] = useState(null);
  const [showNewListModal, setShowNewListModal] = useState(false);
  const [newListTitle, setNewListTitle] = useState('');
  const [editingList, setEditingList] = useState(null);
  const [editTitle, setEditTitle] = useState('');

  useEffect(() => {
    setActiveRailId('all');
    setAddingTodoListId(null);
    setAddingUnderKey(null);
    setOpenMenuListId(null);
  }, [project.id]);

  useEffect(() => {
    if (!showNewListModal && !editingList) return;
    function handleModalEscape(e) {
      if (e.key === 'Escape') {
        setShowNewListModal(false);
        setEditingList(null);
      }
    }
    window.addEventListener('keydown', handleModalEscape);
    return () => window.removeEventListener('keydown', handleModalEscape);
  }, [showNewListModal, editingList]);

  useEffect(() => {
    if (!openMenuListId) return;
    function handleOutsideClick() {
      setOpenMenuListId(null);
    }
    function handleKeyDown(e) {
      if (e.key === 'Escape') setOpenMenuListId(null);
    }
    document.addEventListener('click', handleOutsideClick);
    document.addEventListener('keydown', handleKeyDown);
    return () => {
      document.removeEventListener('click', handleOutsideClick);
      document.removeEventListener('keydown', handleKeyDown);
    };
  }, [openMenuListId]);

  const projectStats = countProjectTodos(project);
  const hasActiveFilters = assigneeFilter !== 'all' || dueFilter !== 'all' || searchQuery.trim() !== '';
  const normalizedQuery = searchQuery.trim().toLowerCase();

  const visibleLists = useMemo(() => {
    if (activeRailId === 'all') return allLists;
    const match = allLists.find((l) => l.id === activeRailId);
    return match ? [match] : allLists;
  }, [allLists, activeRailId]);

  function filterTodo(todo) {
    if (normalizedQuery) {
      const titleMatch = String(todo.title || '').toLowerCase().includes(normalizedQuery);
      const noteMatch = String(todo.note || '').toLowerCase().includes(normalizedQuery);
      const subMatch = subtaskTreeMatchesQuery(todo.subtasks, normalizedQuery);
      if (!titleMatch && !noteMatch && !subMatch) return false;
    }
    if (assigneeFilter === 'unassigned') {
      if (members.some((m) => m.id === todo.assigneeId)) return false;
    } else if (assigneeFilter !== 'all' && todo.assigneeId !== assigneeFilter) {
      return false;
    }
    const dueStr = String(todo.dueDate || '').trim();
    const dueLower = dueStr.toLowerCase();
    if (dueFilter === 'urgent') {
      const parsedTs = parseDueDateValue(dueStr);
      const now = new Date();
      const startOfToday = new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime();
      const twoDaysMs = 2 * 24 * 60 * 60 * 1000;
      const isDateSoon =
        Number.isFinite(parsedTs) &&
        parsedTs < Number.POSITIVE_INFINITY - 1 &&
        parsedTs <= startOfToday + twoDaysMs;
      const isUrgent =
        Boolean(todo.dueUrgent) ||
        dueLower.includes('tomorrow') ||
        dueLower.includes('today') ||
        dueLower.includes('overdue') ||
        isDateSoon;
      if (!isUrgent) return false;
    } else if (dueFilter === 'has_date') {
      if (!dueStr) return false;
    } else if (dueFilter === 'no_date') {
      if (dueStr) return false;
    }
    return true;
  }

  function getCommentCount(todo) {
    return Array.isArray(todo.commentList) ? todo.commentList.length : todo.comments || 0;
  }

  function handleToggleCollapse(id) {
    setCollapsedMap((prev) => ({ ...prev, [id]: !prev[id] }));
  }

  function handleStartAddTodo(listId) {
    setAddingTodoListId(listId);
    setNewTodoTitle('');
    setNewTodoAssignee(defaultAssigneeId);
    setNewTodoDueDate('');
  }

  function handleAddTodoSubmit(e, listId) {
    e.preventDefault();
    const trimmed = newTodoTitle.trim();
    if (!trimmed) return;
    onAddTodo(project.id, listId, {
      title: trimmed,
      assigneeId: newTodoAssignee,
      dueDate: newTodoDueDate ? formatDateInputDisplay(newTodoDueDate) : '',
    });
    setNewTodoTitle('');
    setNewTodoAssignee(defaultAssigneeId);
    setNewTodoDueDate('');
  }

  // Pick & Drop helpers (reorder tasks within/between lists + arrange lists)
  function clearDragState() {
    setDraggedTodo(null);
    setDropTarget(null);
  }

  function clearListDragState() {
    setDraggedListId(null);
    setListDropTarget(null);
  }

  function readDragPayload(e) {
    if (draggedTodo) return draggedTodo;
    try {
      const raw = e.dataTransfer?.getData('application/json');
      if (raw) {
        const parsed = JSON.parse(raw);
        if (parsed?.kind !== 'list' && parsed?.todoId && parsed?.sourceListId) return parsed;
      }
    } catch {
      // ignore malformed payload
    }
    return null;
  }

  function readListDragId(e) {
    if (draggedListId) return draggedListId;
    try {
      const raw = e.dataTransfer?.getData('application/json');
      if (raw) {
        const parsed = JSON.parse(raw);
        if (parsed?.kind === 'list' && parsed?.listId) return parsed.listId;
      }
    } catch {
      // ignore malformed payload
    }
    return null;
  }

  function handleListItemDragStart(e, listId) {
    e.stopPropagation();
    clearDragState();
    setDraggedListId(listId);
    if (e.dataTransfer) {
      e.dataTransfer.effectAllowed = 'move';
      e.dataTransfer.setData('application/json', JSON.stringify({ kind: 'list', listId }));
      e.dataTransfer.setData('text/plain', listId);
    }
  }

  function handleListItemDragOver(e, targetListId, horizontal = false) {
    if (!draggedListId) return;
    e.preventDefault();
    e.stopPropagation();
    if (e.dataTransfer) e.dataTransfer.dropEffect = 'move';
    if (draggedListId === targetListId) {
      if (listDropTarget) setListDropTarget(null);
      return;
    }
    const rect = e.currentTarget.getBoundingClientRect();
    const position = horizontal
      ? e.clientX < rect.left + rect.width / 2
        ? 'before'
        : 'after'
      : e.clientY < rect.top + rect.height / 2
        ? 'before'
        : 'after';
    if (
      !listDropTarget ||
      listDropTarget.listId !== targetListId ||
      listDropTarget.position !== position
    ) {
      setListDropTarget({ listId: targetListId, position });
    }
  }

  function handleListItemDrop(e, targetListId, horizontal = false) {
    const sourceListId = readListDragId(e);
    if (!sourceListId) return;
    e.preventDefault();
    e.stopPropagation();
    const rect = e.currentTarget.getBoundingClientRect();
    const position = horizontal
      ? e.clientX < rect.left + rect.width / 2
        ? 'before'
        : 'after'
      : e.clientY < rect.top + rect.height / 2
        ? 'before'
        : 'after';
    clearListDragState();
    if (sourceListId === targetListId) return;
    onReorderLists?.(project.id, sourceListId, targetListId, position);
  }

  function handleMoveListStep(listId, direction) {
    const idx = allLists.findIndex((l) => l.id === listId);
    const targetIdx = idx + direction;
    if (idx === -1 || targetIdx < 0 || targetIdx >= allLists.length) return;
    const targetList = allLists[targetIdx];
    onReorderLists?.(project.id, listId, targetList.id, direction < 0 ? 'before' : 'after');
  }

  function handleTodoDragStart(e, listId, todoId) {
    if (e.target?.closest?.('input, textarea, select')) {
      e.preventDefault();
      return;
    }
    e.stopPropagation();
    clearListDragState();
    const payload = { kind: 'todo', todoId, sourceListId: listId };
    setDraggedTodo(payload);
    if (e.dataTransfer) {
      e.dataTransfer.effectAllowed = 'move';
      e.dataTransfer.setData('application/json', JSON.stringify(payload));
      e.dataTransfer.setData('text/plain', todoId);
    }
  }

  function handleTodoDragOver(e, listId, todoId) {
    if (!draggedTodo) return;
    e.preventDefault();
    e.stopPropagation();
    if (e.dataTransfer) e.dataTransfer.dropEffect = 'move';
    if (draggedTodo.todoId === todoId) {
      if (dropTarget) setDropTarget(null);
      return;
    }
    const rect = e.currentTarget.getBoundingClientRect();
    const position = e.clientY < rect.top + rect.height / 2 ? 'before' : 'after';
    if (
      !dropTarget ||
      dropTarget.listId !== listId ||
      dropTarget.todoId !== todoId ||
      dropTarget.position !== position
    ) {
      setDropTarget({ listId, todoId, position });
    }
  }

  function handleTodoDrop(e, targetListId, targetTodoId) {
    e.preventDefault();
    e.stopPropagation();
    const payload = readDragPayload(e);
    const rect = e.currentTarget.getBoundingClientRect();
    const position = e.clientY < rect.top + rect.height / 2 ? 'before' : 'after';
    clearDragState();
    if (!payload) return;
    if (payload.sourceListId === targetListId && payload.todoId === targetTodoId) return;
    onMoveTodo?.(
      project.id,
      payload.sourceListId,
      payload.todoId,
      targetListId,
      targetTodoId,
      position
    );
  }

  function handleListDragOver(e, targetListId) {
    if (!draggedTodo) return;
    e.preventDefault();
    if (e.dataTransfer) e.dataTransfer.dropEffect = 'move';
    if (
      !dropTarget ||
      dropTarget.listId !== targetListId ||
      dropTarget.todoId !== null ||
      dropTarget.position !== 'end'
    ) {
      setDropTarget({ listId: targetListId, todoId: null, position: 'end' });
    }
  }

  function handleListDrop(e, targetListId) {
    e.preventDefault();
    const payload = readDragPayload(e);
    clearDragState();
    if (!payload) return;
    if (payload.sourceListId === targetListId && (!dropTarget || dropTarget.todoId === null)) {
      // Dropped onto bottom of same list: move to end
      onMoveTodo?.(project.id, payload.sourceListId, payload.todoId, targetListId, null, 'end');
      return;
    }
    onMoveTodo?.(project.id, payload.sourceListId, payload.todoId, targetListId, null, 'end');
  }

  function handleStartAddUnder(todoId, parentSubtaskId = null) {
    const key = parentSubtaskId ? `${todoId}::${parentSubtaskId}` : `${todoId}`;
    setAddingUnderKey((curr) => (curr === key ? null : key));
    setSubtaskDraft('');
    setSubtaskDueDate('');
    // Ensure parent node is expanded when adding inside it
    setCollapsedMap((prev) => ({
      ...prev,
      [todoId]: false,
      ...(parentSubtaskId ? { [parentSubtaskId]: false } : {}),
    }));
  }

  function handleSubmitAddUnder(e, listId, todoId, parentSubtaskId = null) {
    e.preventDefault();
    const trimmed = subtaskDraft.trim();
    if (!trimmed) return;
    onAddSubtask?.(
      project.id,
      listId,
      todoId,
      {
        title: trimmed,
        assigneeId: defaultAssigneeId,
        dueDate: subtaskDueDate ? formatDateInputDisplay(subtaskDueDate) : '',
      },
      parentSubtaskId
    );
    setSubtaskDraft('');
    setSubtaskDueDate('');
  }

  function handleCreateListSubmit(e) {
    e.preventDefault();
    if (!newListTitle.trim()) return;
    const createdId = onCreateList(project.id, {
      title: newListTitle.trim(),
      subtitle: '',
    });
    setNewListTitle('');
    setShowNewListModal(false);
    setActiveRailId('all');
    if (createdId) {
      setTimeout(() => {
        document.getElementById(`todo-list-${createdId}`)?.scrollIntoView({
          behavior: 'smooth',
          block: 'start',
        });
      }, 60);
    }
  }

  function handleEditListSubmit(e) {
    e.preventDefault();
    if (!editingList || !editTitle.trim()) return;
    onUpdateList?.(project.id, editingList.id, {
      title: editTitle.trim(),
    });
    setEditingList(null);
  }

  function handleSelectRailList(listId) {
    setActiveRailId(listId);
    if (listId !== 'all') {
      window.scrollTo({ top: 0, behavior: 'smooth' });
    }
  }

  return (
    <div className="transit-canvas-standalone">
      {/* Porcelain Workspace */}
      <section className="transit-canvas" aria-label="Project to-dos">
          <header className="transit-topbar">
            <div className="transit-crumb">
              <button type="button" className="transit-crumb-link" onClick={onBackHome}>
                {project.title}
              </button>
              <span aria-hidden="true">/</span>
              <strong>To-dos</strong>
              <span className="transit-overall-pill">
                {projectStats.done}/{projectStats.total} done
              </span>
            </div>

            <div className="transit-topbar-actions">
              <div className="transit-search-box">
                <span className="material-symbols-outlined" style={{ fontSize: 16, color: '#64748b' }}>
                  search
                </span>
                <input
                  type="search"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="Search tasks..."
                  aria-label="Search tasks across lists"
                />
              </div>

              <button
                type="button"
                className={`transit-pill-btn ${showFilters || assigneeFilter !== 'all' || dueFilter !== 'all' ? 'active' : ''}`}
                onClick={() => setShowFilters((v) => !v)}
                aria-label="Filter to-dos"
                aria-expanded={showFilters}
                title="Filter by assignee or due date"
              >
                <span className="material-symbols-outlined" style={{ fontSize: 16 }}>
                  tune
                </span>
                <span>Filter</span>
                {(assigneeFilter !== 'all' || dueFilter !== 'all') && (
                  <span className="sheet-filter-dot" />
                )}
              </button>

              <div className="transit-view-switch" role="group" aria-label="View mode">
                <button
                  type="button"
                  className={`transit-view-btn ${viewMode === 'list' ? 'active' : ''}`}
                  onClick={() => setViewMode('list')}
                >
                  List
                </button>
                <button
                  type="button"
                  className={`transit-view-btn ${viewMode === 'cards' ? 'active' : ''}`}
                  onClick={() => setViewMode('cards')}
                >
                  Cards
                </button>
              </div>

              <button
                type="button"
                className="transit-new-list-btn"
                onClick={() => setShowNewListModal(true)}
              >
                + New List
              </button>
            </div>
          </header>

          {/* Quiet On-Demand Filter Bar */}
          {showFilters && (
            <div className="sheet-filter-strip">
              <select
                className="sheet-filter-select"
                value={assigneeFilter}
                onChange={(e) => setAssigneeFilter(e.target.value)}
                aria-label="Filter by assignee"
              >
                <option value="all">Anyone</option>
                <option value="unassigned">Unassigned</option>
                {members.map((m) => (
                  <option key={m.id} value={m.id}>
                    {m.name}
                  </option>
                ))}
              </select>

              <select
                className="sheet-filter-select"
                value={dueFilter}
                onChange={(e) => setDueFilter(e.target.value)}
                aria-label="Filter by due date"
              >
                <option value="all">Any due date</option>
                <option value="urgent">Due soon / Overdue</option>
                <option value="has_date">Has due date</option>
                <option value="no_date">No due date</option>
              </select>

              {hasActiveFilters && (
                <button
                  type="button"
                  className="sheet-clear-filter-btn"
                  onClick={() => {
                    setSearchQuery('');
                    setAssigneeFilter('all');
                    setDueFilter('all');
                  }}
                >
                  Clear filters
                </button>
              )}
            </div>
          )}

          {/* Empty Project State */}
          {allLists.length === 0 ? (
            <div className="transit-list-panel sheet-empty-state">
              <p>No to-do lists yet in {project.title}.</p>
              <button
                type="button"
                className="transit-new-list-btn"
                onClick={() => setShowNewListModal(true)}
              >
                Make your first list
              </button>
            </div>
          ) : viewMode === 'cards' ? (
            /* Cards Grid View */
            <div className="sheet-cards-grid">
              {visibleLists.map((list) => {
                const stats = countListTodos(list);
                const listIndex = allLists.findIndex((l) => l.id === list.id);
                const route = getTransitRouteColor(listIndex);
                const cardTodos = (list.todos || []).filter(filterTodo);
                const isCardDropTarget =
                  draggedTodo &&
                  dropTarget?.listId === list.id &&
                  draggedTodo.sourceListId !== list.id;
                const isListDragging = draggedListId === list.id;
                const isListDropBefore =
                  listDropTarget?.listId === list.id && listDropTarget?.position === 'before';
                const isListDropAfter =
                  listDropTarget?.listId === list.id && listDropTarget?.position === 'after';

                return (
                  <article
                    key={list.id}
                    className={`transit-mini-card ${isCardDropTarget ? 'is-drop-target' : ''} ${
                      isListDragging ? 'is-list-dragging' : ''
                    } ${isListDropBefore ? 'list-drop-before' : ''} ${
                      isListDropAfter ? 'list-drop-after' : ''
                    }`}
                    onDragOver={(e) => {
                      if (draggedListId) {
                        handleListItemDragOver(e, list.id, true);
                        return;
                      }
                      handleListDragOver(e, list.id);
                    }}
                    onDrop={(e) => {
                      if (readListDragId(e)) {
                        handleListItemDrop(e, list.id, true);
                        return;
                      }
                      handleListDrop(e, list.id);
                    }}
                  >
                    <div className="sheet-mini-card-head">
                      <div className="sheet-list-head-left">
                        {allLists.length > 1 && (
                          <span
                            className="sheet-list-drag-handle"
                            draggable
                            onDragStart={(e) => handleListItemDragStart(e, list.id)}
                            onDragEnd={clearListDragState}
                            title="Drag to arrange list"
                            aria-hidden="true"
                          >
                            <span className="material-symbols-outlined" style={{ fontSize: 16 }}>
                              drag_indicator
                            </span>
                          </span>
                        )}
                        <span
                          className="transit-line-badge"
                          style={{ background: route.color }}
                          aria-hidden="true"
                        />
                        <button
                          type="button"
                          className="sheet-list-heading-btn"
                          onClick={() => onOpenList(list.id)}
                        >
                          {list.title}
                        </button>
                      </div>
                      <div style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}>
                        {activeRailId === 'all' && allLists.length > 1 && (
                          <div className="sheet-list-order-btns">
                            <button
                              type="button"
                              className="sheet-row-icon-btn"
                              disabled={listIndex <= 0}
                              onClick={() => handleMoveListStep(list.id, -1)}
                              title="Move list earlier"
                              aria-label={`Move ${list.title} earlier`}
                            >
                              <span className="material-symbols-outlined" style={{ fontSize: 16 }}>
                                chevron_left
                              </span>
                            </button>
                            <button
                              type="button"
                              className="sheet-row-icon-btn"
                              disabled={listIndex === allLists.length - 1}
                              onClick={() => handleMoveListStep(list.id, 1)}
                              title="Move list later"
                              aria-label={`Move ${list.title} later`}
                            >
                              <span className="material-symbols-outlined" style={{ fontSize: 16 }}>
                                chevron_right
                              </span>
                            </button>
                          </div>
                        )}
                        <span
                          className="transit-ratio-badge"
                          style={{ background: route.badgeBg, color: route.badgeInk }}
                        >
                          {stats.done}/{stats.total}
                        </span>
                      </div>
                    </div>

                    <div className="sheet-mini-card-items">
                      {cardTodos.slice(0, 6).map((todo) => {
                        const subCounts = countSubtasksInTree(todo.subtasks);
                        const isDragging = draggedTodo?.todoId === todo.id;
                        const isDropBefore =
                          dropTarget?.listId === list.id &&
                          dropTarget?.todoId === todo.id &&
                          dropTarget?.position === 'before';
                        const isDropAfter =
                          dropTarget?.listId === list.id &&
                          dropTarget?.todoId === todo.id &&
                          dropTarget?.position === 'after';
                        return (
                          <div
                            key={todo.id}
                            draggable
                            onDragStart={(e) => handleTodoDragStart(e, list.id, todo.id)}
                            onDragOver={(e) => handleTodoDragOver(e, list.id, todo.id)}
                            onDrop={(e) => handleTodoDrop(e, list.id, todo.id)}
                            onDragEnd={clearDragState}
                            className={`sheet-mini-card-row ${todo.done ? 'is-done' : ''} ${
                              isDragging ? 'is-dragging' : ''
                            } ${isDropBefore ? 'drop-before' : ''} ${
                              isDropAfter ? 'drop-after' : ''
                            }`}
                          >
                            <span
                              className="sheet-drag-handle mini"
                              title="Drag to reorder or move to another list"
                              aria-hidden="true"
                            >
                              <span className="material-symbols-outlined" style={{ fontSize: 15 }}>
                                drag_indicator
                              </span>
                            </span>
                            <button
                              type="button"
                              className={`sheet-checkbox ${todo.done ? 'checked' : ''}`}
                              onClick={() => onToggleTodo(project.id, list.id, todo.id)}
                              aria-label={`Mark "${todo.title}" ${todo.done ? 'incomplete' : 'complete'}`}
                            >
                              {todo.done && (
                                <span className="material-symbols-outlined" style={{ fontSize: 12 }}>
                                  check
                                </span>
                              )}
                            </button>
                            <button
                              type="button"
                              className={`sheet-task-title ${todo.done ? 'done' : ''}`}
                              onClick={() => onOpenTaskDetail?.(project.id, list.id, todo)}
                            >
                              {todo.title}
                            </button>
                            {subCounts.total > 0 && (
                              <span className="sheet-sub-count">
                                {subCounts.done}/{subCounts.total}
                              </span>
                            )}
                          </div>
                        );
                      })}
                      {cardTodos.length > 6 && (
                        <button
                          type="button"
                          className="sheet-more-completed-btn"
                          style={{ marginLeft: 0 }}
                          onClick={() => onOpenList(list.id)}
                        >
                          +{cardTodos.length - 6} more to-dos
                        </button>
                      )}
                      {cardTodos.length === 0 && (
                        <div className="sheet-mini-card-empty">No matching to-dos yet.</div>
                      )}
                    </div>

                    <div className="sheet-mini-card-foot">
                      <button
                        type="button"
                        className="sheet-add-todo-btn"
                        onClick={() => {
                          setViewMode('list');
                          setActiveRailId(list.id);
                          handleStartAddTodo(list.id);
                        }}
                      >
                        + Add a to-do
                      </button>
                      <button
                        type="button"
                        className="sheet-open-link"
                        onClick={() => onOpenList(list.id)}
                      >
                        Open
                      </button>
                    </div>
                  </article>
                );
              })}
            </div>
          ) : (
            /* Porcelain List Panels — Route-Coded, Unified In-Place Completion */
            <div className="transit-panels-stack">
              {visibleLists.map((list) => {
                const stats = countListTodos(list);
                const listIndex = allLists.findIndex((l) => l.id === list.id);
                const route = getTransitRouteColor(listIndex);
                const visibleTodos = (list.todos || []).filter(filterTodo);
                const isMenuOpen = openMenuListId === list.id;
                const isListDropTarget =
                  draggedTodo &&
                  dropTarget?.listId === list.id &&
                  (draggedTodo.sourceListId !== list.id || dropTarget?.position === 'end');
                const isListDragging = draggedListId === list.id;
                const isListDropBefore =
                  listDropTarget?.listId === list.id && listDropTarget?.position === 'before';
                const isListDropAfter =
                  listDropTarget?.listId === list.id && listDropTarget?.position === 'after';

                return (
                  <section
                    key={list.id}
                    id={`todo-list-${list.id}`}
                    className={`transit-list-panel ${
                      isListDropTarget && dropTarget?.todoId === null ? 'is-drop-target' : ''
                    } ${isListDragging ? 'is-list-dragging' : ''} ${
                      isListDropBefore ? 'list-drop-before' : ''
                    } ${isListDropAfter ? 'list-drop-after' : ''}`}
                    onDragOver={(e) => {
                      if (draggedListId) {
                        handleListItemDragOver(e, list.id, false);
                        return;
                      }
                      handleListDragOver(e, list.id);
                    }}
                    onDrop={(e) => {
                      if (readListDragId(e)) {
                        handleListItemDrop(e, list.id, false);
                        return;
                      }
                      handleListDrop(e, list.id);
                    }}
                  >
                    {/* List Heading Row */}
                    <div className="transit-list-head">
                      <div className="sheet-list-head-left">
                        {allLists.length > 1 && (
                          <span
                            className="sheet-list-drag-handle"
                            draggable
                            onDragStart={(e) => handleListItemDragStart(e, list.id)}
                            onDragEnd={clearListDragState}
                            title="Drag to arrange list order"
                            aria-hidden="true"
                          >
                            <span className="material-symbols-outlined" style={{ fontSize: 17 }}>
                              drag_indicator
                            </span>
                          </span>
                        )}

                        <span
                          className="transit-line-badge"
                          style={{ background: route.color }}
                          aria-hidden="true"
                        />

                        <button
                          type="button"
                          className="sheet-list-heading-btn"
                          onClick={() => onOpenList(list.id)}
                          title="Open focused list view"
                        >
                          {list.title}
                        </button>

                        {(list.notesCount || 0) > 0 && (
                          <span className="sheet-comment-pill" title={`${list.notesCount} notes`}>
                            <span className="material-symbols-outlined" style={{ fontSize: 12 }}>
                              chat_bubble_outline
                            </span>
                            {list.notesCount}
                          </span>
                        )}

                        {activeRailId === 'all' && allLists.length > 1 && (
                          <div className="sheet-list-order-btns">
                            <button
                              type="button"
                              className="sheet-row-icon-btn"
                              disabled={listIndex <= 0}
                              onClick={() => handleMoveListStep(list.id, -1)}
                              title="Move list up"
                              aria-label={`Move ${list.title} up`}
                            >
                              <span className="material-symbols-outlined" style={{ fontSize: 16 }}>
                                arrow_upward
                              </span>
                            </button>
                            <button
                              type="button"
                              className="sheet-row-icon-btn"
                              disabled={listIndex === allLists.length - 1}
                              onClick={() => handleMoveListStep(list.id, 1)}
                              title="Move list down"
                              aria-label={`Move ${list.title} down`}
                            >
                              <span className="material-symbols-outlined" style={{ fontSize: 16 }}>
                                arrow_downward
                              </span>
                            </button>
                          </div>
                        )}

                        <div style={{ position: 'relative' }}>
                          <button
                            type="button"
                            className="sheet-list-menu-btn"
                            aria-label={`List actions for ${list.title}`}
                            aria-expanded={isMenuOpen}
                            onClick={(e) => {
                              e.stopPropagation();
                              setOpenMenuListId((cur) => (cur === list.id ? null : list.id));
                            }}
                          >
                            <span className="material-symbols-outlined" style={{ fontSize: 17 }}>
                              more_horiz
                            </span>
                          </button>

                          {isMenuOpen && (
                            <div
                              className="sheet-dropdown"
                              role="menu"
                              onClick={(e) => e.stopPropagation()}
                            >
                              {allLists.length > 1 && (
                                <>
                                  <button
                                    type="button"
                                    role="menuitem"
                                    className="sheet-dropdown-item"
                                    disabled={listIndex <= 0}
                                    onClick={() => {
                                      handleMoveListStep(list.id, -1);
                                      setOpenMenuListId(null);
                                    }}
                                  >
                                    <span className="material-symbols-outlined" style={{ fontSize: 16 }}>
                                      arrow_upward
                                    </span>
                                    Move list up
                                  </button>
                                  <button
                                    type="button"
                                    role="menuitem"
                                    className="sheet-dropdown-item"
                                    disabled={listIndex === allLists.length - 1}
                                    onClick={() => {
                                      handleMoveListStep(list.id, 1);
                                      setOpenMenuListId(null);
                                    }}
                                  >
                                    <span className="material-symbols-outlined" style={{ fontSize: 16 }}>
                                      arrow_downward
                                    </span>
                                    Move list down
                                  </button>
                                  <div className="sheet-dropdown-divider" />
                                </>
                              )}
                              <button
                                type="button"
                                role="menuitem"
                                className="sheet-dropdown-item"
                                onClick={() => {
                                  setEditingList(list);
                                  setEditTitle(list.title || '');
                                  setOpenMenuListId(null);
                                }}
                              >
                                <span className="material-symbols-outlined" style={{ fontSize: 16 }}>
                                  edit
                                </span>
                                Rename list
                              </button>
                              <button
                                type="button"
                                role="menuitem"
                                className="sheet-dropdown-item"
                                onClick={() => {
                                  setOpenMenuListId(null);
                                  onOpenList(list.id);
                                }}
                              >
                                <span className="material-symbols-outlined" style={{ fontSize: 16 }}>
                                  open_in_new
                                </span>
                                Open focused view
                              </button>
                              <div className="sheet-dropdown-divider" />
                              <button
                                type="button"
                                role="menuitem"
                                className="sheet-dropdown-item danger"
                                onClick={() => {
                                  onDeleteList?.(project.id, list.id);
                                  setOpenMenuListId(null);
                                  if (activeRailId === list.id) setActiveRailId('all');
                                }}
                              >
                                <span className="material-symbols-outlined" style={{ fontSize: 16 }}>
                                  delete_outline
                                </span>
                                Move list to Trash
                              </button>
                            </div>
                          )}
                        </div>
                      </div>

                      <span
                        className="transit-ratio-badge"
                        style={{ background: route.badgeBg, color: route.badgeInk }}
                      >
                        {stats.done} / {stats.total} done
                      </span>
                    </div>

                    {/* Unified Tasks + Recursive Nested Subtasks (Completed items stay in place with check) */}
                    <div className="sheet-tasks-group">
                      {visibleTodos.map((todo) => {
                        const assignee = members.find((m) => m.id === todo.assigneeId);
                        const commentCount = getCommentCount(todo);
                        const subtasks = Array.isArray(todo.subtasks) ? todo.subtasks : [];
                        const hasSubtasks = subtasks.length > 0;
                        const subCounts = hasSubtasks ? countSubtasksInTree(subtasks) : null;
                        const isCollapsed = Boolean(collapsedMap[todo.id]);
                        const isAddingDirectSub = addingUnderKey === `${todo.id}`;
                        const isDragging = draggedTodo?.todoId === todo.id;
                        const isDropBefore =
                          dropTarget?.listId === list.id &&
                          dropTarget?.todoId === todo.id &&
                          dropTarget?.position === 'before';
                        const isDropAfter =
                          dropTarget?.listId === list.id &&
                          dropTarget?.todoId === todo.id &&
                          dropTarget?.position === 'after';

                        return (
                          <div
                            key={todo.id}
                            draggable
                            onDragStart={(e) => handleTodoDragStart(e, list.id, todo.id)}
                            onDragOver={(e) => handleTodoDragOver(e, list.id, todo.id)}
                            onDrop={(e) => handleTodoDrop(e, list.id, todo.id)}
                            onDragEnd={clearDragState}
                            className={`sheet-task-block ${isDragging ? 'is-dragging' : ''} ${
                              isDropBefore ? 'drop-before' : ''
                            } ${isDropAfter ? 'drop-after' : ''}`}
                          >
                            <div className={`sheet-task-row ${todo.done ? 'is-done' : ''}`}>
                              <div className="sheet-task-left">
                                <span
                                  className="sheet-drag-handle"
                                  title="Drag to reorder or move to another list"
                                  aria-hidden="true"
                                >
                                  <span className="material-symbols-outlined" style={{ fontSize: 16 }}>
                                    drag_indicator
                                  </span>
                                </span>

                                {hasSubtasks ? (
                                  <button
                                    type="button"
                                    className="sheet-expand-btn"
                                    onClick={() => handleToggleCollapse(todo.id)}
                                    aria-label={isCollapsed ? 'Expand sub-tasks' : 'Collapse sub-tasks'}
                                    title={isCollapsed ? 'Expand sub-tasks' : 'Collapse sub-tasks'}
                                  >
                                    <span className="material-symbols-outlined" style={{ fontSize: 16 }}>
                                      {isCollapsed ? 'chevron_right' : 'expand_more'}
                                    </span>
                                  </button>
                                ) : (
                                  <span className="sheet-expand-spacer" aria-hidden="true" />
                                )}

                                <button
                                  type="button"
                                  className={`sheet-checkbox ${todo.done ? 'checked' : ''}`}
                                  aria-label={`Mark "${todo.title}" ${todo.done ? 'incomplete' : 'complete'}`}
                                  onClick={() => onToggleTodo(project.id, list.id, todo.id)}
                                >
                                  {todo.done && (
                                    <span className="material-symbols-outlined" style={{ fontSize: 13 }}>
                                      check
                                    </span>
                                  )}
                                </button>

                                <button
                                  type="button"
                                  className={`sheet-task-title ${todo.done ? 'done' : ''}`}
                                  onClick={() => onOpenTaskDetail?.(project.id, list.id, todo)}
                                >
                                  {todo.title}
                                </button>

                                {hasSubtasks && (
                                  <span
                                    className="sheet-sub-count"
                                    title={`${subCounts.done} of ${subCounts.total} sub-tasks done`}
                                  >
                                    {subCounts.done}/{subCounts.total}
                                  </span>
                                )}
                              </div>

                              <div className="sheet-task-meta">
                                {todo.note && (
                                  <button
                                    type="button"
                                    className="sheet-meta-icon-btn"
                                    onClick={() => onOpenTaskDetail?.(project.id, list.id, todo)}
                                    title="Has notes — click to view"
                                    aria-label="View notes"
                                  >
                                    <span className="material-symbols-outlined" style={{ fontSize: 15 }}>
                                      description
                                    </span>
                                  </button>
                                )}

                                {commentCount > 0 && (
                                  <button
                                    type="button"
                                    className={`sheet-comment-pill ${todo.done ? 'muted' : ''}`}
                                    onClick={() => onOpenTaskDetail?.(project.id, list.id, todo)}
                                    title={`${commentCount} comments`}
                                  >
                                    <span className="material-symbols-outlined" style={{ fontSize: 12 }}>
                                      chat_bubble_outline
                                    </span>
                                    {commentCount}
                                  </button>
                                )}

                                {todo.dueDate && (
                                  <span className={`sheet-date-chip ${todo.dueUrgent && !todo.done ? 'urgent' : ''}`}>
                                    {todo.dueDate}
                                  </span>
                                )}

                                {assignee && (
                                  <span
                                    className={`sheet-assignee ${todo.done ? 'muted' : ''}`}
                                    title={assignee.name}
                                  >
                                    <span className="sheet-avatar" style={{ background: assignee.color }}>
                                      {assignee.initials}
                                    </span>
                                    <span className="sheet-assignee-name">
                                      {shortMemberName(assignee)}
                                    </span>
                                  </span>
                                )}

                                <div className="sheet-row-hover-actions">
                                  <button
                                    type="button"
                                    className="sheet-row-icon-btn"
                                    onClick={() => handleStartAddUnder(todo.id, null)}
                                    title="Add sub-task"
                                    aria-label={`Add sub-task to ${todo.title}`}
                                  >
                                    <span className="material-symbols-outlined" style={{ fontSize: 16 }}>
                                      subdirectory_arrow_right
                                    </span>
                                  </button>
                                  <button
                                    type="button"
                                    className="sheet-row-icon-btn danger"
                                    onClick={() => onDeleteTodo?.(project.id, list.id, todo.id)}
                                    title="Move to trash"
                                    aria-label={`Delete ${todo.title}`}
                                  >
                                    <span className="material-symbols-outlined" style={{ fontSize: 16 }}>
                                      delete_outline
                                    </span>
                                  </button>
                                </div>
                              </div>
                            </div>

                            {/* Direct inline subtask composer under task */}
                            {isAddingDirectSub && (
                              <form
                                className="sheet-subtask-composer root-level"
                                onSubmit={(e) => handleSubmitAddUnder(e, list.id, todo.id, null)}
                              >
                                <AutoWrapInput
                                  className="sheet-composer-oneliner-input"
                                  placeholder={`Add sub-task under "${todo.title}"...`}
                                  value={subtaskDraft}
                                  onChange={(e) => setSubtaskDraft(e.target.value)}
                                  onSubmit={(e) => handleSubmitAddUnder(e, list.id, todo.id, null)}
                                  onCancel={() => setAddingUnderKey(null)}
                                  autoFocus
                                />
                                <input
                                  type="date"
                                  className="sheet-composer-date compact"
                                  value={subtaskDueDate}
                                  onChange={(e) => setSubtaskDueDate(e.target.value)}
                                  title="Optional due date"
                                />
                                <button type="submit" className="transit-add-btn">
                                  Add
                                </button>
                                <button
                                  type="button"
                                  className="sheet-row-icon-btn"
                                  onClick={() => setAddingUnderKey(null)}
                                  aria-label="Cancel sub-task"
                                  title="Cancel"
                                >
                                  <span className="material-symbols-outlined" style={{ fontSize: 16 }}>
                                    close
                                  </span>
                                </button>
                              </form>
                            )}

                            {/* Recursive Subtask Tree (task -> subtask -> subtask -> ...) */}
                            {hasSubtasks && !isCollapsed && (
                              <div className="sheet-subtask-children" data-depth={0}>
                                {subtasks.map((sub) => (
                                  <SubtaskTreeNode
                                    key={sub.id}
                                    subtask={sub}
                                    depth={1}
                                    projectId={project.id}
                                    listId={list.id}
                                    todoId={todo.id}
                                    members={members}
                                    collapsedMap={collapsedMap}
                                    onToggleCollapse={handleToggleCollapse}
                                    addingUnderKey={addingUnderKey}
                                    subtaskDraft={subtaskDraft}
                                    subtaskDueDate={subtaskDueDate}
                                    onChangeSubtaskDraft={setSubtaskDraft}
                                    onChangeSubtaskDueDate={setSubtaskDueDate}
                                    onStartAddUnder={handleStartAddUnder}
                                    onCancelAddUnder={() => setAddingUnderKey(null)}
                                    onSubmitAddUnder={handleSubmitAddUnder}
                                    onToggleSubtask={onToggleSubtask}
                                    onUpdateSubtask={onUpdateSubtask}
                                    onDeleteSubtask={onDeleteSubtask}
                                  />
                                ))}
                              </div>
                            )}
                          </div>
                        );
                      })}

                      {draggedTodo &&
                        draggedTodo.sourceListId !== list.id &&
                        visibleTodos.length === 0 && (
                          <div className="sheet-empty-dropzone">
                            Drop here to move to “{list.title}”
                          </div>
                        )}
                    </div>

                    {/* Ghosted-to-Active One-Liner Composer with Auto-Wrap */}
                    <div className="transit-add-row">
                      {addingTodoListId === list.id ? (
                        <form
                          className="transit-oneliner"
                          onSubmit={(e) => handleAddTodoSubmit(e, list.id)}
                        >
                          <span className="sheet-checkbox ghost" aria-hidden="true" />
                          <AutoWrapInput
                            className="sheet-composer-oneliner-input"
                            placeholder="Add a to-do... (Press Enter to add)"
                            value={newTodoTitle}
                            onChange={(e) => setNewTodoTitle(e.target.value)}
                            onSubmit={(e) => handleAddTodoSubmit(e, list.id)}
                            onCancel={() => setAddingTodoListId(null)}
                            autoFocus
                          />
                          <div className="sheet-oneliner-actions">
                            {members.length > 0 && (
                              <select
                                className="sheet-composer-select compact"
                                value={newTodoAssignee}
                                onChange={(e) => setNewTodoAssignee(e.target.value)}
                                aria-label="Assign to"
                                title="Assign to"
                              >
                                <option value="">Assignee</option>
                                {members.map((m) => (
                                  <option key={m.id} value={m.id}>
                                    {shortMemberName(m)}
                                  </option>
                                ))}
                              </select>
                            )}
                            <input
                              type="date"
                              className="sheet-composer-date compact"
                              value={newTodoDueDate}
                              onChange={(e) => setNewTodoDueDate(e.target.value)}
                              title="Optional due date"
                              aria-label="Due date"
                            />
                            <button type="submit" className="transit-add-btn">
                              Add
                            </button>
                            <button
                              type="button"
                              className="sheet-row-icon-btn"
                              onClick={() => setAddingTodoListId(null)}
                              aria-label="Cancel adding to-do"
                              title="Cancel (Esc)"
                            >
                              <span className="material-symbols-outlined" style={{ fontSize: 16 }}>
                                close
                              </span>
                            </button>
                          </div>
                        </form>
                      ) : (
                        <button
                          type="button"
                          className="transit-ghost-oneliner"
                          onClick={() => handleStartAddTodo(list.id)}
                        >
                          <span className="sheet-checkbox ghost" aria-hidden="true" />
                          <span>Add a to-do...</span>
                        </button>
                      )}
                    </div>
                  </section>
                );
              })}
            </div>
          )}
        </section>

      {/* Create New List Modal */}
      {showNewListModal && (
        <div
          className="modal-backdrop"
          onClick={() => setShowNewListModal(false)}
          role="dialog"
          aria-modal="true"
          aria-label="Create new to-do list"
        >
          <div className="modal-panel" onClick={(e) => e.stopPropagation()} style={{ maxWidth: 440 }}>
            <h2 className="serif" style={{ margin: '0 0 6px', fontSize: '1.5rem', fontWeight: 500 }}>
              New to-do list
            </h2>
            <p style={{ margin: '0 0 18px', fontSize: '0.86rem', color: 'var(--on-surface-variant)' }}>
              Give this list a short, clear name.
            </p>
            <form onSubmit={handleCreateListSubmit}>
              <div className="modal-field">
                <label htmlFor="new-list-title">List name</label>
                <input
                  id="new-list-title"
                  type="text"
                  placeholder="e.g. Kristin's Tasks"
                  value={newListTitle}
                  onChange={(e) => setNewListTitle(e.target.value)}
                  required
                  autoFocus
                />
              </div>
              <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 10 }}>
                <button
                  type="button"
                  className="btn btn-secondary"
                  onClick={() => setShowNewListModal(false)}
                >
                  Cancel
                </button>
                <button type="submit" className="btn btn-primary">
                  Create list
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Rename List Modal */}
      {editingList && (
        <div
          className="modal-backdrop"
          onClick={() => setEditingList(null)}
          role="dialog"
          aria-modal="true"
          aria-label="Rename to-do list"
        >
          <div className="modal-panel" onClick={(e) => e.stopPropagation()} style={{ maxWidth: 440 }}>
            <h2 className="serif" style={{ margin: '0 0 14px', fontSize: '1.5rem', fontWeight: 500 }}>
              Rename list
            </h2>
            <form onSubmit={handleEditListSubmit}>
              <div className="modal-field">
                <label htmlFor="edit-list-title">List name</label>
                <input
                  id="edit-list-title"
                  type="text"
                  value={editTitle}
                  onChange={(e) => setEditTitle(e.target.value)}
                  required
                  autoFocus
                />
              </div>
              <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 10 }}>
                <button
                  type="button"
                  className="btn btn-secondary"
                  onClick={() => setEditingList(null)}
                >
                  Cancel
                </button>
                <button type="submit" className="btn btn-primary">
                  Save
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
