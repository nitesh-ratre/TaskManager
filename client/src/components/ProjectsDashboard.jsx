import { useEffect, useMemo, useRef, useState } from 'react';
import {
  buildDefaultHq,
  computeRoutinesStreak,
  countProjectDocs,
  countProjectSchedule,
  countProjectTodos,
  fetchRemoteRoutines,
  formatDateInputDisplay,
  getMyTasksItems,
  getRecentScheduleItems,
} from '../services/taskApi.js';

const PRESET_COVERS = [
  {
    label: 'Studio Minimal',
    url: 'https://images.unsplash.com/photo-1497215728101-856f4ea42174?auto=format&fit=crop&w=720&q=80',
  },
  {
    label: 'Architecture',
    url: 'https://images.unsplash.com/photo-1503387762-592deb58ef4e?auto=format&fit=crop&w=720&q=80',
  },
  {
    label: 'Mobile Workspace',
    url: 'https://images.unsplash.com/photo-1522202176988-66273c2fd55f?auto=format&fit=crop&w=720&q=80',
  },
  {
    label: 'Design Tokens',
    url: 'https://images.unsplash.com/photo-1507238691740-187a5b1d37b8?auto=format&fit=crop&w=720&q=80',
  },
];

const RING_CIRCUMFERENCE = 97.4;

function resolveCardTone(project) {
  const tone = String(project?.statusTone || '').toLowerCase();
  const status = String(project?.status || '').toLowerCase();
  if (tone === 'amber' || status.includes('risk') || status.includes('review') || status.includes('attention')) {
    return 'amber';
  }
  if (tone === 'neutral' || status.includes('progress') || status.includes('planning') || status.includes('prep')) {
    return 'indigo';
  }
  if (status.includes('track') || tone === 'green') {
    return 'green';
  }
  return 'indigo';
}

function CircularProgressRing({ pct, tone }) {
  const safePct = Math.max(0, Math.min(100, Number(pct) || 0));
  const offset = (RING_CIRCUMFERENCE * (1 - safePct / 100)).toFixed(1);
  return (
    <div className="bento-ring-wrap" aria-label={`${safePct}% complete`}>
      <svg className="bento-ring-svg" viewBox="0 0 36 36" aria-hidden="true">
        <circle className="bento-ring-track" cx="18" cy="18" fill="none" r="15.5" strokeWidth="3" />
        <circle
          className={`bento-ring-fill is-${tone}`}
          cx="18"
          cy="18"
          fill="none"
          r="15.5"
          strokeDasharray={RING_CIRCUMFERENCE}
          strokeDashoffset={offset}
          strokeLinecap="round"
          strokeWidth="3"
        />
      </svg>
      <span className="bento-ring-label tabular-nums">{safePct}%</span>
    </div>
  );
}

export function ProjectsDashboard({
  workspace,
  members: orgMembers = [],
  currentUser = null,
  onOpenProject,
  onOpenLaunchChecklist,
  onCreateHq,
  onUpdateHq,
  onDeleteHq,
  onCreateProject,
  onUpdateProject,
  onDeleteProject,
  onTogglePinProject,
  onReorderProjects,
  onSelectNav,
}) {
  const [viewMode, setViewMode] = useState('grid'); // 'grid' | 'list'
  const [hqFilter, setHqFilter] = useState(() => {
    const list = Array.isArray(workspace.headquarters) ? workspace.headquarters : null;
    if (!list) return 'pinned';
    return list.some((h) => h.pinned !== false) ? 'pinned' : 'all';
  });
  const [statusFilter, setStatusFilter] = useState('all'); // 'all' | 'green' | 'indigo' | 'amber'
  const [projectFilterQuery, setProjectFilterQuery] = useState('');
  const [filterMenuOpen, setFilterMenuOpen] = useState(false);

  const [routineStreak, setRoutineStreak] = useState(() => computeRoutinesStreak());

  const [showNewModal, setShowNewModal] = useState(false);
  const [hqModalState, setHqModalState] = useState(null); // { mode: 'create' } | { mode: 'edit', hq }
  const [hqForm, setHqForm] = useState({
    title: '',
    badge: 'Company-wide',
    description: '',
    announcement: '',
    pinned: true,
  });
  const [openHqMenuId, setOpenHqMenuId] = useState(null);

  const [newTitle, setNewTitle] = useState('');
  const [newDesc, setNewDesc] = useState('');
  const [newCoverImage, setNewCoverImage] = useState('');
  const [openMenuProjectId, setOpenMenuProjectId] = useState(null);
  const [projectToDelete, setProjectToDelete] = useState(null);
  const [editingProject, setEditingProject] = useState(null);
  const [editProjectForm, setEditProjectForm] = useState({
    title: '',
    description: '',
    status: 'In Progress',
    statusTone: 'green',
    coverImage: '',
  });

  const [draggedProjectId, setDraggedProjectId] = useState(null);
  const [dropTarget, setDropTarget] = useState(null);
  const [dropSection, setDropSection] = useState(null);
  const [justMovedProjectId, setJustMovedProjectId] = useState(null);
  const draggedProjectIdRef = useRef(null);
  const justDraggedRef = useRef(false);
  const movePulseTimerRef = useRef(null);
  const filterWrapRef = useRef(null);

  const allProjects = workspace.projects || [];
  const myTasksSummary = useMemo(
    () =>
      getMyTasksItems({
        projects: allProjects,
        members: orgMembers,
        currentUser,
        userProfile: workspace.userProfile,
        userName: workspace.userName,
        dateScope: 'today_yesterday',
        assigneeScope: 'mine',
      }).summary,
    [allProjects, orgMembers, currentUser, workspace.userProfile, workspace.userName]
  );

  const recentSchedules = useMemo(() => getRecentScheduleItems(workspace), [workspace]);

  const workspaceTotals = useMemo(() => {
    let totalDocs = 0;
    let totalSchedules = (workspace.globalScheduleEvents || []).length;
    for (const proj of allProjects) {
      totalDocs += countProjectDocs(proj).total;
      const s = countProjectSchedule(proj);
      totalSchedules += s.total + s.datedTodos;
    }
    return { totalDocs, totalSchedules };
  }, [allProjects, workspace.globalScheduleEvents]);

  const filteredProjects = useMemo(() => {
    const q = projectFilterQuery.trim().toLowerCase();
    return allProjects.filter((p) => {
      if (statusFilter !== 'all' && resolveCardTone(p) !== statusFilter) {
        return false;
      }
      if (q) {
        const matchTitle = String(p.title || '').toLowerCase().includes(q);
        const matchDesc = String(p.description || '').toLowerCase().includes(q);
        if (!matchTitle && !matchDesc) return false;
      }
      return true;
    });
  }, [allProjects, statusFilter, projectFilterQuery]);

  const pinnedProjects = filteredProjects.filter((p) => p.pinned);
  const unpinnedProjects = filteredProjects.filter((p) => !p.pinned);

  const headquartersList = useMemo(() => {
    const raw = Array.isArray(workspace.headquarters)
      ? workspace.headquarters
      : [buildDefaultHq(workspace.workspaceName, workspace.announcement)];
    return raw.map((hq, idx) => ({
      ...hq,
      pinned: hq.pinned !== undefined ? Boolean(hq.pinned) : idx === 0,
    }));
  }, [workspace.headquarters, workspace.workspaceName, workspace.announcement]);

  const displayedHqs = useMemo(() => {
    if (hqFilter === 'pinned') {
      return headquartersList.filter((hq) => hq.pinned);
    }
    return headquartersList;
  }, [headquartersList, hqFilter]);

  const displayNameRaw =
    workspace.userProfile?.name || workspace.userName || currentUser?.name || 'Nitesh';
  const firstName = String(displayNameRaw).trim().split(/\s+/)[0] || 'Nitesh';
  const todayLabel = useMemo(
    () =>
      new Date().toLocaleDateString('en-US', {
        weekday: 'long',
        month: 'short',
        day: 'numeric',
      }),
    []
  );

  useEffect(() => {
    let cancelled = false;
    fetchRemoteRoutines().then((remote) => {
      if (cancelled) return;
      if (Array.isArray(remote) && remote.length > 0) {
        setRoutineStreak(computeRoutinesStreak(remote));
      }
    });
    return () => {
      cancelled = true;
    };
  }, []);

  useEffect(() => {
    function handleDocumentClick(e) {
      setOpenMenuProjectId(null);
      setOpenHqMenuId(null);
      if (filterWrapRef.current && !filterWrapRef.current.contains(e.target)) {
        setFilterMenuOpen(false);
      }
    }
    function handleKeyDown(e) {
      if (e.key === 'Escape') {
        setOpenMenuProjectId(null);
        setOpenHqMenuId(null);
        setFilterMenuOpen(false);
        setShowNewModal(false);
        setHqModalState(null);
        setProjectToDelete(null);
        setEditingProject(null);
      }
    }
    document.addEventListener('click', handleDocumentClick);
    document.addEventListener('keydown', handleKeyDown);
    return () => {
      document.removeEventListener('click', handleDocumentClick);
      document.removeEventListener('keydown', handleKeyDown);
      if (movePulseTimerRef.current) clearTimeout(movePulseTimerRef.current);
    };
  }, []);

  function pulseMovedProject(projectId) {
    setJustMovedProjectId(projectId);
    if (movePulseTimerRef.current) clearTimeout(movePulseTimerRef.current);
    movePulseTimerRef.current = setTimeout(() => {
      setJustMovedProjectId(null);
    }, 650);
  }

  function clearDragState() {
    draggedProjectIdRef.current = null;
    setDraggedProjectId(null);
    setDropTarget(null);
    setDropSection(null);
  }

  function handleProjectDragStart(e, projectId) {
    if (e.target?.closest?.('input, textarea, select, .dropdown-menu')) {
      e.preventDefault();
      return;
    }
    setOpenMenuProjectId(null);
    draggedProjectIdRef.current = projectId;
    setDraggedProjectId(projectId);
    justDraggedRef.current = true;
    if (e.dataTransfer) {
      e.dataTransfer.effectAllowed = 'move';
      e.dataTransfer.setData('text/plain', projectId);
    }
  }

  function computeDropPosition(e) {
    const rect = e.currentTarget.getBoundingClientRect();
    if (viewMode === 'list') {
      return e.clientY < rect.top + rect.height / 2 ? 'before' : 'after';
    }
    return e.clientX < rect.left + rect.width / 2 ? 'before' : 'after';
  }

  function handleProjectDragOver(e, targetProjectId) {
    const activeDragId = draggedProjectIdRef.current || draggedProjectId;
    if (!activeDragId) return;
    e.preventDefault();
    e.stopPropagation();
    if (e.dataTransfer) e.dataTransfer.dropEffect = 'move';
    setDropSection(null);
    if (activeDragId === targetProjectId) {
      if (dropTarget) setDropTarget(null);
      return;
    }
    const position = computeDropPosition(e);
    if (!dropTarget || dropTarget.projectId !== targetProjectId || dropTarget.position !== position) {
      setDropTarget({ projectId: targetProjectId, position });
    }
  }

  function handleProjectDrop(e, targetProject) {
    e.preventDefault();
    e.stopPropagation();
    const sourceId =
      draggedProjectIdRef.current || draggedProjectId || e.dataTransfer?.getData('text/plain');
    const position = computeDropPosition(e);
    clearDragState();
    setTimeout(() => {
      justDraggedRef.current = false;
    }, 0);
    if (!sourceId || sourceId === targetProject.id) return;
    onReorderProjects?.(sourceId, targetProject.id, position, Boolean(targetProject.pinned));
    pulseMovedProject(sourceId);
  }

  function handleSectionDragOver(e, sectionKey) {
    const activeDragId = draggedProjectIdRef.current || draggedProjectId;
    if (!activeDragId) return;
    e.preventDefault();
    if (e.dataTransfer) e.dataTransfer.dropEffect = 'move';
    if (dropSection !== sectionKey) setDropSection(sectionKey);
  }

  function handleSectionDrop(e, targetPinned) {
    const activeDragId =
      draggedProjectIdRef.current || draggedProjectId || e.dataTransfer?.getData('text/plain');
    if (!activeDragId) return;
    e.preventDefault();
    clearDragState();
    setTimeout(() => {
      justDraggedRef.current = false;
    }, 0);
    onReorderProjects?.(activeDragId, null, 'after', targetPinned);
    pulseMovedProject(activeDragId);
  }

  function handleProjectDragEnd() {
    clearDragState();
    setTimeout(() => {
      justDraggedRef.current = false;
    }, 60);
  }

  function handleReorderKeyDown(e, project, groupList) {
    const isPrev = e.key === 'ArrowLeft' || e.key === 'ArrowUp';
    const isNext = e.key === 'ArrowRight' || e.key === 'ArrowDown';
    if (!isPrev && !isNext) return;
    e.preventDefault();
    e.stopPropagation();
    const idx = groupList.findIndex((p) => p.id === project.id);
    if (idx === -1) return;
    if (isPrev && idx > 0) {
      onReorderProjects?.(project.id, groupList[idx - 1].id, 'before', Boolean(project.pinned));
      pulseMovedProject(project.id);
    } else if (isNext && idx < groupList.length - 1) {
      onReorderProjects?.(project.id, groupList[idx + 1].id, 'after', Boolean(project.pinned));
      pulseMovedProject(project.id);
    }
  }

  function openCreateHqModal() {
    setHqForm({
      title: '',
      badge: 'Company-wide',
      description: '',
      announcement: '',
      pinned: true,
    });
    setHqModalState({ mode: 'create' });
  }

  function openEditHqModal(hq) {
    setHqForm({
      title: hq.title || '',
      badge: hq.badge || 'Company-wide',
      description: hq.description || '',
      announcement: hq.announcement || '',
      pinned: hq.pinned !== false,
    });
    setHqModalState({ mode: 'edit', hq });
  }

  function handleHqSubmit(e) {
    e.preventDefault();
    if (!hqForm.title.trim()) return;
    const payload = {
      title: hqForm.title.trim(),
      badge: hqForm.badge.trim() || 'Company-wide',
      description: hqForm.description.trim(),
      announcement: hqForm.announcement.trim(),
      pinned: Boolean(hqForm.pinned),
    };
    if (hqModalState?.mode === 'edit' && hqModalState.hq) {
      onUpdateHq?.(hqModalState.hq.id, payload);
    } else {
      onCreateHq?.(payload);
    }
    setHqModalState(null);
  }

  function handleCreateSubmit(e) {
    e.preventDefault();
    if (!newTitle.trim()) return;
    onCreateProject({
      title: newTitle.trim(),
      description: newDesc.trim() || 'Calm, focused project workspace for your team.',
      coverImage: newCoverImage.trim(),
    });
    setNewTitle('');
    setNewDesc('');
    setNewCoverImage('');
    setShowNewModal(false);
  }

  function handleImageUpload(e, isProjectEdit = false) {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        if (isProjectEdit) {
          setEditProjectForm((prev) => ({ ...prev, coverImage: reader.result }));
        } else {
          setNewCoverImage(reader.result);
        }
      }
    };
    reader.readAsDataURL(file);
  }

  function openEditProjectModal(project) {
    setEditingProject(project);
    setEditProjectForm({
      title: project.title || '',
      description: project.description || '',
      status: project.status || 'In Progress',
      statusTone: project.statusTone || 'green',
      coverImage: project.coverImage || '',
    });
  }

  function handleEditProjectSubmit(e) {
    e.preventDefault();
    if (!editingProject || !editProjectForm.title.trim()) return;
    onUpdateProject?.(editingProject.id, {
      title: editProjectForm.title.trim(),
      description: editProjectForm.description.trim(),
      status: editProjectForm.status,
      statusTone: editProjectForm.statusTone,
      coverImage: editProjectForm.coverImage.trim(),
    });
    setEditingProject(null);
  }

  function renderProjectCard(project, groupList) {
    const stats = countProjectTodos(project);
    const docStats = countProjectDocs(project);
    const schedStats = countProjectSchedule(project);
    const schedTotal = schedStats.upcoming + schedStats.datedTodos;
    const tone = resolveCardTone(project);

    const members = (project.members || [])
      .map((id) => orgMembers.find((m) => m.id === id))
      .filter(Boolean);
    const visibleMembers = members.slice(0, 3);
    const extraCount = Math.max(0, members.length - 3);

    const isDragging = draggedProjectId === project.id;
    const isDropBefore =
      dropTarget?.projectId === project.id && dropTarget?.position === 'before';
    const isDropAfter =
      dropTarget?.projectId === project.id && dropTarget?.position === 'after';
    const isJustMoved = justMovedProjectId === project.id;
    const canDrag = allProjects.length > 1;

    let cardClass = `bento-card bento-project-card ${viewMode === 'list' ? 'is-list-mode' : ''}`;
    if (openMenuProjectId === project.id) cardClass += ' is-menu-open';
    if (isDragging) cardClass += ' is-dragging';
    if (isDropBefore) cardClass += viewMode === 'list' ? ' drop-before-row' : ' drop-before-col';
    if (isDropAfter) cardClass += viewMode === 'list' ? ' drop-after-row' : ' drop-after-col';
    if (isJustMoved) cardClass += ' is-just-moved';

    return (
      <article
        key={project.id}
        className={cardClass}
        draggable={canDrag}
        tabIndex={0}
        onDragStart={(e) => handleProjectDragStart(e, project.id)}
        onDragOver={(e) => handleProjectDragOver(e, project.id)}
        onDrop={(e) => handleProjectDrop(e, project)}
        onDragEnd={handleProjectDragEnd}
        onClick={() => {
          if (justDraggedRef.current) return;
          onOpenProject(project.id, 'hub');
        }}
        onKeyDown={(e) => {
          if (e.target !== e.currentTarget) return;
          if (e.key === 'Enter' || e.key === ' ') {
            e.preventDefault();
            onOpenProject(project.id, 'hub');
          }
        }}
      >
        {/* Top Pastel Gradient Header */}
        <div className={`bento-project-banner is-${tone}`}>
          {project.coverImage && (
            <img
              className="bento-project-banner-cover"
              src={project.coverImage}
              alt=""
              loading="lazy"
              draggable={false}
            />
          )}

          <div className="bento-project-banner-left">
            <span className={`bento-status-pill is-${tone}`}>{project.status || 'Active'}</span>
          </div>

          <div className="bento-project-banner-right">
            <div
              className="bento-card-hover-controls"
              onClick={(e) => e.stopPropagation()}
            >
              {canDrag && (
                <button
                  type="button"
                  className="bento-mini-icon-btn"
                  title="Drag to reorder (or press arrow keys)"
                  aria-label={`Reorder ${project.title}`}
                  onClick={(e) => e.stopPropagation()}
                  onKeyDown={(e) => handleReorderKeyDown(e, project, groupList)}
                >
                  <span className="material-symbols-outlined" style={{ fontSize: 15 }}>
                    drag_indicator
                  </span>
                </button>
              )}

              <button
                type="button"
                className={`bento-mini-icon-btn ${project.pinned ? 'is-active' : ''}`}
                title={project.pinned ? 'Unpin project' : 'Pin project'}
                aria-label={project.pinned ? `Unpin ${project.title}` : `Pin ${project.title}`}
                onClick={() => {
                  setOpenMenuProjectId(null);
                  onTogglePinProject?.(project.id);
                }}
              >
                <span
                  className="material-symbols-outlined"
                  style={{
                    fontSize: 15,
                    fontVariationSettings: project.pinned ? "'FILL' 1" : "'FILL' 0",
                  }}
                >
                  push_pin
                </span>
              </button>

              <div style={{ position: 'relative' }}>
                <button
                  type="button"
                  className="bento-mini-icon-btn"
                  title="Project options"
                  aria-label={`Options for ${project.title}`}
                  aria-expanded={openMenuProjectId === project.id}
                  onClick={() =>
                    setOpenMenuProjectId((id) => (id === project.id ? null : project.id))
                  }
                >
                  <span className="material-symbols-outlined" style={{ fontSize: 16 }}>
                    more_horiz
                  </span>
                </button>

                {openMenuProjectId === project.id && (
                  <div
                    className="dropdown-menu"
                    style={{
                      position: 'absolute',
                      right: 0,
                      top: 'calc(100% + 4px)',
                      minWidth: 195,
                      zIndex: 35,
                    }}
                  >
                    <button
                      type="button"
                      className="dropdown-item"
                      onClick={() => {
                        setOpenMenuProjectId(null);
                        onTogglePinProject?.(project.id);
                      }}
                    >
                      <span className="material-symbols-outlined" style={{ fontSize: 16 }}>
                        push_pin
                      </span>
                      {project.pinned ? 'Unpin Project' : 'Pin to Top'}
                    </button>
                    <button
                      type="button"
                      className="dropdown-item"
                      onClick={() => {
                        setOpenMenuProjectId(null);
                        openEditProjectModal(project);
                      }}
                    >
                      <span className="material-symbols-outlined" style={{ fontSize: 16 }}>
                        edit
                      </span>
                      Edit Project Details
                    </button>
                    <button
                      type="button"
                      className="dropdown-item"
                      style={{ color: 'var(--error)' }}
                      onClick={() => {
                        setOpenMenuProjectId(null);
                        setProjectToDelete(project);
                      }}
                    >
                      <span className="material-symbols-outlined" style={{ fontSize: 16 }}>
                        delete
                      </span>
                      Move to Trash (30 days)
                    </button>
                  </div>
                )}
              </div>
            </div>

            <CircularProgressRing pct={stats.pct} tone={tone} />
          </div>
        </div>

        {/* Card Body */}
        <div className="bento-project-body">
          <div className="bento-project-copy">
            <h4 className="bento-project-title" title={project.title}>
              {project.title}
            </h4>
            <p className="bento-project-desc" title={project.description}>
              {project.description}
            </p>
          </div>

          <div className="bento-project-foot">
            <div
              className="bento-project-stats"
              onClick={(e) => e.stopPropagation()}
              role="group"
              aria-label={`${project.title} tools`}
            >
              <button
                type="button"
                className="bento-stat-link"
                onClick={() => onOpenProject(project.id, 'todos')}
                title="Open To-dos"
              >
                <span className="material-symbols-outlined" style={{ fontSize: 15 }}>
                  check_circle
                </span>
                <span className="tabular-nums">{stats.total}</span>
              </button>

              <button
                type="button"
                className="bento-stat-link"
                onClick={() => onOpenProject(project.id, 'docs')}
                title="Open Docs & Files"
              >
                <span className="material-symbols-outlined" style={{ fontSize: 15 }}>
                  description
                </span>
                <span className="tabular-nums">{docStats.total}</span>
              </button>

              <button
                type="button"
                className="bento-stat-link"
                onClick={() => onOpenProject(project.id, 'schedule')}
                title="Open Schedule"
              >
                <span className="material-symbols-outlined" style={{ fontSize: 15 }}>
                  event
                </span>
                <span className="tabular-nums">{schedTotal}</span>
              </button>
            </div>

            <div className="bento-avatar-stack">
              {visibleMembers.map((m) => (
                <span
                  key={m.id}
                  className="bento-avatar-chip"
                  style={{ background: m.color }}
                  title={m.name}
                >
                  {m.initials}
                </span>
              ))}
              {extraCount > 0 && <span className="bento-avatar-chip is-more">+{extraCount}</span>}
            </div>
          </div>
        </div>
      </article>
    );
  }

  const nextGlobalEventTitle =
    recentSchedules[0]?.title || null;

  return (
    <div className="bento-dashboard">
      {/* 1. Welcome Back & Recent Schedules Hero Card */}
      <section className="bento-card bento-hero-card">
        <div className="bento-hero-top">
          <div className="bento-hero-left">
            <div>
              <p className="bento-hero-kicker">
                {todayLabel} • {workspace.workspaceName}
              </p>
              <h1 className="bento-hero-title">Welcome back, {firstName}</h1>
            </div>

            <div className="bento-stats-pills">
              <button
                type="button"
                className="bento-stat-pill"
                onClick={() => onSelectNav?.('my-tasks')}
                title="Open My Tasks (Today & Yesterday)"
              >
                <span className="bento-pill-dot is-indigo" />
                <span className="tabular-nums">{myTasksSummary.pending} Pending Tasks</span>
              </button>

              <span className="bento-stat-pill is-static">
                <span className="bento-pill-dot is-emerald" />
                <span className="tabular-nums">{allProjects.length} Active Projects</span>
              </span>

              <button
                type="button"
                className="bento-stat-pill is-streak"
                onClick={() => onSelectNav?.('routines')}
                title="Open Monthly Routine Checklist"
              >
                <span
                  className="material-symbols-outlined"
                  style={{
                    fontSize: 16,
                    color: '#684000',
                    fontVariationSettings: "'FILL' 1",
                  }}
                >
                  local_fire_department
                </span>
                <span className="tabular-nums">{routineStreak}-day Streak</span>
              </button>
            </div>
          </div>

          <div className="bento-hero-actions">
            <button
              type="button"
              className="bento-btn-primary"
              onClick={() => setShowNewModal(true)}
            >
              <span className="material-symbols-outlined" style={{ fontSize: 18 }}>
                add
              </span>
              <span>New Project</span>
            </button>

            <button
              type="button"
              className="bento-btn-secondary"
              onClick={openCreateHqModal}
              title="Create a new Headquarters space"
            >
              <span
                className="material-symbols-outlined"
                style={{ fontSize: 18, color: '#464555' }}
              >
                corporate_fare
              </span>
              <span>New HQ</span>
            </button>
          </div>
        </div>

        {/* Recent Schedules Bar */}
        <div className="bento-schedules-bar">
          <div className="bento-schedules-hdr">
            <span className="bento-schedules-kicker">RECENT SCHEDULES</span>
            <button
              type="button"
              className="bento-schedules-month-link"
              onClick={() => onSelectNav?.('schedule')}
            >
              This Month
            </button>
          </div>

          <div className="bento-schedules-row">
            {recentSchedules.slice(0, 5).map((ev) => (
              <button
                key={ev.id}
                type="button"
                className="bento-schedule-chip"
                onClick={() =>
                  ev.projectId
                    ? onOpenProject(ev.projectId, 'schedule')
                    : onSelectNav?.('schedule')
                }
                title={`${ev.projectTitle} • ${ev.title}`}
              >
                <span className="bento-schedule-chip-date">
                  {formatDateInputDisplay(ev.startDate) || 'Upcoming'}
                  {ev.time ? ` • ${ev.time}` : ''}
                </span>
                <span className="bento-schedule-chip-title">{ev.title}</span>
              </button>
            ))}

            <button
              type="button"
              className="bento-schedule-viewall"
              onClick={() => onSelectNav?.('schedule')}
            >
              <span className="bento-schedule-viewall-top">
                <span>View All</span>
                <span className="material-symbols-outlined" style={{ fontSize: 12 }}>
                  arrow_forward
                </span>
              </span>
              <span className="bento-schedule-viewall-sub">See all schedules</span>
            </button>
          </div>
        </div>
      </section>

      {/* 2. Multi-Headquarters Section */}
      {headquartersList.length > 0 && (
        <section className="bento-section">
        <div className="bento-section-header">
          <div>
            <h2 className="bento-section-title">Headquarters</h2>
            <p className="bento-section-sub">
              Jump into company-wide announcements, discussions, and shared resources across your HQs.
            </p>
          </div>

          <div className="bento-section-controls">
            <div className="bento-segmented" role="group" aria-label="Headquarters filter">
              <button
                type="button"
                className={`bento-seg-btn ${hqFilter === 'pinned' ? 'is-active' : ''}`}
                onClick={() => setHqFilter('pinned')}
              >
                Pinned HQ&apos;s
              </button>
              <button
                type="button"
                className={`bento-seg-btn ${hqFilter === 'all' ? 'is-active' : ''}`}
                onClick={() => setHqFilter('all')}
              >
                All HQ&apos;s
              </button>
            </div>

            <button
              type="button"
              className="bento-btn-primary is-sm"
              onClick={openCreateHqModal}
            >
              <span className="material-symbols-outlined" style={{ fontSize: 16 }}>
                add
              </span>
              <span>New HQ</span>
            </button>
          </div>
        </div>

        {displayedHqs.length === 0 ? (
          <div className="bento-card bento-empty-hq">
            <p className="bento-section-sub" style={{ margin: 0 }}>
              {hqFilter === 'pinned'
                ? 'No pinned Headquarters yet.'
                : 'No Headquarters spaces created yet.'}
            </p>
            <div style={{ display: 'flex', gap: 8 }}>
              {hqFilter === 'pinned' && headquartersList.length > 0 && (
                <button
                  type="button"
                  className="bento-btn-secondary"
                  onClick={() => setHqFilter('all')}
                >
                  View All HQ&apos;s
                </button>
              )}
              <button type="button" className="bento-btn-primary" onClick={openCreateHqModal}>
                Create HQ
              </button>
            </div>
          </div>
        ) : (
          <div className="bento-grid-3">
            {displayedHqs.map((hq) => (
              <article key={hq.id} className="bento-card bento-hq-card" aria-label={hq.title}>
                <div className="bento-hq-top">
                  <div className="bento-hq-title-row">
                    <div className="bento-hq-title-group">
                      <h3 className="bento-hq-title" title={hq.title}>
                        {hq.title}
                      </h3>
                      {hq.pinned && (
                        <span className="bento-hq-pinned-pill">
                          <span
                            className="material-symbols-outlined"
                            style={{
                              fontSize: 12,
                              fontVariationSettings: "'FILL' 1",
                            }}
                          >
                            push_pin
                          </span>
                          <span>Pinned</span>
                        </span>
                      )}
                    </div>

                    <div
                      style={{ position: 'relative' }}
                      onClick={(e) => e.stopPropagation()}
                    >
                      <button
                        type="button"
                        className="bento-hq-more-btn"
                        aria-label={`Options for ${hq.title}`}
                        aria-expanded={openHqMenuId === hq.id}
                        onClick={() =>
                          setOpenHqMenuId((curr) => (curr === hq.id ? null : hq.id))
                        }
                      >
                        <span className="material-symbols-outlined" style={{ fontSize: 18 }}>
                          more_horiz
                        </span>
                      </button>

                      {openHqMenuId === hq.id && (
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
                              setOpenHqMenuId(null);
                              onUpdateHq?.(hq.id, { pinned: !hq.pinned });
                            }}
                          >
                            <span className="material-symbols-outlined" style={{ fontSize: 16 }}>
                              push_pin
                            </span>
                            {hq.pinned ? 'Unpin HQ' : 'Pin HQ'}
                          </button>
                          <button
                            type="button"
                            className="dropdown-item"
                            onClick={() => {
                              setOpenHqMenuId(null);
                              openEditHqModal(hq);
                            }}
                          >
                            <span className="material-symbols-outlined" style={{ fontSize: 16 }}>
                              edit
                            </span>
                            Edit Headquarters
                          </button>
                          <button
                            type="button"
                            className="dropdown-item"
                            style={{ color: 'var(--error)' }}
                            onClick={() => {
                              setOpenHqMenuId(null);
                              onDeleteHq?.(hq.id);
                            }}
                          >
                            <span className="material-symbols-outlined" style={{ fontSize: 16 }}>
                              delete
                            </span>
                            Remove Headquarters
                          </button>
                        </div>
                      )}
                    </div>
                  </div>

                  {/* Announcement Callout */}
                  <button
                    type="button"
                    className="bento-hq-announcement"
                    onClick={() => openEditHqModal(hq)}
                    title="Click to update announcement"
                  >
                    <span
                      className="material-symbols-outlined"
                      style={{ fontSize: 18, color: '#3525cd', marginTop: 1, flexShrink: 0 }}
                    >
                      campaign
                    </span>
                    <div className="bento-hq-announcement-copy">
                      <div className="bento-hq-announcement-label">Announcement</div>
                      <div className="bento-hq-announcement-text">
                        {hq.announcement || workspace.announcement || 'No announcements yet.'}
                      </div>
                    </div>
                  </button>

                  {/* 2x2 HQ Tools Grid */}
                  <div className="bento-hq-tools-grid">
                    <button
                      type="button"
                      className="bento-hq-tool-tile"
                      onClick={() => onSelectNav?.('pings')}
                    >
                      <div className="bento-hq-tool-top">
                        <span
                          className="material-symbols-outlined"
                          style={{ fontSize: 18, color: '#684000' }}
                        >
                          forum
                        </span>
                        <span className="bento-hq-tool-count tabular-nums">
                          {hq.campfireCount ?? 0}
                        </span>
                      </div>
                      <span className="bento-hq-tool-name">Campfire</span>
                    </button>

                    <button
                      type="button"
                      className="bento-hq-tool-tile"
                      onClick={() => onSelectNav?.('hey')}
                    >
                      <div className="bento-hq-tool-top">
                        <span
                          className="material-symbols-outlined"
                          style={{ fontSize: 18, color: '#3525cd' }}
                        >
                          article
                        </span>
                        <span className="bento-hq-tool-count tabular-nums">
                          {hq.messageCount ?? (hq.announcement ? 1 : 0)}
                        </span>
                      </div>
                      <span className="bento-hq-tool-name">Message Board</span>
                    </button>

                    <button
                      type="button"
                      className="bento-hq-tool-tile"
                      onClick={() => onSelectNav?.('activity')}
                    >
                      <div className="bento-hq-tool-top">
                        <span
                          className="material-symbols-outlined"
                          style={{ fontSize: 18, color: '#006c49' }}
                        >
                          folder_open
                        </span>
                        <span className="bento-hq-tool-count tabular-nums">
                          {hq.docsCount ?? workspaceTotals.totalDocs}
                        </span>
                      </div>
                      <span className="bento-hq-tool-name">Docs</span>
                    </button>

                    <button
                      type="button"
                      className="bento-hq-tool-tile"
                      onClick={() => onSelectNav?.('schedule')}
                    >
                      <div className="bento-hq-tool-top">
                        <span
                          className="material-symbols-outlined"
                          style={{ fontSize: 18, color: '#464555' }}
                        >
                          calendar_today
                        </span>
                        <span className="bento-hq-tool-count tabular-nums">
                          {hq.scheduleCount ?? workspaceTotals.totalSchedules}
                        </span>
                      </div>
                      <span className="bento-hq-tool-name">Schedule</span>
                    </button>
                  </div>
                </div>

                <div className="bento-hq-foot">
                  <span className="bento-hq-foot-label">Upcoming Event</span>
                  <span className="bento-hq-foot-value">
                    {hq.upcomingEvent || nextGlobalEventTitle || hq.badge || 'Company-wide'}
                  </span>
                </div>
              </article>
            ))}
          </div>
        )}
        </section>
      )}

      {/* 3. Teams & Projects Section */}
      <section className="bento-section">
        <div className="bento-section-header">
          <div>
            <h2 className="bento-section-title">Teams &amp; Projects</h2>
            <p className="bento-section-sub">
              Track active initiatives, milestones, and team ownership across {workspace.workspaceName}.
            </p>
          </div>

          <div className="bento-section-controls">
            <div className="bento-segmented" role="group" aria-label="Project layout">
              <button
                type="button"
                className={`bento-seg-btn ${viewMode === 'grid' ? 'is-active' : ''}`}
                onClick={() => setViewMode('grid')}
                aria-pressed={viewMode === 'grid'}
              >
                <span className="material-symbols-outlined" style={{ fontSize: 16 }}>
                  dashboard
                </span>
                <span>Bento Grid</span>
              </button>
              <button
                type="button"
                className={`bento-seg-btn ${viewMode === 'list' ? 'is-active' : ''}`}
                onClick={() => setViewMode('list')}
                aria-pressed={viewMode === 'list'}
              >
                <span className="material-symbols-outlined" style={{ fontSize: 16 }}>
                  view_list
                </span>
                <span>Compact List</span>
              </button>
            </div>

            <div style={{ position: 'relative' }} ref={filterWrapRef}>
              <button
                type="button"
                className={`bento-filter-btn ${
                  statusFilter !== 'all' || projectFilterQuery.trim() ? 'is-active' : ''
                }`}
                onClick={(e) => {
                  e.stopPropagation();
                  setFilterMenuOpen((o) => !o);
                }}
              >
                <span className="material-symbols-outlined" style={{ fontSize: 16, color: '#464555' }}>
                  filter_list
                </span>
                <span>Filter</span>
              </button>

              {filterMenuOpen && (
                <div
                  className="dropdown-menu bento-filter-popover"
                  onClick={(e) => e.stopPropagation()}
                >
                  <div className="bento-filter-search-wrap">
                    <input
                      type="text"
                      placeholder="Filter projects..."
                      value={projectFilterQuery}
                      onChange={(e) => setProjectFilterQuery(e.target.value)}
                    />
                  </div>
                  <div className="bento-filter-chips">
                    {[
                      { id: 'all', label: 'All' },
                      { id: 'green', label: 'On Track' },
                      { id: 'indigo', label: 'In Progress' },
                      { id: 'amber', label: 'At Risk' },
                    ].map((opt) => (
                      <button
                        key={opt.id}
                        type="button"
                        className={`bento-filter-chip ${statusFilter === opt.id ? 'is-active' : ''}`}
                        onClick={() => setStatusFilter(opt.id)}
                      >
                        {opt.label}
                      </button>
                    ))}
                  </div>
                </div>
              )}
            </div>
          </div>
        </div>

        {/* Pinned Group */}
        {pinnedProjects.length > 0 && (
          <div className="bento-projects-group">
            <div className="bento-group-heading">
              <span
                className="material-symbols-outlined"
                style={{ fontSize: 16, color: '#3525cd', fontVariationSettings: "'FILL' 1" }}
              >
                push_pin
              </span>
              <h3>PINNED</h3>
            </div>

            <div
              className={`${viewMode === 'grid' ? 'bento-grid-3' : 'bento-list-stack'} ${
                dropSection === 'pinned' ? 'is-section-drop-target' : ''
              }`}
              onDragOver={(e) => handleSectionDragOver(e, 'pinned')}
              onDrop={(e) => handleSectionDrop(e, true)}
            >
              {pinnedProjects.map((project) => renderProjectCard(project, pinnedProjects))}
            </div>
          </div>
        )}

        {/* Active Projects Group */}
        <div className="bento-projects-group">
          <div className="bento-group-heading">
            <span className="material-symbols-outlined" style={{ fontSize: 16, color: '#006c49' }}>
              bolt
            </span>
            <h3>ACTIVE PROJECTS</h3>
          </div>

          <div
            className={`${viewMode === 'grid' ? 'bento-grid-3' : 'bento-list-stack'} ${
              dropSection === 'unpinned' ? 'is-section-drop-target' : ''
            }`}
            onDragOver={(e) => handleSectionDragOver(e, 'unpinned')}
            onDrop={(e) => handleSectionDrop(e, false)}
          >
            {unpinnedProjects.map((project) => renderProjectCard(project, unpinnedProjects))}

            <button
              type="button"
              className={`bento-card bento-new-project-tile ${
                viewMode === 'list' ? 'is-list-mode' : ''
              }`}
              onClick={() => setShowNewModal(true)}
            >
              <div className="bento-new-project-icon">
                <span className="material-symbols-outlined" style={{ fontSize: 24 }}>
                  add
                </span>
              </div>
              <div className="bento-new-project-copy">
                <p className="bento-new-project-title">+ New Project</p>
                <p className="bento-new-project-sub">
                  Start from a template or blank workspace
                </p>
              </div>
            </button>
          </div>
        </div>
      </section>

      {/* Create / Edit Headquarters Modal */}
      {hqModalState && (
        <div className="modal-backdrop" onClick={() => setHqModalState(null)} role="dialog" aria-modal="true">
          <div className="modal-panel" style={{ maxWidth: 500 }} onClick={(e) => e.stopPropagation()}>
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 14 }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                <span className="material-symbols-outlined" style={{ fontSize: 22, color: '#4f46e5' }}>
                  corporate_fare
                </span>
                <h2 style={{ margin: 0, fontSize: '1.25rem', fontWeight: 700 }}>
                  {hqModalState.mode === 'edit' ? 'Edit Headquarters' : 'Create Headquarters'}
                </h2>
              </div>
              <button
                type="button"
                className="icon-circle-btn"
                onClick={() => setHqModalState(null)}
                aria-label="Close"
              >
                <span className="material-symbols-outlined" style={{ fontSize: 18 }}>
                  close
                </span>
              </button>
            </div>

            <form onSubmit={handleHqSubmit}>
              <div style={{ display: 'grid', gridTemplateColumns: '1.35fr 1fr', gap: 12 }}>
                <div className="modal-field">
                  <label htmlFor="hq-title-input">Headquarters name</label>
                  <input
                    id="hq-title-input"
                    type="text"
                    required
                    placeholder="e.g., Engineering & Infra HQ"
                    value={hqForm.title}
                    onChange={(e) => setHqForm((f) => ({ ...f, title: e.target.value }))}
                    autoFocus
                  />
                </div>
                <div className="modal-field">
                  <label htmlFor="hq-badge-input">Scope badge</label>
                  <input
                    id="hq-badge-input"
                    type="text"
                    placeholder="Company-wide"
                    value={hqForm.badge}
                    onChange={(e) => setHqForm((f) => ({ ...f, badge: e.target.value }))}
                  />
                </div>
              </div>

              <div className="modal-field">
                <label htmlFor="hq-desc-input">Town square purpose</label>
                <textarea
                  id="hq-desc-input"
                  rows={2}
                  placeholder="Core policies, cross-team roadmaps, and company announcements."
                  value={hqForm.description}
                  onChange={(e) => setHqForm((f) => ({ ...f, description: e.target.value }))}
                />
              </div>

              <div className="modal-field">
                <label htmlFor="hq-announcement-input">Latest announcement (Optional)</label>
                <input
                  id="hq-announcement-input"
                  type="text"
                  placeholder="e.g., Q3 Infrastructure freeze begins Friday 18:00 UTC"
                  value={hqForm.announcement}
                  onChange={(e) => setHqForm((f) => ({ ...f, announcement: e.target.value }))}
                />
              </div>

              <label
                style={{
                  display: 'inline-flex',
                  alignItems: 'center',
                  gap: 8,
                  fontSize: '0.84rem',
                  fontWeight: 500,
                  cursor: 'pointer',
                  marginBottom: 8,
                }}
              >
                <input
                  type="checkbox"
                  checked={Boolean(hqForm.pinned)}
                  onChange={(e) => setHqForm((f) => ({ ...f, pinned: e.target.checked }))}
                />
                <span>Pin this Headquarters</span>
              </label>

              <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 10, marginTop: 16 }}>
                <button type="button" className="btn btn-secondary" onClick={() => setHqModalState(null)}>
                  Cancel
                </button>
                <button type="submit" className="bento-btn-primary">
                  {hqModalState.mode === 'edit' ? 'Save Headquarters' : 'Create Headquarters'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* New Project Modal */}
      {showNewModal && (
        <div className="modal-backdrop" onClick={() => setShowNewModal(false)}>
          <div className="modal-panel" onClick={(e) => e.stopPropagation()}>
            <h2 style={{ margin: '0 0 14px', fontSize: '1.3rem', fontWeight: 700 }}>
              Make a new project
            </h2>
            <form onSubmit={handleCreateSubmit}>
              <div className="modal-field">
                <label htmlFor="new-proj-title">Project name</label>
                <input
                  id="new-proj-title"
                  type="text"
                  required
                  placeholder="e.g., Core Platform v4"
                  value={newTitle}
                  onChange={(e) => setNewTitle(e.target.value)}
                  autoFocus
                />
              </div>

              <div className="modal-field">
                <label htmlFor="new-proj-desc">Mission / description</label>
                <textarea
                  id="new-proj-desc"
                  rows={2}
                  placeholder="What is this team building together?"
                  value={newDesc}
                  onChange={(e) => setNewDesc(e.target.value)}
                />
              </div>

              <div className="modal-field">
                <label>Cover Image (Optional)</label>
                <div style={{ display: 'flex', gap: 8, marginBottom: 8 }}>
                  <input
                    type="url"
                    placeholder="Paste image URL (https://...)"
                    value={newCoverImage}
                    onChange={(e) => setNewCoverImage(e.target.value)}
                  />
                  <label
                    className="btn btn-secondary btn-sm"
                    style={{ cursor: 'pointer', whiteSpace: 'nowrap', display: 'inline-flex', alignItems: 'center', gap: 4 }}
                  >
                    <span className="material-symbols-outlined" style={{ fontSize: 16 }}>
                      upload
                    </span>
                    Upload
                    <input
                      type="file"
                      accept="image/*"
                      style={{ display: 'none' }}
                      onChange={(e) => handleImageUpload(e)}
                    />
                  </label>
                </div>

                <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap', alignItems: 'center' }}>
                  <span style={{ fontSize: '0.72rem', color: 'var(--outline)' }}>Presets:</span>
                  {PRESET_COVERS.map((preset) => (
                    <button
                      key={preset.label}
                      type="button"
                      className="pill-tag"
                      style={{ border: 'none', cursor: 'pointer', fontSize: '0.7rem' }}
                      onClick={() => setNewCoverImage(preset.url)}
                    >
                      {preset.label}
                    </button>
                  ))}
                  {newCoverImage && (
                    <button
                      type="button"
                      className="pill-tag"
                      style={{ border: 'none', cursor: 'pointer', color: 'var(--error)', fontSize: '0.7rem' }}
                      onClick={() => setNewCoverImage('')}
                    >
                      Clear
                    </button>
                  )}
                </div>

                {newCoverImage && (
                  <div
                    style={{
                      marginTop: 10,
                      width: '100%',
                      height: 100,
                      borderRadius: 10,
                      overflow: 'hidden',
                      background: 'var(--surface-container)',
                    }}
                  >
                    <img
                      src={newCoverImage}
                      alt="Preview"
                      style={{ width: '100%', height: '100%', objectFit: 'cover' }}
                    />
                  </div>
                )}
              </div>

              <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 10, marginTop: 16 }}>
                <button
                  type="button"
                  className="btn btn-secondary"
                  onClick={() => setShowNewModal(false)}
                >
                  Cancel
                </button>
                <button type="submit" className="bento-btn-primary">
                  Create Project
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Move to Trash Modal */}
      {projectToDelete && (
        <div className="modal-backdrop" onClick={() => setProjectToDelete(null)} role="dialog" aria-modal="true">
          <div className="modal-panel" style={{ maxWidth: 480 }} onClick={(e) => e.stopPropagation()}>
            <div style={{ display: 'flex', alignItems: 'center', gap: 10, marginBottom: 12 }}>
              <span className="material-symbols-outlined" style={{ fontSize: 24, color: 'var(--error)' }}>
                delete_forever
              </span>
              <h2 style={{ margin: 0, fontSize: '1.25rem', fontWeight: 700 }}>
                Move Project to Trash?
              </h2>
            </div>

            <p style={{ margin: '0 0 14px', fontSize: '0.88rem', color: 'var(--on-surface-variant)', lineHeight: 1.5 }}>
              Are you sure you want to delete <strong>{projectToDelete.title}</strong>?
            </p>

            <div
              style={{
                background: 'rgba(255, 221, 179, 0.45)',
                border: '1px solid rgba(217, 119, 6, 0.35)',
                borderRadius: 10,
                padding: '12px 14px',
                marginBottom: 18,
                fontSize: '0.82rem',
                color: 'var(--on-surface)',
                display: 'flex',
                gap: 10,
                alignItems: 'flex-start',
              }}
            >
              <span className="material-symbols-outlined" style={{ fontSize: 18, color: 'var(--secondary)' }}>
                schedule
              </span>
              <div>
                <strong>30-Day Buffer Guarantee:</strong> This project and all its to-dos will be kept safely in the{' '}
                <strong>Trash</strong> for 30 days before permanent deletion. You can restore it at any time, or permanently delete it right away from the Trash.
              </div>
            </div>

            <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 10 }}>
              <button type="button" className="btn btn-secondary" onClick={() => setProjectToDelete(null)}>
                Cancel
              </button>
              <button
                type="button"
                className="btn"
                style={{
                  background: 'var(--error-container)',
                  color: 'var(--error)',
                  border: '1px solid rgba(186, 26, 26, 0.25)',
                }}
                onClick={() => {
                  const target = projectToDelete;
                  setProjectToDelete(null);
                  onDeleteProject?.(target.id);
                }}
              >
                Move to Trash (30 days)
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Edit Project Details Modal */}
      {editingProject && (
        <div className="modal-backdrop" onClick={() => setEditingProject(null)} role="dialog" aria-modal="true">
          <div className="modal-panel" style={{ maxWidth: 520 }} onClick={(e) => e.stopPropagation()}>
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 14 }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                <span className="material-symbols-outlined" style={{ fontSize: 22, color: '#4f46e5' }}>
                  edit_note
                </span>
                <h2 style={{ margin: 0, fontSize: '1.25rem', fontWeight: 700 }}>
                  Edit Project Details
                </h2>
              </div>
              <button
                type="button"
                className="icon-circle-btn"
                onClick={() => setEditingProject(null)}
                aria-label="Close"
              >
                <span className="material-symbols-outlined" style={{ fontSize: 18 }}>
                  close
                </span>
              </button>
            </div>

            <form onSubmit={handleEditProjectSubmit}>
              <div className="modal-field">
                <label htmlFor="edit-proj-title">Project Title</label>
                <input
                  id="edit-proj-title"
                  type="text"
                  required
                  value={editProjectForm.title}
                  onChange={(e) => setEditProjectForm({ ...editProjectForm, title: e.target.value })}
                />
              </div>

              <div className="modal-field">
                <label htmlFor="edit-proj-desc">Mission &amp; Description</label>
                <textarea
                  id="edit-proj-desc"
                  rows={3}
                  value={editProjectForm.description}
                  onChange={(e) => setEditProjectForm({ ...editProjectForm, description: e.target.value })}
                />
              </div>

              <div style={{ display: 'grid', gridTemplateColumns: '1.2fr 1fr', gap: 12 }}>
                <div className="modal-field">
                  <label htmlFor="edit-proj-status">Status Badge Label</label>
                  <input
                    id="edit-proj-status"
                    type="text"
                    value={editProjectForm.status}
                    onChange={(e) => setEditProjectForm({ ...editProjectForm, status: e.target.value })}
                    placeholder="e.g. On Track, In Progress, At Risk"
                  />
                </div>
                <div className="modal-field">
                  <label htmlFor="edit-proj-tone">Badge Tone</label>
                  <select
                    id="edit-proj-tone"
                    value={editProjectForm.statusTone}
                    onChange={(e) => setEditProjectForm({ ...editProjectForm, statusTone: e.target.value })}
                  >
                    <option value="green">On Track (Emerald)</option>
                    <option value="neutral">In Progress (Indigo)</option>
                    <option value="amber">At Risk (Amber)</option>
                  </select>
                </div>
              </div>

              <div className="modal-field">
                <label>Cover Image (Optional)</label>
                <div style={{ display: 'flex', gap: 8, marginBottom: 8 }}>
                  <input
                    type="url"
                    placeholder="https://..."
                    value={editProjectForm.coverImage}
                    onChange={(e) => setEditProjectForm({ ...editProjectForm, coverImage: e.target.value })}
                  />
                  <label
                    className="btn btn-secondary btn-sm"
                    style={{ cursor: 'pointer', whiteSpace: 'nowrap', display: 'inline-flex', alignItems: 'center', gap: 4 }}
                  >
                    <span className="material-symbols-outlined" style={{ fontSize: 16 }}>
                      upload
                    </span>
                    Upload
                    <input
                      type="file"
                      accept="image/*"
                      style={{ display: 'none' }}
                      onChange={(e) => handleImageUpload(e, true)}
                    />
                  </label>
                </div>

                <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap', alignItems: 'center' }}>
                  <span style={{ fontSize: '0.72rem', color: 'var(--outline)' }}>Presets:</span>
                  {PRESET_COVERS.map((preset) => (
                    <button
                      key={preset.label}
                      type="button"
                      className="pill-tag"
                      style={{ border: 'none', cursor: 'pointer', fontSize: '0.7rem' }}
                      onClick={() => setEditProjectForm({ ...editProjectForm, coverImage: preset.url })}
                    >
                      {preset.label}
                    </button>
                  ))}
                  {editProjectForm.coverImage && (
                    <button
                      type="button"
                      className="pill-tag"
                      style={{ border: 'none', cursor: 'pointer', color: 'var(--error)', fontSize: '0.7rem' }}
                      onClick={() => setEditProjectForm({ ...editProjectForm, coverImage: '' })}
                    >
                      Remove
                    </button>
                  )}
                </div>

                {editProjectForm.coverImage && (
                  <div
                    style={{
                      marginTop: 10,
                      width: '100%',
                      height: 100,
                      borderRadius: 10,
                      overflow: 'hidden',
                      background: 'var(--surface-container)',
                    }}
                  >
                    <img
                      src={editProjectForm.coverImage}
                      alt="Cover Preview"
                      style={{ width: '100%', height: '100%', objectFit: 'cover' }}
                    />
                  </div>
                )}
              </div>

              <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 10, marginTop: 18 }}>
                <button
                  type="button"
                  className="btn btn-secondary"
                  onClick={() => setEditingProject(null)}
                >
                  Cancel
                </button>
                <button type="submit" className="bento-btn-primary">
                  Save Changes
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
