import { useEffect, useMemo, useState } from 'react';
import {
  countSubtasksInTree,
  formatDateInputDisplay,
  getMyTasksItems,
} from '../services/taskApi.js';

export function MyTasksSection({
  workspace,
  members = [],
  currentUser = null,
  defaultAssigneeId = '',
  onBackHome,
  onOpenProject,
  onToggleTodo,
  onAddTodo,
  onUpdateTask,
  onOpenTaskDetail,
}) {
  const [projectSearch, setProjectSearch] = useState('');
  const [selectedProjectId, setSelectedProjectId] = useState('all');
  const [dateScope, setDateScope] = useState('today_yesterday');
  const [assigneeScope, setAssigneeScope] = useState('mine');
  const [priorityFilter, setPriorityFilter] = useState('all');
  const [statusFilter, setStatusFilter] = useState('all');

  const [openProjectMenuId, setOpenProjectMenuId] = useState(null);
  const [draftTitles, setDraftTitles] = useState({});
  const [editingDueRowId, setEditingDueRowId] = useState(null);

  const {
    todayIso,
    yesterdayIso,
    todayDisplay,
    yesterdayDisplay,
    groups,
    projectFilterOptions,
    summary,
    mineCount,
    unassignedCount,
    allAssignedCount,
  } = useMemo(
    () =>
      getMyTasksItems({
        projects: workspace?.projects || [],
        members,
        currentUser,
        userProfile: workspace?.userProfile,
        userName: workspace?.userName,
        dateScope,
        assigneeScope,
        priorityFilter,
        statusFilter,
        projectSearch,
        selectedProjectId,
      }),
    [
      workspace?.projects,
      workspace?.userProfile,
      workspace?.userName,
      members,
      currentUser,
      dateScope,
      assigneeScope,
      priorityFilter,
      statusFilter,
      projectSearch,
      selectedProjectId,
    ]
  );

  useEffect(() => {
    function handleDocumentClick() {
      setOpenProjectMenuId(null);
    }
    function handleKeyDown(e) {
      if (e.key === 'Escape') {
        setOpenProjectMenuId(null);
        setEditingDueRowId(null);
      }
    }
    document.addEventListener('click', handleDocumentClick);
    document.addEventListener('keydown', handleKeyDown);
    return () => {
      document.removeEventListener('click', handleDocumentClick);
      document.removeEventListener('keydown', handleKeyDown);
    };
  }, []);

  const hasCustomFilters =
    projectSearch.trim() !== '' ||
    selectedProjectId !== 'all' ||
    dateScope !== 'today_yesterday' ||
    assigneeScope !== 'mine' ||
    priorityFilter !== 'all' ||
    statusFilter !== 'all';

  function resetFilters() {
    setProjectSearch('');
    setSelectedProjectId('all');
    setDateScope('today_yesterday');
    setAssigneeScope('mine');
    setPriorityFilter('all');
    setStatusFilter('all');
  }

  function renderSubtitle() {
    if (dateScope === 'today') {
      return (
        <>
          Tasks due <strong>Today ({todayDisplay})</strong> across all projects, grouped project-wise.
        </>
      );
    }
    if (dateScope === 'yesterday') {
      return (
        <>
          Tasks due <strong>Yesterday ({yesterdayDisplay})</strong> across all projects, grouped project-wise.
        </>
      );
    }
    if (dateScope === 'today_and_earlier') {
      return (
        <>
          Tasks due <strong>Today ({todayDisplay}) &amp; Earlier Overdue</strong> across all projects, grouped project-wise.
        </>
      );
    }
    if (dateScope === 'this_week') {
      return (
        <>
          Tasks scheduled for the <strong>Next 7 Days</strong> across all projects, grouped project-wise.
        </>
      );
    }
    if (dateScope === 'all_dates') {
      return (
        <>
          All dated tasks across every project, grouped project-wise (including unassigned tasks).
        </>
      );
    }
    return (
      <>
        Tasks due on <strong>Today ({todayDisplay})</strong> &amp;{' '}
        <strong>Yesterday ({yesterdayDisplay})</strong> across all projects, grouped project-wise
        (including unassigned tasks).
      </>
    );
  }

  function handleInlineAddSubmit(e, projectId) {
    e.preventDefault();
    const title = String(draftTitles[projectId] || '').trim();
    if (!title) return;
    const project = (workspace?.projects || []).find((p) => p.id === projectId);
    const targetListId = project?.lists?.[0]?.id;
    if (!targetListId) return;

    const targetDueDate = dateScope === 'yesterday' ? yesterdayIso : todayIso;
    const targetAssignee =
      assigneeScope === 'unassigned'
        ? ''
        : defaultAssigneeId || currentUser?.id || workspace?.userProfile?.id || '';

    onAddTodo?.(projectId, targetListId, {
      title,
      dueDate: targetDueDate,
      assigneeId: targetAssignee,
      priority: priorityFilter !== 'all' ? priorityFilter : 'medium',
    });

    setDraftTitles((prev) => ({ ...prev, [projectId]: '' }));
  }

  return (
    <div className="mt-bento-page">
      {/* Subtle Breadcrumb Link */}
      {onBackHome && (
        <div>
          <button type="button" className="mt-bento-back-link" onClick={onBackHome}>
            <span>&larr; Back to Home &amp; Projects</span>
          </button>
        </div>
      )}

      {/* Hero Header & Filters Bento Card */}
      <section className="bento-card mt-bento-hero" aria-label="My Tasks">
        {/* Top Row */}
        <div className="mt-bento-hero-top">
          <div className="mt-bento-title-group">
            <div className="mt-bento-icon-badge" aria-hidden="true">
              <span className="material-symbols-outlined" style={{ fontSize: 22 }}>
                check_circle
              </span>
            </div>

            <div>
              <div className="mt-bento-title-row">
                <h1 className="mt-bento-title">My Tasks</h1>
                <span className="mt-bento-pill-muted tabular-nums">
                  {summary.total} {summary.total === 1 ? 'task' : 'tasks'}
                </span>
                <span className="mt-bento-pill-indigo tabular-nums">
                  {summary.pending} pending
                </span>
              </div>
              <p className="mt-bento-subtitle">{renderSubtitle()}</p>
            </div>
          </div>
        </div>

        {/* 3-Card KPI Summary Strip */}
        <div className="mt-bento-kpi-grid" aria-label="My Tasks summary">
          <div className="mt-bento-kpi-card">
            <div>
              <p className="mt-bento-kpi-label">Due Today ({todayDisplay})</p>
              <p className="mt-bento-kpi-value tabular-nums">{summary.todayCount}</p>
            </div>
            <div className="mt-bento-kpi-icon is-emerald" aria-hidden="true">
              <span className="material-symbols-outlined" style={{ fontSize: 18 }}>
                today
              </span>
            </div>
          </div>

          <div className="mt-bento-kpi-card">
            <div>
              <p className="mt-bento-kpi-label">Due Yesterday ({yesterdayDisplay})</p>
              <p className="mt-bento-kpi-value tabular-nums">{summary.yesterdayCount}</p>
            </div>
            <div className="mt-bento-kpi-icon is-amber" aria-hidden="true">
              <span className="material-symbols-outlined" style={{ fontSize: 18 }}>
                history
              </span>
            </div>
          </div>

          <div className="mt-bento-kpi-card">
            <div>
              <p className="mt-bento-kpi-label">High Priority Pending</p>
              <p className="mt-bento-kpi-value tabular-nums">{summary.highPriorityPending}</p>
            </div>
            <div className="mt-bento-kpi-icon is-rose" aria-hidden="true">
              <span className="material-symbols-outlined" style={{ fontSize: 18 }}>
                priority_high
              </span>
            </div>
          </div>
        </div>

        {/* Controls Toolbar Row */}
        <div className="mt-bento-toolbar">
          <div className="mt-bento-toolbar-left">
            {/* Search by project */}
            <div className="mt-bento-search-wrap">
              <span
                className="material-symbols-outlined mt-bento-search-icon"
                aria-hidden="true"
              >
                search
              </span>
              <input
                type="search"
                className="mt-bento-search-input"
                value={projectSearch}
                onChange={(e) => setProjectSearch(e.target.value)}
                placeholder="Search by project..."
                aria-label="Search tasks by project"
              />
            </div>

            {/* Project filter */}
            <select
              className="mt-bento-select"
              value={selectedProjectId}
              onChange={(e) => setSelectedProjectId(e.target.value)}
              aria-label="Filter by project"
            >
              <option value="all">All Projects (Project-wise)</option>
              {projectFilterOptions.map((proj) => (
                <option key={proj.id} value={proj.id}>
                  {proj.title} ({proj.count})
                </option>
              ))}
            </select>

            {/* Date window filter */}
            <select
              className="mt-bento-select"
              value={dateScope}
              onChange={(e) => setDateScope(e.target.value)}
              aria-label="Filter by due date window"
            >
              <option value="today_yesterday">Today &amp; Yesterday</option>
              <option value="today">Today ({todayDisplay})</option>
              <option value="yesterday">Yesterday ({yesterdayDisplay})</option>
              <option value="today_and_earlier">Today &amp; Overdue</option>
              <option value="this_week">Next 7 Days</option>
              <option value="all_dates">All Scheduled Dates</option>
            </select>

            {/* Priority filter */}
            <select
              className="mt-bento-select"
              value={priorityFilter}
              onChange={(e) => setPriorityFilter(e.target.value)}
              aria-label="Filter by priority"
            >
              <option value="all">Priority: All</option>
              <option value="high">Priority: High</option>
              <option value="medium">Priority: Medium</option>
              <option value="low">Priority: Low</option>
            </select>

            {/* Status filter */}
            <select
              className="mt-bento-select"
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value)}
              aria-label="Filter by status"
            >
              <option value="all">Status: All</option>
              <option value="pending">Status: Pending</option>
              <option value="completed">Status: Completed</option>
            </select>

            {hasCustomFilters && (
              <button
                type="button"
                className="mt-bento-clear-btn"
                onClick={resetFilters}
              >
                Reset
              </button>
            )}
          </div>

          {/* Segmented Assignee Toggle */}
          <div className="bento-segmented" role="group" aria-label="Assignee scope">
            <button
              type="button"
              className={`bento-seg-btn ${assigneeScope === 'mine' ? 'is-active' : ''}`}
              onClick={() => setAssigneeScope('mine')}
              title="Show tasks assigned to you and unassigned tasks"
            >
              Mine ({mineCount})
            </button>
            <button
              type="button"
              className={`bento-seg-btn ${assigneeScope === 'unassigned' ? 'is-active' : ''}`}
              onClick={() => setAssigneeScope('unassigned')}
              title="Show only unassigned tasks"
            >
              Unassigned ({unassignedCount})
            </button>
            <button
              type="button"
              className={`bento-seg-btn ${assigneeScope === 'all_assigned' ? 'is-active' : ''}`}
              onClick={() => setAssigneeScope('all_assigned')}
              title="Show all tasks across the team"
            >
              All ({allAssignedCount})
            </button>
          </div>
        </div>
      </section>

      {/* Project-Grouped Bordered Data Grid Cards */}
      {groups.length === 0 ? (
        <div className="bento-card mt-bento-empty">
          <span
            className="material-symbols-outlined"
            style={{ fontSize: 30, color: '#777587' }}
          >
            event_available
          </span>
          <div className="mt-bento-empty-copy">
            <strong>No matching tasks</strong>
            <span>
              {assigneeScope === 'mine' && allAssignedCount > 0
                ? `You have no tasks assigned to you or unassigned for this filter selection, though ${allAssignedCount} team-assigned ${
                    allAssignedCount === 1 ? 'task exists' : 'tasks exist'
                  }.`
                : 'Tasks matching your selected date window, priority, and status filters will appear here.'}
            </span>
          </div>
          <div className="mt-bento-empty-actions">
            {assigneeScope === 'mine' && allAssignedCount > 0 && (
              <button
                type="button"
                className="bento-btn-secondary"
                onClick={() => setAssigneeScope('all_assigned')}
              >
                Show all ({allAssignedCount})
              </button>
            )}
            {dateScope === 'today_yesterday' && (
              <button
                type="button"
                className="bento-btn-secondary"
                onClick={() => setDateScope('today_and_earlier')}
              >
                Include overdue dates
              </button>
            )}
            {hasCustomFilters && (
              <button
                type="button"
                className="bento-btn-primary is-sm"
                onClick={resetFilters}
              >
                Reset filters
              </button>
            )}
          </div>
        </div>
      ) : (
        <div className="mt-bento-groups">
          {groups.map((group) => {
            const projectObj = (workspace?.projects || []).find((p) => p.id === group.projectId);
            const canQuickAdd = Boolean(onAddTodo && projectObj?.lists?.length > 0);
            const draftVal = draftTitles[group.projectId] || '';

            return (
              <article
                key={group.projectId}
                className="bento-card mt-bento-project-card"
              >
                {/* Card Header */}
                <div className="mt-bento-project-header">
                  <div className="mt-bento-project-header-left">
                    <span
                      className="mt-bento-transit-bar"
                      style={{ background: group.routeColor || '#4f46e5' }}
                      aria-hidden="true"
                    />
                    <button
                      type="button"
                      className="mt-bento-project-link"
                      onClick={() => onOpenProject?.(group.projectId, 'todos')}
                      title={`Open ${group.projectTitle} to-dos`}
                    >
                      <span>{group.projectTitle}</span>
                      <span className="mt-bento-project-arrow" aria-hidden="true">
                        &#8599;
                      </span>
                    </button>
                    <span className="mt-bento-task-count-pill tabular-nums">
                      {group.tasks.length} {group.tasks.length === 1 ? 'task' : 'tasks'}
                    </span>
                  </div>

                  <div
                    style={{ position: 'relative' }}
                    onClick={(e) => e.stopPropagation()}
                  >
                    <button
                      type="button"
                      className="bento-hq-more-btn"
                      aria-label={`Project actions for ${group.projectTitle}`}
                      aria-expanded={openProjectMenuId === group.projectId}
                      onClick={() =>
                        setOpenProjectMenuId((curr) =>
                          curr === group.projectId ? null : group.projectId
                        )
                      }
                    >
                      <span className="material-symbols-outlined" style={{ fontSize: 18 }}>
                        more_horiz
                      </span>
                    </button>

                    {openProjectMenuId === group.projectId && (
                      <div
                        className="dropdown-menu"
                        style={{
                          position: 'absolute',
                          right: 0,
                          top: 'calc(100% + 4px)',
                          minWidth: 185,
                          zIndex: 35,
                        }}
                      >
                        <button
                          type="button"
                          className="dropdown-item"
                          onClick={() => {
                            setOpenProjectMenuId(null);
                            onOpenProject?.(group.projectId, 'todos');
                          }}
                        >
                          <span className="material-symbols-outlined" style={{ fontSize: 16 }}>
                            checklist
                          </span>
                          Open To-dos
                        </button>
                        <button
                          type="button"
                          className="dropdown-item"
                          onClick={() => {
                            setOpenProjectMenuId(null);
                            onOpenProject?.(group.projectId, 'hub');
                          }}
                        >
                          <span className="material-symbols-outlined" style={{ fontSize: 16 }}>
                            open_in_new
                          </span>
                          Open Project Hub
                        </button>
                        <button
                          type="button"
                          className="dropdown-item"
                          onClick={() => {
                            setOpenProjectMenuId(null);
                            onOpenProject?.(group.projectId, 'schedule');
                          }}
                        >
                          <span className="material-symbols-outlined" style={{ fontSize: 16 }}>
                            calendar_month
                          </span>
                          Open Schedule
                        </button>
                      </div>
                    )}
                  </div>
                </div>

                {/* Full-Bordered 7-Column Data Grid Table */}
                <div className="mt-bento-table-wrap">
                  <table className="mt-bento-table">
                    <thead>
                      <tr>
                        <th scope="col" className="col-sno">
                          S.No.
                        </th>
                        <th scope="col">Task</th>
                        <th scope="col" className="col-priority">
                          Priority
                        </th>
                        <th scope="col" className="col-due">
                          Due Date
                        </th>
                        <th scope="col" className="col-assigned">
                          Assigned
                        </th>
                        <th scope="col" className="col-status">
                          Status
                        </th>
                        <th scope="col" className="col-actions">
                          Actions
                        </th>
                      </tr>
                    </thead>

                    <tbody>
                      {group.tasks.map((row, idx) => {
                        const subStats = countSubtasksInTree(row.todo?.subtasks);
                        const commentCount = Number(row.todo?.comments || 0);
                        const sno = String(idx + 1).padStart(2, '0');

                        return (
                          <tr key={row.id} className={row.done ? 'is-done' : ''}>
                            <td className="col-sno tabular-nums">{sno}</td>

                            <td className="col-task">
                              <div className="mt-bento-task-cell">
                                <button
                                  type="button"
                                  className={`mt-bento-checkbox ${row.done ? 'is-checked' : ''}`}
                                  onClick={() =>
                                    onToggleTodo?.(row.projectId, row.listId, row.todoId)
                                  }
                                  aria-label={`Mark "${row.title}" ${
                                    row.done ? 'pending' : 'completed'
                                  }`}
                                >
                                  {row.done && (
                                    <span
                                      className="material-symbols-outlined"
                                      style={{ fontSize: 13 }}
                                    >
                                      check
                                    </span>
                                  )}
                                </button>

                                <div className="mt-bento-task-copy">
                                  <button
                                    type="button"
                                    className={`mt-bento-task-btn ${row.done ? 'is-done' : ''}`}
                                    onClick={() =>
                                      onOpenTaskDetail?.(row.projectId, row.listId, row.todo)
                                    }
                                  >
                                    {row.title}
                                  </button>
                                  <span className="mt-bento-list-sub">{row.listTitle}</span>
                                </div>
                              </div>
                            </td>

                            <td className="col-priority">
                              <div className={`mt-bento-pill-select-wrap is-priority-${row.priority}`}>
                                <select
                                  className="mt-bento-pill-select"
                                  value={row.priority}
                                  aria-label={`Priority for ${row.title}`}
                                  onChange={(e) =>
                                    onUpdateTask?.(row.projectId, row.listId, row.todoId, {
                                      priority: e.target.value,
                                      dueUrgent: e.target.value === 'high',
                                    })
                                  }
                                >
                                  <option value="high">High</option>
                                  <option value="medium">Medium</option>
                                  <option value="low">Low</option>
                                </select>
                                <span
                                  className="material-symbols-outlined mt-bento-select-caret"
                                  aria-hidden="true"
                                >
                                  expand_more
                                </span>
                              </div>
                            </td>

                            <td className="col-due">
                              {editingDueRowId === row.id ? (
                                <input
                                  type="date"
                                  className="mt-bento-inline-date"
                                  value={row.dueIso || ''}
                                  autoFocus
                                  onBlur={() => setEditingDueRowId(null)}
                                  onChange={(e) => {
                                    onUpdateTask?.(row.projectId, row.listId, row.todoId, {
                                      dueDate: e.target.value,
                                    });
                                    setEditingDueRowId(null);
                                  }}
                                />
                              ) : (
                                <div className="mt-bento-due-cell">
                                  <span className="mt-bento-due-date tabular-nums">
                                    {formatDateInputDisplay(row.dueIso) || row.dueDate}
                                  </span>
                                  <span className={`mt-bento-day-pill tone-${row.dateTag.tone}`}>
                                    {row.dateTag.label}
                                  </span>
                                </div>
                              )}
                            </td>

                            <td className="col-assigned">
                              <div
                                className={`mt-bento-assignee-pill ${
                                  row.isUnassigned ? 'is-unassigned' : ''
                                }`}
                              >
                                {row.isUnassigned ? (
                                  <span
                                    className="material-symbols-outlined"
                                    style={{ fontSize: 15, color: '#464555', flexShrink: 0 }}
                                    aria-hidden="true"
                                  >
                                    person_add
                                  </span>
                                ) : (
                                  <span
                                    className="mt-bento-avatar-mini"
                                    style={{ background: row.assignee.color || '#4f46e5' }}
                                    aria-hidden="true"
                                  >
                                    {row.assignee.initials}
                                  </span>
                                )}

                                <select
                                  className="mt-bento-assignee-select"
                                  value={row.assigneeId}
                                  aria-label={`Assignee for ${row.title}`}
                                  onChange={(e) =>
                                    onUpdateTask?.(row.projectId, row.listId, row.todoId, {
                                      assigneeId: e.target.value,
                                    })
                                  }
                                >
                                  <option value="">Unassigned</option>
                                  {members.map((member) => (
                                    <option key={member.id} value={member.id}>
                                      {member.name}
                                    </option>
                                  ))}
                                  {row.assigneeId &&
                                    !members.some((m) => m.id === row.assigneeId) && (
                                      <option value={row.assigneeId}>
                                        {row.assignee.name}
                                      </option>
                                    )}
                                </select>

                                {!row.isUnassigned && (
                                  <span
                                    className="material-symbols-outlined mt-bento-select-caret"
                                    aria-hidden="true"
                                  >
                                    expand_more
                                  </span>
                                )}
                              </div>
                            </td>

                            <td className="col-status">
                              <div
                                className={`mt-bento-pill-select-wrap ${
                                  row.done ? 'is-status-done' : 'is-status-pending'
                                }`}
                              >
                                <select
                                  className="mt-bento-pill-select"
                                  value={row.done ? 'completed' : 'pending'}
                                  aria-label={`Status for ${row.title}`}
                                  onChange={(e) => {
                                    const shouldBeDone = e.target.value === 'completed';
                                    if (shouldBeDone !== row.done) {
                                      onToggleTodo?.(row.projectId, row.listId, row.todoId);
                                    }
                                  }}
                                >
                                  <option value="pending">Pending</option>
                                  <option value="completed">Completed</option>
                                </select>
                                <span
                                  className="material-symbols-outlined mt-bento-select-caret"
                                  aria-hidden="true"
                                >
                                  expand_more
                                </span>
                              </div>
                            </td>

                            <td className="col-actions">
                              <div className="mt-bento-actions-cell">
                                <button
                                  type="button"
                                  className="mt-bento-action-chip"
                                  title="Open subtasks in Task Detail"
                                  onClick={() =>
                                    onOpenTaskDetail?.(row.projectId, row.listId, row.todo)
                                  }
                                >
                                  <span
                                    className="material-symbols-outlined"
                                    style={{ fontSize: 15 }}
                                  >
                                    checklist
                                  </span>
                                  <span className="tabular-nums">
                                    {subStats.done}/{subStats.total}
                                  </span>
                                </button>

                                <button
                                  type="button"
                                  className="mt-bento-action-icon"
                                  title={
                                    commentCount > 0
                                      ? `${commentCount} comments`
                                      : 'Add comment'
                                  }
                                  onClick={() =>
                                    onOpenTaskDetail?.(row.projectId, row.listId, row.todo)
                                  }
                                >
                                  <span
                                    className="material-symbols-outlined"
                                    style={{ fontSize: 15 }}
                                  >
                                    chat_bubble_outline
                                  </span>
                                  {commentCount > 0 && (
                                    <span className="mt-bento-comment-count tabular-nums">
                                      {commentCount}
                                    </span>
                                  )}
                                </button>

                                <button
                                  type="button"
                                  className="mt-bento-action-icon"
                                  title="Reschedule due date"
                                  onClick={() =>
                                    setEditingDueRowId((curr) =>
                                      curr === row.id ? null : row.id
                                    )
                                  }
                                >
                                  <span
                                    className="material-symbols-outlined"
                                    style={{ fontSize: 15 }}
                                  >
                                    calendar_today
                                  </span>
                                </button>
                              </div>
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>

                    {/* Inline Add Task Footer Row */}
                    {canQuickAdd && (
                      <tfoot>
                        <tr className="mt-bento-add-row">
                          <td className="col-sno">
                            <span
                              className="material-symbols-outlined"
                              style={{ fontSize: 16, color: '#464555' }}
                            >
                              add
                            </span>
                          </td>
                          <td colSpan={6}>
                            <form
                              className="mt-bento-add-form"
                              onSubmit={(e) => handleInlineAddSubmit(e, group.projectId)}
                            >
                              <input
                                type="text"
                                className="mt-bento-add-input"
                                placeholder={`+ Add task to ${group.projectTitle}...`}
                                value={draftVal}
                                onChange={(e) =>
                                  setDraftTitles((prev) => ({
                                    ...prev,
                                    [group.projectId]: e.target.value,
                                  }))
                                }
                              />
                              {draftVal.trim() && (
                                <button type="submit" className="mt-bento-add-btn">
                                  Add
                                </button>
                              )}
                            </form>
                          </td>
                        </tr>
                      </tfoot>
                    )}
                  </table>
                </div>
              </article>
            );
          })}
        </div>
      )}
    </div>
  );
}
