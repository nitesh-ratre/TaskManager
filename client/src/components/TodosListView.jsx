import { useEffect, useMemo, useState } from 'react';
import {
  countListTodos,
  countSubtasksInTree,
  formatDateInputDisplay,
  getTodayDateInputValue,
  getTransitRouteColor,
  parseDueDateValue,
  subtaskTreeMatchesQuery,
} from '../services/taskApi.js';
import { AutoWrapInput } from './AutoWrapInput.jsx';

function isDueSoon(todo) {
  if (todo.dueUrgent) return true;
  if (!todo.dueDate || !String(todo.dueDate).trim()) return false;
  const lower = String(todo.dueDate).toLowerCase();
  if (lower.includes('today') || lower.includes('tomorrow') || lower.includes('overdue')) {
    return true;
  }
  const ts = parseDueDateValue(todo.dueDate);
  if (!Number.isFinite(ts) || ts >= Number.POSITIVE_INFINITY - 1) return false;
  const now = new Date();
  const startOfToday = new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime();
  const twoDaysMs = 2 * 24 * 60 * 60 * 1000;
  return ts <= startOfToday + twoDaysMs;
}

export function TodosListView({
  project,
  list,
  members = [],
  defaultAssigneeId = '',
  onBackHome,
  onBackToCards,
  onOpenList,
  onReorderLists,
  onToggleTodo,
  onToggleSubtask,
  onAddTodo,
  onAddSubtask,
  onReorderTodos,
  onMoveTodo,
  onOpenTaskDetail,
  onDeleteTodo,
  onDeleteSubtask,
  onNotify,
}) {
  const [assigneeFilter, setAssigneeFilter] = useState('all');
  const [dueFilter, setDueFilter] = useState('all');
  const [searchQuery, setSearchQuery] = useState('');
  const [sortByDue, setSortByDue] = useState(false);
  const [showFilters, setShowFilters] = useState(false);
  const [expandedParents, setExpandedParents] = useState({});

  // Drag & move state
  const [draggedTodoId, setDraggedTodoId] = useState(null);
  const [dragOverTodoId, setDragOverTodoId] = useState(null);
  const [movingTodoId, setMovingTodoId] = useState(null);

  // Per-row inline subtask composer state
  const [addingSubtaskFor, setAddingSubtaskFor] = useState(null);
  const [subtaskDraft, setSubtaskDraft] = useState('');
  const [subtaskDueDate, setSubtaskDueDate] = useState(() => getTodayDateInputValue());

  // Inline composer state
  const [composerOpen, setComposerOpen] = useState(true);
  const [composerOptionsOpen, setComposerOptionsOpen] = useState(false);
  const [newTitle, setNewTitle] = useState('');
  const [newAssignee, setNewAssignee] = useState(defaultAssigneeId);
  const [newDueDate, setNewDueDate] = useState(() => getTodayDateInputValue());

  useEffect(() => {
    if (!newTitle.trim()) {
      setNewAssignee(defaultAssigneeId);
    }
  }, [defaultAssigneeId]);
  const [notifyAssignee, setNotifyAssignee] = useState(false);
  const [indentAsSubtask, setIndentAsSubtask] = useState(false);

  const stats = countListTodos(list);
  const normalizedQuery = searchQuery.trim().toLowerCase();

  const visibleTodos = useMemo(() => {
    const items = (list.todos || []).filter((t) => {
      if (assigneeFilter === 'unassigned') {
        if (members.some((m) => m.id === t.assigneeId)) return false;
      } else if (assigneeFilter !== 'all' && t.assigneeId !== assigneeFilter) {
        return false;
      }

      if (dueFilter === 'urgent' && !isDueSoon(t)) return false;
      if (dueFilter === 'has_date' && (!t.dueDate || !String(t.dueDate).trim())) return false;
      if (dueFilter === 'no_date' && t.dueDate && String(t.dueDate).trim()) return false;

      if (normalizedQuery) {
        const titleMatch = String(t.title || '').toLowerCase().includes(normalizedQuery);
        const noteMatch = String(t.note || '').toLowerCase().includes(normalizedQuery);
        const subMatch = subtaskTreeMatchesQuery(t.subtasks, normalizedQuery);
        if (!titleMatch && !noteMatch && !subMatch) return false;
      }

      return true;
    });

    if (sortByDue) {
      return [...items].sort((a, b) => {
        const tsA = parseDueDateValue(a.dueDate);
        const tsB = parseDueDateValue(b.dueDate);
        if (tsA !== tsB) return tsA - tsB;
        return String(a.dueDate || 'zzz').localeCompare(String(b.dueDate || 'zzz'));
      });
    }
    return items;
  }, [list.todos, members, assigneeFilter, dueFilter, normalizedQuery, sortByDue]);

  function toggleExpand(todoId) {
    setExpandedParents((prev) => ({ ...prev, [todoId]: !(prev[todoId] !== false) }));
  }

  function commitReorderedVisible(reorderedVisibleIds) {
    if (!onReorderTodos) return;
    const allTodos = list.todos || [];
    const visibleSet = new Set(reorderedVisibleIds);
    let cursor = 0;
    const newOrderedIds = allTodos.map((t) => {
      if (visibleSet.has(t.id)) {
        const nextId = reorderedVisibleIds[cursor];
        cursor += 1;
        return nextId;
      }
      return t.id;
    });
    onReorderTodos(project.id, list.id, newOrderedIds);
  }

  function handleMoveStep(todoId, direction) {
    if (sortByDue) return;
    const ids = visibleTodos.map((t) => t.id);
    const idx = ids.indexOf(todoId);
    const targetIdx = idx + direction;
    if (idx === -1 || targetIdx < 0 || targetIdx >= ids.length) return;

    const nextIds = [...ids];
    const [moved] = nextIds.splice(idx, 1);
    nextIds.splice(targetIdx, 0, moved);

    setMovingTodoId(todoId);
    setTimeout(() => {
      setMovingTodoId((curr) => (curr === todoId ? null : curr));
    }, 650);

    commitReorderedVisible(nextIds);
  }

  function handleDragStart(e, todoId) {
    if (sortByDue) return;
    setDraggedTodoId(todoId);
    setMovingTodoId(todoId);
    if (e.dataTransfer) {
      e.dataTransfer.effectAllowed = 'move';
      e.dataTransfer.setData('text/plain', todoId);
    }
  }

  function handleDragOver(e, todoId) {
    if (sortByDue || !draggedTodoId) return;
    e.preventDefault();
    if (e.dataTransfer) {
      e.dataTransfer.dropEffect = 'move';
    }
    if (dragOverTodoId !== todoId) {
      setDragOverTodoId(todoId);
    }
  }

  function handleDrop(e, targetTodoId) {
    if (sortByDue) return;
    e.preventDefault();
    const sourceId = draggedTodoId || e.dataTransfer?.getData('text/plain');
    setDraggedTodoId(null);
    setDragOverTodoId(null);
    setMovingTodoId(null);

    if (!sourceId || sourceId === targetTodoId) return;

    const ids = visibleTodos.map((t) => t.id);
    const fromIdx = ids.indexOf(sourceId);
    const toIdx = ids.indexOf(targetTodoId);
    if (fromIdx === -1 || toIdx === -1) return;

    const nextIds = [...ids];
    const [moved] = nextIds.splice(fromIdx, 1);
    nextIds.splice(toIdx, 0, moved);
    commitReorderedVisible(nextIds);
  }

  function handleDragEnd() {
    setDraggedTodoId(null);
    setDragOverTodoId(null);
    setMovingTodoId(null);
  }

  function handleInlineSubtaskSubmit(e, parentTodoId, parentSubtaskId = null) {
    e.preventDefault();
    const trimmed = subtaskDraft.trim();
    if (!trimmed) return;
    onAddSubtask(
      project.id,
      list.id,
      parentTodoId,
      {
        title: trimmed,
        assigneeId: defaultAssigneeId,
        dueDate: formatDateInputDisplay(subtaskDueDate),
      },
      parentSubtaskId
    );
    setExpandedParents((prev) => ({
      ...prev,
      [parentTodoId]: true,
      ...(parentSubtaskId ? { [parentSubtaskId]: true } : {}),
    }));
    setSubtaskDraft('');
    setSubtaskDueDate(getTodayDateInputValue());
    setAddingSubtaskFor(null);
  }

  function renderSubtaskNodes(todoId, nodes, depth = 1) {
    return nodes.map((sub) => {
      const subAssignee = members.find((m) => m.id === sub.assigneeId);
      const childSubtasks = Array.isArray(sub.subtasks) ? sub.subtasks : [];
      const hasChildren = childSubtasks.length > 0;
      const isChildExpanded = expandedParents[sub.id] !== false;
      const composerKey = `${todoId}::${sub.id}`;

      return (
        <div key={sub.id} style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
          <div className="subtask-row">
            <div
              style={{
                display: 'flex',
                alignItems: 'center',
                gap: 8,
                cursor: 'pointer',
              }}
            >
              {hasChildren && (
                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    setExpandedParents((prev) => ({ ...prev, [sub.id]: !isChildExpanded }));
                  }}
                  aria-label="Toggle nested sub-tasks"
                  style={{
                    border: 'none',
                    background: 'transparent',
                    cursor: 'pointer',
                    padding: 0,
                    color: 'var(--outline)',
                    display: 'inline-flex',
                  }}
                >
                  <span className="material-symbols-outlined" style={{ fontSize: 16 }}>
                    {isChildExpanded ? 'expand_more' : 'chevron_right'}
                  </span>
                </button>
              )}
              <button
                type="button"
                className={`todo-checkbox ${sub.done ? 'checked' : ''}`}
                onClick={() => onToggleSubtask(project.id, list.id, todoId, sub.id)}
              >
                {sub.done && (
                  <span className="material-symbols-outlined" style={{ fontSize: 12 }}>
                    check
                  </span>
                )}
              </button>
              <span
                className={sub.done ? 'todo-text-done' : ''}
                onClick={() => onToggleSubtask(project.id, list.id, todoId, sub.id)}
              >
                {sub.title}
              </span>
            </div>

            <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
              {sub.dueDate && <span className="pill-tag">{sub.dueDate}</span>}
              {subAssignee && (
                <span className="pill-tag">
                  {subAssignee.initials} {subAssignee.name}
                </span>
              )}
              <button
                type="button"
                className="pill-tag"
                style={{ border: 'none', cursor: 'pointer', fontSize: '0.7rem', padding: '2px 7px' }}
                onClick={(e) => {
                  e.stopPropagation();
                  setAddingSubtaskFor((curr) => (curr === composerKey ? null : composerKey));
                  setSubtaskDraft('');
                  setExpandedParents((prev) => ({ ...prev, [sub.id]: true }));
                }}
                title="Add nested sub-task"
              >
                + Sub-task
              </button>
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  onDeleteSubtask?.(project.id, list.id, todoId, sub.id);
                }}
                aria-label={`Delete sub-task ${sub.title}`}
                title="Delete sub-task"
                style={{
                  border: 'none',
                  background: 'transparent',
                  cursor: 'pointer',
                  padding: 2,
                  color: 'var(--outline)',
                  display: 'inline-flex',
                }}
              >
                <span className="material-symbols-outlined" style={{ fontSize: 15 }}>
                  close
                </span>
              </button>
            </div>
          </div>

          {addingSubtaskFor === composerKey && (
            <form
              onSubmit={(e) => handleInlineSubtaskSubmit(e, todoId, sub.id)}
              className="composer-subtask-oneliner"
              style={{ marginLeft: 24, paddingLeft: 12 }}
            >
              <AutoWrapInput
                autoFocus
                className="sheet-composer-oneliner-input"
                placeholder={`Add nested sub-task under "${sub.title}"...`}
                value={subtaskDraft}
                onChange={(e) => setSubtaskDraft(e.target.value)}
                onSubmit={(e) => handleInlineSubtaskSubmit(e, todoId, sub.id)}
                onCancel={() => {
                  setAddingSubtaskFor(null);
                  setSubtaskDraft('');
                }}
              />
              <input
                type="date"
                className="sheet-composer-date compact"
                value={subtaskDueDate}
                onChange={(e) => setSubtaskDueDate(e.target.value)}
              />
              <button type="submit" className="btn btn-primary btn-xs">
                Add
              </button>
              <button
                type="button"
                className="sheet-row-icon-btn"
                onClick={() => {
                  setAddingSubtaskFor(null);
                  setSubtaskDraft('');
                }}
                aria-label="Cancel sub-task"
                title="Cancel"
              >
                <span className="material-symbols-outlined" style={{ fontSize: 16 }}>
                  close
                </span>
              </button>
            </form>
          )}

          {hasChildren && isChildExpanded && (
            <div
              style={{
                marginLeft: 22,
                paddingLeft: 14,
                borderLeft: '1px solid rgba(190, 201, 192, 0.45)',
                display: 'flex',
                flexDirection: 'column',
                gap: 4,
              }}
            >
              {renderSubtaskNodes(todoId, childSubtasks, depth + 1)}
            </div>
          )}
        </div>
      );
    });
  }

  function handleComposerSubmit(e) {
    e.preventDefault();
    const title = newTitle.trim();
    if (!title) return;

    const formattedDue = formatDateInputDisplay(newDueDate);

    if (indentAsSubtask && visibleTodos.length > 0) {
      const targetParent = visibleTodos[visibleTodos.length - 1];
      onAddSubtask(project.id, list.id, targetParent.id, {
        title,
        assigneeId: newAssignee,
        dueDate: formattedDue,
      });
      setExpandedParents((prev) => ({ ...prev, [targetParent.id]: true }));
    } else {
      onAddTodo(project.id, list.id, {
        title,
        assigneeId: newAssignee,
        dueDate: formattedDue,
      });
    }

    if (notifyAssignee && newAssignee) {
      const assigneeName =
        members.find((m) => m.id === newAssignee)?.name || 'Team';
      onNotify?.(`Notified ${assigneeName} about "${title}"`);
    }

    setNewTitle('');
    setNewAssignee(defaultAssigneeId);
    setNewDueDate(getTodayDateInputValue());
  }

  function handleComposerKeyDown(e) {
    if (e.key === 'Tab') {
      e.preventDefault();
      setIndentAsSubtask((v) => !v);
    }
  }

  const allLists = project.lists || [];
  const listIndex = Math.max(
    0,
    allLists.findIndex((l) => l.id === list.id)
  );
  const route = getTransitRouteColor(listIndex);

  return (
    <div className="transit-canvas-standalone">
      <section className="transit-canvas" aria-label={list.title}>
          {/* Top Utility Bar */}
          <header className="transit-topbar">
            <div className="transit-crumb">
              <button type="button" className="transit-crumb-link" onClick={onBackHome}>
                Projects
              </button>
              <span aria-hidden="true">/</span>
              <button type="button" className="transit-crumb-link" onClick={onBackToCards}>
                {project.title}
              </button>
              <span aria-hidden="true">/</span>
              <button type="button" className="transit-crumb-link" onClick={onBackToCards}>
                To-dos
              </button>
              <span aria-hidden="true">/</span>
              <strong>{list.title}</strong>
            </div>

            <div className="transit-topbar-actions">
              <div className="transit-search-box">
                <span className="material-symbols-outlined" style={{ fontSize: 16, color: '#64748b' }}>
                  search
                </span>
                <input
                  type="search"
                  placeholder="Search tasks..."
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  aria-label="Search tasks in list"
                />
              </div>

              <button
                type="button"
                className={`transit-pill-btn ${showFilters || assigneeFilter !== 'all' || dueFilter !== 'all' ? 'active' : ''}`}
                onClick={() => setShowFilters((v) => !v)}
                aria-expanded={showFilters}
              >
                <span className="material-symbols-outlined" style={{ fontSize: 16 }}>
                  tune
                </span>
                <span>Filter</span>
                {(assigneeFilter !== 'all' || dueFilter !== 'all') && (
                  <span className="sheet-filter-dot" />
                )}
              </button>

              <button type="button" className="transit-pill-btn" onClick={onBackToCards}>
                <span className="material-symbols-outlined" style={{ fontSize: 15 }}>
                  arrow_back
                </span>
                <span>All lists</span>
              </button>

              <button
                type="button"
                className="transit-new-list-btn"
                onClick={() => {
                  setComposerOpen(true);
                  setTimeout(() => document.getElementById('list-composer-input')?.focus(), 30);
                }}
              >
                + Add a to-do
              </button>
            </div>
          </header>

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

              {(assigneeFilter !== 'all' || dueFilter !== 'all' || searchQuery.trim() !== '') && (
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

          {/* Focused Porcelain List Panel */}
          <div className="transit-list-panel">
            <div className="transit-list-head">
              <div className="sheet-list-head-left">
                <span
                  className="transit-line-badge"
                  style={{ background: route.color }}
                  aria-hidden="true"
                />
                <h1 className="transit-focused-title">{list.title}</h1>
                <span className="sheet-sub-count">{visibleTodos.length} tasks</span>
              </div>

              <div style={{ display: 'inline-flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
                <div className="transit-view-switch" role="group" aria-label="Task order">
                  <button
                    type="button"
                    className={`transit-view-btn ${!sortByDue ? 'active' : ''}`}
                    onClick={() => setSortByDue(false)}
                  >
                    Manual order
                  </button>
                  <button
                    type="button"
                    className={`transit-view-btn ${sortByDue ? 'active' : ''}`}
                    onClick={() => setSortByDue(true)}
                  >
                    By due date
                  </button>
                </div>

                <span
                  className="transit-ratio-badge"
                  style={{ background: route.badgeBg, color: route.badgeInk }}
                >
                  {stats.done} / {stats.total} done
                </span>
              </div>
            </div>

      {/* Unified Task Rows (Completed items remain in-place with ticked circular mark) */}
      <section aria-label="List tasks">
        {visibleTodos.map((todo, idx) => {
          const assignee = members.find((m) => m.id === todo.assigneeId);
          const hasSubtasks = (todo.subtasks || []).length > 0;
          const isExpanded = expandedParents[todo.id] !== false;
          const isMoving =
            !!todo.moving || draggedTodoId === todo.id || movingTodoId === todo.id;
          const isDragOver = dragOverTodoId === todo.id && draggedTodoId !== todo.id;
          const commentCount = todo.commentList
            ? todo.commentList.length
            : typeof todo.comments === 'number'
            ? todo.comments
            : 0;

          return (
            <div
              key={todo.id}
              draggable={!sortByDue}
              onDragStart={(e) => handleDragStart(e, todo.id)}
              onDragOver={(e) => handleDragOver(e, todo.id)}
              onDrop={(e) => handleDrop(e, todo.id)}
              onDragEnd={handleDragEnd}
              className={`list-task-card ${todo.done ? 'is-done' : ''} ${
                isMoving ? 'highlight' : ''
              } ${isDragOver ? 'drag-over' : ''}`}
              style={{
                opacity: draggedTodoId === todo.id ? 0.65 : 1,
                outline: isDragOver ? '2px dashed var(--primary)' : undefined,
              }}
            >
              <div className="list-task-main">
                <div className="list-task-left">
                  {!sortByDue && (
                    <span
                      className="material-symbols-outlined"
                      title="Drag to reorder"
                      style={{
                        fontSize: 17,
                        color: 'var(--outline-variant)',
                        cursor: 'grab',
                      }}
                    >
                      drag_indicator
                    </span>
                  )}

                  {hasSubtasks && (
                    <button
                      type="button"
                      className="btn-icon"
                      style={{
                        border: 'none',
                        background: 'transparent',
                        cursor: 'pointer',
                        padding: 0,
                        color: 'var(--outline)',
                        display: 'inline-flex',
                      }}
                      onClick={() => toggleExpand(todo.id)}
                      aria-label="Toggle sub-tasks"
                    >
                      <span className="material-symbols-outlined" style={{ fontSize: 18 }}>
                        {isExpanded ? 'expand_more' : 'chevron_right'}
                      </span>
                    </button>
                  )}

                  <button
                    type="button"
                    className={`todo-checkbox ${todo.done ? 'checked' : ''}`}
                    onClick={() => onToggleTodo(project.id, list.id, todo.id)}
                    aria-label={`Mark "${todo.title}" ${todo.done ? 'incomplete' : 'complete'}`}
                  >
                    {todo.done && (
                      <span className="material-symbols-outlined" style={{ fontSize: 13 }}>
                        check
                      </span>
                    )}
                  </button>

                  <button
                    type="button"
                    className={todo.done ? 'todo-text-done' : ''}
                    onClick={() => onOpenTaskDetail?.(project.id, list.id, todo)}
                    style={{
                      border: 'none',
                      background: 'transparent',
                      padding: 0,
                      textAlign: 'left',
                      cursor: 'pointer',
                      fontSize: '0.92rem',
                      fontWeight: 500,
                      color: todo.done
                        ? 'var(--outline)'
                        : isMoving
                        ? 'var(--primary)'
                        : 'var(--on-surface)',
                    }}
                  >
                    {todo.title}
                  </button>

                  {isMoving && (
                    <span className="status-badge green" style={{ fontSize: '0.66rem' }}>
                      MOVING
                    </span>
                  )}

                  {hasSubtasks && (
                    <span className="pill-tag" style={{ fontSize: '0.7rem' }}>
                      {countSubtasksInTree(todo.subtasks).total} sub-tasks
                    </span>
                  )}
                </div>

                <div className="list-task-right">
                  {todo.dueDate && (
                    <span
                      className="pill-tag"
                      style={
                        todo.dueUrgent && !todo.done
                          ? { background: 'var(--secondary-fixed)', color: 'var(--secondary)' }
                          : undefined
                      }
                    >
                      {todo.dueDate}
                    </span>
                  )}

                  {assignee ? (
                    <span className="pill-tag" style={todo.done ? { opacity: 0.75 } : undefined}>
                      <span
                        style={{
                          width: 18,
                          height: 18,
                          borderRadius: 999,
                          background: assignee.color,
                          color: '#fff',
                          display: 'grid',
                          placeItems: 'center',
                          fontSize: '0.58rem',
                          fontWeight: 700,
                        }}
                      >
                        {assignee.initials}
                      </span>
                      {assignee.name}
                    </span>
                  ) : (
                    <span style={{ fontSize: '0.75rem', color: 'var(--outline)' }}>
                      Unassigned
                    </span>
                  )}

                  {commentCount > 0 && (
                    <button
                      type="button"
                      onClick={() => onOpenTaskDetail?.(project.id, list.id, todo)}
                      aria-label={`Open ${commentCount} comments on ${todo.title}`}
                      style={{
                        border: 'none',
                        background: 'transparent',
                        padding: '2px 4px',
                        cursor: 'pointer',
                        display: 'inline-flex',
                        alignItems: 'center',
                        gap: 3,
                        fontSize: '0.76rem',
                        color: 'var(--outline)',
                      }}
                    >
                      <span className="material-symbols-outlined" style={{ fontSize: 15 }}>
                        chat_bubble_outline
                      </span>
                      {commentCount}
                    </button>
                  )}

                  <button
                    type="button"
                    className="pill-tag"
                    style={{
                      border: 'none',
                      cursor: 'pointer',
                      fontSize: '0.72rem',
                      padding: '3px 8px',
                    }}
                    onClick={(e) => {
                      e.stopPropagation();
                      setAddingSubtaskFor((curr) => (curr === todo.id ? null : todo.id));
                      setSubtaskDraft('');
                      setExpandedParents((prev) => ({ ...prev, [todo.id]: true }));
                    }}
                  >
                    + Sub-task
                  </button>

                  {!sortByDue && (
                    <div style={{ display: 'inline-flex', alignItems: 'center', gap: 2 }}>
                      <button
                        type="button"
                        disabled={idx === 0}
                        onClick={(e) => {
                          e.stopPropagation();
                          handleMoveStep(todo.id, -1);
                        }}
                        aria-label={`Move ${todo.title} up`}
                        title="Move up"
                        style={{
                          border: 'none',
                          background: 'transparent',
                          cursor: idx === 0 ? 'not-allowed' : 'pointer',
                          opacity: idx === 0 ? 0.35 : 0.85,
                          padding: 2,
                          color: 'var(--on-surface-variant)',
                          display: 'inline-flex',
                        }}
                      >
                        <span className="material-symbols-outlined" style={{ fontSize: 17 }}>
                          keyboard_arrow_up
                        </span>
                      </button>
                      <button
                        type="button"
                        disabled={idx === visibleTodos.length - 1}
                        onClick={(e) => {
                          e.stopPropagation();
                          handleMoveStep(todo.id, 1);
                        }}
                        aria-label={`Move ${todo.title} down`}
                        title="Move down"
                        style={{
                          border: 'none',
                          background: 'transparent',
                          cursor: idx === visibleTodos.length - 1 ? 'not-allowed' : 'pointer',
                          opacity: idx === visibleTodos.length - 1 ? 0.35 : 0.85,
                          padding: 2,
                          color: 'var(--on-surface-variant)',
                          display: 'inline-flex',
                        }}
                      >
                        <span className="material-symbols-outlined" style={{ fontSize: 17 }}>
                          keyboard_arrow_down
                        </span>
                      </button>
                    </div>
                  )}

                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      onDeleteTodo?.(project.id, list.id, todo.id);
                    }}
                    aria-label={`Delete ${todo.title}`}
                    title="Move to trash"
                    style={{
                      border: 'none',
                      background: 'transparent',
                      cursor: 'pointer',
                      padding: 3,
                      color: 'var(--outline)',
                      display: 'inline-flex',
                    }}
                  >
                    <span className="material-symbols-outlined" style={{ fontSize: 17 }}>
                      delete_outline
                    </span>
                  </button>
                </div>
              </div>

              {(hasSubtasks && isExpanded) || addingSubtaskFor === todo.id ? (
                <div className="subtask-tree">
                  {hasSubtasks && isExpanded && renderSubtaskNodes(todo.id, todo.subtasks, 1)}

                  {addingSubtaskFor === todo.id && (
                    <form
                      onSubmit={(e) => handleInlineSubtaskSubmit(e, todo.id)}
                      className="composer-subtask-oneliner"
                      style={{ marginTop: hasSubtasks ? 8 : 2 }}
                    >
                      <AutoWrapInput
                        autoFocus
                        className="sheet-composer-oneliner-input"
                        placeholder="Add a sub-task..."
                        value={subtaskDraft}
                        onChange={(e) => setSubtaskDraft(e.target.value)}
                        onSubmit={(e) => handleInlineSubtaskSubmit(e, todo.id)}
                        onCancel={() => {
                          setAddingSubtaskFor(null);
                          setSubtaskDraft('');
                        }}
                      />
                      <input
                        type="date"
                        className="sheet-composer-date compact"
                        value={subtaskDueDate}
                        onChange={(e) => setSubtaskDueDate(e.target.value)}
                        title="Sub-task due date (defaults to today)"
                      />
                      <button type="submit" className="btn btn-primary btn-xs">
                        Add
                      </button>
                      <button
                        type="button"
                        className="sheet-row-icon-btn"
                        onClick={() => {
                          setAddingSubtaskFor(null);
                          setSubtaskDraft('');
                        }}
                        aria-label="Cancel sub-task"
                        title="Cancel"
                      >
                        <span className="material-symbols-outlined" style={{ fontSize: 16 }}>
                          close
                        </span>
                      </button>
                    </form>
                  )}
                </div>
              ) : null}
            </div>
          );
        })}

        {/* Compact One-Liner Add To-do Composer with Auto Text Wrap */}
        {composerOpen ? (
          <form className="composer-oneliner-card" onSubmit={handleComposerSubmit}>
            <div className="composer-oneliner-row">
              <span className="todo-checkbox ghost" aria-hidden="true" />
              <AutoWrapInput
                id="list-composer-input"
                placeholder="Add a to-do... (Enter to add, Tab to indent)"
                value={newTitle}
                onChange={(e) => setNewTitle(e.target.value)}
                onSubmit={handleComposerSubmit}
                onCancel={() => {
                  setNewTitle('');
                  setComposerOpen(false);
                }}
                onKeyDown={handleComposerKeyDown}
              />
              <div className="sheet-oneliner-actions">
                {members.length > 0 && (
                  <select
                    className="sheet-composer-select compact"
                    value={newAssignee}
                    onChange={(e) => setNewAssignee(e.target.value)}
                    aria-label="Assign to"
                    title="Assign to"
                  >
                    <option value="">Assignee</option>
                    {members.map((m) => (
                      <option key={m.id} value={m.id}>
                        {m.initials} {m.name}
                      </option>
                    ))}
                  </select>
                )}
                <input
                  type="date"
                  className="sheet-composer-date compact"
                  value={newDueDate.includes('-') ? newDueDate : ''}
                  onChange={(e) => setNewDueDate(e.target.value)}
                  title="Select due date (defaults to today)"
                  aria-label="Due date"
                />
                <button
                  type="button"
                  className={`sheet-row-icon-btn ${composerOptionsOpen ? 'active' : ''}`}
                  onClick={() => setComposerOptionsOpen((v) => !v)}
                  aria-expanded={composerOptionsOpen}
                  aria-label="More task options"
                  title="Quick dates, notify & sub-task indent"
                >
                  <span className="material-symbols-outlined" style={{ fontSize: 16 }}>
                    tune
                  </span>
                </button>
                <button type="submit" className="transit-add-btn">
                  Add
                </button>
                <button
                  type="button"
                  className="sheet-row-icon-btn"
                  onClick={() => {
                    setNewTitle('');
                    setComposerOpen(false);
                  }}
                  aria-label="Close task input"
                  title="Close (Esc)"
                >
                  <span className="material-symbols-outlined" style={{ fontSize: 16 }}>
                    close
                  </span>
                </button>
              </div>
            </div>

            {composerOptionsOpen && (
              <div className="composer-options-drawer">
                <div style={{ display: 'inline-flex', alignItems: 'center', gap: 4, flexWrap: 'wrap' }}>
                  <input
                    type="text"
                    className="sheet-composer-date compact"
                    style={{ width: 92 }}
                    value={newDueDate}
                    onChange={(e) => setNewDueDate(e.target.value)}
                    placeholder="Due date"
                  />
                  <button
                    type="button"
                    className="pill-tag"
                    style={{
                      border: 'none',
                      cursor: 'pointer',
                      fontSize: '0.72rem',
                      background:
                        newDueDate === getTodayDateInputValue() || newDueDate.toLowerCase() === 'today'
                          ? 'rgba(154, 245, 198, 0.45)'
                          : 'var(--surface-low)',
                      color:
                        newDueDate === getTodayDateInputValue() || newDueDate.toLowerCase() === 'today'
                          ? 'var(--primary)'
                          : 'var(--on-surface-variant)',
                    }}
                    onClick={() => setNewDueDate(getTodayDateInputValue())}
                  >
                    Today
                  </button>
                  {['Tomorrow', 'Next Week'].map((preset) => (
                    <button
                      key={preset}
                      type="button"
                      className="pill-tag"
                      style={{
                        border: 'none',
                        cursor: 'pointer',
                        fontSize: '0.72rem',
                        background:
                          newDueDate === preset
                            ? 'rgba(154, 245, 198, 0.45)'
                            : 'var(--surface-low)',
                        color:
                          newDueDate === preset ? 'var(--primary)' : 'var(--on-surface-variant)',
                      }}
                      onClick={() => setNewDueDate(preset)}
                    >
                      {preset}
                    </button>
                  ))}
                  <button
                    type="button"
                    className="pill-tag"
                    style={{
                      border: 'none',
                      cursor: 'pointer',
                      fontSize: '0.72rem',
                      background: 'var(--surface-low)',
                      color: 'var(--outline)',
                    }}
                    onClick={() => setNewDueDate('')}
                  >
                    Clear
                  </button>
                </div>

                <label
                  style={{
                    display: 'inline-flex',
                    alignItems: 'center',
                    gap: 5,
                    fontSize: '0.76rem',
                    cursor: 'pointer',
                  }}
                >
                  <input
                    type="checkbox"
                    checked={notifyAssignee}
                    onChange={(e) => setNotifyAssignee(e.target.checked)}
                  />
                  Notify
                </label>

                <button
                  type="button"
                  className="pill-tag"
                  style={{
                    border: 'none',
                    cursor: 'pointer',
                    background: indentAsSubtask
                      ? 'rgba(154, 245, 198, 0.45)'
                      : 'var(--surface-low)',
                    color: indentAsSubtask ? 'var(--primary)' : 'var(--on-surface-variant)',
                  }}
                  onClick={() => setIndentAsSubtask((v) => !v)}
                >
                  Tab indent sub-task {indentAsSubtask ? '(ON)' : ''}
                </button>
              </div>
            )}
          </form>
        ) : (
          <button
            type="button"
            className="transit-ghost-oneliner"
            style={{ marginTop: 10 }}
            onClick={() => {
              setComposerOpen(true);
              setTimeout(() => document.getElementById('list-composer-input')?.focus(), 30);
            }}
          >
            <span className="sheet-checkbox ghost" aria-hidden="true" />
            <span>Add a to-do...</span>
          </button>
        )}
          </section>
          </div>
        </section>
    </div>
  );
}
