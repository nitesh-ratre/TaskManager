import { useEffect, useMemo, useRef, useState } from 'react';
import { AppShell } from './components/AppShell.jsx';
import { MonthlyRoutineChecklist } from './components/MonthlyRoutineChecklist.jsx';
import { ProfileModal } from './components/ProfileModal.jsx';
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
  getStoredUser,
  fetchCurrentUser,
  clearSession,
  toggleSubtaskInTree,
  addSubtaskInTree,
  updateSubtaskInTree,
  deleteSubtaskInTree,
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
    } else if (next.screen === 'dashboard') {
      window.location.hash = '#/home';
    } else if (next.screen === 'project-hub') {
      window.location.hash = `#/projects/${next.projectId}`;
    } else if (next.screen === 'cards') {
      window.location.hash = `#/projects/${next.projectId}/todos`;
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
    } else if (navId === 'routines') {
      navigate({ screen: 'routines', projectId: null, listId: null, nav: 'routines' });
    } else {
      navigate({ screen: 'secondary', projectId: null, listId: null, nav: navId });
    }
  }

  function handleOpenProject(projectId, tool = 'hub') {
    if (tool === 'todos') {
      navigate({ screen: 'cards', projectId, listId: null, nav: 'home' });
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
      assigneeId: payload.assigneeId || '',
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
      assigneeId: payload.assigneeId || '',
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
      createdBy: payload.createdBy || workspace.userName || 'Alex',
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

  // Schedule handlers (per project)
  function handleAddScheduleEvent(projectId, payload) {
    const newEvent = {
      id: `event-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      ...payload,
      createdAt: new Date().toISOString(),
    };
    setWorkspace((prev) => ({
      ...prev,
      projects: prev.projects.map((p) =>
        p.id === projectId
          ? {
              ...p,
              activeAgo: 'Active just now',
              scheduleEvents: [...(p.scheduleEvents || []), newEvent],
            }
          : p
      ),
    }));
    handleNotify(`Scheduled "${payload.title}"`);
  }

  function handleUpdateScheduleEvent(projectId, eventId, updates) {
    setWorkspace((prev) => ({
      ...prev,
      projects: prev.projects.map((p) =>
        p.id === projectId
          ? {
              ...p,
              activeAgo: 'Active just now',
              scheduleEvents: (p.scheduleEvents || []).map((ev) =>
                ev.id === eventId ? { ...ev, ...updates } : ev
              ),
            }
          : p
      ),
    }));
    handleNotify('Event updated');
  }

  function handleDeleteScheduleEvent(projectId, eventId) {
    let removedTitle = '';
    setWorkspace((prev) => ({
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
    }));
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
      author: workspace.userName || 'Alex',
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

  function handleRestoreTrash(trashId) {
    let restoredTitle = '';
    setWorkspace((prev) => {
      const item = (prev.trashItems || []).find((x) => x.id === trashId);
      if (!item) return prev;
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
    if (restoredTitle) {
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

  return (
    <AppShell
      workspace={workspace}
      activeNav={route.nav}
      currentUser={currentUser}
      onSelectNav={handleSelectNav}
      onJumpToProject={handleOpenProject}
      onJumpToList={handleOpenList}
      onOpenTrash={() => setTrashOpen(true)}
      onOpenProfile={(tab = 'profile') => setProfileModalState({ isOpen: true, tab })}
      onLogout={handleLogout}
      narrow={route.screen === 'list'}
    >
      {route.screen === 'dashboard' && (
        <ProjectsDashboard
          workspace={workspace}
          members={orgMembers}
          onOpenProject={handleOpenProject}
          onOpenLaunchChecklist={handleOpenLaunchChecklist}
          onCreateProject={handleCreateProject}
          onUpdateProject={handleUpdateProject}
          onDeleteProject={handleDeleteProject}
          onTogglePinProject={handleTogglePinProject}
          onReorderProjects={handleReorderProjects}
          onSelectNav={handleSelectNav}
        />
      )}

      {route.screen === 'routines' && (
        <MonthlyRoutineChecklist onNavigate={(path) => handleSelectNav(path || 'home')} />
      )}

      {route.screen === 'project-hub' && activeProject && (
        <ProjectHubView
          project={activeProject}
          members={orgMembers}
          onBackHome={() => handleSelectNav('home')}
          onSelectTool={(tool) => handleOpenProject(activeProject.id, tool)}
          onOpenList={(listId) => handleOpenList(activeProject.id, listId)}
        />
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
            onBackHome={() => handleSelectNav('home')}
            onBackToCards={() => handleOpenProject(activeProject.id, 'todos')}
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
