import { INITIAL_WORKSPACE } from '../data/seedData.js';

const STORAGE_KEY = 'basecamp.taskmanager.v3';
const AUTH_TOKEN_KEY = 'basecamp.taskmanager.auth_token';
const AUTH_USER_KEY = 'basecamp.taskmanager.auth_user';
export const API_BASE = 'http://localhost:3001/api';

// -----------------------------------------------------------------------------
// AUTH & SESSION STATE
// -----------------------------------------------------------------------------

export function getAuthToken() {
  return localStorage.getItem(AUTH_TOKEN_KEY) || '';
}

export function setAuthToken(token) {
  if (token) {
    localStorage.setItem(AUTH_TOKEN_KEY, token);
  } else {
    localStorage.removeItem(AUTH_TOKEN_KEY);
  }
}

export function getStoredUser() {
  try {
    const raw = localStorage.getItem(AUTH_USER_KEY);
    return raw ? JSON.parse(raw) : null;
  } catch {
    return null;
  }
}

export function setStoredUser(user) {
  if (user) {
    localStorage.setItem(AUTH_USER_KEY, JSON.stringify(user));
  } else {
    localStorage.removeItem(AUTH_USER_KEY);
  }
}

export function clearSession() {
  localStorage.removeItem(AUTH_TOKEN_KEY);
  localStorage.removeItem(AUTH_USER_KEY);
}

function getAuthHeaders(extra = {}) {
  const token = getAuthToken();
  const headers = {
    'Content-Type': 'application/json',
    ...extra,
  };
  if (token) {
    headers.Authorization = `Bearer ${token}`;
  }
  return headers;
}

export async function signupOrganization(payload) {
  const res = await fetch(`${API_BASE}/auth/signup-org`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
  });
  const data = await res.json();
  if (!res.ok) {
    throw new Error(data.error || 'Failed to register organization');
  }
  if (data.token) {
    setAuthToken(data.token);
    const fullUser = data.user?.organization ? data.user : { ...data.user, organization: data.organization };
    setStoredUser(fullUser);
  }
  return data;
}

export async function loginUser(payload) {
  const res = await fetch(`${API_BASE}/auth/login`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
  });
  const data = await res.json();
  if (!res.ok) {
    throw new Error(data.error || 'Invalid email or password');
  }
  if (data.token) {
    setAuthToken(data.token);
    const fullUser = data.user?.organization ? data.user : { ...data.user, organization: data.organization };
    setStoredUser(fullUser);
  }
  return data;
}

export async function fetchCurrentUser() {
  const token = getAuthToken();
  if (!token) return null;
  try {
    const res = await fetch(`${API_BASE}/auth/me`, {
      headers: getAuthHeaders(),
    });
    if (!res.ok) {
      if (res.status === 401) clearSession();
      return null;
    }
    const data = await res.json();
    if (data.user) {
      setStoredUser(data.user);
      return data.user;
    }
    return null;
  } catch {
    return getStoredUser();
  }
}

// -----------------------------------------------------------------------------
// SUPERADMIN API
// -----------------------------------------------------------------------------

export async function listSuperadminOrganizations() {
  const res = await fetch(`${API_BASE}/admin/organizations`, {
    headers: getAuthHeaders(),
  });
  const data = await res.json();
  if (!res.ok) {
    throw new Error(data.error || 'Failed to fetch organizations list');
  }
  return data;
}

export async function updateSuperadminOrgStatus(orgId, status) {
  const res = await fetch(`${API_BASE}/admin/organizations/${orgId}/status`, {
    method: 'POST',
    headers: getAuthHeaders(),
    body: JSON.stringify({ status }),
  });
  const data = await res.json();
  if (!res.ok) {
    throw new Error(data.error || 'Failed to update organization status');
  }
  return data;
}

export async function fetchSuperadminSystemStatus() {
  const [healthRes, dbRes] = await Promise.all([
    fetch('http://localhost:3001/health'),
    fetch(`${API_BASE}/database/status`, { headers: getAuthHeaders() }),
  ]);
  const health = healthRes.ok ? await healthRes.json() : null;
  const database = dbRes.ok ? await dbRes.json() : null;
  return { health, database };
}

// -----------------------------------------------------------------------------
// ROUTINES & HABITS PERSISTENCE
// -----------------------------------------------------------------------------

export async function fetchRemoteRoutines() {
  try {
    const res = await fetch(`${API_BASE}/routines`, {
      headers: getAuthHeaders(),
    });
    if (!res.ok) return null;
    return await res.json();
  } catch {
    return null;
  }
}

export async function syncRemoteRoutines(habits) {
  try {
    await fetch(`${API_BASE}/routines`, {
      method: 'PUT',
      headers: getAuthHeaders(),
      body: JSON.stringify({ habits }),
    });
  } catch {
    // Offline fallback
  }
}

// -----------------------------------------------------------------------------
// WORKSPACE STATE MANAGEMENT & SYNC
// -----------------------------------------------------------------------------

export function getTodayDateInputValue() {
  return getRelativeDateInputValue(0);
}

export function getRelativeDateInputValue(offsetDays = 0) {
  const now = new Date();
  const target = new Date(now.getFullYear(), now.getMonth(), now.getDate() + offsetDays);
  const year = target.getFullYear();
  const month = String(target.getMonth() + 1).padStart(2, '0');
  const day = String(target.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

export function formatDateInputDisplay(isoOrString) {
  if (!isoOrString || typeof isoOrString !== 'string') return '';
  const trimmed = isoOrString.trim();
  if (/^\d{4}-\d{2}-\d{2}$/.test(trimmed)) {
    const [y, m, d] = trimmed.split('-').map(Number);
    const date = new Date(y, m - 1, d);
    if (!Number.isNaN(date.getTime())) {
      return date.toLocaleDateString('en-US', { month: 'short', day: 'numeric' });
    }
  }
  return trimmed;
}

export function computeTrashExpiry(deletedAtISO, bufferDays = 30) {
  if (!deletedAtISO) return { daysRemaining: bufferDays, isExpired: false, expiryDateString: '' };
  const deletedTime = new Date(deletedAtISO).getTime();
  if (Number.isNaN(deletedTime)) {
    return { daysRemaining: bufferDays, isExpired: false, expiryDateString: '' };
  }
  const expiryTime = deletedTime + bufferDays * 24 * 60 * 60 * 1000;
  const now = Date.now();
  const msRemaining = expiryTime - now;
  const daysRemaining = Math.max(0, Math.ceil(msRemaining / (24 * 60 * 60 * 1000)));
  const expiryDate = new Date(expiryTime);
  const expiryDateString = expiryDate.toLocaleDateString('en-US', {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
  });
  return {
    daysRemaining,
    isExpired: msRemaining <= 0,
    expiryDateString,
  };
}

export function normalizeSubtasks(subtasks) {
  if (!Array.isArray(subtasks)) return [];
  return subtasks.filter(Boolean).map((s) => ({
    ...s,
    done: Boolean(s.done),
    subtasks: normalizeSubtasks(s.subtasks),
  }));
}

export function subtaskTreeMatchesQuery(subtasks, query) {
  if (!query || !Array.isArray(subtasks) || subtasks.length === 0) return false;
  for (const s of subtasks) {
    if (!s) continue;
    if (String(s.title || '').toLowerCase().includes(query)) return true;
    if (Array.isArray(s.subtasks) && s.subtasks.length > 0) {
      if (subtaskTreeMatchesQuery(s.subtasks, query)) return true;
    }
  }
  return false;
}

export function toggleSubtaskInTree(subtasks, targetId) {
  if (!Array.isArray(subtasks)) return [];
  return subtasks.map((s) => {
    if (s.id === targetId) {
      return { ...s, done: !s.done };
    }
    if (Array.isArray(s.subtasks) && s.subtasks.length > 0) {
      return { ...s, subtasks: toggleSubtaskInTree(s.subtasks, targetId) };
    }
    return s;
  });
}

export function addSubtaskInTree(subtasks, parentSubtaskId, newSub) {
  const list = Array.isArray(subtasks) ? subtasks : [];
  if (!parentSubtaskId) {
    return [...list, { ...newSub, subtasks: Array.isArray(newSub.subtasks) ? newSub.subtasks : [] }];
  }
  return list.map((s) => {
    if (s.id === parentSubtaskId) {
      return {
        ...s,
        subtasks: [
          ...(Array.isArray(s.subtasks) ? s.subtasks : []),
          { ...newSub, subtasks: Array.isArray(newSub.subtasks) ? newSub.subtasks : [] },
        ],
      };
    }
    if (Array.isArray(s.subtasks) && s.subtasks.length > 0) {
      return { ...s, subtasks: addSubtaskInTree(s.subtasks, parentSubtaskId, newSub) };
    }
    return s;
  });
}

export function updateSubtaskInTree(subtasks, targetId, patch) {
  if (!Array.isArray(subtasks)) return [];
  return subtasks.map((s) => {
    if (s.id === targetId) {
      return { ...s, ...patch };
    }
    if (Array.isArray(s.subtasks) && s.subtasks.length > 0) {
      return { ...s, subtasks: updateSubtaskInTree(s.subtasks, targetId, patch) };
    }
    return s;
  });
}

export function deleteSubtaskInTree(subtasks, targetId) {
  if (!Array.isArray(subtasks)) return [];
  return subtasks
    .filter((s) => s.id !== targetId)
    .map((s) =>
      Array.isArray(s.subtasks) && s.subtasks.length > 0
        ? { ...s, subtasks: deleteSubtaskInTree(s.subtasks, targetId) }
        : s
    );
}

export function countSubtasksInTree(subtasks) {
  if (!Array.isArray(subtasks) || subtasks.length === 0) {
    return { total: 0, done: 0 };
  }
  let total = 0;
  let done = 0;
  for (const s of subtasks) {
    total += 1;
    if (s.done) done += 1;
    if (Array.isArray(s.subtasks) && s.subtasks.length > 0) {
      const child = countSubtasksInTree(s.subtasks);
      total += child.total;
      done += child.done;
    }
  }
  return { total, done };
}

export const DEFAULT_CHECKLIST_TEMPLATES = [
  {
    id: 'tpl-builtin-exam-syllabus',
    name: 'Exam Subject Syllabus',
    description: 'Core topics, practice sets, and full mock revision',
    builtIn: true,
    sections: [
      {
        title: 'Core Topics',
        items: [
          { title: 'Foundations & Core Concepts', note: '' },
          { title: 'Standard Problem Types', note: '' },
          { title: 'High-Difficulty Edge Cases', note: '' },
        ],
      },
      {
        title: 'Practice & Drill',
        items: [
          { title: 'Topic-Wise Practice Set (50+ Qs)', note: '' },
          { title: 'Timed Sectional Drill', note: '' },
        ],
      },
      {
        title: 'Revision & Mocks',
        items: [
          { title: 'Error Log & Formula Sheet', note: '' },
          {
            title: 'Full Mock Verification',
            note: '',
            children: [
              { title: 'Timed attempt under exam rules', note: '' },
              { title: 'Review incorrect & slow questions', note: '' },
            ],
          },
        ],
      },
    ],
  },
  {
    id: 'tpl-builtin-software-release',
    name: 'Software Release Readiness',
    description: 'Pre-dev spec, implementation, QA & deployment gates',
    builtIn: true,
    sections: [
      {
        title: 'Pre-Dev Spec',
        items: [
          { title: 'Problem & Scope Agreed', note: '' },
          { title: 'Data Model & API Contracts', note: '' },
        ],
      },
      {
        title: 'Implementation',
        items: [
          { title: 'Core Feature & Edge Cases', note: '' },
          { title: 'Unit & Regression Tests Green', note: '' },
        ],
      },
      {
        title: 'QA & Deploy',
        items: [
          { title: 'Production Build & Smoke Check', note: '' },
          { title: 'Docs & Release Notes Updated', note: '' },
        ],
      },
    ],
  },
];

export function makeChecklistId(prefix = 'chk') {
  return `${prefix}-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
}

export function normalizeChecklistStatus(status) {
  if (status === 'completed' || status === 'in_progress') return status;
  return 'not_started';
}

export function cycleChecklistStatus(status) {
  if (status === 'not_started') return 'in_progress';
  if (status === 'in_progress') return 'completed';
  return 'not_started';
}

export function syncChecklistNodeStatus(node) {
  const children = Array.isArray(node?.children) ? node.children : [];
  if (children.length === 0) return node;
  const allCompleted = children.every((c) => c.status === 'completed');
  const anyActive = children.some((c) => c.status === 'completed' || c.status === 'in_progress');
  const nextStatus = allCompleted
    ? 'completed'
    : anyActive
    ? 'in_progress'
    : node.status === 'in_progress'
    ? 'in_progress'
    : 'not_started';
  return nextStatus === node.status ? node : { ...node, status: nextStatus };
}

export function normalizeChecklistItems(items) {
  if (!Array.isArray(items)) return [];
  return items.filter(Boolean).map(normalizeChecklistItem);
}

export function normalizeChecklistItem(item) {
  if (!item || typeof item !== 'object') {
    return {
      id: makeChecklistId('item'),
      title: 'Untitled point',
      status: 'not_started',
      note: '',
      collapsed: false,
      children: [],
      createdAt: new Date().toISOString(),
    };
  }
  const { points: _ignoredPoints, ...rest } = item;
  const children = normalizeChecklistItems(item.children);
  const base = {
    ...rest,
    id: item.id || makeChecklistId('item'),
    title: String(item.title || '').trim() || 'Untitled point',
    status: normalizeChecklistStatus(item.status),
    note: String(item.note || ''),
    collapsed: Boolean(item.collapsed),
    children,
    createdAt: item.createdAt || new Date().toISOString(),
  };
  return syncChecklistNodeStatus(base);
}

export function normalizeChecklistSections(sections) {
  if (!Array.isArray(sections)) return [];
  return sections.filter(Boolean).map((sec) => ({
    id: sec.id || makeChecklistId('sec'),
    title: String(sec.title || '').trim() || 'General',
    collapsed: Boolean(sec.collapsed),
    items: normalizeChecklistItems(sec.items),
  }));
}

export function normalizeChecklistBoards(checklists) {
  if (!Array.isArray(checklists)) return [];
  return checklists.filter(Boolean).map((board) => ({
    id: board.id || makeChecklistId('chk'),
    title: String(board.title || '').trim() || 'Checklist',
    createdAt: board.createdAt || new Date().toISOString(),
    sections: normalizeChecklistSections(board.sections),
  }));
}

function normalizeTemplateItems(items) {
  if (!Array.isArray(items)) return [];
  return items.filter(Boolean).map((item) => ({
    title: String(item.title || '').trim() || 'Untitled point',
    note: String(item.note || ''),
    children: normalizeTemplateItems(item.children),
  }));
}

function normalizeTemplateSections(sections) {
  if (!Array.isArray(sections)) return [];
  return sections.filter(Boolean).map((sec) => ({
    title: String(sec.title || '').trim() || 'General',
    items: normalizeTemplateItems(sec.items),
  }));
}

export function normalizeChecklistTemplates(rawTemplates) {
  const builtIns = DEFAULT_CHECKLIST_TEMPLATES.map((tpl) => ({
    ...tpl,
    builtIn: true,
    sections: normalizeTemplateSections(tpl.sections),
  }));
  const builtInIds = new Set(builtIns.map((t) => t.id));
  if (!Array.isArray(rawTemplates)) {
    return builtIns;
  }
  const custom = rawTemplates
    .filter((t) => t && !t.builtIn && !builtInIds.has(t.id))
    .map((t) => ({
      id: t.id || makeChecklistId('tpl'),
      name: String(t.name || '').trim() || 'Custom Template',
      description: String(t.description || ''),
      builtIn: false,
      createdAt: t.createdAt || new Date().toISOString(),
      sections: normalizeTemplateSections(t.sections),
    }));
  return [...builtIns, ...custom];
}

export function tallyChecklistItems(items) {
  let totalItems = 0;
  let completedItems = 0;
  let inProgressItems = 0;
  let notStartedItems = 0;
  let nodeCount = 0;

  function walk(list) {
    for (const item of list || []) {
      if (!item) continue;
      nodeCount += 1;
      const children = Array.isArray(item.children) ? item.children : [];
      if (children.length > 0) {
        walk(children);
        continue;
      }
      const status = normalizeChecklistStatus(item.status);
      totalItems += 1;
      if (status === 'completed') {
        completedItems += 1;
      } else if (status === 'in_progress') {
        inProgressItems += 1;
      } else {
        notStartedItems += 1;
      }
    }
  }

  walk(items);

  const pct = totalItems === 0 ? 0 : Math.round((completedItems / totalItems) * 100);
  return {
    totalItems,
    completedItems,
    inProgressItems,
    notStartedItems,
    nodeCount,
    pct,
  };
}

export function countChecklistSubtree(item) {
  const children = Array.isArray(item?.children) ? item.children : [];
  if (children.length === 0) return tallyChecklistItems(item ? [item] : []);
  return tallyChecklistItems(children);
}

export function countChecklistBoard(board) {
  const items = [];
  for (const sec of board?.sections || []) {
    for (const item of sec?.items || []) {
      items.push(item);
    }
  }
  return tallyChecklistItems(items);
}

export function countProjectChecklists(project) {
  const boards = Array.isArray(project?.checklists) ? project.checklists : [];
  const items = [];
  for (const board of boards) {
    for (const sec of board?.sections || []) {
      for (const item of sec?.items || []) {
        items.push(item);
      }
    }
  }
  return {
    boardCount: boards.length,
    ...tallyChecklistItems(items),
  };
}

function setChecklistSubtreeStatus(node, status) {
  const children = Array.isArray(node.children) ? node.children : [];
  return {
    ...node,
    status,
    children: children.map((c) => setChecklistSubtreeStatus(c, status)),
  };
}

export function findChecklistItemInTree(items, targetId) {
  for (const item of items || []) {
    if (!item) continue;
    if (item.id === targetId) return item;
    if (Array.isArray(item.children) && item.children.length > 0) {
      const found = findChecklistItemInTree(item.children, targetId);
      if (found) return found;
    }
  }
  return null;
}

export function checklistTreeMatchesQuery(items, query) {
  if (!query) return true;
  const q = String(query).trim().toLowerCase();
  if (!q) return true;
  for (const item of items || []) {
    if (!item) continue;
    if (
      String(item.title || '').toLowerCase().includes(q) ||
      String(item.note || '').toLowerCase().includes(q)
    ) {
      return true;
    }
    if (Array.isArray(item.children) && checklistTreeMatchesQuery(item.children, q)) {
      return true;
    }
  }
  return false;
}

export function checklistHasNestedItems(items) {
  for (const item of items || []) {
    if (item && Array.isArray(item.children) && item.children.length > 0) return true;
  }
  return false;
}

export function cycleChecklistItemStatusInTree(items, targetId) {
  if (!Array.isArray(items)) return [];
  return items.map((item) => {
    const children = Array.isArray(item.children) ? item.children : [];
    if (item.id === targetId) {
      if (children.length === 0) {
        return { ...item, status: cycleChecklistStatus(item.status) };
      }
      if (item.status === 'completed') {
        return setChecklistSubtreeStatus(item, 'not_started');
      }
      if (item.status === 'in_progress') {
        return setChecklistSubtreeStatus(item, 'completed');
      }
      const anyChildActive = children.some(
        (c) => c.status === 'completed' || c.status === 'in_progress'
      );
      if (anyChildActive) {
        return setChecklistSubtreeStatus(item, 'completed');
      }
      return { ...item, status: 'in_progress' };
    }
    if (children.length > 0) {
      const nextChildren = cycleChecklistItemStatusInTree(children, targetId);
      if (nextChildren !== children) {
        const allCompleted = nextChildren.every((c) => c.status === 'completed');
        const anyActive = nextChildren.some(
          (c) => c.status === 'completed' || c.status === 'in_progress'
        );
        const nextStatus = allCompleted
          ? 'completed'
          : anyActive
          ? 'in_progress'
          : 'not_started';
        return { ...item, status: nextStatus, children: nextChildren };
      }
    }
    return item;
  });
}

export function addChecklistChildInTree(items, parentId, newNodes) {
  const list = Array.isArray(items) ? items : [];
  const rawNodes = Array.isArray(newNodes) ? newNodes : [newNodes];
  const prepared = rawNodes.filter(Boolean).map((n) => normalizeChecklistItem(n));
  if (prepared.length === 0) return list;

  if (!parentId) {
    return [...list, ...prepared];
  }

  return list.map((item) => {
    const children = Array.isArray(item.children) ? item.children : [];
    if (item.id === parentId) {
      const nextChildren = [...children, ...prepared];
      const allCompleted = nextChildren.every((c) => c.status === 'completed');
      const anyActive = nextChildren.some(
        (c) => c.status === 'completed' || c.status === 'in_progress'
      );
      const nextStatus = allCompleted
        ? 'completed'
        : anyActive
        ? 'in_progress'
        : item.status === 'completed'
        ? 'in_progress'
        : item.status;
      return {
        ...item,
        collapsed: false,
        status: nextStatus,
        children: nextChildren,
      };
    }
    if (children.length > 0) {
      const nextChildren = addChecklistChildInTree(children, parentId, prepared);
      if (nextChildren !== children) {
        return syncChecklistNodeStatus({ ...item, children: nextChildren });
      }
    }
    return item;
  });
}

export function updateChecklistItemInTree(items, targetId, patch) {
  if (!Array.isArray(items)) return [];
  return items.map((item) => {
    const children = Array.isArray(item.children) ? item.children : [];
    if (item.id === targetId) {
      return { ...item, ...patch };
    }
    if (children.length > 0) {
      const nextChildren = updateChecklistItemInTree(children, targetId, patch);
      if (nextChildren !== children) {
        return syncChecklistNodeStatus({ ...item, children: nextChildren });
      }
    }
    return item;
  });
}

export function deleteChecklistItemInTree(items, targetId) {
  if (!Array.isArray(items)) return { items: [], removed: null };
  let removed = null;
  const next = [];
  for (const item of items) {
    if (!item) continue;
    if (item.id === targetId) {
      removed = item;
      continue;
    }
    const children = Array.isArray(item.children) ? item.children : [];
    if (children.length > 0) {
      const res = deleteChecklistItemInTree(children, targetId);
      if (res.removed) {
        removed = res.removed;
        const nextChildren = res.items;
        if (nextChildren.length === 0) {
          next.push({ ...item, children: [] });
        } else {
          const allCompleted = nextChildren.every((c) => c.status === 'completed');
          const anyActive = nextChildren.some(
            (c) => c.status === 'completed' || c.status === 'in_progress'
          );
          const nextStatus = allCompleted
            ? 'completed'
            : anyActive
            ? 'in_progress'
            : 'not_started';
          next.push({ ...item, status: nextStatus, children: nextChildren });
        }
        continue;
      }
    }
    next.push(item);
  }
  return { items: next, removed };
}

export function moveChecklistItemInTree(items, targetId, direction) {
  if (!Array.isArray(items)) return [];
  const idx = items.findIndex((it) => it.id === targetId);
  if (idx !== -1) {
    const nextIdx = idx + direction;
    if (nextIdx < 0 || nextIdx >= items.length) return items;
    const copy = [...items];
    const [moved] = copy.splice(idx, 1);
    copy.splice(nextIdx, 0, moved);
    return copy;
  }
  return items.map((item) => {
    const children = Array.isArray(item.children) ? item.children : [];
    if (children.length === 0) return item;
    const nextChildren = moveChecklistItemInTree(children, targetId, direction);
    return nextChildren === children ? item : { ...item, children: nextChildren };
  });
}

export function reorderChecklistSiblingsInTree(items, sourceId, targetId) {
  if (!Array.isArray(items) || !sourceId || !targetId || sourceId === targetId) return items;
  const fromIdx = items.findIndex((it) => it.id === sourceId);
  const toIdx = items.findIndex((it) => it.id === targetId);
  if (fromIdx !== -1 && toIdx !== -1) {
    const copy = [...items];
    const [moved] = copy.splice(fromIdx, 1);
    copy.splice(toIdx, 0, moved);
    return copy;
  }
  return items.map((item) => {
    const children = Array.isArray(item.children) ? item.children : [];
    if (children.length === 0) return item;
    const nextChildren = reorderChecklistSiblingsInTree(children, sourceId, targetId);
    return nextChildren === children ? item : { ...item, children: nextChildren };
  });
}

export function indentChecklistItemInTree(items, targetId) {
  if (!Array.isArray(items)) return items;
  const idx = items.findIndex((it) => it.id === targetId);
  if (idx > 0) {
    const copy = [...items];
    const target = copy[idx];
    const prevSibling = copy[idx - 1];
    copy.splice(idx, 1);
    const prevChildren = [...(Array.isArray(prevSibling.children) ? prevSibling.children : []), target];
    const allCompleted = prevChildren.every((c) => c.status === 'completed');
    const anyActive = prevChildren.some(
      (c) => c.status === 'completed' || c.status === 'in_progress'
    );
    copy[idx - 1] = {
      ...prevSibling,
      collapsed: false,
      status: allCompleted
        ? 'completed'
        : anyActive
        ? 'in_progress'
        : prevSibling.status === 'completed'
        ? 'in_progress'
        : prevSibling.status,
      children: prevChildren,
    };
    return copy;
  }
  return items.map((item) => {
    const children = Array.isArray(item.children) ? item.children : [];
    if (children.length === 0) return item;
    const nextChildren = indentChecklistItemInTree(children, targetId);
    return nextChildren === children
      ? item
      : syncChecklistNodeStatus({ ...item, children: nextChildren });
  });
}

export function outdentChecklistItemInTree(items, targetId) {
  if (!Array.isArray(items)) return items;
  for (let i = 0; i < items.length; i += 1) {
    const parent = items[i];
    const children = Array.isArray(parent.children) ? parent.children : [];
    const childIdx = children.findIndex((c) => c.id === targetId);
    if (childIdx !== -1) {
      const target = children[childIdx];
      const remainingChildren = children.filter((_, idx) => idx !== childIdx);
      const updatedParent =
        remainingChildren.length === 0
          ? { ...parent, children: [] }
          : syncChecklistNodeStatus({ ...parent, children: remainingChildren });
      const copy = [...items];
      copy.splice(i, 1, updatedParent, target);
      return copy;
    }
    if (children.length > 0) {
      const nextChildren = outdentChecklistItemInTree(children, targetId);
      if (nextChildren !== children) {
        const copy = [...items];
        copy[i] = syncChecklistNodeStatus({ ...parent, children: nextChildren });
        return copy;
      }
    }
  }
  return items;
}

export function setAllChecklistCollapsedInTree(items, collapsed) {
  if (!Array.isArray(items)) return [];
  return items.map((item) => {
    const children = Array.isArray(item.children) ? item.children : [];
    if (children.length === 0) return item;
    return {
      ...item,
      collapsed: Boolean(collapsed),
      children: setAllChecklistCollapsedInTree(children, collapsed),
    };
  });
}

export function createBlankChecklistBoard(title = 'New Checklist') {
  const now = new Date().toISOString();
  return {
    id: makeChecklistId('chk'),
    title: String(title || '').trim() || 'New Checklist',
    createdAt: now,
    sections: [
      {
        id: makeChecklistId('sec'),
        title: 'General',
        collapsed: false,
        items: [],
      },
    ],
  };
}

function instantiateChecklistNodes(items, now) {
  if (!Array.isArray(items)) return [];
  return items.filter(Boolean).map((item) => ({
    id: makeChecklistId('item'),
    title: String(item.title || '').trim() || 'Untitled point',
    status: 'not_started',
    note: String(item.note || ''),
    collapsed: false,
    children: instantiateChecklistNodes(item.children, now),
    createdAt: now,
  }));
}

export function instantiateChecklistTemplate(template, boardTitle) {
  const now = new Date().toISOString();
  const title = String(boardTitle || template?.name || '').trim() || 'Checklist';
  const rawSections = Array.isArray(template?.sections) ? template.sections : [];
  const sections =
    rawSections.length > 0
      ? rawSections.map((sec) => ({
          id: makeChecklistId('sec'),
          title: String(sec?.title || '').trim() || 'General',
          collapsed: false,
          items: instantiateChecklistNodes(sec?.items, now),
        }))
      : [
          {
            id: makeChecklistId('sec'),
            title: 'General',
            collapsed: false,
            items: [],
          },
        ];

  return {
    id: makeChecklistId('chk'),
    title,
    createdAt: now,
    sections,
  };
}

function extractTemplateNodes(items) {
  if (!Array.isArray(items)) return [];
  return items.filter(Boolean).map((item) => ({
    title: String(item.title || '').trim() || 'Untitled point',
    note: String(item.note || ''),
    children: extractTemplateNodes(item.children),
  }));
}

export function createTemplateFromBoard(board, name, description = '') {
  const templateName = String(name || board?.title || '').trim() || 'Custom Template';
  const sections = (board?.sections || []).map((sec) => ({
    title: String(sec?.title || '').trim() || 'General',
    items: extractTemplateNodes(sec?.items),
  }));
  return {
    id: makeChecklistId('tpl'),
    name: templateName,
    description: String(description || '').trim(),
    builtIn: false,
    createdAt: new Date().toISOString(),
    sections,
  };
}

export function parseOutlineToChecklistNodes(rawText) {
  const lines = String(rawText || '').split(/\r?\n/);
  const now = new Date().toISOString();
  const roots = [];
  const stack = []; // { indent: number, node: object }
  let activeHeadingIndent = null;

  for (const rawLine of lines) {
    if (!rawLine || !rawLine.trim()) continue;

    // Measure indentation (tab counts as 2 spaces)
    let rawIndent = 0;
    for (let i = 0; i < rawLine.length; i += 1) {
      if (rawLine[i] === ' ') rawIndent += 1;
      else if (rawLine[i] === '\t') rawIndent += 2;
      else break;
    }

    let body = rawLine.trim();
    let status = 'not_started';

    // Strip checkbox markers like - [x] or - [ ]
    const checkboxMatch = body.match(/^[-*+•]\s+\[([xX ])\]\s+(.*)$/);
    const isBullet = Boolean(checkboxMatch) || /^[-*+•]\s+/.test(body);
    const isMarkdownHeading = !isBullet && /^#{1,6}\s+/.test(body);
    const isNumbered = !isBullet && !isMarkdownHeading && /^\d+[.)]\s+/.test(body);

    if (checkboxMatch) {
      status = checkboxMatch[1].toLowerCase() === 'x' ? 'completed' : 'not_started';
      body = checkboxMatch[2].trim();
    } else if (isBullet) {
      body = body.replace(/^[-*+•]\s+/, '').trim();
    } else if (isMarkdownHeading) {
      body = body.replace(/^#{1,6}\s+/, '').trim();
    } else if (isNumbered) {
      body = body.replace(/^\d+[.)]\s+/, '').trim();
    }

    if (!body) continue;

    // Support unindented headings (numbered, markdown, colon, or plain) followed by "- child" bullets
    let effectiveIndent = rawIndent;
    if (isBullet && activeHeadingIndent !== null && rawIndent <= activeHeadingIndent) {
      effectiveIndent = activeHeadingIndent + 0.5;
    } else if (!isBullet && rawIndent <= (activeHeadingIndent ?? -1)) {
      activeHeadingIndent = null;
    }

    const endsWithColon = /:\s*$/.test(body);
    if (!isBullet) {
      activeHeadingIndent = rawIndent;
      if (endsWithColon) {
        body = body.replace(/:\s*$/, '').trim();
      }
    } else if (endsWithColon && effectiveIndent > (activeHeadingIndent ?? -1)) {
      activeHeadingIndent = effectiveIndent;
      body = body.replace(/:\s*$/, '').trim();
    }

    if (!body) continue;

    const node = {
      id: makeChecklistId('item'),
      title: body,
      status,
      note: '',
      collapsed: false,
      children: [],
      createdAt: now,
    };

    while (stack.length > 0 && stack[stack.length - 1].indent >= effectiveIndent) {
      stack.pop();
    }

    if (stack.length === 0) {
      roots.push(node);
    } else {
      stack[stack.length - 1].node.children.push(node);
    }
    stack.push({ indent: effectiveIndent, node });
  }

  return roots.map(normalizeChecklistItem);
}

export function parseOutlineToChecklistSections(rawText, fallbackSectionTitle = 'General') {
  const roots = parseOutlineToChecklistNodes(rawText);
  if (roots.length === 0) return [];

  const sections = [];
  let pendingLooseItems = [];
  const defaultTitle = String(fallbackSectionTitle || '').trim() || 'General';

  function flushLoose() {
    if (pendingLooseItems.length === 0) return;
    sections.push({
      id: makeChecklistId('sec'),
      title: sections.length === 0 ? defaultTitle : 'General',
      collapsed: false,
      items: pendingLooseItems,
    });
    pendingLooseItems = [];
  }

  for (const root of roots) {
    if (Array.isArray(root.children) && root.children.length > 0) {
      flushLoose();
      sections.push({
        id: makeChecklistId('sec'),
        title: root.title,
        collapsed: false,
        items: root.children,
      });
    } else {
      pendingLooseItems.push(root);
    }
  }
  flushLoose();

  return sections;
}

export function parseBulkChecklistLines(rawText) {
  const lines = String(rawText || '').split(/\r?\n/);
  const parsed = [];
  for (const rawLine of lines) {
    const line = rawLine.trim();
    if (!line) continue;
    const lastPipe = line.lastIndexOf('|');
    if (lastPipe > 0) {
      const left = line.slice(0, lastPipe).trim();
      const right = line.slice(lastPipe + 1).trim();
      if (left.length > 0 && /^\d+$/.test(right)) {
        parsed.push({ title: left });
        continue;
      }
    }
    parsed.push({ title: line });
  }
  return parsed;
}

export function restoreChecklistTrashItem(workspace, trashId) {
  const rawTrash = Array.isArray(workspace?.trashItems) ? workspace.trashItems : [];
  const entry = rawTrash.find((x) => x.id === trashId);
  if (!entry || (entry.type !== 'checklist' && entry.type !== 'checklist-item')) {
    return { workspace, restored: false, title: '', error: '' };
  }

  const projects = Array.isArray(workspace?.projects) ? workspace.projects : [];
  const parentExists = projects.some((p) => p.id === entry.projectId);
  if (!parentExists) {
    return {
      workspace,
      restored: false,
      title: entry.title || '',
      error: 'Parent project no longer exists',
    };
  }

  const remainingTrash = rawTrash.filter((x) => x.id !== trashId);

  if (entry.type === 'checklist') {
    const normalizedBoard = normalizeChecklistBoards([entry.data || { title: entry.title }])[0];
    const nextProjects = projects.map((p) => {
      if (p.id !== entry.projectId) return p;
      const existingBoards = Array.isArray(p.checklists) ? p.checklists : [];
      const hasCollision = existingBoards.some((b) => b.id === normalizedBoard.id);
      const restoredBoard = hasCollision
        ? { ...normalizedBoard, id: makeChecklistId('chk') }
        : normalizedBoard;
      return {
        ...p,
        activeAgo: 'Active just now',
        checklists: [...existingBoards, restoredBoard],
      };
    });
    return {
      workspace: { ...workspace, trashItems: remainingTrash, projects: nextProjects },
      restored: true,
      title: entry.title || normalizedBoard.title,
      error: '',
    };
  }

  const normalizedItem = normalizeChecklistItem(entry.data || { title: entry.title });
  const nextProjects = projects.map((p) => {
    if (p.id !== entry.projectId) return p;
    const existingBoards = Array.isArray(p.checklists) ? p.checklists : [];
    const targetBoardIdx = existingBoards.findIndex((b) => b.id === entry.checklistId);

    if (targetBoardIdx === -1) {
      const restoredBoard = {
        id: makeChecklistId('chk'),
        title: 'Restored Items',
        createdAt: new Date().toISOString(),
        sections: [
          {
            id: makeChecklistId('sec'),
            title: 'General',
            collapsed: false,
            items: [normalizedItem],
          },
        ],
      };
      return {
        ...p,
        activeAgo: 'Active just now',
        checklists: [...existingBoards, restoredBoard],
      };
    }

    const nextBoards = existingBoards.map((board, bIdx) => {
      if (bIdx !== targetBoardIdx) return board;
      const sections = Array.isArray(board.sections) ? board.sections : [];
      if (sections.length === 0) {
        return {
          ...board,
          sections: [
            {
              id: makeChecklistId('sec'),
              title: 'General',
              collapsed: false,
              items: [normalizedItem],
            },
          ],
        };
      }
      const targetSecIdx = sections.findIndex((s) => s.id === entry.sectionId);
      const insertSecIdx = targetSecIdx >= 0 ? targetSecIdx : 0;
      return {
        ...board,
        sections: sections.map((sec, sIdx) => {
          if (sIdx !== insertSecIdx) return sec;
          const items = Array.isArray(sec.items) ? sec.items : [];
          const hasCollision = Boolean(findChecklistItemInTree(items, normalizedItem.id));
          const itemToAdd = hasCollision
            ? { ...normalizedItem, id: makeChecklistId('item') }
            : normalizedItem;
          if (entry.parentItemId && findChecklistItemInTree(items, entry.parentItemId)) {
            return { ...sec, items: addChecklistChildInTree(items, entry.parentItemId, itemToAdd) };
          }
          return { ...sec, items: [...items, itemToAdd] };
        }),
      };
    });

    return {
      ...p,
      activeAgo: 'Active just now',
      checklists: nextBoards,
    };
  });

  return {
    workspace: { ...workspace, trashItems: remainingTrash, projects: nextProjects },
    restored: true,
    title: entry.title || normalizedItem.title,
    error: '',
  };
}

export function buildDefaultHq(workspaceName = 'Workspace', announcement = '') {
  return {
    id: 'hq-default',
    title: `${workspaceName} HQ`,
    badge: 'Company-wide',
    pinned: true,
    description:
      'The town square for our teammates. Core policies, announcements, watercooler chats, and official roadmaps.',
    announcement: announcement || 'No announcements yet — post a company-wide update.',
  };
}

export function normalizeWorkspace(ws) {
  const base = ws && Array.isArray(ws.projects) ? ws : INITIAL_WORKSPACE;
  const defaultProfile = {
    id: 'usr-1794943116685-a02703',
    name: base.userName || 'Nitesh Ratre',
    email: 'rapr.ratrenitesh@gmail.com',
    title: 'Organization Lead',
    bio: '',
    initials: 'NR',
    color: '#006946',
    timezone: 'America/New_York (GMT-5)',
    statusMessage: '',
    statusEmoji: '🌿',
    defaultAssignToSelf: Boolean(base.userProfile?.defaultAssignToSelf),
  };

  const rawTrash = Array.isArray(base.trashItems) ? base.trashItems : [];
  const activeTrash = rawTrash.filter((item) => {
    if (!item.deletedAt) return true;
    const { isExpired } = computeTrashExpiry(item.deletedAt, 30);
    return !isExpired;
  });

  return {
    ...base,
    ...(Array.isArray(base.headquarters) ? { headquarters: base.headquarters } : {}),
    globalScheduleEvents: Array.isArray(base.globalScheduleEvents)
      ? base.globalScheduleEvents
      : [],
    checklistTemplates: normalizeChecklistTemplates(base.checklistTemplates),
    members: Array.isArray(base.members) ? base.members : [],
    userProfile: base.userProfile
      ? {
          ...defaultProfile,
          ...base.userProfile,
          defaultAssignToSelf: Boolean(base.userProfile.defaultAssignToSelf),
        }
      : defaultProfile,
    trashItems: activeTrash,
    projects: (base.projects || []).map((p) => ({
      ...p,
      pinned: Boolean(p.pinned),
      docs: Array.isArray(p.docs) ? p.docs : [],
      folders: Array.isArray(p.folders) ? p.folders : [],
      scheduleEvents: Array.isArray(p.scheduleEvents) ? p.scheduleEvents : [],
      checklists: normalizeChecklistBoards(p.checklists),
      lists: (p.lists || []).map((l) => ({
        ...l,
        todos: (l.todos || []).map((t) => ({
          ...t,
          subtasks: normalizeSubtasks(t.subtasks),
          commentList: Array.isArray(t.commentList) ? t.commentList : [],
        })),
      })),
    })),
  };
}

export function loadWorkspace() {
  try {
    localStorage.removeItem('basecamp.taskmanager.v1');
    localStorage.removeItem('basecamp.taskmanager.v2');
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) {
      const normalized = normalizeWorkspace(INITIAL_WORKSPACE);
      localStorage.setItem(STORAGE_KEY, JSON.stringify(normalized));
      return normalized;
    }
    const parsed = JSON.parse(raw);
    if (!parsed || !Array.isArray(parsed.projects)) {
      return normalizeWorkspace(INITIAL_WORKSPACE);
    }
    return normalizeWorkspace(parsed);
  } catch {
    return normalizeWorkspace(INITIAL_WORKSPACE);
  }
}

export function saveWorkspace(workspace) {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(workspace));
  } catch (err) {
    console.warn('LocalStorage save failed:', err);
  }
}

export async function fetchRemoteWorkspace() {
  try {
    const res = await fetch(`${API_BASE}/workspace`, {
      headers: getAuthHeaders({ Accept: 'application/json' }),
    });

    if (res.status === 403) {
      const errData = await res.json();
      return {
        isPendingApproval: true,
        error: errData.error,
        message: errData.message,
        organization: errData.organization,
        user: errData.user,
      };
    }

    if (!res.ok) return null;
    const data = await res.json();
    return normalizeWorkspace(data);
  } catch (err) {
    return null;
  }
}

let syncTimeout = null;
export function syncRemoteWorkspace(workspace) {
  if (syncTimeout) clearTimeout(syncTimeout);
  syncTimeout = setTimeout(async () => {
    try {
      await fetch(`${API_BASE}/workspace`, {
        method: 'PUT',
        headers: getAuthHeaders(),
        body: JSON.stringify(workspace),
      });
    } catch {
      // Offline fallback
    }
  }, 400);
}

export async function updateRemoteUserProfile(profile) {
  try {
    const res = await fetch(`${API_BASE}/user/profile`, {
      method: 'PATCH',
      headers: getAuthHeaders(),
      body: JSON.stringify(profile),
    });
    if (!res.ok) return null;
    return await res.json();
  } catch {
    return null;
  }
}

export async function checkBackendHealth() {
  try {
    const res = await fetch('http://localhost:3001/health');
    return res.ok;
  } catch {
    return false;
  }
}

// -----------------------------------------------------------------------------
// UTILITIES
// -----------------------------------------------------------------------------

export function parseDueDateValue(dueDate) {
  if (!dueDate || typeof dueDate !== 'string') return Number.POSITIVE_INFINITY;
  const trimmed = dueDate.trim();
  if (!trimmed) return Number.POSITIVE_INFINITY;
  const lower = trimmed.toLowerCase();
  const now = new Date();
  const startOfToday = new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime();
  const DAY_MS = 86400000;

  if (lower.includes('overdue')) return startOfToday - DAY_MS;
  if (lower === 'yesterday') return startOfToday - DAY_MS;
  if (lower === 'today') return startOfToday;
  if (lower === 'tomorrow') return startOfToday + DAY_MS;
  if (lower === 'next week') return startOfToday + 7 * DAY_MS;

  const isoMatch = /^(\d{4})-(\d{2})-(\d{2})$/.exec(trimmed);
  if (isoMatch) {
    return new Date(Number(isoMatch[1]), Number(isoMatch[2]) - 1, Number(isoMatch[3])).getTime();
  }

  const hasDateShape =
    /\b(jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec)[a-z]*\b|\d{1,2}[/-]\d{1,2}/i.test(
      trimmed
    );
  if (hasDateShape) {
    const parsed = Date.parse(`${trimmed} ${now.getFullYear()}`);
    if (!Number.isNaN(parsed)) return parsed;
  }

  const direct = Date.parse(trimmed);
  if (!Number.isNaN(direct)) return direct;

  return Number.POSITIVE_INFINITY - 1;
}

export function compareTodosByDueDate(a, b) {
  return parseDueDateValue(a?.dueDate) - parseDueDateValue(b?.dueDate);
}

export function countProjectTodos(project) {
  let total = 0;
  let done = 0;
  for (const list of project.lists || []) {
    for (const todo of list.todos || []) {
      total += 1;
      if (todo.done) done += 1;
    }
  }
  const pct = total === 0 ? 0 : Math.round((done / total) * 100);
  return { total, done, pct };
}

export function countListTodos(list) {
  const todos = list?.todos || [];
  const total = todos.length;
  const done = todos.filter((t) => t.done).length;
  const pct = total === 0 ? 0 : Math.round((done / total) * 100);
  return { total, done, pct };
}

export function countProjectDocs(project) {
  const docs = Array.isArray(project?.docs) ? project.docs : [];
  const folders = Array.isArray(project?.folders) ? project.folders : [];
  return {
    total: docs.length + folders.length,
    items: docs.length,
    folders: folders.length,
  };
}

export function parseDueDateToIso(dueDate) {
  const ts = parseDueDateValue(dueDate);
  if (!Number.isFinite(ts) || ts >= Number.POSITIVE_INFINITY - 1) return '';
  const d = new Date(ts);
  if (Number.isNaN(d.getTime())) return '';
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

export function countProjectSchedule(project) {
  const events = Array.isArray(project?.scheduleEvents) ? project.scheduleEvents : [];
  const todayIso = getTodayDateInputValue();
  const upcomingEvents = events.filter((ev) => (ev.endDate || ev.startDate || '') >= todayIso);
  let datedTodos = 0;
  for (const list of project?.lists || []) {
    for (const todo of list.todos || []) {
      if (!todo.done && parseDueDateToIso(todo.dueDate)) {
        datedTodos += 1;
      }
    }
  }
  return {
    total: events.length,
    upcoming: upcomingEvents.length,
    datedTodos,
  };
}

/**
 * Collect and sort schedule events across global workspace and projects for dashboard previews.
 */
export function getRecentScheduleItems(workspace = {}) {
  const items = [];
  for (const ev of workspace.globalScheduleEvents || []) {
    if (!ev?.title) continue;
    items.push({
      id: `global-${ev.id}`,
      title: ev.title,
      startDate: ev.startDate || '',
      time: ev.time || ev.startTime || '',
      projectId: null,
      projectTitle: workspace.workspaceName || 'Workspace',
    });
  }
  for (const project of workspace.projects || []) {
    for (const ev of project.scheduleEvents || []) {
      if (!ev?.title) continue;
      items.push({
        id: `${project.id}-${ev.id}`,
        title: ev.title,
        startDate: ev.startDate || '',
        time: ev.time || ev.startTime || '',
        projectId: project.id,
        projectTitle: project.title,
      });
    }
  }
  items.sort((a, b) => String(b.startDate || '').localeCompare(String(a.startDate || '')));
  return items;
}

/**
 * Compute active consecutive-day streak from stored monthly routine habits.
 */
export function computeRoutinesStreak(habitsInput = null) {
  let habits = Array.isArray(habitsInput) ? habitsInput : null;
  if (!habits) {
    try {
      const raw = localStorage.getItem('taskmanager_monthly_routines_v2');
      const parsed = raw ? JSON.parse(raw) : [];
      habits = Array.isArray(parsed) ? parsed : [];
    } catch {
      habits = [];
    }
  }
  if (!habits.length) return 0;

  const now = new Date();
  const today = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  let streak = 0;
  for (let back = 0; back < 60; back++) {
    const d = new Date(today.getFullYear(), today.getMonth(), today.getDate() - back);
    const isoKey = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(
      d.getDate()
    ).padStart(2, '0')}`;
    const dayNum = d.getDate();
    const anyDone = habits.some((h) => {
      if (!h?.days) return false;
      if (h.days[isoKey] === 'done') return true;
      if (
        d.getFullYear() === today.getFullYear() &&
        d.getMonth() === today.getMonth() &&
        h.days[dayNum] === 'done'
      ) {
        return true;
      }
      return false;
    });
    if (anyDone) {
      streak += 1;
    } else if (back === 0) {
      continue;
    } else {
      break;
    }
  }
  return streak;
}

export const TRANSIT_ROUTE_PALETTE = [
  { color: '#3b82f6', badgeBg: '#eff6ff', badgeInk: '#1d4ed8' },
  { color: '#10b981', badgeBg: '#ecfdf5', badgeInk: '#047857' },
  { color: '#f59e0b', badgeBg: '#fef3c7', badgeInk: '#b45309' },
  { color: '#ef4444', badgeBg: '#fef2f2', badgeInk: '#b91c1c' },
  { color: '#8b5cf6', badgeBg: '#f5f3ff', badgeInk: '#6d28d9' },
];

export function getTransitRouteColor(index = 0) {
  const safeIdx = Math.abs(Number(index) || 0) % TRANSIT_ROUTE_PALETTE.length;
  return TRANSIT_ROUTE_PALETTE[safeIdx];
}

export function resolveTaskPriority(todo) {
  const raw = String(todo?.priority || '').trim().toLowerCase();
  if (raw === 'high' || raw === 'medium' || raw === 'low') return raw;
  if (todo?.dueUrgent) return 'high';
  return 'medium';
}

const MY_TASKS_PRIORITY_RANK = { high: 0, medium: 1, low: 2 };

function getMyTasksDateTag(dueIso, todayIso, yesterdayIso) {
  if (dueIso === todayIso) return { label: 'Today', tone: 'today' };
  if (dueIso === yesterdayIso) return { label: 'Yesterday', tone: 'yesterday' };
  if (dueIso > todayIso) return { label: 'Upcoming', tone: 'upcoming' };
  return { label: 'Overdue', tone: 'overdue' };
}

/**
 * Resolve all member/user IDs associated with the currently active user.
 */
export function resolveCurrentUserIds({
  currentUser = null,
  userProfile = null,
  userName = '',
  members = [],
} = {}) {
  const ids = new Set();
  if (currentUser?.id) ids.add(currentUser.id);
  if (userProfile?.id) ids.add(userProfile.id);

  const matchEmail = String(currentUser?.email || userProfile?.email || '')
    .trim()
    .toLowerCase();
  const matchName = String(currentUser?.name || userProfile?.name || userName || '')
    .trim()
    .toLowerCase();

  for (const m of members || []) {
    if (!m?.id) continue;
    const mEmail = String(m.email || '').trim().toLowerCase();
    const mName = String(m.name || '').trim().toLowerCase();
    if (matchEmail && mEmail && mEmail === matchEmail) {
      ids.add(m.id);
    } else if (matchName && mName && mName === matchName) {
      ids.add(m.id);
    }
  }
  return ids;
}

/**
 * Resolve the default assigneeId for newly created tasks when enabled in profile settings.
 */
export function resolveDefaultTaskAssigneeId({
  currentUser = null,
  userProfile = null,
  userName = '',
  members = [],
} = {}) {
  const enabled = Boolean(
    userProfile?.defaultAssignToSelf ?? currentUser?.defaultAssignToSelf
  );
  if (!enabled) return '';

  const currentIds = resolveCurrentUserIds({
    currentUser,
    userProfile,
    userName,
    members,
  });

  const matchedMember = (members || []).find((m) => m?.id && currentIds.has(m.id));
  if (matchedMember) return matchedMember.id;

  return currentUser?.id || userProfile?.id || '';
}

/**
 * Shared selector powering both the #/home My Tasks badge and the #/my-tasks page.
 */
export function getMyTasksItems({
  projects = [],
  members = [],
  currentUser = null,
  userProfile = null,
  userName = '',
  dateScope = 'today_yesterday',
  assigneeScope = 'mine',
  priorityFilter = 'all',
  statusFilter = 'all',
  projectSearch = '',
  selectedProjectId = 'all',
  todayIso: todayOverride,
  yesterdayIso: yesterdayOverride,
} = {}) {
  const todayIso = todayOverride || getRelativeDateInputValue(0);
  const yesterdayIso = yesterdayOverride || getRelativeDateInputValue(-1);
  const weekAheadIso = getRelativeDateInputValue(7);
  const todayDisplay = formatDateInputDisplay(todayIso);
  const yesterdayDisplay = formatDateInputDisplay(yesterdayIso);

  const currentUserIds = resolveCurrentUserIds({
    currentUser,
    userProfile,
    userName,
    members,
  });

  const memberMap = new Map();
  for (const m of members || []) {
    if (m?.id) memberMap.set(m.id, m);
  }

  const dateScopedRows = [];
  const projectList = Array.isArray(projects) ? projects : [];

  projectList.forEach((project, projectIndex) => {
    const route = getTransitRouteColor(projectIndex);
    for (const list of project?.lists || []) {
      for (const todo of list?.todos || []) {
        const assigneeId = String(todo?.assigneeId || '').trim();

        const dueIso = parseDueDateToIso(todo?.dueDate);
        if (!dueIso) continue;

        if (dateScope === 'today' && dueIso !== todayIso) continue;
        if (dateScope === 'yesterday' && dueIso !== yesterdayIso) continue;
        if (
          dateScope === 'today_yesterday' &&
          dueIso !== todayIso &&
          dueIso !== yesterdayIso
        ) {
          continue;
        }
        if (dateScope === 'today_and_earlier' && dueIso > todayIso) continue;
        if (dateScope === 'this_week' && (dueIso < todayIso || dueIso > weekAheadIso)) continue;

        const priority = resolveTaskPriority(todo);
        const isUnassigned = !assigneeId;
        const isMine = Boolean(assigneeId && currentUserIds.has(assigneeId));
        const assignee = assigneeId
          ? memberMap.get(assigneeId) || {
              id: assigneeId,
              name: assigneeId,
              initials: assigneeId.slice(0, 2).toUpperCase(),
              color: '#475569',
            }
          : {
              id: '',
              name: 'Unassigned',
              initials: '?',
              color: '#94a3b8',
            };

        dateScopedRows.push({
          id: `${project.id}::${list.id}::${todo.id}`,
          projectId: project.id,
          projectTitle: project.title,
          projectIndex,
          routeColor: route.color,
          listId: list.id,
          listTitle: list.title,
          todo,
          todoId: todo.id,
          title: todo.title,
          done: Boolean(todo.done),
          priority,
          dueDate: todo.dueDate,
          dueIso,
          dateTag: getMyTasksDateTag(dueIso, todayIso, yesterdayIso),
          assigneeId,
          assignee,
          isUnassigned,
          isMine,
        });
      }
    }
  });

  const mineCount = dateScopedRows.filter((r) => r.isMine || r.isUnassigned).length;
  const unassignedCount = dateScopedRows.filter((r) => r.isUnassigned).length;
  const allAssignedCount = dateScopedRows.length;

  const assigneeFilteredRows =
    assigneeScope === 'mine'
      ? dateScopedRows.filter((r) => r.isMine || r.isUnassigned)
      : assigneeScope === 'unassigned'
        ? dateScopedRows.filter((r) => r.isUnassigned)
        : dateScopedRows;

  const projectCounts = new Map();
  for (const row of assigneeFilteredRows) {
    projectCounts.set(row.projectId, (projectCounts.get(row.projectId) || 0) + 1);
  }

  const normalizedSearch = String(projectSearch || '').trim().toLowerCase();
  const projectFilterOptions = projectList
    .filter((p) => {
      if (selectedProjectId !== 'all' && p.id === selectedProjectId) return true;
      return normalizedSearch
        ? String(p.title || '').toLowerCase().includes(normalizedSearch)
        : true;
    })
    .map((p) => ({
      id: p.id,
      title: p.title,
      count: projectCounts.get(p.id) || 0,
    }));

  const rows = [];
  const groupsMap = new Map();

  for (const row of assigneeFilteredRows) {
    if (selectedProjectId !== 'all' && row.projectId !== selectedProjectId) {
      continue;
    }
    if (priorityFilter !== 'all' && row.priority !== priorityFilter) {
      continue;
    }
    if (statusFilter === 'pending' && row.done) {
      continue;
    }
    if (statusFilter === 'completed' && !row.done) {
      continue;
    }
    if (
      normalizedSearch &&
      !String(row.projectTitle || '').toLowerCase().includes(normalizedSearch)
    ) {
      continue;
    }

    rows.push(row);
    if (!groupsMap.has(row.projectId)) {
      groupsMap.set(row.projectId, {
        projectId: row.projectId,
        projectTitle: row.projectTitle,
        projectIndex: row.projectIndex,
        routeColor: row.routeColor,
        tasks: [],
      });
    }
    groupsMap.get(row.projectId).tasks.push(row);
  }

  const groups = Array.from(groupsMap.values()).sort(
    (a, b) => a.projectIndex - b.projectIndex
  );

  for (const group of groups) {
    group.tasks.sort((a, b) => {
      if (a.done !== b.done) return a.done ? 1 : -1;
      if (a.dueIso !== b.dueIso) return b.dueIso.localeCompare(a.dueIso);
      const rankA = MY_TASKS_PRIORITY_RANK[a.priority] ?? 1;
      const rankB = MY_TASKS_PRIORITY_RANK[b.priority] ?? 1;
      if (rankA !== rankB) return rankA - rankB;
      return String(a.title || '').localeCompare(String(b.title || ''));
    });
  }

  let pending = 0;
  let todayCount = 0;
  let yesterdayCount = 0;
  let highPriorityPending = 0;

  for (const row of rows) {
    if (!row.done) {
      pending += 1;
      if (row.dueIso === todayIso) todayCount += 1;
      if (row.dueIso === yesterdayIso) yesterdayCount += 1;
      if (row.priority === 'high') highPriorityPending += 1;
    }
  }

  return {
    todayIso,
    yesterdayIso,
    todayDisplay,
    yesterdayDisplay,
    rows,
    groups,
    projectFilterOptions,
    summary: {
      total: rows.length,
      pending,
      todayCount,
      yesterdayCount,
      highPriorityPending,
    },
    mineCount,
    unassignedCount,
    allAssignedCount,
  };
}
