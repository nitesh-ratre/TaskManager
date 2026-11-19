import { useEffect, useMemo, useState } from 'react';
import {
  countListTodos,
  countProjectTodos,
  countSubtasksInTree,
  formatDateInputDisplay,
  parseDueDateValue,
} from '../services/taskApi.js';

function RatioRing({ done, total, size = 34, strokeWidth = 2.6 }) {
  const pct = total > 0 ? Math.round((done / total) * 100) : 0;
  const r = (size - strokeWidth * 2) / 2;
  const c = 2 * Math.PI * r;
  const offset = c - (pct / 100) * c;

  return (
    <div
      className="sheet-ratio-ring"
      style={{ width: size, height: size }}
      title={`${done} of ${total} completed (${pct}%)`}
      aria-label={`${done} of ${total} completed`}
    >
      <svg width={size} height={size} viewBox={`0 0 ${size} ${size}`} aria-hidden="true">
        <circle
          cx={size / 2}
          cy={size / 2}
          r={r}
          fill="none"
          stroke="#e2e5df"
          strokeWidth={strokeWidth}
        />
        {pct > 0 && (
          <circle
            cx={size / 2}
            cy={size / 2}
            r={r}
            fill="none"
            stroke="#006946"
            strokeWidth={strokeWidth}
            strokeDasharray={c}
            strokeDashoffset={offset}
            strokeLinecap="round"
            transform={`rotate(-90 ${size / 2} ${size / 2})`}
          />
        )}
      </svg>
      <span className="sheet-ratio-text">
        {done}/{total}
      </span>
    </div>
  );
}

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
          <input
            type="text"
            className="sheet-composer-input"
            placeholder={`Add nested sub-task under "${subtask.title}"...`}
            value={subtaskDraft}
            onChange={(e) => onChangeSubtaskDraft(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Escape') onCancelAddUnder();
            }}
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
            className="btn btn-secondary btn-xs"
            onClick={onCancelAddUnder}
          >
            Cancel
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
  onOpenTaskDetail,
}) {
  const allLists = project.lists || [];
  const [viewMode, setViewMode] = useState('list'); // 'list' (Sample 5 default) | 'cards'
  const [activeRailId, setActiveRailId] = useState('all'); // 'all' or specific listId
  const [showFilters, setShowFilters] = useState(false);
  const [assigneeFilter, setAssigneeFilter] = useState('all');
  const [dueFilter, setDueFilter] = useState('all');

  // Pick & Drop state (rearrange within list OR move across lists)
  const [draggedTodo, setDraggedTodo] = useState(null); // { todoId, sourceListId }
  const [dropTarget, setDropTarget] = useState(null); // { listId, todoId, position: 'before' | 'after' | 'end' }
  const [railDropListId, setRailDropListId] = useState(null);

  // Inline "+ Add a to-do" composer per list
  const [addingTodoListId, setAddingTodoListId] = useState(null);
  const [newTodoTitle, setNewTodoTitle] = useState('');
  const [newTodoAssignee, setNewTodoAssignee] = useState('');
  const [newTodoDueDate, setNewTodoDueDate] = useState('');

  // Inline nested subtask composer (works for task OR any nested subtask)
  const [addingUnderKey, setAddingUnderKey] = useState(null); // `${todoId}` or `${todoId}::${subtaskId}`
  const [subtaskDraft, setSubtaskDraft] = useState('');
  const [subtaskDueDate, setSubtaskDueDate] = useState('');

  // Collapse state for tasks & nested subtasks (expanded by default so hierarchy is visible)
  const [collapsedMap, setCollapsedMap] = useState({});
  // Show all completed per list (default shows up to 3 neatly below "+ Add a to-do")
  const [expandedCompletedLists, setExpandedCompletedLists] = useState({});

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
  const hasActiveFilters = assigneeFilter !== 'all' || dueFilter !== 'all';

  const visibleLists = useMemo(() => {
    if (activeRailId === 'all') return allLists;
    const match = allLists.find((l) => l.id === activeRailId);
    return match ? [match] : allLists;
  }, [allLists, activeRailId]);

  function filterTodo(todo) {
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
    setNewTodoAssignee('');
    setNewTodoDueDate('');
  }

  function handleAddTodoSubmit(e, listId) {
    e.preventDefault();
    const trimmed = newTodoTitle.trim();
    if (!trimmed) return;
    onAddTodo(project.id, listId, {
      title: trimmed,
      assigneeId: newTodoAssignee || '',
      dueDate: newTodoDueDate ? formatDateInputDisplay(newTodoDueDate) : '',
    });
    setNewTodoTitle('');
    setNewTodoAssignee('');
    setNewTodoDueDate('');
  }

  // Pick & Drop helpers (reorder within list OR move between lists)
  function clearDragState() {
    setDraggedTodo(null);
    setDropTarget(null);
    setRailDropListId(null);
  }

  function readDragPayload(e) {
    if (draggedTodo) return draggedTodo;
    try {
      const raw = e.dataTransfer?.getData('application/json');
      if (raw) {
        const parsed = JSON.parse(raw);
        if (parsed?.todoId && parsed?.sourceListId) return parsed;
      }
    } catch {
      // ignore malformed payload
    }
    return null;
  }

  function handleTodoDragStart(e, listId, todoId) {
    if (e.target?.closest?.('input, textarea, select')) {
      e.preventDefault();
      return;
    }
    const payload = { todoId, sourceListId: listId };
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

  function handleRailDragOver(e, targetListId) {
    if (!draggedTodo || draggedTodo.sourceListId === targetListId) return;
    e.preventDefault();
    if (e.dataTransfer) e.dataTransfer.dropEffect = 'move';
    if (railDropListId !== targetListId) {
      setRailDropListId(targetListId);
    }
  }

  function handleRailDrop(e, targetListId) {
    e.preventDefault();
    const payload = readDragPayload(e);
    clearDragState();
    if (!payload || payload.sourceListId === targetListId) return;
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
        assigneeId: '',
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
    <div className="todos-sheet-stage">
      <div className="todos-sheet-layout">
        {/* Left Quiet Jump Rail (Sample 5) */}
        <aside className="todos-jump-rail" aria-label="To-do lists outline">
          <button type="button" className="rail-back-link" onClick={onBackHome}>
            <span className="material-symbols-outlined" style={{ fontSize: 15 }}>
              arrow_back
            </span>
            <span>{project.title}</span>
          </button>

          <div className="rail-nav">
            <button
              type="button"
              className={`rail-item rail-all ${activeRailId === 'all' ? 'active' : ''}`}
              onClick={() => handleSelectRailList('all')}
            >
              <span className="rail-all-left">
                <span className={`rail-dot ${activeRailId === 'all' ? 'active' : ''}`} />
                <span>All lists ({allLists.length})</span>
              </span>
            </button>

            <div className="rail-list-items">
              {allLists.map((list) => {
                const stats = countListTodos(list);
                const isSelected = activeRailId === list.id;
                const isRailDropOver = railDropListId === list.id;
                return (
                  <button
                    key={list.id}
                    type="button"
                    className={`rail-item ${isSelected ? 'active' : ''} ${isRailDropOver ? 'rail-drop-over' : ''}`}
                    onClick={() => handleSelectRailList(list.id)}
                    onDragOver={(e) => handleRailDragOver(e, list.id)}
                    onDragLeave={() => {
                      if (railDropListId === list.id) setRailDropListId(null);
                    }}
                    onDrop={(e) => handleRailDrop(e, list.id)}
                    title={draggedTodo ? `Drop to move task to "${list.title}"` : list.title}
                  >
                    <span className="rail-item-title">{list.title}</span>
                    <span className="rail-item-count">
                      {stats.done}/{stats.total}
                    </span>
                  </button>
                );
              })}
            </div>

            <div className="rail-divider" />

            <button
              type="button"
              className="rail-new-btn"
              onClick={() => setShowNewListModal(true)}
            >
              <span className="material-symbols-outlined" style={{ fontSize: 16 }}>
                add
              </span>
              <span>New list</span>
            </button>
          </div>
        </aside>

        {/* Right Crisp White Paper Sheet (Sample 5) */}
        <section className="todos-paper-sheet" aria-label="Project to-dos">
          {/* Sheet Header */}
          <header className="sheet-header">
            <div className="sheet-header-left">
              <h1 className="sheet-title serif">To-dos</h1>
              <RatioRing done={projectStats.done} total={projectStats.total} size={38} strokeWidth={2.8} />
            </div>

            <div className="sheet-header-right">
              <div className="sheet-view-switch" role="group" aria-label="View mode">
                <button
                  type="button"
                  className={`sheet-view-btn ${viewMode === 'list' ? 'active' : ''}`}
                  onClick={() => setViewMode('list')}
                >
                  List
                </button>
                <button
                  type="button"
                  className={`sheet-view-btn ${viewMode === 'cards' ? 'active' : ''}`}
                  onClick={() => setViewMode('cards')}
                >
                  Cards
                </button>
              </div>

              <button
                type="button"
                className={`sheet-filter-icon-btn ${showFilters || hasActiveFilters ? 'active' : ''}`}
                onClick={() => setShowFilters((v) => !v)}
                aria-label="Filter to-dos"
                aria-expanded={showFilters}
                title="Filter by assignee or due date"
              >
                <span className="material-symbols-outlined" style={{ fontSize: 18 }}>
                  tune
                </span>
                {hasActiveFilters && <span className="sheet-filter-dot" />}
              </button>

              <button
                type="button"
                className="btn btn-primary btn-sm sheet-new-list-cta"
                onClick={() => setShowNewListModal(true)}
              >
                Make another list
              </button>
            </div>
          </header>

          {/* Quiet On-Demand Filter Bar (hidden by default to keep sheet uncluttered) */}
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
            <div className="sheet-empty-state">
              <p>No to-do lists yet in {project.title}.</p>
              <button
                type="button"
                className="btn btn-primary btn-sm"
                onClick={() => setShowNewListModal(true)}
              >
                Make your first list
              </button>
            </div>
          ) : viewMode === 'cards' ? (
            /* Simplified Cards View (when toggled to "Cards") */
            <div className="sheet-cards-grid">
              {visibleLists.map((list) => {
                const stats = countListTodos(list);
                const openItems = (list.todos || []).filter((t) => !t.done && filterTodo(t));
                const isCardDropTarget =
                  draggedTodo &&
                  dropTarget?.listId === list.id &&
                  draggedTodo.sourceListId !== list.id;
                return (
                  <article
                    key={list.id}
                    className={`sheet-mini-card ${isCardDropTarget ? 'is-drop-target' : ''}`}
                    onDragOver={(e) => handleListDragOver(e, list.id)}
                    onDrop={(e) => handleListDrop(e, list.id)}
                  >
                    <div className="sheet-mini-card-head">
                      <button
                        type="button"
                        className="sheet-list-heading-btn"
                        onClick={() => onOpenList(list.id)}
                      >
                        {list.title}
                      </button>
                      <RatioRing done={stats.done} total={stats.total} size={32} strokeWidth={2.5} />
                    </div>

                    <div className="sheet-mini-card-items">
                      {openItems.slice(0, 5).map((todo) => {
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
                            className={`sheet-mini-card-row ${isDragging ? 'is-dragging' : ''} ${
                              isDropBefore ? 'drop-before' : ''
                            } ${isDropAfter ? 'drop-after' : ''}`}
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
                              aria-label={`Toggle ${todo.title}`}
                            />
                            <button
                              type="button"
                              className="sheet-task-title"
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
                      {openItems.length > 5 && (
                        <button
                          type="button"
                          className="sheet-more-completed-btn"
                          style={{ marginLeft: 0 }}
                          onClick={() => onOpenList(list.id)}
                        >
                          +{openItems.length - 5} more to-dos
                        </button>
                      )}
                      {openItems.length === 0 && (
                        <div className="sheet-mini-card-empty">All caught up.</div>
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
            /* Default Sample 5 Stacked Minimal Lists */
            <div className="sheet-lists-stack">
              {visibleLists.map((list) => {
                const stats = countListTodos(list);
                const openTodos = (list.todos || []).filter((t) => !t.done && filterTodo(t));
                const completedTodos = (list.todos || []).filter((t) => t.done && filterTodo(t));
                const isMenuOpen = openMenuListId === list.id;
                const showAllCompleted = Boolean(expandedCompletedLists[list.id]);
                const displayedCompleted = showAllCompleted
                  ? completedTodos
                  : completedTodos.slice(0, 3);
                const isListDropTarget =
                  draggedTodo &&
                  dropTarget?.listId === list.id &&
                  (draggedTodo.sourceListId !== list.id || dropTarget?.position === 'end');

                return (
                  <section
                    key={list.id}
                    id={`todo-list-${list.id}`}
                    className={`sheet-list-section ${
                      isListDropTarget && dropTarget?.todoId === null ? 'is-drop-target' : ''
                    }`}
                    onDragOver={(e) => handleListDragOver(e, list.id)}
                    onDrop={(e) => handleListDrop(e, list.id)}
                  >
                    {/* List Heading Row */}
                    <div className="sheet-list-head">
                      <div className="sheet-list-head-left">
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

                      <RatioRing done={stats.done} total={stats.total} size={34} strokeWidth={2.5} />
                    </div>

                    {/* Open Tasks + Recursive Nested Subtasks */}
                    <div className="sheet-tasks-group">
                      {openTodos.map((todo) => {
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
                            <div className="sheet-task-row">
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
                                  aria-label={`Complete "${todo.title}"`}
                                  onClick={() => onToggleTodo(project.id, list.id, todo.id)}
                                />

                                <button
                                  type="button"
                                  className="sheet-task-title"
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
                                    className="sheet-comment-pill"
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
                                  <span className={`sheet-date-chip ${todo.dueUrgent ? 'urgent' : ''}`}>
                                    {todo.dueDate}
                                  </span>
                                )}

                                {assignee && (
                                  <span className="sheet-assignee" title={assignee.name}>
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
                                <input
                                  type="text"
                                  className="sheet-composer-input"
                                  placeholder={`Add sub-task under "${todo.title}"...`}
                                  value={subtaskDraft}
                                  onChange={(e) => setSubtaskDraft(e.target.value)}
                                  onKeyDown={(e) => {
                                    if (e.key === 'Escape') setAddingUnderKey(null);
                                  }}
                                  autoFocus
                                />
                                <input
                                  type="date"
                                  className="sheet-composer-date"
                                  value={subtaskDueDate}
                                  onChange={(e) => setSubtaskDueDate(e.target.value)}
                                  title="Optional due date"
                                />
                                <button type="submit" className="btn btn-primary btn-xs">
                                  Add
                                </button>
                                <button
                                  type="button"
                                  className="btn btn-secondary btn-xs"
                                  onClick={() => setAddingUnderKey(null)}
                                >
                                  Cancel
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
                        openTodos.length === 0 && (
                          <div className="sheet-empty-dropzone">
                            Drop here to move to “{list.title}”
                          </div>
                        )}
                    </div>

                    {/* "+ Add a to-do" Button / Inline Composer (Basecamp Sample 5 placement) */}
                    <div className="sheet-add-row">
                      {addingTodoListId === list.id ? (
                        <form
                          className="sheet-todo-composer"
                          onSubmit={(e) => handleAddTodoSubmit(e, list.id)}
                        >
                          <input
                            type="text"
                            className="sheet-composer-input"
                            placeholder="Describe this to-do..."
                            value={newTodoTitle}
                            onChange={(e) => setNewTodoTitle(e.target.value)}
                            onKeyDown={(e) => {
                              if (e.key === 'Escape') setAddingTodoListId(null);
                            }}
                            autoFocus
                          />
                          <div className="sheet-composer-controls">
                            {members.length > 0 && (
                              <select
                                className="sheet-composer-select"
                                value={newTodoAssignee}
                                onChange={(e) => setNewTodoAssignee(e.target.value)}
                                aria-label="Assign to"
                              >
                                <option value="">Unassigned</option>
                                {members.map((m) => (
                                  <option key={m.id} value={m.id}>
                                    {m.name}
                                  </option>
                                ))}
                              </select>
                            )}
                            <input
                              type="date"
                              className="sheet-composer-date"
                              value={newTodoDueDate}
                              onChange={(e) => setNewTodoDueDate(e.target.value)}
                              title="Optional due date"
                            />
                            <div style={{ display: 'inline-flex', gap: 6, marginLeft: 'auto' }}>
                              <button
                                type="button"
                                className="btn btn-secondary btn-xs"
                                onClick={() => setAddingTodoListId(null)}
                              >
                                Cancel
                              </button>
                              <button type="submit" className="btn btn-primary btn-xs">
                                Add this to-do
                              </button>
                            </div>
                          </div>
                        </form>
                      ) : (
                        <button
                          type="button"
                          className="sheet-add-todo-btn"
                          onClick={() => handleStartAddTodo(list.id)}
                        >
                          + Add a to-do
                        </button>
                      )}
                    </div>

                    {/* Completed Tasks Tucked Quietly Below "+ Add a to-do" */}
                    {displayedCompleted.length > 0 && (
                      <div className="sheet-completed-group">
                        {displayedCompleted.map((todo) => {
                          const assignee = members.find((m) => m.id === todo.assigneeId);
                          const commentCount = getCommentCount(todo);
                          const subtasks = Array.isArray(todo.subtasks) ? todo.subtasks : [];
                          const hasSubtasks = subtasks.length > 0;
                          const subCounts = hasSubtasks ? countSubtasksInTree(subtasks) : null;
                          const isCollapsed = collapsedMap[todo.id] !== false; // completed subtasks collapsed by default
                          const isDragging = draggedTodo?.todoId === todo.id;

                          return (
                            <div
                              key={todo.id}
                              draggable
                              onDragStart={(e) => handleTodoDragStart(e, list.id, todo.id)}
                              onDragEnd={clearDragState}
                              className={`sheet-task-block ${isDragging ? 'is-dragging' : ''}`}
                            >
                              <div className="sheet-task-row is-done">
                                <div className="sheet-task-left">
                                  <span
                                    className="sheet-drag-handle"
                                    title="Drag to move to another list"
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
                                      onClick={() =>
                                        setCollapsedMap((prev) => ({
                                          ...prev,
                                          [todo.id]: !isCollapsed,
                                        }))
                                      }
                                      aria-label={isCollapsed ? 'Expand sub-tasks' : 'Collapse sub-tasks'}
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
                                    className="sheet-checkbox checked"
                                    aria-label={`Mark "${todo.title}" incomplete`}
                                    onClick={() => onToggleTodo(project.id, list.id, todo.id)}
                                  >
                                    <span className="material-symbols-outlined" style={{ fontSize: 13 }}>
                                      check
                                    </span>
                                  </button>

                                  <button
                                    type="button"
                                    className="sheet-task-title done"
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
                                  {commentCount > 0 && (
                                    <span className="sheet-comment-pill muted">
                                      <span className="material-symbols-outlined" style={{ fontSize: 12 }}>
                                        chat_bubble_outline
                                      </span>
                                      {commentCount}
                                    </span>
                                  )}

                                  {assignee && (
                                    <span className="sheet-assignee muted" title={assignee.name}>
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

                        {completedTodos.length > 3 && (
                          <button
                            type="button"
                            className="sheet-more-completed-btn"
                            onClick={() =>
                              setExpandedCompletedLists((prev) => ({
                                ...prev,
                                [list.id]: !showAllCompleted,
                              }))
                            }
                          >
                            {showAllCompleted
                              ? 'Show fewer completed'
                              : `Show ${completedTodos.length - 3} more completed`}
                          </button>
                        )}
                      </div>
                    )}
                  </section>
                );
              })}
            </div>
          )}
        </section>
      </div>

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
