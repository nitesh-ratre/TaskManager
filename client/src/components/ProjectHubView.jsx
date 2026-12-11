import { useMemo } from 'react';
import {
  countChecklistBoard,
  countProjectChecklists,
  countProjectDocs,
  countProjectSchedule,
  countProjectTodos,
  getTodayDateInputValue,
  parseDueDateToIso,
} from '../services/taskApi.js';

const MONTH_SHORT = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

function formatMiniDate(iso) {
  if (!iso || !/^\d{4}-\d{2}-\d{2}$/.test(iso)) return { month: 'TBD', day: '—' };
  const [, m, d] = iso.split('-').map(Number);
  return {
    month: MONTH_SHORT[(m || 1) - 1] || 'TBD',
    day: String(d || 1),
  };
}

function getDocIcon(item) {
  if (item.kind === 'folder') return 'folder';
  if (item.kind === 'doc') return 'description';
  if (item.kind === 'link') return 'link';
  const mime = String(item.mimeType || '').toLowerCase();
  if (mime.startsWith('image/')) return 'image';
  if (mime.includes('pdf')) return 'picture_as_pdf';
  if (mime.includes('sheet') || mime.includes('csv') || mime.includes('excel')) return 'table_chart';
  return 'attach_file';
}

export function ProjectHubView({
  project,
  members = [],
  onBackHome,
  onSelectTool,
  onOpenList,
  onOpenChecklist,
}) {
  const todoStats = countProjectTodos(project);
  const checklistStats = countProjectChecklists(project);
  const docStats = countProjectDocs(project);
  const scheduleStats = countProjectSchedule(project);

  const checklistPreview = useMemo(() => {
    return (project.checklists || []).slice(0, 4).map((board) => {
      const s = countChecklistBoard(board);
      return {
        id: board.id,
        title: board.title,
        completedItems: s.completedItems,
        totalItems: s.totalItems,
        pct: s.pct,
      };
    });
  }, [project.checklists]);

  const projectMembers = useMemo(() => {
    const ids = Array.isArray(project.members) ? project.members : [];
    const matched = ids.map((id) => members.find((m) => m.id === id)).filter(Boolean);
    return matched.length > 0 ? matched : members.slice(0, 4);
  }, [project.members, members]);

  // Preview: up to 4 open todos across lists
  const todoPreview = useMemo(() => {
    const items = [];
    for (const list of project.lists || []) {
      for (const todo of list.todos || []) {
        if (!todo.done) {
          items.push({
            id: todo.id,
            title: todo.title,
            listId: list.id,
            listTitle: list.title,
            dueDate: todo.dueDate,
          });
        }
      }
    }
    return items.slice(0, 4);
  }, [project.lists]);

  // Preview: up to 4 folders + recent docs/files
  const docsPreview = useMemo(() => {
    const folders = (project.folders || []).map((f) => ({
      id: f.id,
      kind: 'folder',
      title: f.name,
      meta: `${(project.docs || []).filter((d) => d.folderId === f.id).length} items`,
      updatedAt: f.createdAt || '',
    }));
    const docs = (project.docs || []).map((d) => ({
      id: d.id,
      kind: d.kind || 'doc',
      title: d.title,
      mimeType: d.mimeType,
      meta:
        d.kind === 'file'
          ? d.sizeLabel || 'File'
          : d.kind === 'link'
          ? d.service || 'Link'
          : d.updatedLabel || 'Doc',
      updatedAt: d.updatedAt || d.createdAt || '',
    }));
    return [...folders, ...docs]
      .sort((a, b) => String(b.updatedAt).localeCompare(String(a.updatedAt)))
      .slice(0, 4);
  }, [project.folders, project.docs]);

  // Preview: up to 4 upcoming schedule events + dated open to-dos
  const schedulePreview = useMemo(() => {
    const todayIso = getTodayDateInputValue();
    const combined = [];

    for (const ev of project.scheduleEvents || []) {
      if ((ev.endDate || ev.startDate || '') >= todayIso) {
        combined.push({
          id: ev.id,
          source: 'event',
          title: ev.title,
          date: ev.startDate,
          timeLabel: ev.allDay ? 'All day' : ev.startTime || 'Scheduled',
          category: ev.category || 'milestone',
        });
      }
    }

    for (const list of project.lists || []) {
      for (const todo of list.todos || []) {
        if (todo.done) continue;
        const iso = parseDueDateToIso(todo.dueDate);
        if (iso && iso >= todayIso) {
          combined.push({
            id: `todo-${todo.id}`,
            source: 'todo',
            title: todo.title,
            date: iso,
            timeLabel: `To-do · ${list.title}`,
            category: 'todo',
          });
        }
      }
    }

    return combined
      .sort((a, b) => String(a.date).localeCompare(String(b.date)))
      .slice(0, 4);
  }, [project.scheduleEvents, project.lists]);

  return (
    <div className="proj-hub-stage">
      {/* Top quiet back bar */}
      <div className="proj-hub-top">
        <button type="button" className="proj-crumb-link" onClick={onBackHome}>
          <span className="material-symbols-outlined" style={{ fontSize: 16 }}>
            arrow_back
          </span>
          <span>All Projects</span>
        </button>

        <div className="proj-hub-meta">
          <span className={`status-badge ${project.statusTone || 'green'}`}>
            <span className="status-dot" />
            {project.status || 'Active'}
          </span>
          {project.activeAgo && (
            <span className="proj-hub-active-text">{project.activeAgo}</span>
          )}
        </div>
      </div>

      {/* Main Basecamp-style Project Home Sheet */}
      <section className="proj-hub-sheet" aria-label={`${project.title} project home`}>
        <header className="proj-hub-header">
          <div className="proj-hub-title-block">
            <h1 className="proj-hub-title">{project.title}</h1>
            {project.description && (
              <p className="proj-hub-desc">{project.description}</p>
            )}
          </div>

          <div className="proj-hub-people">
            <div className="avatar-stack">
              {projectMembers.slice(0, 5).map((m) => (
                <span
                  key={m.id}
                  className="mini-avatar"
                  style={{ background: m.color || '#2563eb' }}
                  title={m.name}
                >
                  {m.initials}
                </span>
              ))}
              {projectMembers.length > 5 && (
                <span className="mini-avatar more">+{projectMembers.length - 5}</span>
              )}
            </div>
            <span className="proj-hub-people-label">
              {projectMembers.length} {projectMembers.length === 1 ? 'member' : 'members'}
            </span>
          </div>
        </header>

        {/* 3 Basecamp Tool Cards */}
        <div className="proj-hub-tools-grid">
          {/* 1. To-dos (Task Management) */}
          <article
            className="proj-tool-card"
            onClick={() => onSelectTool('todos')}
            role="button"
            tabIndex={0}
            onKeyDown={(e) => {
              if (e.key === 'Enter' || e.key === ' ') {
                e.preventDefault();
                onSelectTool('todos');
              }
            }}
            aria-label={`Open To-dos (${todoStats.done} of ${todoStats.total} done)`}
          >
            <div className="proj-tool-card-head">
              <div className="proj-tool-card-title-wrap">
                <span className="proj-tool-icon todos">
                  <span className="material-symbols-outlined" style={{ fontSize: 20 }}>
                    checklist
                  </span>
                </span>
                <div>
                  <h2 className="proj-tool-card-title">To-dos</h2>
                  <div className="proj-tool-card-sub">
                    {todoStats.done} of {todoStats.total} completed ({todoStats.pct}%)
                  </div>
                </div>
              </div>
              <span className="proj-tool-pill">
                {(project.lists || []).length} {(project.lists || []).length === 1 ? 'list' : 'lists'}
              </span>
            </div>

            <div className="proj-tool-progress" role="progressbar" aria-valuenow={todoStats.pct} aria-valuemin={0} aria-valuemax={100}>
              <div
                className="proj-tool-progress-fill todos"
                style={{ width: `${todoStats.pct}%` }}
              />
            </div>

            <div className="proj-tool-card-body">
              {todoPreview.length > 0 ? (
                <ul className="proj-tool-preview-list">
                  {todoPreview.map((item) => (
                    <li
                      key={item.id}
                      className="proj-tool-preview-row"
                      onClick={(e) => {
                        e.stopPropagation();
                        onOpenList?.(item.listId);
                      }}
                    >
                      <span className="proj-preview-check" aria-hidden="true" />
                      <div className="proj-preview-text">
                        <span className="proj-preview-title">{item.title}</span>
                        <span className="proj-preview-meta">
                          {item.listTitle}
                          {item.dueDate ? ` · ${item.dueDate}` : ''}
                        </span>
                      </div>
                    </li>
                  ))}
                </ul>
              ) : (
                <div className="proj-tool-empty">
                  <p>
                    {todoStats.total > 0
                      ? 'Every to-do in this project is complete.'
                      : 'Organize lists, assign teammates, and track nested sub-tasks.'}
                  </p>
                </div>
              )}
            </div>

            <div className="proj-tool-card-foot">
              <span>Open To-dos</span>
              <span className="material-symbols-outlined" style={{ fontSize: 16 }}>
                arrow_forward
              </span>
            </div>
          </article>

          {/* 1b. Checklist */}
          <article
            className="proj-tool-card"
            onClick={() => onSelectTool('checklist')}
            role="button"
            tabIndex={0}
            onKeyDown={(e) => {
              if (e.key === 'Enter' || e.key === ' ') {
                e.preventDefault();
                onSelectTool('checklist');
              }
            }}
            aria-label={`Open Checklist (${checklistStats.completedItems} of ${checklistStats.totalItems} items completed)`}
          >
            <div className="proj-tool-card-head">
              <div className="proj-tool-card-title-wrap">
                <span className="proj-tool-icon checklist">
                  <span className="material-symbols-outlined" style={{ fontSize: 20 }}>
                    fact_check
                  </span>
                </span>
                <div>
                  <h2 className="proj-tool-card-title">Checklist</h2>
                  <div className="proj-tool-card-sub">
                    {checklistStats.completedItems} / {checklistStats.totalItems} done ({checklistStats.pct}%)
                  </div>
                </div>
              </div>
              <span className="proj-tool-pill">
                {checklistStats.completedItems}/{checklistStats.totalItems}
              </span>
            </div>

            <div
              className="proj-tool-progress"
              role="progressbar"
              aria-valuenow={checklistStats.pct}
              aria-valuemin={0}
              aria-valuemax={100}
            >
              <div
                className="proj-tool-progress-fill checklist"
                style={{ width: `${checklistStats.pct}%` }}
              />
            </div>

            <div className="proj-tool-card-body">
              {checklistPreview.length > 0 ? (
                <ul className="proj-tool-preview-list">
                  {checklistPreview.map((board) => (
                    <li
                      key={board.id}
                      className="proj-tool-preview-row is-clickable"
                      onClick={(e) => {
                        e.stopPropagation();
                        onOpenChecklist ? onOpenChecklist(board.id) : onSelectTool('checklist');
                      }}
                    >
                      <span className="proj-preview-check" aria-hidden="true" />
                      <div className="proj-preview-text">
                        <span className="proj-preview-title">{board.title}</span>
                        <span className="proj-preview-meta">
                          {board.completedItems}/{board.totalItems} · {board.pct}%
                        </span>
                      </div>
                    </li>
                  ))}
                </ul>
              ) : (
                <div className="proj-tool-empty">
                  <p>
                    Maintain syllabus topics, project readiness points, and 3-state progress separately from To-dos.
                  </p>
                </div>
              )}
            </div>

            <div className="proj-tool-card-foot">
              <span>Open Checklist</span>
              <span className="material-symbols-outlined" style={{ fontSize: 16 }}>
                arrow_forward
              </span>
            </div>
          </article>

          {/* 2. Docs & Files */}
          <article
            className="proj-tool-card"
            onClick={() => onSelectTool('docs')}
            role="button"
            tabIndex={0}
            onKeyDown={(e) => {
              if (e.key === 'Enter' || e.key === ' ') {
                e.preventDefault();
                onSelectTool('docs');
              }
            }}
            aria-label={`Open Docs and Files (${docStats.total} items)`}
          >
            <div className="proj-tool-card-head">
              <div className="proj-tool-card-title-wrap">
                <span className="proj-tool-icon docs">
                  <span className="material-symbols-outlined" style={{ fontSize: 20 }}>
                    folder_open
                  </span>
                </span>
                <div>
                  <h2 className="proj-tool-card-title">Docs &amp; Files</h2>
                  <div className="proj-tool-card-sub">
                    {docStats.items} {docStats.items === 1 ? 'file' : 'files'} · {docStats.folders}{' '}
                    {docStats.folders === 1 ? 'folder' : 'folders'}
                  </div>
                </div>
              </div>
              <span className="proj-tool-pill">{docStats.total}</span>
            </div>

            <div className="proj-tool-card-body">
              {docsPreview.length > 0 ? (
                <ul className="proj-tool-preview-list">
                  {docsPreview.map((item) => (
                    <li key={item.id} className="proj-tool-preview-row">
                      <span className={`proj-preview-doc-icon ${item.kind}`}>
                        <span className="material-symbols-outlined" style={{ fontSize: 16 }}>
                          {getDocIcon(item)}
                        </span>
                      </span>
                      <div className="proj-preview-text">
                        <span className="proj-preview-title">{item.title}</span>
                        <span className="proj-preview-meta">{item.meta}</span>
                      </div>
                    </li>
                  ))}
                </ul>
              ) : (
                <div className="proj-tool-empty">
                  <p>
                    Write project docs, upload PDFs &amp; images, organize folders, and link external specs.
                  </p>
                </div>
              )}
            </div>

            <div className="proj-tool-card-foot">
              <span>Open Docs &amp; Files</span>
              <span className="material-symbols-outlined" style={{ fontSize: 16 }}>
                arrow_forward
              </span>
            </div>
          </article>

          {/* 3. Schedule */}
          <article
            className="proj-tool-card"
            onClick={() => onSelectTool('schedule')}
            role="button"
            tabIndex={0}
            onKeyDown={(e) => {
              if (e.key === 'Enter' || e.key === ' ') {
                e.preventDefault();
                onSelectTool('schedule');
              }
            }}
            aria-label={`Open Schedule (${scheduleStats.upcoming} upcoming events)`}
          >
            <div className="proj-tool-card-head">
              <div className="proj-tool-card-title-wrap">
                <span className="proj-tool-icon schedule">
                  <span className="material-symbols-outlined" style={{ fontSize: 20 }}>
                    calendar_month
                  </span>
                </span>
                <div>
                  <h2 className="proj-tool-card-title">Schedule</h2>
                  <div className="proj-tool-card-sub">
                    {scheduleStats.upcoming} upcoming · {scheduleStats.datedTodos} dated{' '}
                    {scheduleStats.datedTodos === 1 ? 'to-do' : 'to-dos'}
                  </div>
                </div>
              </div>
              <span className="proj-tool-pill">
                {scheduleStats.upcoming + scheduleStats.datedTodos}
              </span>
            </div>

            <div className="proj-tool-card-body">
              {schedulePreview.length > 0 ? (
                <ul className="proj-tool-preview-list">
                  {schedulePreview.map((ev) => {
                    const mini = formatMiniDate(ev.date);
                    return (
                      <li key={ev.id} className="proj-tool-preview-row">
                        <span className={`proj-preview-date-badge ${ev.source}`}>
                          <span className="proj-preview-date-month">{mini.month}</span>
                          <span className="proj-preview-date-day">{mini.day}</span>
                        </span>
                        <div className="proj-preview-text">
                          <span className="proj-preview-title">{ev.title}</span>
                          <span className="proj-preview-meta">{ev.timeLabel}</span>
                        </div>
                      </li>
                    );
                  })}
                </ul>
              ) : (
                <div className="proj-tool-empty">
                  <p>
                    Set important dates, team reviews, and milestones on a shared project calendar.
                  </p>
                </div>
              )}
            </div>

            <div className="proj-tool-card-foot">
              <span>Open Schedule</span>
              <span className="material-symbols-outlined" style={{ fontSize: 16 }}>
                arrow_forward
              </span>
            </div>
          </article>
        </div>
      </section>
    </div>
  );
}
