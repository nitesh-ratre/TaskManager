import test from 'node:test';
import assert from 'node:assert/strict';
import {
  getMyTasksItems,
  getRelativeDateInputValue,
  normalizeWorkspace,
  resolveCurrentUserIds,
  resolveDefaultTaskAssigneeId,
} from './taskApi.js';

const TODAY_ISO = getRelativeDateInputValue(0);
const YESTERDAY_ISO = getRelativeDateInputValue(-1);
const TOMORROW_ISO = getRelativeDateInputValue(1);
const OLDER_ISO = getRelativeDateInputValue(-5);

const SAMPLE_MEMBERS = [
  { id: 'usr-1', name: 'Nitesh Ratre', email: 'nitesh@acme.test', initials: 'NR', color: '#2563eb' },
  { id: 'alex', name: 'Alex', email: 'alex@acme.test', initials: 'AL', color: '#059669' },
  { id: 'liam', name: 'Liam', email: 'liam@acme.test', initials: 'LM', color: '#d97706' },
];

function buildSampleProjects() {
  return [
    {
      id: 'proj-1',
      title: 'BOB SO EXAM',
      lists: [
        {
          id: 'list-1',
          title: 'Study Plan',
          todos: [
            { id: 't1', title: 'Mock paper 1', done: false, priority: 'high', assigneeId: 'usr-1', dueDate: TODAY_ISO },
            { id: 't2', title: 'Revise banking', done: true, priority: 'medium', assigneeId: 'usr-1', dueDate: YESTERDAY_ISO },
            { id: 't3', title: 'Unassigned task', done: false, priority: 'high', assigneeId: '', dueDate: TODAY_ISO },
            { id: 't4', title: 'Future task', done: false, priority: 'low', assigneeId: 'usr-1', dueDate: TOMORROW_ISO },
            { id: 't5', title: 'Invalid date', done: false, priority: 'low', assigneeId: 'usr-1', dueDate: 'someday' },
          ],
        },
      ],
    },
    {
      id: 'proj-2',
      title: 'Partner Portal',
      lists: [
        {
          id: 'list-2',
          title: 'API Specs',
          todos: [
            { id: 't6', title: 'Review webhook contract', done: false, priority: 'low', assigneeId: 'usr-1', dueDate: YESTERDAY_ISO },
            { id: 't7', title: 'Audit auth scopes', done: false, dueUrgent: true, assigneeId: 'liam', dueDate: TODAY_ISO },
            { id: 't8', title: 'Older overdue task', done: false, priority: 'high', assigneeId: 'usr-1', dueDate: OLDER_ISO },
          ],
        },
      ],
    },
  ];
}

test('resolveCurrentUserIds resolves direct id, userProfile id, and member email/name', () => {
  const ids = resolveCurrentUserIds({
    currentUser: { id: 'usr-current', email: 'nitesh@acme.test', name: 'Nitesh Ratre' },
    userProfile: { id: 'alex' },
    userName: 'Alex',
    members: SAMPLE_MEMBERS,
  });

  assert.equal(ids.has('usr-current'), true);
  assert.equal(ids.has('alex'), true);
  assert.equal(ids.has('usr-1'), true);
  assert.equal(ids.has('liam'), false);

  const empty = resolveCurrentUserIds({});
  assert.equal(empty.size, 0);
});

test('getMyTasksItems defaults to today_yesterday and mine (including unassigned), grouped project-wise with accurate summary', () => {
  const result = getMyTasksItems({
    projects: buildSampleProjects(),
    members: SAMPLE_MEMBERS,
    currentUser: { id: 'usr-1', email: 'nitesh@acme.test' },
    todayIso: TODAY_ISO,
    yesterdayIso: YESTERDAY_ISO,
  });

  assert.equal(result.mineCount, 4);
  assert.equal(result.unassignedCount, 1);
  assert.equal(result.allAssignedCount, 5);
  assert.equal(result.rows.length, 4);
  assert.equal(result.groups.length, 2);
  assert.deepEqual(
    result.groups.map((g) => g.projectTitle),
    ['BOB SO EXAM', 'Partner Portal']
  );

  // Within BOB SO EXAM: pending t1 & unassigned t3 come before completed t2
  assert.deepEqual(
    result.groups[0].tasks.map((t) => t.todoId),
    ['t1', 't3', 't2']
  );

  const unassignedRow = result.groups[0].tasks.find((t) => t.todoId === 't3');
  assert.equal(unassignedRow.isUnassigned, true);
  assert.equal(unassignedRow.assignee.name, 'Unassigned');

  // Summary counts pending (!done) tasks in active filter selection
  assert.deepEqual(result.summary, {
    total: 4,
    pending: 3,
    todayCount: 2,
    yesterdayCount: 1,
    highPriorityPending: 2,
  });
});

test('getMyTasksItems supports today, yesterday, and today_and_earlier date scopes', () => {
  const projects = buildSampleProjects();
  const base = {
    projects,
    members: SAMPLE_MEMBERS,
    currentUser: { id: 'usr-1' },
    todayIso: TODAY_ISO,
    yesterdayIso: YESTERDAY_ISO,
  };

  const todayOnly = getMyTasksItems({ ...base, dateScope: 'today' });
  assert.deepEqual(todayOnly.rows.map((r) => r.todoId), ['t1', 't3']);

  const yesterdayOnly = getMyTasksItems({ ...base, dateScope: 'yesterday' });
  assert.deepEqual(yesterdayOnly.rows.map((r) => r.todoId), ['t2', 't6']);

  const allPrevious = getMyTasksItems({ ...base, dateScope: 'today_and_earlier' });
  assert.deepEqual(allPrevious.rows.map((r) => r.todoId), ['t1', 't2', 't3', 't6', 't8']);
  assert.equal(allPrevious.summary.highPriorityPending, 3);
});

test('getMyTasksItems supports unassigned and all_assigned scopes, dueUrgent priority fallback, and unknown member fallback', () => {
  const projects = buildSampleProjects();
  projects[1].lists[0].todos.push({
    id: 't9',
    title: 'Ghost assignee task',
    done: false,
    assigneeId: 'deleted-user',
    dueDate: TODAY_ISO,
  });

  const unassignedOnly = getMyTasksItems({
    projects,
    members: SAMPLE_MEMBERS,
    currentUser: { id: 'usr-1' },
    assigneeScope: 'unassigned',
    todayIso: TODAY_ISO,
    yesterdayIso: YESTERDAY_ISO,
  });
  assert.deepEqual(unassignedOnly.rows.map((r) => r.todoId), ['t3']);

  const result = getMyTasksItems({
    projects,
    members: SAMPLE_MEMBERS,
    currentUser: { id: 'usr-1' },
    assigneeScope: 'all_assigned',
    todayIso: TODAY_ISO,
    yesterdayIso: YESTERDAY_ISO,
  });

  assert.equal(result.rows.length, 6);
  const liamTask = result.rows.find((r) => r.todoId === 't7');
  assert.equal(liamTask.priority, 'high'); // inferred from dueUrgent: true

  const ghostTask = result.rows.find((r) => r.todoId === 't9');
  assert.equal(ghostTask.assignee.name, 'deleted-user');
  assert.equal(ghostTask.assignee.initials, 'DE');
});

test('getMyTasksItems filters by projectSearch and selectedProjectId while preserving selectedProjectId option', () => {
  const base = {
    projects: buildSampleProjects(),
    members: SAMPLE_MEMBERS,
    currentUser: { id: 'usr-1' },
    todayIso: TODAY_ISO,
    yesterdayIso: YESTERDAY_ISO,
  };

  const searched = getMyTasksItems({ ...base, projectSearch: 'portal' });
  assert.equal(searched.groups.length, 1);
  assert.equal(searched.groups[0].projectId, 'proj-2');
  assert.deepEqual(searched.summary, {
    total: 1,
    pending: 1,
    todayCount: 0,
    yesterdayCount: 1,
    highPriorityPending: 0,
  });

  const specific = getMyTasksItems({
    ...base,
    projectSearch: 'portal',
    selectedProjectId: 'proj-1',
  });
  assert.equal(specific.rows.length, 0);
  // Selected option stays in projectFilterOptions so <select> stays valid
  assert.equal(
    specific.projectFilterOptions.some((o) => o.id === 'proj-1'),
    true
  );
});

test('resolveDefaultTaskAssigneeId returns empty string when profile setting is disabled', () => {
  assert.equal(
    resolveDefaultTaskAssigneeId({
      currentUser: { id: 'usr-1', email: 'nitesh@acme.test', defaultAssignToSelf: false },
      userProfile: { id: 'usr-1', defaultAssignToSelf: false },
      members: SAMPLE_MEMBERS,
    }),
    ''
  );
});

test('resolveDefaultTaskAssigneeId returns matching logged-in member id when profile setting is enabled', () => {
  assert.equal(
    resolveDefaultTaskAssigneeId({
      currentUser: { id: 'usr-current', email: 'nitesh@acme.test' },
      userProfile: { id: 'usr-current', email: 'nitesh@acme.test', defaultAssignToSelf: true },
      members: SAMPLE_MEMBERS,
    }),
    'usr-1'
  );

  // Falls back to currentUser.id if members list does not include the user yet
  assert.equal(
    resolveDefaultTaskAssigneeId({
      currentUser: { id: 'usr-solo', defaultAssignToSelf: true },
      members: [],
    }),
    'usr-solo'
  );
});

test('normalizeWorkspace preserves boolean defaultAssignToSelf in userProfile', () => {
  const enabledWs = normalizeWorkspace({
    projects: [],
    userProfile: { id: 'usr-1', name: 'Nitesh', defaultAssignToSelf: true },
  });
  assert.equal(enabledWs.userProfile.defaultAssignToSelf, true);

  const defaultWs = normalizeWorkspace({
    projects: [],
    userProfile: { id: 'usr-1', name: 'Nitesh' },
  });
  assert.equal(defaultWs.userProfile.defaultAssignToSelf, false);
});

test('getMyTasksItems supports priorityFilter, statusFilter, this_week, and all_dates scopes', () => {
  const base = {
    projects: buildSampleProjects(),
    members: SAMPLE_MEMBERS,
    currentUser: { id: 'usr-1' },
    todayIso: TODAY_ISO,
    yesterdayIso: YESTERDAY_ISO,
  };

  const highOnly = getMyTasksItems({ ...base, priorityFilter: 'high' });
  assert.deepEqual(highOnly.rows.map((r) => r.todoId), ['t1', 't3']);

  const completedOnly = getMyTasksItems({ ...base, statusFilter: 'completed' });
  assert.deepEqual(completedOnly.rows.map((r) => r.todoId), ['t2']);

  const pendingOnly = getMyTasksItems({ ...base, statusFilter: 'pending' });
  assert.deepEqual(pendingOnly.rows.map((r) => r.todoId), ['t1', 't3', 't6']);

  const thisWeek = getMyTasksItems({ ...base, dateScope: 'this_week' });
  assert.deepEqual(thisWeek.rows.map((r) => r.todoId), ['t1', 't3', 't4']);
  assert.equal(thisWeek.rows.find((r) => r.todoId === 't4').dateTag.tone, 'upcoming');

  const allDates = getMyTasksItems({ ...base, dateScope: 'all_dates' });
  assert.equal(allDates.rows.length, 6);
});
