import { useEffect, useMemo, useRef, useState } from 'react';
import { AppShell } from './components/AppShell.jsx';
import { MonthlyRoutineChecklist } from './components/MonthlyRoutineChecklist.jsx';
import { MyTasksSection } from './components/MyTasksSection.jsx';
import { ProfileModal } from './components/ProfileModal.jsx';
import { ProjectChecklistView } from './components/ProjectChecklistView.jsx';
import { ProjectDocsView } from './components/ProjectDocsView.jsx';
import { ProjectDocFullView } from './components/ProjectDocFullView.jsx';
import { ProjectHubView } from './components/ProjectHubView.jsx';
import { ProjectScheduleView } from './components/ProjectScheduleView.jsx';
import { ProjectToolBar } from './components/ProjectToolBar.jsx';
import { ProjectsDashboard } from './components/ProjectsDashboard.jsx';
import { TaskDetailDrawer } from './components/TaskDetailDrawer.jsx';
import { TodosCardsView } from './components/TodosCardsView.jsx';
import { TodosListView } from './components/TodosListView.jsx';
import { TrashModal } from './components/TrashModal.jsx';
import { LoginPage } from './components/LoginPage.jsx';
import { SignupPage } from './components/SignupPage.jsx';
import { PendingApprovalPage } from './components/PendingApprovalPage.jsx';
import { SuperadminPanel } from './components/SuperadminPanel.jsx';
import {
  loadWorkspace,
  saveWorkspace,
  fetchRemoteWorkspace,
  syncRemoteWorkspace,
  updateRemoteUserProfile,
  getStoredUser,
  setStoredUser,
  fetchCurrentUser,
  resolveDefaultTaskAssigneeId,
  clearSession,
  buildDefaultHq,
  toggleSubtaskInTree,
  addSubtaskInTree,
  updateSubtaskInTree,
  deleteSubtaskInTree,
  restoreChecklistTrashItem,
} from './services/taskApi.js';

function parseHash(projects) {
  const hash = window.location.hash.replace(/^#\/?/, '');
  const parts = hash.split('/').filter(Boolean);
  if (parts[0] === 'signup') {
    return { screen: 'signup', projectId: null, listId: null, nav: 'signup' };
  }
  if (parts[0] === 'login') {
    return { screen: 'login', projectId: null, listId: null, nav: 'login' };
  }
  if (parts[0] === 'pending-approval') {
    return { screen: 'pending-approval', projectId: null, listId: null, nav: 'pending-approval' };
  }
  if (parts[0] === 'admin') {
    return { screen: 'admin', projectId: null, listId: null, nav: 'admin' };
  }
  if (parts[0] === 'routines') {
    return { screen: 'routines', projectId: null, listId: null, nav: 'routines' };
  }
  if (parts[0] === 'my-tasks') {
    return { screen: 'my-tasks', projectId: null, listId: null, nav: 'my-tasks' };
  }
  if (parts[0] === 'schedule') {
    return { screen: 'global-schedule', projectId: null, listId: null, nav: 'schedule' };
  }
  if (parts[0] === 'projects' && parts[1]) {
    const project = (projects || []).find((p) => p.id === parts[1]);
    if (project) {
      if (parts[2] === 'todos' && parts[3]) {
        const list = project.lists.find((l) => l.id === parts[3]);
        if (list) return { screen: 'list', projectId: project.id, listId: list.id, nav: 'home' };
      }
      if (parts[2] === 'todos') {
        return { screen: 'cards', projectId: project.id, listId: null, nav: 'home' };
      }
      if (parts[2] === 'checklist' && parts[3]) {
        const matchedBoard = (project.checklists || []).find((c) => c.id === parts[3]);
        if (matchedBoard) {
          return {
            screen: 'checklist',
            projectId: project.id,
            checklistId: matchedBoard.id,
            listId: null,
            nav: 'home',
          };
        }
        return {
          screen: 'checklist',
          projectId: project.id,
          checklistId: project.checklists?.[0]?.id || null,
          invalidChecklistSlug: true,
          listId: null,
          nav: 'home',
        };
      }
      if (parts[2] === 'checklist') {
        return {
          screen: 'checklist',
          projectId: project.id,
          checklistId: project.checklists?.[0]?.id || null,
          listId: null,
          nav: 'home',
        };
      }
      if (parts[2] === 'docs' && parts[3]) {
        return {
          screen: parts[3] === 'new' ? 'doc-edit' : 'doc-detail',
          projectId: project.id,
          docId: parts[3],
          nav: 'home',
        };
      }
      if (parts[2] === 'docs') {
        return { screen: 'docs', projectId: project.id, listId: null, nav: 'home' };
      }
      if (parts[2] === 'schedule') {
        return { screen: 'schedule', projectId: project.id, listId: null, nav: 'home' };
      }
      return { screen: 'project-hub', projectId: project.id, listId: null, nav: 'home' };
    }
  }
  if (['lineup', 'pings', 'hey', 'activity', 'find'].includes(parts[0])) {
    return { screen: 'secondary', projectId: null, listId: null, nav: parts[0] };
  }
  return { screen: 'dashboard', projectId: null, listId: null, nav: 'home' };
}

export default function App() {
  const [currentUser, setCurrentUser] = useState(() => getStoredUser());
  const [authChecking, setAuthChecking] = useState(true);
  const [workspace, setWorkspace] = useState(() => loadWorkspace());
  const [route, setRoute] = useState(() => parseHash(loadWorkspace().projects));
  const [selectedTaskRef, setSelectedTaskRef] = useState(null);
  const [trashOpen, setTrashOpen] = useState(false);
  const [profileModalState, setProfileModalState] = useState({ isOpen: false, tab: 'profile' });
  const [toastMessage, setToastMessage] = useState('');
  const toastTimerRef = useRef(null);

  const isSuperadmin = currentUser?.role === 'SUPERADMIN';
  const isActiveOrgUser = Boolean(
    currentUser && !isSuperadmin && currentUser.organization?.status === 'ACTIVE'
  );

  // Validate authentication session on mount
  useEffect(() => {
    fetchCurrentUser().then((user) => {
      setCurrentUser(user);
      setAuthChecking(false);
    });
  }, []);

  // Only persist & sync organization workspace for approved organization users (never for Superadmin)
  useEffect(() => {
    if (!isActiveOrgUser) return;
    saveWorkspace(workspace);
    syncRemoteWorkspace(workspace);
  }, [workspace, isActiveOrgUser]);

  // Initial pull from Node backend if online (organization users only)
  useEffect(() => {
    if (!currentUser || isSuperadmin) return;
    let cancelled = false;
    fetchRemoteWorkspace().then((remote) => {
      if (cancelled) return;
      if (remote?.isPendingApproval) {
        navigate({ screen: 'pending-approval', nav: 'pending-approval' });
        return;
      }
      if (remote && Array.isArray(remote.projects)) {
        setWorkspace(remote);
      }
    });
    return () => {
      cancelled = true;
    };
  }, [currentUser, isSuperadmin]);

  // Enforce role-based hash routing (Superadmin -> #/admin only; Org users -> never #/admin)
  useEffect(() => {
    if (authChecking || !currentUser) return;
    if (isSuperadmin) {
      if (route.screen !== 'admin') {
        navigate({ screen: 'admin', projectId: null, listId: null, nav: 'admin' });
      }
      return;
    }
    if (currentUser.organization?.status !== 'ACTIVE') {
      if (route.screen !== 'pending-approval') {
        navigate({ screen: 'pending-approval', projectId: null, listId: null, nav: 'pending-approval' });
      }
      return;
    }
    if (['admin', 'login', 'signup', 'pending-approval'].includes(route.screen)) {
      navigate({ screen: 'dashboard', projectId: null, listId: null, nav: 'home' });
    }
  }, [authChecking, currentUser, isSuperadmin, route.screen]);

  useEffect(() => {
    const onHashChange = () => setRoute(parseHash(workspace.projects));
    window.addEventListener('hashchange', onHashChange);
    return () => window.removeEventListener('hashchange', onHashChange);
  }, [workspace.projects]);

  useEffect(() => {
    if (route.screen === 'checklist' && route.invalidChecklistSlug && route.projectId) {
      const normalizedHash = route.checklistId
        ? `#/projects/${route.projectId}/checklist/${route.checklistId}`
        : `#/projects/${route.projectId}/checklist`;
      window.location.hash = normalizedHash;
      setRoute((prev) => ({ ...prev, invalidChecklistSlug: false }));
    }
  }, [route.screen, route.invalidChecklistSlug, route.projectId, route.checklistId]);

  function navigate(next) {
    setRoute(next);
    if (next.screen === 'signup') {
      window.location.hash = '#/signup';
    } else if (next.screen === 'login') {
      window.location.hash = '#/login';
    } else if (next.screen === 'pending-approval') {
      window.location.hash = '#/pending-approval';
    } else if (next.screen === 'admin') {
      window.location.hash = '#/admin';
    } else if (next.screen === 'routines' || next.nav === 'routines') {
      window.location.hash = '#/routines';
    } else if (next.screen === 'my-tasks' || next.nav === 'my-tasks') {
      window.location.hash = '#/my-tasks';
    } else if (next.screen === 'global-schedule' || next.nav === 'schedule') {
      window.location.hash = '#/schedule';
    } else if (next.screen === 'dashboard') {
      window.location.hash = '#/home';
    } else if (next.screen === 'project-hub') {
      window.location.hash = `#/projects/${next.projectId}`;
    } else if (next.screen === 'cards') {
      window.location.hash = `#/projects/${next.projectId}/todos`;
    } else if (next.screen === 'checklist') {
      window.location.hash = next.checklistId
        ? `#/projects/${next.projectId}/checklist/${next.checklistId}`
        : `#/projects/${next.projectId}/checklist`;
    } else if (next.screen === 'doc-detail' || next.screen === 'doc-edit') {
      window.location.hash = `#/projects/${next.projectId}/docs/${next.docId || 'new'}`;
    } else if (next.screen === 'docs') {
      window.location.hash = `#/projects/${next.projectId}/docs`;
    } else if (next.screen === 'schedule') {
      window.location.hash = `#/projects/${next.projectId}/schedule`;
    } else if (next.screen === 'list') {
      window.location.hash = `#/projects/${next.projectId}/todos/${next.listId}`;
    } else if (next.screen === 'secondary') {
      window.location.hash = `#/${next.nav}`;
    }
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }

  function handleSelectNav(navId) {
    if (navId === 'home') {
      navigate({ screen: 'dashboard', projectId: null, listId: null, nav: 'home' });
    } else if (navId === 'my-tasks') {
      navigate({ screen: 'my-tasks', projectId: null, listId: null, nav: 'my-tasks' });
    } else if (navId === 'routines') {
      navigate({ screen: 'routines', projectId: null, listId: null, nav: 'routines' });
    } else if (navId === 'schedule') {
      navigate({ screen: 'global-schedule', projectId: null, listId: null, nav: 'schedule' });
    } else {
      navigate({ screen: 'secondary', projectId: null, listId: null, nav: navId });
    }
  }

  function handleOpenProject(projectId, tool = 'hub', checklistId = null) {
    if (tool === 'todos') {
      navigate({ screen: 'cards', projectId, listId: null, nav: 'home' });
    } else if (tool === 'checklist') {
      const targetProject = (workspace.projects || []).find((p) => p.id === projectId);
      const resolvedChecklistId = checklistId || targetProject?.checklists?.[0]?.id || null;
      navigate({
        screen: 'checklist',
        projectId,
        checklistId: resolvedChecklistId,
        listId: null,
        nav: 'home',
      });
    } else if (tool === 'docs') {
      navigate({ screen: 'docs', projectId, listId: null, nav: 'home' });
    } else if (tool === 'schedule') {
      navigate({ screen: 'schedule', projectId, listId: null, nav: 'home' });
    } else {
      navigate({ screen: 'project-hub', projectId, listId: null, nav: 'home' });
    }
  }

  function handleOpenList(projectId, listId) {
    navigate({ screen: 'list', projectId, listId, nav: 'home' });
  }

  function handleOpenLaunchChecklist(projectId) {
    const project = workspace.projects.find((p) => p.id === projectId);
    const launch =
      project?.lists.find((l) => l.id === 'launch-checklist') || project?.lists[0];
    if (project && launch) {
      handleOpenList(project.id, launch.id);
    }
  }

  function handleToggleTodo(projectId, listId, todoId) {
    setWorkspace((prev) => ({
      ...prev,
      projects: prev.projects.map((p) => {
        if (p.id !== projectId) return p;
        return {
          ...p,
          activeAgo: 'Active just now',
          lists: p.lists.map((l) => {
            if (l.id !== listId) return l;
            return {
              ...l,
              todos: l.todos.map((t) => (t.id === todoId ? { ...t, done: !t.done } : t)),
            };
          }),
        };
      }),
    }));
  }

  function handleToggleSubtask(projectId, listId, todoId, subtaskId) {
    setWorkspace((prev) => ({
      ...prev,
      projects: prev.projects.map((p) => {
        if (p.id !== projectId) return p;
        return {
          ...p,
          activeAgo: 'Active just now',
          lists: p.lists.map((l) => {
            if (l.id !== listId) return l;
            return {
              ...l,
              todos: l.todos.map((t) => {
                if (t.id !== todoId) return t;
                return {
                  ...t,
                  subtasks: toggleSubtaskInTree(t.subtasks || [], subtaskId),
                };
              }),
            };
          }),
        };
      }),
    }));
  }

  function handleAddTodo(projectId, listId, payload) {
    const newTodo = {
      id: `todo-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      title: payload.title,
      note: '',
      done: false,
      priority: payload.priority || 'medium',
      assigneeId: payload.assigneeId !== undefined ? payload.assigneeId : defaultAssigneeId,
      dueDate: payload.dueDate || '',
      comments: 0,
      subtasks: [],
    };
    setWorkspace((prev) => ({
      ...prev,
      projects: prev.projects.map((p) => {
        if (p.id !== projectId) return p;
        return {
          ...p,
          activeAgo: 'Active just now',
          lists: p.lists.map((l) =>
            l.id === listId ? { ...l, todos: [...l.todos, newTodo] } : l
          ),
        };
      }),
    }));
  }

  function handleAddSubtask(projectId, listId, todoId, payload, parentSubtaskId = null) {
    const targetParentId = parentSubtaskId || payload.parentSubtaskId || null;
    const newSub = {
      id: `sub-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      title: payload.title,
      done: false,
      assigneeId: payload.assigneeId !== undefined ? payload.assigneeId : defaultAssigneeId,
      dueDate: payload.dueDate || '',
      subtasks: [],
    };
    setWorkspace((prev) => ({
      ...prev,
      projects: prev.projects.map((p) => {
        if (p.id !== projectId) return p;
        return {
          ...p,
          activeAgo: 'Active just now',
          lists: p.lists.map((l) => {
            if (l.id !== listId) return l;
            return {
              ...l,
              todos: l.todos.map((t) =>
                t.id === todoId
                  ? { ...t, subtasks: addSubtaskInTree(t.subtasks || [], targetParentId, newSub) }
                  : t
              ),
            };
          }),
        };
      }),
    }));
  }

  function handleCreateList(projectId, payload) {
    const listId = `list-${Date.now()}`;
    setWorkspace((prev) => ({
      ...prev,
      projects: prev.projects.map((p) => {
        if (p.id !== projectId) return p;
        const trackNum = String((p.lists?.length || 0) + 1).padStart(2, '0');
        return {
          ...p,
          lists: [
            ...p.lists,
            {
              id: listId,
              trackLabel: `TRACK ${trackNum}`,
              dotColor: '#006946',
              title: payload.title,
              subtitle: payload.subtitle,
              dueLabel: 'Active',
              isMilestone: true,
              notesCount: 0,
              phaseBadge: `Track ${trackNum} • Active`,
              todos: [],
            },
          ],
        };
      }),
    }));
    return listId;
  }

  function handleCreateProject(payload) {
    const projectId = `project-${Date.now()}`;
    const newProject = {
      id: projectId,
      title: payload.title,
      description: payload.description,
      coverImage: payload.coverImage || '',
      pinned: false,
      status: 'In Progress',
      statusTone: 'green',
      highlightType: 'tags',
      tags: [{ label: 'New Project', tone: 'neutral' }],
      members: currentUser?.id ? [currentUser.id] : [],
      activeAgo: 'Active just now',
      docs: [],
      folders: [],
      scheduleEvents: [],
      lists: [
        {
          id: `kickoff-${Date.now()}`,
          trackLabel: 'TRACK 01',
          dotColor: '#006946',
          title: 'Kickoff & Milestones',
          subtitle: 'Initial goals and team alignment.',
          dueLabel: 'This week',
          isMilestone: true,
          notesCount: 0,
          phaseBadge: 'Phase 1 • Kickoff',
          todos: [
            {
              id: `t-${Date.now()}`,
              title: 'Define project scope & first milestone',
              done: false,
              assigneeId: '',
              dueDate: 'Tomorrow',
              dueUrgent: true,
              comments: 0,
              subtasks: [],
            },
          ],
        },
      ],
    };
    setWorkspace((prev) => {
      const pinned = prev.projects.filter((p) => p.pinned);
      const unpinned = prev.projects.filter((p) => !p.pinned);
      return {
        ...prev,
        projects: [...pinned, newProject, ...unpinned],
      };
    });
    handleOpenProject(projectId, 'hub');
  }

  function handleCreateHq(payload) {
    const newHq = {
      id: `hq-${Date.now()}`,
      title: (payload.title || '').trim() || `${workspace.workspaceName} HQ`,
      badge: (payload.badge || '').trim() || 'Company-wide',
      pinned: payload.pinned !== undefined ? Boolean(payload.pinned) : true,
      description:
        (payload.description || '').trim() ||
        'Company town square for announcements, core policies, and shared roadmaps.',
      announcement:
        (payload.announcement || '').trim() || 'No announcements yet — post a company-wide update.',
    };
    setWorkspace((prev) => {
      const currentHqs = Array.isArray(prev.headquarters)
        ? prev.headquarters
        : [buildDefaultHq(prev.workspaceName, prev.announcement)];
      return {
        ...prev,
        headquarters: [newHq, ...currentHqs],
      };
    });
    handleNotify(`Created "${newHq.title}"`);
  }

  function handleUpdateHq(hqId, updates) {
    setWorkspace((prev) => {
      const currentHqs = Array.isArray(prev.headquarters)
        ? prev.headquarters
        : [buildDefaultHq(prev.workspaceName, prev.announcement)];
      return {
        ...prev,
        headquarters: currentHqs.map((hq) => (hq.id === hqId ? { ...hq, ...updates } : hq)),
      };
    });
    if (Object.keys(updates || {}).length === 1 && 'pinned' in updates) {
      handleNotify(updates.pinned ? 'Pinned Headquarters' : 'Unpinned Headquarters');
    } else {
      handleNotify('Updated Headquarters');
    }
  }

  function handleDeleteHq(hqId) {
    let removedTitle = '';
    setWorkspace((prev) => {
      const currentHqs = Array.isArray(prev.headquarters)
        ? prev.headquarters
        : [buildDefaultHq(prev.workspaceName, prev.announcement)];
      const found = currentHqs.find((hq) => hq.id === hqId);
      removedTitle = found?.title || 'Headquarters';
      return {
        ...prev,
        headquarters: currentHqs.filter((hq) => hq.id !== hqId),
      };
    });
    handleNotify(`Removed "${removedTitle}"`);
  }

  // Docs & Files handlers (per project)
  function handleAddDocItem(projectId, payload) {
    const newItem = {
      id: `doc-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      ...payload,
    };
    setWorkspace((prev) => ({
      ...prev,
      projects: prev.projects.map((p) =>
        p.id === projectId
          ? { ...p, activeAgo: 'Active just now', docs: [newItem, ...(p.docs || [])] }
          : p
      ),
    }));
    handleNotify(
      payload.kind === 'file'
        ? `Uploaded "${payload.title}"`
        : payload.kind === 'link'
        ? `Linked "${payload.title}"`
        : `Posted "${payload.title}"`
    );
  }

  function handleUpdateDocItem(projectId, docId, updates) {
    setWorkspace((prev) => ({
      ...prev,
      projects: prev.projects.map((p) =>
        p.id === projectId
          ? {
              ...p,
              activeAgo: 'Active just now',
              docs: (p.docs || []).map((d) => (d.id === docId ? { ...d, ...updates } : d)),
            }
          : p
      ),
    }));
    handleNotify('Document updated');
  }

  function handleDeleteDocItem(projectId, docId) {
    let removedTitle = '';
    setWorkspace((prev) => ({
      ...prev,
      projects: prev.projects.map((p) => {
        if (p.id !== projectId) return p;
        const target = (p.docs || []).find((d) => d.id === docId);
        if (target) removedTitle = target.title;
        return {
          ...p,
          activeAgo: 'Active just now',
          docs: (p.docs || []).filter((d) => d.id !== docId),
        };
      }),
    }));
    if (removedTitle) {
      handleNotify(`Removed "${removedTitle}"`);
    }
  }

  function handleReorderDocItems(projectId, nextDocs) {
    setWorkspace((prev) => ({
      ...prev,
      projects: prev.projects.map((p) =>
        p.id === projectId
          ? {
              ...p,
              activeAgo: 'Active just now',
              docs: nextDocs,
            }
          : p
      ),
    }));
  }

  function handleCreateFolder(projectId, payload) {
    const newFolder = {
      id: `folder-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      name: payload.name,
      description: payload.description || '',
      color: payload.color || '#006946',
      createdBy: payload.createdBy || workspace.userName || 'Nitesh Ratre',
      createdAt: new Date().toISOString(),
    };
    setWorkspace((prev) => ({
      ...prev,
      projects: prev.projects.map((p) =>
        p.id === projectId
          ? { ...p, activeAgo: 'Active just now', folders: [...(p.folders || []), newFolder] }
          : p
      ),
    }));
    handleNotify(`Created folder "${payload.name}"`);
  }

  function handleDeleteFolder(projectId, folderId) {
    let removedName = '';
    setWorkspace((prev) => ({
      ...prev,
      projects: prev.projects.map((p) => {
        if (p.id !== projectId) return p;
        const target = (p.folders || []).find((f) => f.id === folderId);
        if (target) removedName = target.name;
        return {
          ...p,
          activeAgo: 'Active just now',
          folders: (p.folders || []).filter((f) => f.id !== folderId),
          // Keep docs inside the deleted folder safe at root
          docs: (p.docs || []).map((d) =>
            d.folderId === folderId ? { ...d, folderId: null } : d
          ),
        };
      }),
    }));
    if (removedName) {
      handleNotify(`Deleted folder "${removedName}"`);
    }
  }

  // Schedule handlers (supports both per-project and global standalone events)
  function handleAddScheduleEvent(projectId, payload) {
    const newEvent = {
      id: `event-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      ...payload,
      createdAt: new Date().toISOString(),
    };
    const targetPid = projectId || null;
    setWorkspace((prev) => {
      if (!targetPid) {
        return {
          ...prev,
          globalScheduleEvents: [...(prev.globalScheduleEvents || []), newEvent],
        };
      }
      return {
        ...prev,
        projects: prev.projects.map((p) =>
          p.id === targetPid
            ? {
                ...p,
                activeAgo: 'Active just now',
                scheduleEvents: [...(p.scheduleEvents || []), newEvent],
              }
            : p
        ),
      };
    });
    handleNotify(`Scheduled "${payload.title}"`);
  }

  function handleUpdateScheduleEvent(projectId, eventId, updates, nextProjectId = projectId) {
    const srcPid = projectId || null;
    const dstPid = nextProjectId || null;
    setWorkspace((prev) => {
      if (srcPid === dstPid) {
        if (!srcPid) {
          return {
            ...prev,
            globalScheduleEvents: (prev.globalScheduleEvents || []).map((ev) =>
              ev.id === eventId ? { ...ev, ...updates } : ev
            ),
          };
        }
        return {
          ...prev,
          projects: prev.projects.map((p) =>
            p.id === srcPid
              ? {
                  ...p,
                  activeAgo: 'Active just now',
                  scheduleEvents: (p.scheduleEvents || []).map((ev) =>
                    ev.id === eventId ? { ...ev, ...updates } : ev
                  ),
                }
              : p
          ),
        };
      }

      // Move event between general workspace and/or projects when re-scoped
      let movedEvent = null;
      let nextGlobals = prev.globalScheduleEvents || [];
      if (!srcPid) {
        movedEvent = nextGlobals.find((ev) => ev.id === eventId);
        nextGlobals = nextGlobals.filter((ev) => ev.id !== eventId);
      } else {
        const srcProj = prev.projects.find((p) => p.id === srcPid);
        movedEvent = (srcProj?.scheduleEvents || []).find((ev) => ev.id === eventId);
      }

      const updatedItem = movedEvent ? { ...movedEvent, ...updates } : { id: eventId, ...updates };
      const nextProjects = prev.projects.map((p) => {
        let events = p.scheduleEvents || [];
        if (p.id === srcPid) events = events.filter((ev) => ev.id !== eventId);
        if (p.id === dstPid) events = [...events, updatedItem];
        if (p.id === srcPid || p.id === dstPid) {
          return { ...p, activeAgo: 'Active just now', scheduleEvents: events };
        }
        return p;
      });
      if (!dstPid) {
        nextGlobals = [...nextGlobals, updatedItem];
      }
      return {
        ...prev,
        globalScheduleEvents: nextGlobals,
        projects: nextProjects,
      };
    });
    handleNotify('Event updated');
  }

  function handleDeleteScheduleEvent(projectId, eventId) {
    let removedTitle = '';
    setWorkspace((prev) => {
      if (!projectId) {
        const target = (prev.globalScheduleEvents || []).find((ev) => ev.id === eventId);
        if (target) removedTitle = target.title;
        return {
          ...prev,
          globalScheduleEvents: (prev.globalScheduleEvents || []).filter((ev) => ev.id !== eventId),
        };
      }
      return {
        ...prev,
        projects: prev.projects.map((p) => {
          if (p.id !== projectId) return p;
          const target = (p.scheduleEvents || []).find((ev) => ev.id === eventId);
          if (target) removedTitle = target.title;
          return {
            ...p,
            activeAgo: 'Active just now',
            scheduleEvents: (p.scheduleEvents || []).filter((ev) => ev.id !== eventId),
          };
        }),
      };
    });
    if (removedTitle) {
      handleNotify(`Removed "${removedTitle}" from Schedule`);
    }
  }

  function handleNotify(message) {
    setToastMessage(message);
    if (toastTimerRef.current) {
      clearTimeout(toastTimerRef.current);
    }
    toastTimerRef.current = setTimeout(() => {
      setToastMessage('');
    }, 3200);
  }

  function handleOpenTaskDetail(projectId, listId, todoOrId) {
    const todoId = typeof todoOrId === 'string' ? todoOrId : todoOrId?.id;
    if (!todoId) return;
    setSelectedTaskRef({ projectId, listId, todoId });
  }

  function handleUpdateTask(projectId, listId, todoId, updates) {
    setWorkspace((prev) => ({
      ...prev,
      projects: prev.projects.map((p) => {
        if (p.id !== projectId) return p;
        return {
          ...p,
          activeAgo: 'Active just now',
          lists: p.lists.map((l) => {
            if (l.id !== listId) return l;
            return {
              ...l,
              todos: l.todos.map((t) => (t.id === todoId ? { ...t, ...updates } : t)),
            };
          }),
        };
      }),
    }));
  }

  function handleDeleteTask(projectId, listId, todoId) {
    let deletedTitle = '';
    setWorkspace((prev) => {
      const project = prev.projects.find((p) => p.id === projectId);
      const list = project?.lists.find((l) => l.id === listId);
      const todo = list?.todos.find((t) => t.id === todoId);
      if (!todo) return prev;
      deletedTitle = todo.title;
      const trashEntry = {
        id: `trash-${Date.now()}`,
        type: 'todo',
        title: todo.title,
        projectId,
        projectTitle: project.title,
        listId,
        listTitle: list.title,
        deletedAt: new Date().toISOString(),
        data: todo,
      };
      return {
        ...prev,
        trashItems: [trashEntry, ...(prev.trashItems || [])],
        projects: prev.projects.map((p) => {
          if (p.id !== projectId) return p;
          return {
            ...p,
            activeAgo: 'Active just now',
            lists: p.lists.map((l) =>
              l.id === listId
                ? { ...l, todos: l.todos.filter((t) => t.id !== todoId) }
                : l
            ),
          };
        }),
      };
    });
    if (selectedTaskRef?.todoId === todoId) {
      setSelectedTaskRef(null);
    }
    if (deletedTitle) {
      handleNotify(`Moved "${deletedTitle}" to Trash`);
    }
  }

  function handleAddComment(projectId, listId, todoId, text) {
    const trimmed = (text || '').trim();
    if (!trimmed) return;
    const newComment = {
      id: `comment-${Date.now()}`,
      author: workspace.userName || 'Nitesh Ratre',
      text: trimmed,
      createdAt: 'Just now',
    };
    setWorkspace((prev) => ({
      ...prev,
      projects: prev.projects.map((p) => {
        if (p.id !== projectId) return p;
        return {
          ...p,
          activeAgo: 'Active just now',
          lists: p.lists.map((l) => {
            if (l.id !== listId) return l;
            return {
              ...l,
              todos: l.todos.map((t) =>
                t.id === todoId
                  ? {
                      ...t,
                      comments: (t.comments || 0) + 1,
                      commentList: [...(t.commentList || []), newComment],
                    }
                  : t
              ),
            };
          }),
        };
      }),
    }));
  }

  function handleUpdateSubtask(projectId, listId, todoId, subtaskId, updates) {
    const patch = typeof updates === 'string' ? { title: updates } : updates;
    setWorkspace((prev) => ({
      ...prev,
      projects: prev.projects.map((p) => {
        if (p.id !== projectId) return p;
        return {
          ...p,
          activeAgo: 'Active just now',
          lists: p.lists.map((l) => {
            if (l.id !== listId) return l;
            return {
              ...l,
              todos: l.todos.map((t) => {
                if (t.id !== todoId) return t;
                return {
                  ...t,
                  subtasks: updateSubtaskInTree(t.subtasks || [], subtaskId, patch),
                };
              }),
            };
          }),
        };
      }),
    }));
  }

  function handleDeleteSubtask(projectId, listId, todoId, subtaskId) {
    setWorkspace((prev) => ({
      ...prev,
      projects: prev.projects.map((p) => {
        if (p.id !== projectId) return p;
        return {
          ...p,
          activeAgo: 'Active just now',
          lists: p.lists.map((l) => {
            if (l.id !== listId) return l;
            return {
              ...l,
              todos: l.todos.map((t) => {
                if (t.id !== todoId) return t;
                return {
                  ...t,
                  subtasks: deleteSubtaskInTree(t.subtasks || [], subtaskId),
                };
              }),
            };
          }),
        };
      }),
    }));
  }

  function handleReorderTodos(projectId, listId, newOrderedIds) {
    setWorkspace((prev) => ({
      ...prev,
      projects: prev.projects.map((p) => {
        if (p.id !== projectId) return p;
        return {
          ...p,
          activeAgo: 'Active just now',
          lists: p.lists.map((l) => {
            if (l.id !== listId) return l;
            const byId = new Map(l.todos.map((t) => [t.id, t]));
            const ordered = [];
            const seen = new Set();
            for (const id of newOrderedIds) {
              const item = byId.get(id);
              if (item && !seen.has(id)) {
                ordered.push(item);
                seen.add(id);
              }
            }
            for (const t of l.todos) {
              if (!seen.has(t.id)) {
                ordered.push(t);
              }
            }
            return { ...l, todos: ordered };
          }),
        };
      }),
    }));
  }

  function handleMoveTodo(
    projectId,
    sourceListId,
    todoId,
    targetListId,
    targetTodoId = null,
    position = 'before'
  ) {
    if (!projectId || !sourceListId || !todoId || !targetListId) return;
    if (sourceListId === targetListId && todoId === targetTodoId) return;

    const currentProject = (workspace.projects || []).find((p) => p.id === projectId);
    const currentSourceList = (currentProject?.lists || []).find((l) => l.id === sourceListId);
    const currentTargetList = (currentProject?.lists || []).find((l) => l.id === targetListId);
    const currentMovingTodo = (currentSourceList?.todos || []).find((t) => t.id === todoId);
    const movedTitle = currentMovingTodo?.title || '';
    const targetListTitle = currentTargetList?.title || '';

    setWorkspace((prev) => ({
      ...prev,
      projects: prev.projects.map((p) => {
        if (p.id !== projectId) return p;
        const sourceList = (p.lists || []).find((l) => l.id === sourceListId);
        const targetList = (p.lists || []).find((l) => l.id === targetListId);
        if (!sourceList || !targetList) return p;

        const movingTodo = (sourceList.todos || []).find((t) => t.id === todoId);
        if (!movingTodo) return p;

        // Same-list reorder
        if (sourceListId === targetListId) {
          const withoutMoved = (sourceList.todos || []).filter((t) => t.id !== todoId);
          let insertIdx = withoutMoved.length;
          if (targetTodoId) {
            const idx = withoutMoved.findIndex((t) => t.id === targetTodoId);
            if (idx !== -1) {
              insertIdx = position === 'after' ? idx + 1 : idx;
            }
          }
          const nextTodos = [...withoutMoved];
          nextTodos.splice(insertIdx, 0, movingTodo);
          return {
            ...p,
            activeAgo: 'Active just now',
            lists: p.lists.map((l) => (l.id === sourceListId ? { ...l, todos: nextTodos } : l)),
          };
        }

        // Cross-list move
        return {
          ...p,
          activeAgo: 'Active just now',
          lists: p.lists.map((l) => {
            if (l.id === sourceListId) {
              return { ...l, todos: (l.todos || []).filter((t) => t.id !== todoId) };
            }
            if (l.id === targetListId) {
              const targetTodos = [...(l.todos || [])];
              let insertIdx = targetTodos.length;
              if (targetTodoId) {
                const idx = targetTodos.findIndex((t) => t.id === targetTodoId);
                if (idx !== -1) {
                  insertIdx = position === 'after' ? idx + 1 : idx;
                }
              }
              targetTodos.splice(insertIdx, 0, movingTodo);
              return { ...l, todos: targetTodos };
            }
            return l;
          }),
        };
      }),
    }));

    if (sourceListId !== targetListId) {
      setSelectedTaskRef((curr) =>
        curr && curr.projectId === projectId && curr.todoId === todoId
          ? { ...curr, listId: targetListId }
          : curr
      );
      if (movedTitle && targetListTitle) {
        handleNotify(`Moved "${movedTitle}" to ${targetListTitle}`);
      }
    }
  }

  function handleUpdateList(projectId, listId, updates) {
    setWorkspace((prev) => ({
      ...prev,
      projects: prev.projects.map((p) => {
        if (p.id !== projectId) return p;
        return {
          ...p,
          activeAgo: 'Active just now',
          lists: p.lists.map((l) => (l.id === listId ? { ...l, ...updates } : l)),
        };
      }),
    }));
  }

  function handleReorderLists(projectId, sourceListId, targetListId, position = 'before') {
    if (!projectId || !sourceListId || !targetListId || sourceListId === targetListId) return;
    setWorkspace((prev) => ({
      ...prev,
      projects: prev.projects.map((p) => {
        if (p.id !== projectId) return p;
        const lists = p.lists || [];
        const moving = lists.find((l) => l.id === sourceListId);
        if (!moving) return p;
        const withoutMoved = lists.filter((l) => l.id !== sourceListId);
        const targetIdx = withoutMoved.findIndex((l) => l.id === targetListId);
        if (targetIdx === -1) return p;
        const insertIdx = position === 'after' ? targetIdx + 1 : targetIdx;
        withoutMoved.splice(insertIdx, 0, moving);
        return {
          ...p,
          activeAgo: 'Active just now',
          lists: withoutMoved,
        };
      }),
    }));
  }

  function handleDeleteList(projectId, listId) {
    let deletedTitle = '';
    setWorkspace((prev) => {
      const project = prev.projects.find((p) => p.id === projectId);
      const list = project?.lists.find((l) => l.id === listId);
      if (!list) return prev;
      deletedTitle = list.title;
      const trashEntry = {
        id: `trash-${Date.now()}`,
        type: 'list',
        title: list.title,
        projectId,
        projectTitle: project.title,
        listId: list.id,
        listTitle: list.title,
        deletedAt: new Date().toISOString(),
        data: list,
      };
      return {
        ...prev,
        trashItems: [trashEntry, ...(prev.trashItems || [])],
        projects: prev.projects.map((p) =>
          p.id === projectId
            ? { ...p, activeAgo: 'Active just now', lists: p.lists.filter((l) => l.id !== listId) }
            : p
        ),
      };
    });
    if (selectedTaskRef?.listId === listId) {
      setSelectedTaskRef(null);
    }
    if (route.screen === 'list' && route.listId === listId) {
      handleOpenProject(projectId);
    }
    if (deletedTitle) {
      handleNotify(`Moved "${deletedTitle}" to Trash`);
    }
  }

  function handleUpdateProject(projectId, updates) {
    setWorkspace((prev) => ({
      ...prev,
      projects: prev.projects.map((p) =>
        p.id === projectId ? { ...p, ...updates, activeAgo: 'Active just now' } : p
      ),
    }));
    handleNotify('Project updated');
  }

  function handleTogglePinProject(projectId) {
    const current = (workspace.projects || []).find((p) => p.id === projectId);
    if (!current) return;
    const nextPinned = !current.pinned;
    setWorkspace((prev) => {
      const target = prev.projects.find((p) => p.id === projectId);
      if (!target) return prev;
      const updated = { ...target, pinned: nextPinned };
      const rest = prev.projects.filter((p) => p.id !== projectId);
      const pinned = rest.filter((p) => p.pinned);
      const unpinned = rest.filter((p) => !p.pinned);
      const nextProjects = nextPinned
        ? [...pinned, updated, ...unpinned]
        : [...pinned, updated, ...unpinned];
      return { ...prev, projects: nextProjects };
    });
    handleNotify(nextPinned ? `Pinned "${current.title}"` : `Unpinned "${current.title}"`);
  }

  function handleReorderProjects(
    sourceProjectId,
    targetProjectId = null,
    position = 'before',
    targetPinned = null
  ) {
    if (!sourceProjectId) return;
    if (sourceProjectId === targetProjectId && targetPinned === null) return;

    const currentSource = (workspace.projects || []).find((p) => p.id === sourceProjectId);
    const currentTarget = targetProjectId
      ? (workspace.projects || []).find((p) => p.id === targetProjectId)
      : null;
    if (!currentSource) return;

    const resolvedPinned =
      typeof targetPinned === 'boolean'
        ? targetPinned
        : currentTarget
          ? Boolean(currentTarget.pinned)
          : Boolean(currentSource.pinned);
    const pinChanged = Boolean(currentSource.pinned) !== resolvedPinned;

    setWorkspace((prev) => {
      const moving = prev.projects.find((p) => p.id === sourceProjectId);
      if (!moving) return prev;

      const updatedMoving = { ...moving, pinned: resolvedPinned };
      const remaining = prev.projects.filter((p) => p.id !== sourceProjectId);
      const pinned = remaining.filter((p) => p.pinned);
      const unpinned = remaining.filter((p) => !p.pinned);
      const bucket = resolvedPinned ? [...pinned] : [...unpinned];

      let insertIdx = bucket.length;
      if (targetProjectId) {
        const idx = bucket.findIndex((p) => p.id === targetProjectId);
        if (idx !== -1) {
          insertIdx = position === 'after' ? idx + 1 : idx;
        }
      }
      bucket.splice(insertIdx, 0, updatedMoving);

      return {
        ...prev,
        projects: resolvedPinned ? [...bucket, ...unpinned] : [...pinned, ...bucket],
      };
    });

    if (pinChanged) {
      handleNotify(
        resolvedPinned ? `Pinned "${currentSource.title}"` : `Unpinned "${currentSource.title}"`
      );
    }
  }

  function handleDeleteProject(projectId) {
    let deletedTitle = '';
    setWorkspace((prev) => {
      const project = prev.projects.find((p) => p.id === projectId);
      if (!project) return prev;
      deletedTitle = project.title;
      const trashEntry = {
        id: `trash-project-${Date.now()}`,
        type: 'project',
        title: project.title,
        projectId: project.id,
        projectTitle: project.title,
        originalLocation: 'All Projects',
        deletedAt: new Date().toISOString(),
        data: project,
      };
      return {
        ...prev,
        trashItems: [trashEntry, ...(prev.trashItems || [])],
        projects: prev.projects.filter((p) => p.id !== projectId),
      };
    });
    if (route.projectId === projectId) {
      navigate({ screen: 'dashboard', projectId: null, listId: null, nav: 'home' });
    }
    if (deletedTitle) {
      handleNotify(`Moved "${deletedTitle}" to Trash (30 days retention)`);
    }
  }

  function handleUpdateProjectChecklists(projectId, nextChecklists, trashEntries = []) {
    setWorkspace((prev) => ({
      ...prev,
      trashItems:
        Array.isArray(trashEntries) && trashEntries.length > 0
          ? [...trashEntries, ...(prev.trashItems || [])]
          : prev.trashItems || [],
      projects: prev.projects.map((p) =>
        p.id === projectId
          ? {
              ...p,
              activeAgo: 'Active just now',
              checklists: nextChecklists,
            }
          : p
      ),
    }));
  }

  function handleUpdateChecklistTemplates(nextTemplates) {
    setWorkspace((prev) => ({
      ...prev,
      checklistTemplates: nextTemplates,
    }));
  }

  function handleRestoreTrash(trashId) {
    let restoredTitle = '';
    let restoreError = '';
    setWorkspace((prev) => {
      const item = (prev.trashItems || []).find((x) => x.id === trashId);
      if (!item) return prev;

      if (item.type === 'checklist' || item.type === 'checklist-item') {
        const res = restoreChecklistTrashItem(prev, trashId);
        restoredTitle = res.restored ? res.title : '';
        restoreError = res.error || '';
        return res.workspace;
      }

      restoredTitle = item.title;
      const remainingTrash = (prev.trashItems || []).filter((x) => x.id !== trashId);

      if (item.type === 'project' && item.data) {
        return {
          ...prev,
          trashItems: remainingTrash,
          projects: [item.data, ...prev.projects],
        };
      }

      if (item.type === 'list') {
        return {
          ...prev,
          trashItems: remainingTrash,
          projects: prev.projects.map((p) =>
            p.id === item.projectId
              ? { ...p, activeAgo: 'Active just now', lists: [...p.lists, item.data] }
              : p
          ),
        };
      }

      if (item.type === 'todo') {
        return {
          ...prev,
          trashItems: remainingTrash,
          projects: prev.projects.map((p) => {
            if (p.id !== item.projectId) return p;
            const hasTargetList = p.lists.some((l) => l.id === item.listId);
            return {
              ...p,
              activeAgo: 'Active just now',
              lists: p.lists.map((l, idx) =>
                l.id === item.listId || (!hasTargetList && idx === 0)
                  ? { ...l, todos: [...l.todos, item.data] }
                  : l
              ),
            };
          }),
        };
      }

      return { ...prev, trashItems: remainingTrash };
    });
    if (restoreError) {
      handleNotify(restoreError);
    } else if (restoredTitle) {
      handleNotify(`Restored "${restoredTitle}"`);
    }
  }

  function handleDeletePermanentTrash(trashId) {
    setWorkspace((prev) => ({
      ...prev,
      trashItems: (prev.trashItems || []).filter((x) => x.id !== trashId),
    }));
  }

  function handleUpdateProfile(updatedProfile) {
    setWorkspace((prev) => ({
      ...prev,
      userName: updatedProfile.name.split(' ')[0] || updatedProfile.name,
      userProfile: updatedProfile,
    }));
    if (currentUser) {
      const nextUser = {
        ...currentUser,
        name: updatedProfile.name,
        title: updatedProfile.title,
        bio: updatedProfile.bio,
        timezone: updatedProfile.timezone,
        statusMessage: updatedProfile.statusMessage,
        statusEmoji: updatedProfile.statusEmoji,
        avatarColor: updatedProfile.color || currentUser.avatarColor,
        initials: updatedProfile.initials || currentUser.initials,
        defaultAssignToSelf: Boolean(updatedProfile.defaultAssignToSelf),
      };
      setCurrentUser(nextUser);
      setStoredUser(nextUser);
    }
    if (isActiveOrgUser) {
      updateRemoteUserProfile(updatedProfile);
    }
    handleNotify(`Profile updated for ${updatedProfile.name}`);
  }

  function handleSwitchUser(member) {
    const newProfile = {
      id: member.id,
      name: member.name,
      email: `${member.id}@${workspace.workspaceName.toLowerCase().replace(/\s+/g, '')}.cc`,
      title: `${member.name} • Team Contributor`,
      bio: 'Collaborating in WorkBoard.',
      initials: member.initials,
      color: member.color,
      timezone: 'America/New_York (GMT-5)',
      statusMessage: 'Available for focus',
      statusEmoji: '⚡',
    };
    setWorkspace((prev) => ({
      ...prev,
      userName: member.name,
      userProfile: newProfile,
    }));
    handleNotify(`Switched active user to ${member.name}`);
  }

  const activeProject = workspace.projects.find((p) => p.id === route.projectId);
  const activeList = activeProject?.lists.find((l) => l.id === route.listId);
  const selectedTaskProject = selectedTaskRef
    ? workspace.projects.find((p) => p.id === selectedTaskRef.projectId)
    : null;
  const selectedTaskList = selectedTaskProject?.lists.find(
    (l) => l.id === selectedTaskRef?.listId
  );
  const selectedTask = selectedTaskList?.todos.find(
    (t) => t.id === selectedTaskRef?.todoId
  );

  const orgMembers = useMemo(() => {
    if (Array.isArray(workspace.members) && workspace.members.length > 0) {
      return workspace.members;
    }
    if (currentUser && currentUser.role !== 'SUPERADMIN') {
      return [
        {
          id: currentUser.id,
          name: currentUser.name,
          email: currentUser.email,
          initials:
            currentUser.initials ||
            (currentUser.name ? currentUser.name.trim().slice(0, 2).toUpperCase() : 'U'),
          color: currentUser.avatarColor || '#006946',
        },
      ];
    }
    return [];
  }, [workspace.members, currentUser]);

  const defaultAssigneeId = useMemo(
    () =>
      resolveDefaultTaskAssigneeId({
        currentUser,
        userProfile: workspace.userProfile,
        userName: workspace.userName,
        members: orgMembers,
      }),
    [currentUser, workspace.userProfile, workspace.userName, orgMembers]
  );

  // 1. Loading Splash
  if (authChecking) {
    return (
      <div className="auth-page-container">
        <div style={{ textAlign: 'center', color: 'var(--on-surface-variant)' }}>
          <div className="auth-logo-badge" style={{ margin: '0 auto 12px' }}>
            <span className="material-symbols-outlined" style={{ fontSize: 32, color: 'var(--primary)' }}>
              terrain
            </span>
          </div>
          <p style={{ margin: 0, fontWeight: 500, color: '#cbd5e1' }}>Connecting to WorkBoard...</p>
        </div>
      </div>
    );
  }

  function handleLogout() {
    clearSession();
    setCurrentUser(null);
    navigate({ screen: 'login', projectId: null, listId: null, nav: 'login' });
  }

  // 2. Unauthenticated Flow (Signup or Login)
  if (!currentUser) {
    if (route.screen === 'signup') {
      return (
        <SignupPage
          onRegistered={(user, org) => {
            const fullUser = user?.organization ? user : { ...user, organization: org };
            setCurrentUser(fullUser);
            navigate({ screen: 'pending-approval', projectId: null, listId: null, nav: 'pending-approval' });
          }}
          onNavigateToLogin={() => navigate({ screen: 'login', projectId: null, listId: null, nav: 'login' })}
        />
      );
    }
    return (
      <LoginPage
        onLoggedIn={(user) => {
          setCurrentUser(user);
          if (user.role === 'SUPERADMIN') {
            navigate({ screen: 'admin', projectId: null, listId: null, nav: 'admin' });
          } else if (user.organization?.status === 'ACTIVE') {
            navigate({ screen: 'dashboard', projectId: null, listId: null, nav: 'home' });
          } else {
            navigate({ screen: 'pending-approval', projectId: null, listId: null, nav: 'pending-approval' });
          }
        }}
        onNavigateToSignup={() => navigate({ screen: 'signup', projectId: null, listId: null, nav: 'signup' })}
      />
    );
  }

  // 3. Dedicated Superadmin Portal (Admin functionalities ONLY — no project workspace access)
  if (isSuperadmin) {
    return (
      <SuperadminPanel
        currentUser={currentUser}
        onLogout={handleLogout}
      />
    );
  }

  // 4. Strict Approval Gate: Block pending or rejected organizations from workspace
  if (currentUser.organization?.status !== 'ACTIVE') {
    return (
      <PendingApprovalPage
        user={currentUser}
        onUserUpdated={(freshUser) => setCurrentUser(freshUser)}
        onStatusChanged={(freshUser) => {
          setCurrentUser(freshUser);
          navigate({ screen: 'dashboard', projectId: null, listId: null, nav: 'home' });
        }}
        onLogout={handleLogout}
      />
    );
  }

  const resolvedActiveTool =
    route.screen === 'project-hub'
      ? 'hub'
      : route.screen === 'cards' || route.screen === 'list'
      ? 'todos'
      : route.screen === 'checklist'
      ? 'checklist'
      : route.screen === 'docs' || route.screen === 'doc-detail' || route.screen === 'doc-edit'
      ? 'docs'
      : route.screen === 'schedule'
      ? 'schedule'
      : null;

  return (
    <AppShell
      workspace={workspace}
      activeNav={route.nav}
      activeProject={resolvedActiveTool ? activeProject : null}
      activeTool={resolvedActiveTool}
      activeListId={route.screen === 'list' ? route.listId : null}
      currentUser={currentUser}
      onSelectNav={handleSelectNav}
      onSelectTool={(tool) => activeProject && handleOpenProject(activeProject.id, tool)}
      onJumpToProject={handleOpenProject}
      onJumpToList={handleOpenList}
      onReorderLists={handleReorderLists}
      onOpenTrash={() => setTrashOpen(true)}
      onOpenProfile={(tab = 'profile') => setProfileModalState({ isOpen: true, tab })}
      onLogout={handleLogout}
    >
      {route.screen === 'dashboard' && (
        <ProjectsDashboard
          workspace={workspace}
          members={orgMembers}
          currentUser={currentUser}
          onOpenProject={handleOpenProject}
          onOpenLaunchChecklist={handleOpenLaunchChecklist}
          onCreateHq={handleCreateHq}
          onUpdateHq={handleUpdateHq}
          onDeleteHq={handleDeleteHq}
          onCreateProject={handleCreateProject}
          onUpdateProject={handleUpdateProject}
          onDeleteProject={handleDeleteProject}
          onTogglePinProject={handleTogglePinProject}
          onReorderProjects={handleReorderProjects}
          onSelectNav={handleSelectNav}
        />
      )}

      {route.screen === 'my-tasks' && (
        <MyTasksSection
          workspace={workspace}
          members={orgMembers}
          currentUser={currentUser}
          defaultAssigneeId={defaultAssigneeId}
          onBackHome={() => handleSelectNav('home')}
          onOpenProject={handleOpenProject}
          onToggleTodo={handleToggleTodo}
          onAddTodo={handleAddTodo}
          onUpdateTask={handleUpdateTask}
          onOpenTaskDetail={handleOpenTaskDetail}
        />
      )}

      {route.screen === 'routines' && (
        <MonthlyRoutineChecklist onNavigate={(path) => handleSelectNav(path || 'home')} />
      )}

      {route.screen === 'global-schedule' && (
        <ProjectScheduleView
          projects={workspace.projects}
          globalEvents={workspace.globalScheduleEvents || []}
          members={orgMembers}
          onAddEvent={handleAddScheduleEvent}
          onUpdateEvent={handleUpdateScheduleEvent}
          onDeleteEvent={handleDeleteScheduleEvent}
          onOpenTaskDetail={handleOpenTaskDetail}
          onOpenProject={(pid) => handleOpenProject(pid, 'schedule')}
        />
      )}

      {route.screen === 'project-hub' && activeProject && (
        <ProjectHubView
          project={activeProject}
          members={orgMembers}
          onBackHome={() => handleSelectNav('home')}
          onSelectTool={(tool) => handleOpenProject(activeProject.id, tool)}
          onOpenList={(listId) => handleOpenList(activeProject.id, listId)}
          onOpenChecklist={(checklistId) => handleOpenProject(activeProject.id, 'checklist', checklistId)}
        />
      )}

      {route.screen === 'checklist' && activeProject && (
        <>
          <ProjectToolBar
            project={activeProject}
            activeTool="checklist"
            onBackHome={() => handleSelectNav('home')}
            onSelectTool={(tool) => handleOpenProject(activeProject.id, tool)}
          />
          <ProjectChecklistView
            project={activeProject}
            checklistId={route.checklistId}
            templates={workspace.checklistTemplates || []}
            onSelectChecklist={(nextChecklistId) =>
              navigate({
                screen: 'checklist',
                projectId: activeProject.id,
                checklistId: nextChecklistId,
                listId: null,
                nav: 'home',
              })
            }
            onUpdateProjectChecklists={handleUpdateProjectChecklists}
            onUpdateChecklistTemplates={handleUpdateChecklistTemplates}
            onNotify={handleNotify}
          />
        </>
      )}

      {route.screen === 'cards' && activeProject && (
        <>
          <ProjectToolBar
            project={activeProject}
            activeTool="todos"
            onBackHome={() => handleSelectNav('home')}
            onSelectTool={(tool) => handleOpenProject(activeProject.id, tool)}
          />
          <TodosCardsView
            project={activeProject}
            members={orgMembers}
            defaultAssigneeId={defaultAssigneeId}
            onBackHome={() => handleOpenProject(activeProject.id, 'hub')}
            onOpenList={(listId) => handleOpenList(activeProject.id, listId)}
            onToggleTodo={handleToggleTodo}
            onToggleSubtask={handleToggleSubtask}
            onAddTodo={handleAddTodo}
            onAddSubtask={handleAddSubtask}
            onUpdateSubtask={handleUpdateSubtask}
            onDeleteTodo={handleDeleteTask}
            onDeleteSubtask={handleDeleteSubtask}
            onMoveTodo={handleMoveTodo}
            onCreateList={handleCreateList}
            onUpdateList={handleUpdateList}
            onDeleteList={handleDeleteList}
            onReorderLists={handleReorderLists}
            onOpenTaskDetail={handleOpenTaskDetail}
          />
        </>
      )}

      {route.screen === 'docs' && activeProject && (
        <>
          <ProjectToolBar
            project={activeProject}
            activeTool="docs"
            onBackHome={() => handleSelectNav('home')}
            onSelectTool={(tool) => handleOpenProject(activeProject.id, tool)}
          />
          <ProjectDocsView
            project={activeProject}
            currentUser={currentUser}
            onAddDocItem={handleAddDocItem}
            onUpdateDocItem={handleUpdateDocItem}
            onDeleteDocItem={handleDeleteDocItem}
            onCreateFolder={handleCreateFolder}
            onDeleteFolder={handleDeleteFolder}
            onNotify={handleNotify}
            onReorderDocItems={handleReorderDocItems}
            onOpenDoc={(docId) => navigate({ screen: 'doc-detail', projectId: activeProject.id, docId, nav: 'home' })}
            onWriteDoc={() => navigate({ screen: 'doc-edit', projectId: activeProject.id, docId: 'new', nav: 'home' })}
          />
        </>
      )}

      {(route.screen === 'doc-detail' || route.screen === 'doc-edit') && activeProject && (
        <>
          <ProjectToolBar
            project={activeProject}
            activeTool="docs"
            onBackHome={() => handleSelectNav('home')}
            onSelectTool={(tool) => handleOpenProject(activeProject.id, tool)}
          />
          <ProjectDocFullView
            project={activeProject}
            docId={route.docId}
            currentUser={currentUser}
            onBackToDocs={() => navigate({ screen: 'docs', projectId: activeProject.id, listId: null, nav: 'home' })}
            onAddDocItem={handleAddDocItem}
            onUpdateDocItem={handleUpdateDocItem}
            onDeleteDocItem={handleDeleteDocItem}
            onNotify={handleNotify}
          />
        </>
      )}

      {route.screen === 'schedule' && activeProject && (
        <>
          <ProjectToolBar
            project={activeProject}
            activeTool="schedule"
            onBackHome={() => handleSelectNav('home')}
            onSelectTool={(tool) => handleOpenProject(activeProject.id, tool)}
          />
          <ProjectScheduleView
            project={activeProject}
            members={orgMembers}
            onAddEvent={handleAddScheduleEvent}
            onUpdateEvent={handleUpdateScheduleEvent}
            onDeleteEvent={handleDeleteScheduleEvent}
            onOpenTaskDetail={handleOpenTaskDetail}
          />
        </>
      )}

      {route.screen === 'list' && activeProject && activeList && (
        <>
          <ProjectToolBar
            project={activeProject}
            activeTool="todos"
            onBackHome={() => handleSelectNav('home')}
            onSelectTool={(tool) => handleOpenProject(activeProject.id, tool)}
          />
          <TodosListView
            project={activeProject}
            list={activeList}
            members={orgMembers}
            defaultAssigneeId={defaultAssigneeId}
            onBackHome={() => handleSelectNav('home')}
            onBackToCards={() => handleOpenProject(activeProject.id, 'todos')}
            onOpenList={(listId) => handleOpenList(activeProject.id, listId)}
            onReorderLists={handleReorderLists}
            onCreateList={handleCreateList}
            onToggleTodo={handleToggleTodo}
            onToggleSubtask={handleToggleSubtask}
            onAddTodo={handleAddTodo}
            onAddSubtask={handleAddSubtask}
            onReorderTodos={handleReorderTodos}
            onMoveTodo={handleMoveTodo}
            onOpenTaskDetail={handleOpenTaskDetail}
            onDeleteTodo={handleDeleteTask}
            onDeleteSubtask={handleDeleteSubtask}
            onNotify={handleNotify}
          />
        </>
      )}

      {route.screen === 'secondary' && (
        <section className="hq-card">
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 12 }}>
            <div>
              <span className="pill-tag" style={{ textTransform: 'uppercase' }}>
                {route.nav}
              </span>
              <h1 className="serif" style={{ margin: '10px 0 6px', fontSize: '2rem' }}>
                {route.nav === 'hey' ? 'Hey! Notifications' : `${route.nav[0].toUpperCase()}${route.nav.slice(1)}`}
              </h1>
              <p style={{ margin: 0, color: 'var(--on-surface-variant)' }}>
                Calm, batched updates across {workspace.projects.length} active projects.
              </p>
            </div>
            <button
              type="button"
              className="btn btn-primary"
              onClick={() => handleSelectNav('home')}
            >
              Back to Home
            </button>
          </div>
        </section>
      )}

      <TaskDetailDrawer
        isOpen={Boolean(selectedTask)}
        projectId={selectedTaskRef?.projectId}
        listId={selectedTaskRef?.listId}
        task={selectedTask}
        members={orgMembers}
        defaultAssigneeId={defaultAssigneeId}
        lists={
          (workspace.projects.find((p) => p.id === selectedTaskRef?.projectId)?.lists || [])
        }
        onMoveTask={handleMoveTodo}
        onClose={() => setSelectedTaskRef(null)}
        onUpdateTask={handleUpdateTask}
        onDeleteTask={handleDeleteTask}
        onAddComment={handleAddComment}
        onAddSubtask={handleAddSubtask}
        onToggleSubtask={handleToggleSubtask}
        onUpdateSubtask={handleUpdateSubtask}
        onDeleteSubtask={handleDeleteSubtask}
      />

      <TrashModal
        isOpen={trashOpen}
        trashItems={workspace.trashItems || []}
        onClose={() => setTrashOpen(false)}
        onRestore={handleRestoreTrash}
        onDeletePermanent={handleDeletePermanentTrash}
      />

      <ProfileModal
        isOpen={profileModalState.isOpen}
        initialTab={profileModalState.tab}
        workspace={workspace}
        members={orgMembers}
        onClose={() => setProfileModalState((s) => ({ ...s, isOpen: false }))}
        onUpdateProfile={handleUpdateProfile}
        onSwitchUser={handleSwitchUser}
        onOpenTrash={() => setTrashOpen(true)}
      />

      {toastMessage && (
        <div className="toast-banner" role="status" aria-live="polite">
          <span className="material-symbols-outlined" style={{ fontSize: 18, color: 'var(--primary-fixed)' }}>
            notifications_active
          </span>
          <span>{toastMessage}</span>
        </div>
      )}
    </AppShell>
  );
}
