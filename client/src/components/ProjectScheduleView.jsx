import { useEffect, useMemo, useRef, useState } from 'react';
import {
  getTodayDateInputValue,
  getTransitRouteColor,
  parseDueDateToIso,
} from '../services/taskApi.js';

const WEEKDAYS_MON_FIRST = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];
const MONTH_LONG = [
  'January', 'February', 'March', 'April', 'May', 'June',
  'July', 'August', 'September', 'October', 'November', 'December',
];
const MONTH_SHORT = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

const EVENT_CATEGORIES = [
  { id: 'milestone', label: 'Milestone', color: '#059669', icon: 'flag' },
  { id: 'meeting', label: 'Meeting', color: '#2563eb', icon: 'groups' },
  { id: 'review', label: 'Review', color: '#d97706', icon: 'rate_review' },
  { id: 'launch', label: 'Launch', color: '#7c3aed', icon: 'rocket_launch' },
];

function toIsoDate(year, month, day) {
  return `${year}-${String(month + 1).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
}

function parseIsoDate(iso) {
  if (!iso || !/^\d{4}-\d{2}-\d{2}$/.test(iso)) return null;
  const [y, m, d] = iso.split('-').map(Number);
  return new Date(y, m - 1, d);
}

function formatReadableDate(iso) {
  const d = parseIsoDate(iso);
  if (!d) return iso || '';
  return d.toLocaleDateString('en-US', {
    weekday: 'short',
    month: 'short',
    day: 'numeric',
    year: 'numeric',
  });
}

function formatDateRange(startIso, endIso) {
  if (!endIso || endIso <= startIso) return formatReadableDate(startIso);
  const s = parseIsoDate(startIso);
  const e = parseIsoDate(endIso);
  if (!s || !e) return `${startIso} – ${endIso}`;
  if (s.getMonth() === e.getMonth() && s.getFullYear() === e.getFullYear()) {
    return `${MONTH_SHORT[s.getMonth()]} ${s.getDate()}–${e.getDate()}, ${s.getFullYear()}`;
  }
  return `${MONTH_SHORT[s.getMonth()]} ${s.getDate()} – ${MONTH_SHORT[e.getMonth()]} ${e.getDate()}, ${e.getFullYear()}`;
}

function formatTimeRange(ev) {
  if (ev.allDay) return 'All day';
  if (ev.startTime && ev.endTime) return `${ev.startTime} – ${ev.endTime}`;
  return ev.startTime || 'Scheduled';
}

function buildCalendarGrid(year, month) {
  const firstOfMonth = new Date(year, month, 1);
  const daysInMonth = new Date(year, month + 1, 0).getDate();
  // Monday-first offset: Sun (0) -> 6, Mon (1) -> 0, ...
  const startOffset = (firstOfMonth.getDay() + 6) % 7;

  const cells = [];
  // Leading days from previous month
  const prevMonthDays = new Date(year, month, 0).getDate();
  for (let i = startOffset - 1; i >= 0; i--) {
    const d = new Date(year, month - 1, prevMonthDays - i);
    cells.push({
      iso: toIsoDate(d.getFullYear(), d.getMonth(), d.getDate()),
      day: d.getDate(),
      inMonth: false,
      isWeekend: d.getDay() === 0 || d.getDay() === 6,
    });
  }
  // Current month days
  for (let day = 1; day <= daysInMonth; day++) {
    const d = new Date(year, month, day);
    cells.push({
      iso: toIsoDate(year, month, day),
      day,
      inMonth: true,
      isWeekend: d.getDay() === 0 || d.getDay() === 6,
    });
  }
  // Trailing days to complete 5 or 6 full rows
  const totalCells = cells.length <= 35 ? 35 : 42;
  let nextDay = 1;
  while (cells.length < totalCells) {
    const d = new Date(year, month + 1, nextDay);
    cells.push({
      iso: toIsoDate(d.getFullYear(), d.getMonth(), d.getDate()),
      day: d.getDate(),
      inMonth: false,
      isWeekend: d.getDay() === 0 || d.getDay() === 6,
    });
    nextDay += 1;
  }
  return cells;
}

function downloadEventIcs(ev, projectTitle) {
  const dtStart = (ev.startDate || '').replace(/-/g, '');
  const endObj = parseIsoDate(ev.endDate || ev.startDate);
  if (!dtStart || !endObj) return;
  const nextDay = new Date(endObj.getFullYear(), endObj.getMonth(), endObj.getDate() + 1);
  const dtEnd = toIsoDate(nextDay.getFullYear(), nextDay.getMonth(), nextDay.getDate()).replace(/-/g, '');

  const escapeText = (val) =>
    String(val || '')
      .replace(/\\/g, '\\\\')
      .replace(/\n/g, '\\n')
      .replace(/,/g, '\\,')
      .replace(/;/g, '\\;');

  const lines = [
    'BEGIN:VCALENDAR',
    'VERSION:2.0',
    'PRODID:-//WorkBoard//Project Schedule//EN',
    'BEGIN:VEVENT',
    `UID:${ev.id}@workboard.local`,
    `DTSTART;VALUE=DATE:${dtStart}`,
    `DTEND;VALUE=DATE:${dtEnd}`,
    `SUMMARY:${escapeText(ev.title)}`,
    `DESCRIPTION:${escapeText(`${projectTitle}${ev.notes ? `\n\n${ev.notes}` : ''}`)}`,
    ev.location ? `LOCATION:${escapeText(ev.location)}` : '',
    'END:VEVENT',
    'END:VCALENDAR',
  ].filter(Boolean);

  const blob = new Blob([lines.join('\r\n')], { type: 'text/calendar;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `${ev.title.toLowerCase().replace(/[^a-z0-9]+/g, '-').slice(0, 40) || 'event'}.ics`;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}

export function ProjectScheduleView({
  project = null,
  projects = [],
  globalEvents = [],
  members = [],
  onAddEvent,
  onUpdateEvent,
  onDeleteEvent,
  onOpenTaskDetail,
  onOpenProject,
}) {
  const isGlobal = !project;
  const todayIso = useMemo(() => getTodayDateInputValue(), []);
  const todayObj = useMemo(() => parseIsoDate(todayIso) || new Date(), [todayIso]);

  const [cursorYear, setCursorYear] = useState(todayObj.getFullYear());
  const [cursorMonth, setCursorMonth] = useState(todayObj.getMonth());
  const [selectedIso, setSelectedIso] = useState(null); // null = Upcoming agenda
  const [viewMode, setViewMode] = useState('calendar'); // 'calendar' | 'agenda'
  const [showTodoDueDates, setShowTodoDueDates] = useState(true);
  const [categoryFilter, setCategoryFilter] = useState('all');

  // Global Schedule scope & project filter state
  const [scopeMode, setScopeMode] = useState('all'); // 'all' | 'include' | 'exclude'
  const [filteredProjectIds, setFilteredProjectIds] = useState([]);
  const [includeGeneralWithFiltered, setIncludeGeneralWithFiltered] = useState(false);
  const [projectPickerOpen, setProjectPickerOpen] = useState(false);
  const [projectPickerQuery, setProjectPickerQuery] = useState('');
  const projectPickerRef = useRef(null);

  // Add / Edit Event modal
  const [eventModalOpen, setEventModalOpen] = useState(false);
  const [editingEvent, setEditingEvent] = useState(null);
  const [eventToDelete, setEventToDelete] = useState(null);
  const [eventForm, setEventForm] = useState({
    title: '',
    projectId: '',
    startDate: todayIso,
    endDate: '',
    allDay: true,
    startTime: '10:00',
    endTime: '11:00',
    category: 'milestone',
    location: '',
    notes: '',
    attendees: [],
  });

  useEffect(() => {
    setSelectedIso(null);
    setCategoryFilter('all');
  }, [project?.id, isGlobal]);

  useEffect(() => {
    if (!projectPickerOpen) return;
    function handleOutsideClick(e) {
      if (projectPickerRef.current && !projectPickerRef.current.contains(e.target)) {
        setProjectPickerOpen(false);
      }
    }
    document.addEventListener('mousedown', handleOutsideClick);
    return () => document.removeEventListener('mousedown', handleOutsideClick);
  }, [projectPickerOpen]);

  useEffect(() => {
    if (!eventModalOpen && !eventToDelete && !projectPickerOpen) return;
    function onKeyDown(e) {
      if (e.key === 'Escape') {
        setEventModalOpen(false);
        setEventToDelete(null);
        setProjectPickerOpen(false);
      }
    }
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [eventModalOpen, eventToDelete, projectPickerOpen]);

  const activeProjectsList = useMemo(() => {
    if (project) return [project];
    return Array.isArray(projects) ? projects : [];
  }, [project, projects]);

  const projectMetaMap = useMemo(() => {
    const map = new Map();
    activeProjectsList.forEach((p, idx) => {
      map.set(p.id, {
        project: p,
        route: getTransitRouteColor(idx),
      });
    });
    return map;
  }, [activeProjectsList]);

  const rawEvents = useMemo(() => {
    if (project) {
      const meta = projectMetaMap.get(project.id);
      return (Array.isArray(project.scheduleEvents) ? project.scheduleEvents : []).map((ev) => ({
        ...ev,
        projectId: project.id,
        projectTitle: project.title,
        routeColor: meta?.route?.color || '#2563eb',
      }));
    }

    const fromProjects = activeProjectsList.flatMap((p) => {
      const meta = projectMetaMap.get(p.id);
      return (Array.isArray(p.scheduleEvents) ? p.scheduleEvents : []).map((ev) => ({
        ...ev,
        projectId: p.id,
        projectTitle: p.title,
        routeColor: meta?.route?.color || '#2563eb',
      }));
    });

    const standalone = (Array.isArray(globalEvents) ? globalEvents : []).map((ev) => ({
      ...ev,
      projectId: null,
      projectTitle: 'General Workspace',
      routeColor: '#475569',
    }));

    return [...standalone, ...fromProjects];
  }, [project, activeProjectsList, globalEvents, projectMetaMap]);

  // Project To-dos with parseable due dates
  const todoMilestones = useMemo(() => {
    if (!showTodoDueDates) return [];
    const items = [];
    for (const p of activeProjectsList) {
      const meta = projectMetaMap.get(p.id);
      for (const list of p.lists || []) {
        for (const todo of list.todos || []) {
          const iso = parseDueDateToIso(todo.dueDate);
          if (!iso) continue;
          items.push({
            id: `todo-due-${p.id}-${todo.id}`,
            source: 'todo',
            projectId: p.id,
            projectTitle: p.title,
            routeColor: meta?.route?.color || '#059669',
            todoId: todo.id,
            listId: list.id,
            listTitle: list.title,
            done: Boolean(todo.done),
            title: todo.title,
            startDate: iso,
            endDate: iso,
            allDay: true,
            category: 'todo',
            assigneeId: todo.assigneeId || '',
          });
        }
      }
    }
    return items;
  }, [activeProjectsList, showTodoDueDates, projectMetaMap]);

  const allEntries = useMemo(() => {
    const events = rawEvents.map((ev) => ({
      ...ev,
      source: 'event',
      endDate: ev.endDate && ev.endDate >= ev.startDate ? ev.endDate : ev.startDate,
    }));
    const combined = [...events, ...todoMilestones];
    return combined
      .filter((entry) => {
        if (isGlobal) {
          if (scopeMode === 'include') {
            if (!entry.projectId) {
              if (!includeGeneralWithFiltered) return false;
            } else if (!filteredProjectIds.includes(entry.projectId)) {
              return false;
            }
          } else if (scopeMode === 'exclude') {
            if (filteredProjectIds.length === 0) {
              // Excluding all projects -> show standalone/general schedule only
              if (entry.projectId) return false;
            } else if (entry.projectId && filteredProjectIds.includes(entry.projectId)) {
              return false;
            }
          }
        }
        if (categoryFilter === 'all') return true;
        if (categoryFilter === 'todo') return entry.source === 'todo';
        return entry.source === 'event' && (entry.category || 'milestone') === categoryFilter;
      })
      .sort((a, b) => {
        const cmp = String(a.startDate || '').localeCompare(String(b.startDate || ''));
        if (cmp !== 0) return cmp;
        if (a.allDay !== b.allDay) return a.allDay ? -1 : 1;
        return String(a.startTime || '').localeCompare(String(b.startTime || ''));
      });
  }, [
    rawEvents,
    todoMilestones,
    categoryFilter,
    isGlobal,
    scopeMode,
    filteredProjectIds,
    includeGeneralWithFiltered,
  ]);

  const calendarCells = useMemo(
    () => buildCalendarGrid(cursorYear, cursorMonth),
    [cursorYear, cursorMonth]
  );

  // Map date ISO -> entries occurring on that day (including multi-day spans)
  const entriesByDay = useMemo(() => {
    const map = new Map();
    for (const cell of calendarCells) {
      map.set(cell.iso, []);
    }
    for (const entry of allEntries) {
      const start = entry.startDate;
      const end = entry.endDate || entry.startDate;
      if (!start) continue;
      for (const cell of calendarCells) {
        if (cell.iso >= start && cell.iso <= end) {
          map.get(cell.iso).push(entry);
        }
      }
    }
    return map;
  }, [calendarCells, allEntries]);

  // Agenda entries: either selected day OR all upcoming (and recent past if none upcoming)
  const agendaEntries = useMemo(() => {
    if (selectedIso) {
      return allEntries.filter(
        (entry) => entry.startDate <= selectedIso && (entry.endDate || entry.startDate) >= selectedIso
      );
    }
    const upcoming = allEntries.filter((entry) => (entry.endDate || entry.startDate) >= todayIso);
    return upcoming;
  }, [allEntries, selectedIso, todayIso]);

  const pastEntriesCount = useMemo(
    () => allEntries.filter((entry) => (entry.endDate || entry.startDate) < todayIso).length,
    [allEntries, todayIso]
  );

  const [showPastInAgenda, setShowPastInAgenda] = useState(false);

  const displayedAgenda = useMemo(() => {
    if (selectedIso) return agendaEntries;
    if (showPastInAgenda) return allEntries;
    return agendaEntries;
  }, [selectedIso, agendaEntries, showPastInAgenda, allEntries]);

  function handlePrevMonth() {
    if (cursorMonth === 0) {
      setCursorYear((y) => y - 1);
      setCursorMonth(11);
    } else {
      setCursorMonth((m) => m - 1);
    }
  }

  function handleNextMonth() {
    if (cursorMonth === 11) {
      setCursorYear((y) => y + 1);
      setCursorMonth(0);
    } else {
      setCursorMonth((m) => m + 1);
    }
  }

  function handleJumpToday() {
    setCursorYear(todayObj.getFullYear());
    setCursorMonth(todayObj.getMonth());
    setSelectedIso(todayIso);
  }

  function toggleProjectFilterId(projectId) {
    setFilteredProjectIds((prev) =>
      prev.includes(projectId) ? prev.filter((id) => id !== projectId) : [...prev, projectId]
    );
  }

  function handleAddProjectFilter(projectId) {
    setFilteredProjectIds((prev) => (prev.includes(projectId) ? prev : [...prev, projectId]));
    if (scopeMode === 'all') {
      setScopeMode('include');
    }
    setProjectPickerOpen(false);
    setProjectPickerQuery('');
  }

  const pickerCandidateProjects = useMemo(() => {
    const q = projectPickerQuery.trim().toLowerCase();
    return activeProjectsList.filter((p) => !q || p.title.toLowerCase().includes(q));
  }, [activeProjectsList, projectPickerQuery]);

  function openNewEventModal(prefillDate = null) {
    setEditingEvent(null);
    const defaultProjId = project
      ? project.id
      : scopeMode === 'include' && filteredProjectIds.length === 1
      ? filteredProjectIds[0]
      : '';
    setEventForm({
      title: '',
      projectId: defaultProjId,
      startDate: prefillDate || selectedIso || todayIso,
      endDate: '',
      allDay: true,
      startTime: '10:00',
      endTime: '11:00',
      category: 'milestone',
      location: '',
      notes: '',
      attendees: [],
    });
    setEventModalOpen(true);
  }

  function openEditEventModal(ev) {
    setEditingEvent(ev);
    setEventForm({
      title: ev.title || '',
      projectId: ev.projectId || (project ? project.id : ''),
      startDate: ev.startDate || todayIso,
      endDate: ev.endDate && ev.endDate !== ev.startDate ? ev.endDate : '',
      allDay: ev.allDay !== false,
      startTime: ev.startTime || '10:00',
      endTime: ev.endTime || '11:00',
      category: ev.category || 'milestone',
      location: ev.location || '',
      notes: ev.notes || '',
      attendees: Array.isArray(ev.attendees) ? [...ev.attendees] : [],
    });
    setEventModalOpen(true);
  }

  function toggleAttendee(memberId) {
    setEventForm((prev) => {
      const exists = prev.attendees.includes(memberId);
      return {
        ...prev,
        attendees: exists
          ? prev.attendees.filter((id) => id !== memberId)
          : [...prev.attendees, memberId],
      };
    });
  }

  function handleSaveEvent(e) {
    e.preventDefault();
    const title = eventForm.title.trim();
    if (!title || !eventForm.startDate) return;
    const cleanEnd =
      eventForm.endDate && eventForm.endDate >= eventForm.startDate
        ? eventForm.endDate
        : eventForm.startDate;

    const payload = {
      title,
      startDate: eventForm.startDate,
      endDate: cleanEnd,
      allDay: eventForm.allDay,
      startTime: eventForm.allDay ? '' : eventForm.startTime,
      endTime: eventForm.allDay ? '' : eventForm.endTime,
      category: eventForm.category,
      location: eventForm.location.trim(),
      notes: eventForm.notes.trim(),
      attendees: eventForm.attendees,
    };

    const targetProjectId = project ? project.id : eventForm.projectId || null;
    if (editingEvent) {
      onUpdateEvent?.(
        editingEvent.projectId || (project ? project.id : null),
        editingEvent.id,
        payload,
        targetProjectId
      );
    } else {
      onAddEvent?.(targetProjectId, payload);
    }
    setEventModalOpen(false);
  }

  function handleConfirmDeleteEvent() {
    if (!eventToDelete) return;
    onDeleteEvent?.(
      eventToDelete.projectId || (project ? project.id : null),
      eventToDelete.id
    );
    setEventToDelete(null);
  }

  function getCategoryMeta(catId) {
    return EVENT_CATEGORIES.find((c) => c.id === catId) || EVENT_CATEGORIES[0];
  }

  return (
    <div className="sched-paper-sheet">
      {/* Header */}
      <header className="sched-sheet-header">
        <div>
          <h1 className="sched-sheet-title serif">
            {isGlobal ? 'Global Schedule' : 'Schedule'}
          </h1>
          <p className="sched-sheet-sub">
            {isGlobal
              ? 'Unified calendar across all projects and general workspace events.'
              : `Shared dates, milestones, reviews, and dated to-dos for ${project.title}.`}
          </p>
        </div>

        <div className="sched-header-actions">
          <div className="sheet-view-switch" role="group" aria-label="Schedule layout">
            <button
              type="button"
              className={`sheet-view-btn ${viewMode === 'calendar' ? 'active' : ''}`}
              onClick={() => setViewMode('calendar')}
            >
              Calendar
            </button>
            <button
              type="button"
              className={`sheet-view-btn ${viewMode === 'agenda' ? 'active' : ''}`}
              onClick={() => setViewMode('agenda')}
            >
              Agenda
            </button>
          </div>

          <button
            type="button"
            className="btn btn-primary btn-sm"
            id="scheduleAddEventBtn"
            onClick={() => openNewEventModal()}
          >
            <span className="material-symbols-outlined" style={{ fontSize: 17 }}>
              add
            </span>
            <span>Add an event</span>
          </button>
        </div>
      </header>

      {/* Global Multi-Project Scope & Filter Bar */}
      {isGlobal && (
        <section className="sched-scope-bar" aria-label="Project schedule filters">
          <div className="sched-scope-top">
            <div className="sched-scope-pills" role="group" aria-label="Project scope">
              <button
                type="button"
                className={`sched-scope-pill ${scopeMode === 'all' ? 'active' : ''}`}
                onClick={() => setScopeMode('all')}
              >
                <span className="material-symbols-outlined" style={{ fontSize: 15 }}>
                  public
                </span>
                All Projects
              </button>
              <button
                type="button"
                className={`sched-scope-pill ${scopeMode === 'include' ? 'active' : ''}`}
                onClick={() => {
                  setScopeMode('include');
                  if (filteredProjectIds.length === 0) {
                    setProjectPickerOpen(true);
                  }
                }}
              >
                <span className="material-symbols-outlined" style={{ fontSize: 15 }}>
                  filter_list
                </span>
                Specific Projects
                {scopeMode === 'include' && filteredProjectIds.length > 0 && (
                  <span className="sched-scope-badge">{filteredProjectIds.length}</span>
                )}
              </button>
              <button
                type="button"
                className={`sched-scope-pill ${scopeMode === 'exclude' ? 'active' : ''}`}
                onClick={() => setScopeMode('exclude')}
              >
                <span className="material-symbols-outlined" style={{ fontSize: 15 }}>
                  layers_clear
                </span>
                Exclude Projects
                {scopeMode === 'exclude' && filteredProjectIds.length > 0 && (
                  <span className="sched-scope-badge">{filteredProjectIds.length}</span>
                )}
              </button>
            </div>

            <div className="sched-scope-actions" ref={projectPickerRef}>
              <button
                type="button"
                className="btn btn-secondary btn-sm sched-add-filter-btn"
                onClick={() => setProjectPickerOpen((v) => !v)}
                aria-expanded={projectPickerOpen}
              >
                <span className="material-symbols-outlined" style={{ fontSize: 16, color: '#2563eb' }}>
                  add
                </span>
                {scopeMode === 'exclude' ? 'Exclude a project' : 'Add project filter'}
              </button>

              {projectPickerOpen && (
                <div className="sched-project-picker-menu" role="dialog" aria-label="Pick projects to filter">
                  <div className="sched-picker-search">
                    <span className="material-symbols-outlined" style={{ fontSize: 16, color: '#64748b' }}>
                      search
                    </span>
                    <input
                      type="text"
                      placeholder="Find a project..."
                      value={projectPickerQuery}
                      onChange={(e) => setProjectPickerQuery(e.target.value)}
                      autoFocus
                    />
                  </div>
                  <div className="sched-picker-list">
                    {pickerCandidateProjects.length === 0 ? (
                      <div className="sched-picker-empty">No matching projects</div>
                    ) : (
                      pickerCandidateProjects.map((proj) => {
                        const meta = projectMetaMap.get(proj.id);
                        const isPicked = filteredProjectIds.includes(proj.id);
                        return (
                          <button
                            key={proj.id}
                            type="button"
                            className={`sched-picker-item ${isPicked ? 'is-picked' : ''}`}
                            onClick={() => {
                              if (scopeMode === 'all') {
                                handleAddProjectFilter(proj.id);
                              } else {
                                toggleProjectFilterId(proj.id);
                              }
                            }}
                          >
                            <span
                              className="project-route-dot"
                              style={{ background: meta?.route?.color || '#3b82f6' }}
                              aria-hidden="true"
                            />
                            <span className="sched-picker-item-name">{proj.title}</span>
                            {isPicked && (
                              <span
                                className="material-symbols-outlined"
                                style={{ fontSize: 16, color: '#2563eb' }}
                              >
                                check
                              </span>
                            )}
                          </button>
                        );
                      })
                    )}
                  </div>
                </div>
              )}
            </div>
          </div>

          {/* Active Project Chips / Scope Summary Row */}
          {(scopeMode !== 'all' || filteredProjectIds.length > 0) && (
            <div className="sched-active-filters-row">
              <span className="sched-filter-status-label">
                {scopeMode === 'include'
                  ? filteredProjectIds.length > 0
                    ? 'Showing only:'
                    : 'No project selected yet — click "+ Add project filter" to include projects.'
                  : scopeMode === 'exclude'
                  ? filteredProjectIds.length > 0
                    ? 'Excluding:'
                    : 'Excluding all projects (showing general workspace events only).'
                  : 'Filtered projects:'}
              </span>

              {filteredProjectIds.map((pid) => {
                const meta = projectMetaMap.get(pid);
                if (!meta) return null;
                return (
                  <span key={pid} className="sched-project-filter-chip">
                    <span
                      className="project-route-dot"
                      style={{ background: meta.route.color }}
                      aria-hidden="true"
                    />
                    <span>{meta.project.title}</span>
                    <button
                      type="button"
                      onClick={() => toggleProjectFilterId(pid)}
                      aria-label={`Remove ${meta.project.title} filter`}
                    >
                      <span className="material-symbols-outlined" style={{ fontSize: 14 }}>
                        close
                      </span>
                    </button>
                  </span>
                );
              })}

              {scopeMode === 'include' && (
                <label className="sched-sync-toggle" style={{ marginLeft: 'auto' }}>
                  <input
                    type="checkbox"
                    checked={includeGeneralWithFiltered}
                    onChange={(e) => setIncludeGeneralWithFiltered(e.target.checked)}
                  />
                  <span>Include general events</span>
                </label>
              )}

              {filteredProjectIds.length > 0 && (
                <button
                  type="button"
                  className="docs-inline-action"
                  style={scopeMode !== 'include' ? { marginLeft: 'auto' } : undefined}
                  onClick={() => {
                    setFilteredProjectIds([]);
                    if (scopeMode === 'include') setScopeMode('all');
                  }}
                >
                  {scopeMode === 'exclude' ? 'Clear to exclude all projects' : 'Clear filters'}
                </button>
              )}
            </div>
          )}
        </section>
      )}

      {/* Toolbar: Month nav, Category filters, Sync toggle */}
      <div className="sched-controls-bar">
        <div className="sched-month-nav" aria-label="Month navigation">
          <button
            type="button"
            className="routine-nav-arrow"
            onClick={handlePrevMonth}
            aria-label="Previous month"
          >
            <span className="material-symbols-outlined" style={{ fontSize: 18 }}>
              chevron_left
            </span>
          </button>
          <span className="sched-month-label">
            {MONTH_LONG[cursorMonth]} {cursorYear}
          </span>
          <button
            type="button"
            className="routine-nav-arrow"
            onClick={handleNextMonth}
            aria-label="Next month"
          >
            <span className="material-symbols-outlined" style={{ fontSize: 18 }}>
              chevron_right
            </span>
          </button>
          <button
            type="button"
            className="routine-today-jump-btn"
            onClick={handleJumpToday}
          >
            Today
          </button>
        </div>

        <div className="sched-filter-right">
          <div className="sched-cat-pills" role="group" aria-label="Filter by event type">
            <button
              type="button"
              className={`docs-filter-pill ${categoryFilter === 'all' ? 'active' : ''}`}
              onClick={() => setCategoryFilter('all')}
            >
              All
            </button>
            {EVENT_CATEGORIES.map((cat) => (
              <button
                key={cat.id}
                type="button"
                className={`docs-filter-pill ${categoryFilter === cat.id ? 'active' : ''}`}
                onClick={() => setCategoryFilter(cat.id)}
              >
                <span className="sched-cat-dot" style={{ background: cat.color }} />
                {cat.label}
              </button>
            ))}
          </div>

          <label className="sched-sync-toggle">
            <input
              type="checkbox"
              checked={showTodoDueDates}
              onChange={(e) => setShowTodoDueDates(e.target.checked)}
            />
            <span>Show to-do due dates</span>
          </label>
        </div>
      </div>

      {/* Main Body: Basecamp Calendar + Chronological Agenda */}
      <div className={`sched-body-grid ${viewMode === 'agenda' ? 'agenda-only' : ''}`}>
        {viewMode === 'calendar' && (
          <section className="sched-calendar-panel" aria-label="Monthly calendar">
            <div className="sched-weekdays-row">
              {WEEKDAYS_MON_FIRST.map((day) => (
                <div key={day} className="sched-weekday-cell">
                  {day}
                </div>
              ))}
            </div>

            <div className="sched-days-grid">
              {calendarCells.map((cell) => {
                const items = entriesByDay.get(cell.iso) || [];
                const isToday = cell.iso === todayIso;
                const isSelected = cell.iso === selectedIso;

                return (
                  <div
                    key={cell.iso}
                    className={`sched-day-cell ${!cell.inMonth ? 'out-month' : ''} ${
                      cell.isWeekend ? 'weekend' : ''
                    } ${isToday ? 'today' : ''} ${isSelected ? 'selected' : ''}`}
                    onClick={() => setSelectedIso((curr) => (curr === cell.iso ? null : cell.iso))}
                    role="button"
                    tabIndex={0}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter' || e.key === ' ') {
                        e.preventDefault();
                        setSelectedIso((curr) => (curr === cell.iso ? null : cell.iso));
                      }
                    }}
                    aria-label={`${formatReadableDate(cell.iso)}, ${items.length} scheduled items`}
                  >
                    <div className="sched-day-cell-top">
                      <span className={`sched-day-num ${isToday ? 'today' : ''}`}>{cell.day}</span>
                      <button
                        type="button"
                        className="sched-day-quick-add"
                        title={`Add event on ${formatReadableDate(cell.iso)}`}
                        aria-label={`Add event on ${formatReadableDate(cell.iso)}`}
                        onClick={(e) => {
                          e.stopPropagation();
                          openNewEventModal(cell.iso);
                        }}
                      >
                        <span className="material-symbols-outlined" style={{ fontSize: 14 }}>
                          add
                        </span>
                      </button>
                    </div>

                    <div className="sched-day-chips">
                      {items.slice(0, 3).map((entry) => {
                        const catMeta =
                          entry.source === 'event' ? getCategoryMeta(entry.category) : null;
                        return (
                          <button
                            key={entry.id}
                            type="button"
                            className={`sched-day-chip ${entry.source} ${
                              entry.done ? 'is-done' : ''
                            }`}
                            style={
                              catMeta
                                ? {
                                    borderColor: `${catMeta.color}40`,
                                    background: `${catMeta.color}14`,
                                    color: catMeta.color,
                                  }
                                : undefined
                            }
                            onClick={(e) => {
                              e.stopPropagation();
                              if (entry.source === 'todo') {
                                onOpenTaskDetail?.(entry.projectId, entry.listId, entry.todoId);
                              } else {
                                openEditEventModal(entry);
                              }
                            }}
                            title={isGlobal ? `${entry.title} (${entry.projectTitle})` : entry.title}
                          >
                            {isGlobal && (
                              <span
                                className="sched-chip-proj-dot"
                                style={{ background: entry.routeColor }}
                                aria-hidden="true"
                              />
                            )}
                            {entry.source === 'todo' && (
                              <span
                                className="material-symbols-outlined"
                                style={{ fontSize: 11, flexShrink: 0 }}
                              >
                                {entry.done ? 'check_circle' : 'radio_button_unchecked'}
                              </span>
                            )}
                            <span className="sched-day-chip-text">{entry.title}</span>
                          </button>
                        );
                      })}
                      {items.length > 3 && (
                        <span className="sched-day-more">+{items.length - 3} more</span>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          </section>
        )}

        {/* Right/Full Chronological Agenda */}
        <aside className="sched-agenda-panel" aria-label="Schedule agenda">
          <div className="sched-agenda-head">
            <div>
              <h2 className="sched-agenda-title">
                {selectedIso ? formatReadableDate(selectedIso) : 'Upcoming'}
              </h2>
              <div className="sched-agenda-sub">
                {displayedAgenda.length}{' '}
                {displayedAgenda.length === 1 ? 'item' : 'items'}
                {selectedIso ? ' on this day' : ' ahead'}
              </div>
            </div>

            {selectedIso ? (
              <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                <button
                  type="button"
                  className="btn btn-soft btn-xs"
                  onClick={() => openNewEventModal(selectedIso)}
                >
                  + Add
                </button>
                <button
                  type="button"
                  className="btn btn-secondary btn-xs"
                  onClick={() => setSelectedIso(null)}
                >
                  All upcoming
                </button>
              </div>
            ) : (
              pastEntriesCount > 0 && (
                <button
                  type="button"
                  className="docs-inline-action"
                  onClick={() => setShowPastInAgenda((v) => !v)}
                >
                  {showPastInAgenda ? 'Hide past' : `Show past (${pastEntriesCount})`}
                </button>
              )
            )}
          </div>

          {displayedAgenda.length === 0 ? (
            <div className="sched-agenda-empty">
              <span className="material-symbols-outlined" style={{ fontSize: 26, color: 'var(--outline)' }}>
                event_available
              </span>
              <p>
                {selectedIso
                  ? `Nothing scheduled for ${formatReadableDate(selectedIso)}.`
                  : isGlobal && scopeMode === 'include' && filteredProjectIds.length === 0
                  ? 'Select one or more projects via "Add project filter" to inspect their schedule.'
                  : isGlobal && scopeMode === 'exclude' && filteredProjectIds.length === 0
                  ? 'No general workspace events yet (all projects are excluded).'
                  : 'No upcoming dates scheduled yet.'}
              </p>
              <button
                type="button"
                className="btn btn-primary btn-sm"
                onClick={() => openNewEventModal(selectedIso || todayIso)}
              >
                Add an event
              </button>
            </div>
          ) : (
            <ul className="sched-agenda-list">
              {displayedAgenda.map((entry) => {
                const startObj = parseIsoDate(entry.startDate);
                const monthTxt = startObj ? MONTH_SHORT[startObj.getMonth()] : 'TBD';
                const dayTxt = startObj ? startObj.getDate() : '—';
                const isTodo = entry.source === 'todo';
                const catMeta = isTodo ? null : getCategoryMeta(entry.category);
                const eventAttendees = !isTodo
                  ? (entry.attendees || [])
                      .map((id) => members.find((m) => m.id === id))
                      .filter(Boolean)
                  : [];
                const todoAssignee =
                  isTodo && entry.assigneeId
                    ? members.find((m) => m.id === entry.assigneeId)
                    : null;

                return (
                  <li key={entry.id} className={`sched-agenda-item ${isTodo ? 'is-todo' : ''}`}>
                    <div
                      className="sched-agenda-date-tile"
                      style={
                        catMeta
                          ? { background: `${catMeta.color}14`, color: catMeta.color }
                          : undefined
                      }
                    >
                      <span className="sched-agenda-date-month">{monthTxt}</span>
                      <span className="sched-agenda-date-day">{dayTxt}</span>
                    </div>

                    <div className="sched-agenda-item-body">
                      <div className="sched-agenda-item-top">
                        <button
                          type="button"
                          className={`sched-agenda-item-title ${entry.done ? 'done' : ''}`}
                          onClick={() => {
                            if (isTodo) {
                              onOpenTaskDetail?.(entry.projectId, entry.listId, entry.todoId);
                            } else {
                              openEditEventModal(entry);
                            }
                          }}
                        >
                          {entry.title}
                        </button>

                        <span
                          className={`sched-type-tag ${isTodo ? 'todo' : ''}`}
                          style={
                            catMeta
                              ? {
                                  background: `${catMeta.color}16`,
                                  color: catMeta.color,
                                }
                              : undefined
                          }
                        >
                          {isTodo ? 'To-do due' : catMeta.label}
                        </span>
                      </div>

                      <div className="sched-agenda-item-meta">
                        {isGlobal && (
                          <>
                            {entry.projectId && onOpenProject ? (
                              <button
                                type="button"
                                className="sched-agenda-proj-badge"
                                onClick={() => onOpenProject(entry.projectId)}
                                title={`Open ${entry.projectTitle} schedule`}
                              >
                                <span
                                  className="project-route-dot"
                                  style={{ background: entry.routeColor, width: 7, height: 7 }}
                                  aria-hidden="true"
                                />
                                <span>{entry.projectTitle}</span>
                              </button>
                            ) : (
                              <span className="sched-agenda-proj-badge is-general">
                                <span
                                  className="project-route-dot"
                                  style={{ background: '#64748b', width: 7, height: 7 }}
                                  aria-hidden="true"
                                />
                                <span>{entry.projectTitle}</span>
                              </span>
                            )}
                            <span>·</span>
                          </>
                        )}
                        <span>{formatDateRange(entry.startDate, entry.endDate)}</span>
                        <span>·</span>
                        <span>
                          {isTodo ? entry.listTitle : formatTimeRange(entry)}
                        </span>
                        {entry.location && (
                          <>
                            <span>·</span>
                            <span>{entry.location}</span>
                          </>
                        )}
                      </div>

                      {entry.notes && (
                        <p className="sched-agenda-item-notes">{entry.notes}</p>
                      )}

                      <div className="sched-agenda-item-foot">
                        <div className="sched-agenda-people">
                          {eventAttendees.map((m) => (
                            <span
                              key={m.id}
                              className="mini-avatar"
                              style={{ background: m.color, width: 22, height: 22, fontSize: '0.62rem' }}
                              title={m.name}
                            >
                              {m.initials}
                            </span>
                          ))}
                          {todoAssignee && (
                            <span
                              className="mini-avatar"
                              style={{
                                background: todoAssignee.color,
                                width: 22,
                                height: 22,
                                fontSize: '0.62rem',
                              }}
                              title={todoAssignee.name}
                            >
                              {todoAssignee.initials}
                            </span>
                          )}
                        </div>

                        {!isTodo && (
                          <div className="sched-agenda-actions">
                            <button
                              type="button"
                              className="docs-icon-btn"
                              onClick={() => downloadEventIcs(entry, entry.projectTitle || 'WorkBoard Schedule')}
                              title="Download .ics calendar file"
                              aria-label={`Download ${entry.title} as calendar file`}
                            >
                              <span className="material-symbols-outlined" style={{ fontSize: 15 }}>
                                event_upcoming
                              </span>
                            </button>
                            <button
                              type="button"
                              className="docs-icon-btn"
                              onClick={() => openEditEventModal(entry)}
                              title="Edit event"
                              aria-label={`Edit ${entry.title}`}
                            >
                              <span className="material-symbols-outlined" style={{ fontSize: 15 }}>
                                edit
                              </span>
                            </button>
                            <button
                              type="button"
                              className="docs-icon-btn danger"
                              onClick={() => setEventToDelete(entry)}
                              title="Delete event"
                              aria-label={`Delete ${entry.title}`}
                            >
                              <span className="material-symbols-outlined" style={{ fontSize: 15 }}>
                                delete
                              </span>
                            </button>
                          </div>
                        )}
                      </div>
                    </div>
                  </li>
                );
              })}
            </ul>
          )}
        </aside>
      </div>

      {/* Add / Edit Event Modal */}
      {eventModalOpen && (
        <div
          className="routine-modal-backdrop"
          onClick={() => setEventModalOpen(false)}
          role="dialog"
          aria-modal="true"
          aria-labelledby="sched-modal-title"
        >
          <div
            className="routine-modal-card"
            style={{ maxWidth: 520 }}
            onClick={(e) => e.stopPropagation()}
          >
            <div className="routine-modal-header">
              <h2 id="sched-modal-title" className="routine-modal-title">
                {editingEvent ? 'Edit Event' : 'Add an Event'}
              </h2>
              <button
                type="button"
                className="routine-row-action-btn"
                onClick={() => setEventModalOpen(false)}
                aria-label="Close modal"
              >
                <span className="material-symbols-outlined" style={{ fontSize: 20 }}>
                  close
                </span>
              </button>
            </div>

            <form onSubmit={handleSaveEvent}>
              <div className="routine-modal-body">
                <div className="routine-form-group">
                  <label htmlFor="schedEventTitle">Event Title</label>
                  <input
                    id="schedEventTitle"
                    type="text"
                    required
                    className="routine-form-input"
                    placeholder="e.g. Design Critique, Beta Launch, Sprint Kickoff"
                    value={eventForm.title}
                    onChange={(e) => setEventForm({ ...eventForm, title: e.target.value })}
                    autoFocus
                  />
                </div>

                {isGlobal && (
                  <div className="routine-form-group">
                    <label htmlFor="schedProjectScope">Project (Optional)</label>
                    <select
                      id="schedProjectScope"
                      className="routine-form-input"
                      value={eventForm.projectId}
                      onChange={(e) => setEventForm({ ...eventForm, projectId: e.target.value })}
                    >
                      <option value="">General Workspace (Excluding Projects)</option>
                      {activeProjectsList.map((p) => (
                        <option key={p.id} value={p.id}>
                          {p.title}
                        </option>
                      ))}
                    </select>
                  </div>
                )}

                {/* Event Type selector */}
                <div className="routine-form-group">
                  <label>Event Type</label>
                  <div className="sched-cat-select-grid" role="radiogroup" aria-label="Event type">
                    {EVENT_CATEGORIES.map((cat) => {
                      const active = eventForm.category === cat.id;
                      return (
                        <button
                          key={cat.id}
                          type="button"
                          role="radio"
                          aria-checked={active}
                          className={`sched-cat-option ${active ? 'selected' : ''}`}
                          style={
                            active
                              ? {
                                  borderColor: cat.color,
                                  background: `${cat.color}16`,
                                  color: cat.color,
                                }
                              : undefined
                          }
                          onClick={() => setEventForm({ ...eventForm, category: cat.id })}
                        >
                          <span className="material-symbols-outlined" style={{ fontSize: 16 }}>
                            {cat.icon}
                          </span>
                          <span>{cat.label}</span>
                        </button>
                      );
                    })}
                  </div>
                </div>

                {/* Date range */}
                <div className="sched-form-2col">
                  <div className="routine-form-group">
                    <label htmlFor="schedStartDate">Starts</label>
                    <input
                      id="schedStartDate"
                      type="date"
                      required
                      className="routine-form-input"
                      value={eventForm.startDate}
                      onChange={(e) => setEventForm({ ...eventForm, startDate: e.target.value })}
                    />
                  </div>
                  <div className="routine-form-group">
                    <label htmlFor="schedEndDate">Ends (Optional)</label>
                    <input
                      id="schedEndDate"
                      type="date"
                      min={eventForm.startDate}
                      className="routine-form-input"
                      value={eventForm.endDate}
                      onChange={(e) => setEventForm({ ...eventForm, endDate: e.target.value })}
                    />
                  </div>
                </div>

                {/* All day + Time range */}
                <div className="sched-allday-row">
                  <label className="sched-sync-toggle">
                    <input
                      type="checkbox"
                      checked={eventForm.allDay}
                      onChange={(e) => setEventForm({ ...eventForm, allDay: e.target.checked })}
                    />
                    <span>All-day event</span>
                  </label>

                  {!eventForm.allDay && (
                    <div className="sched-time-inputs">
                      <input
                        type="time"
                        className="routine-form-input"
                        value={eventForm.startTime}
                        onChange={(e) => setEventForm({ ...eventForm, startTime: e.target.value })}
                        aria-label="Start time"
                      />
                      <span style={{ color: 'var(--outline)' }}>to</span>
                      <input
                        type="time"
                        className="routine-form-input"
                        value={eventForm.endTime}
                        onChange={(e) => setEventForm({ ...eventForm, endTime: e.target.value })}
                        aria-label="End time"
                      />
                    </div>
                  )}
                </div>

                {/* People */}
                {members.length > 0 && (
                  <div className="routine-form-group">
                    <label>With</label>
                    <div className="sched-attendees-picker">
                      {members.map((m) => {
                        const chosen = eventForm.attendees.includes(m.id);
                        return (
                          <button
                            key={m.id}
                            type="button"
                            className={`sched-attendee-chip ${chosen ? 'selected' : ''}`}
                            aria-pressed={chosen}
                            onClick={() => toggleAttendee(m.id)}
                          >
                            <span
                              className="mini-avatar"
                              style={{ background: m.color, width: 18, height: 18, fontSize: '0.58rem' }}
                            >
                              {m.initials}
                            </span>
                            <span>{m.name}</span>
                          </button>
                        );
                      })}
                    </div>
                  </div>
                )}

                <div className="routine-form-group">
                  <label htmlFor="schedLocation">Location or Meeting Link (Optional)</label>
                  <input
                    id="schedLocation"
                    type="text"
                    className="routine-form-input"
                    placeholder="e.g. Conference Room B or https://meet.google.com/..."
                    value={eventForm.location}
                    onChange={(e) => setEventForm({ ...eventForm, location: e.target.value })}
                  />
                </div>

                <div className="routine-form-group">
                  <label htmlFor="schedNotes">Notes (Optional)</label>
                  <textarea
                    id="schedNotes"
                    rows={3}
                    className="routine-form-input"
                    placeholder="Agenda items, preparation notes, or links..."
                    value={eventForm.notes}
                    onChange={(e) => setEventForm({ ...eventForm, notes: e.target.value })}
                  />
                </div>
              </div>

              <div className="routine-modal-footer">
                <button
                  type="button"
                  className="btn btn-secondary btn-sm"
                  onClick={() => setEventModalOpen(false)}
                >
                  Cancel
                </button>
                <button type="submit" className="btn btn-primary btn-sm">
                  {editingEvent ? 'Save Changes' : 'Post Event'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Delete Event Modal */}
      {eventToDelete && (
        <div
          className="routine-modal-backdrop"
          onClick={() => setEventToDelete(null)}
          role="dialog"
          aria-modal="true"
        >
          <div
            className="routine-modal-card"
            style={{ maxWidth: 440 }}
            onClick={(e) => e.stopPropagation()}
          >
            <div className="routine-modal-header">
              <h2 className="routine-modal-title">Delete Event?</h2>
              <button
                type="button"
                className="routine-row-action-btn"
                onClick={() => setEventToDelete(null)}
                aria-label="Close modal"
              >
                <span className="material-symbols-outlined" style={{ fontSize: 20 }}>
                  close
                </span>
              </button>
            </div>
            <div className="routine-modal-body">
              <p style={{ margin: 0, fontSize: '0.9rem', color: 'var(--on-surface-variant)' }}>
                Remove <strong>“{eventToDelete.title}”</strong> from{' '}
                {project?.title || eventToDelete.projectTitle || 'the'}&apos;s schedule?
              </p>
            </div>
            <div className="routine-modal-footer">
              <button
                type="button"
                className="btn btn-secondary btn-sm"
                onClick={() => setEventToDelete(null)}
              >
                Cancel
              </button>
              <button
                type="button"
                className="btn btn-sm"
                onClick={handleConfirmDeleteEvent}
                style={{
                  background: 'var(--error)',
                  color: '#ffffff',
                  borderColor: 'var(--error)',
                  fontWeight: 600,
                }}
              >
                Delete Event
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
