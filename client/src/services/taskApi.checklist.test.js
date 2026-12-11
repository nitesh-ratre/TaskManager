import test from 'node:test';
import assert from 'node:assert/strict';
import {
  DEFAULT_CHECKLIST_TEMPLATES,
  addChecklistChildInTree,
  countChecklistBoard,
  countChecklistSubtree,
  countProjectChecklists,
  countProjectTodos,
  createBlankChecklistBoard,
  createTemplateFromBoard,
  cycleChecklistItemStatusInTree,
  cycleChecklistStatus,
  deleteChecklistItemInTree,
  getMyTasksItems,
  getRelativeDateInputValue,
  indentChecklistItemInTree,
  instantiateChecklistTemplate,
  moveChecklistItemInTree,
  normalizeWorkspace,
  outdentChecklistItemInTree,
  parseBulkChecklistLines,
  parseOutlineToChecklistNodes,
  parseOutlineToChecklistSections,
  reorderChecklistSiblingsInTree,
  restoreChecklistTrashItem,
  setAllChecklistCollapsedInTree,
  updateChecklistItemInTree,
} from './taskApi.js';

test('cycleChecklistStatus rotates cleanly and normalizeWorkspace strips legacy points', () => {
  assert.equal(cycleChecklistStatus('not_started'), 'in_progress');
  assert.equal(cycleChecklistStatus('in_progress'), 'completed');
  assert.equal(cycleChecklistStatus('completed'), 'not_started');

  const normalized = normalizeWorkspace({
    projects: [
      {
        id: 'p1',
        title: 'Python',
        lists: [],
        checklists: [
          {
            id: 'c1',
            title: 'Python fundamentals',
            sections: [
              {
                id: 's1',
                title: 'Core',
                items: [
                  {
                    id: 'i1',
                    title: 'Operators',
                    points: 5,
                    status: 'not_started',
                    children: [
                      {
                        id: 'i1-1',
                        title: 'Arithmetic',
                        points: 3,
                        status: 'completed',
                        children: [
                          { id: 'i1-1-1', title: 'Floor division //', status: 'completed' },
                        ],
                      },
                    ],
                  },
                ],
              },
            ],
          },
        ],
      },
    ],
  });

  const item = normalized.projects[0].checklists[0].sections[0].items[0];
  assert.equal('points' in item, false);
  assert.equal('points' in item.children[0], false);
  assert.equal(item.children[0].children[0].title, 'Floor division //');
  assert.equal(item.status, 'completed');
});

test('countChecklistBoard and countProjectChecklists count leaf items recursively without pts', () => {
  const emptyStats = countProjectChecklists({ id: 'p-empty', checklists: [] });
  assert.equal(emptyStats.boardCount, 0);
  assert.equal(emptyStats.totalItems, 0);
  assert.equal(emptyStats.completedItems, 0);
  assert.equal(emptyStats.pct, 0);

  const blankBoard = createBlankChecklistBoard('Blank');
  assert.equal(blankBoard.sections.length, 1);
  assert.equal(blankBoard.sections[0].title, 'General');
  assert.equal(countChecklistBoard(blankBoard).pct, 0);

  const project = {
    id: 'p-python',
    checklists: [
      {
        id: 'chk-1',
        title: 'Python Fundamentals',
        sections: [
          {
            id: 'sec-1',
            title: 'Basics',
            items: [
              { id: 'i1', title: 'Variables', status: 'completed' },
              {
                id: 'i2',
                title: 'Operators',
                status: 'in_progress',
                children: [
                  { id: 'op-1', title: 'Arithmetic', status: 'completed' },
                  { id: 'op-2', title: 'Comparison', status: 'in_progress' },
                  { id: 'op-3', title: 'Logical', status: 'not_started' },
                ],
              },
            ],
          },
        ],
      },
      {
        id: 'chk-2',
        title: 'Practice',
        sections: [
          {
            id: 'sec-2',
            title: 'Drills',
            items: [{ id: 'i4', title: 'Drill 1', status: 'completed' }],
          },
        ],
      },
    ],
  };

  // Board 1 leaves: Variables (done), Arithmetic (done), Comparison (wip), Logical (todo) => 4 leaves, 2 done = 50%
  const board1 = countChecklistBoard(project.checklists[0]);
  assert.deepEqual(
    {
      totalItems: board1.totalItems,
      completedItems: board1.completedItems,
      inProgressItems: board1.inProgressItems,
      notStartedItems: board1.notStartedItems,
      pct: board1.pct,
    },
    {
      totalItems: 4,
      completedItems: 2,
      inProgressItems: 1,
      notStartedItems: 1,
      pct: 50,
    }
  );

  const subStats = countChecklistSubtree(project.checklists[0].sections[0].items[1]);
  assert.equal(subStats.totalItems, 3);
  assert.equal(subStats.completedItems, 1);
  assert.equal(subStats.pct, 33);

  const projStats = countProjectChecklists(project);
  assert.equal(projStats.boardCount, 2);
  assert.equal(projStats.totalItems, 5);
  assert.equal(projStats.completedItems, 3);
  assert.equal(projStats.inProgressItems, 1);
  assert.equal(projStats.notStartedItems, 1);
  assert.equal(projStats.pct, 60);
});

test('arbitrary-depth parent/child status rollup, add, edit, indent, outdent, move, and delete', () => {
  let tree = [
    { id: 'a', title: 'Variables', status: 'not_started', children: [] },
    { id: 'b', title: 'Operators', status: 'not_started', children: [] },
  ];

  // Add children to Operators (depth 1) and grandchild (depth 2)
  tree = addChecklistChildInTree(tree, 'b', [
    { id: 'b1', title: 'Arithmetic' },
    { id: 'b2', title: 'Bitwise' },
  ]);
  tree = addChecklistChildInTree(tree, 'b1', { id: 'b1-1', title: 'Floor division //' });

  assert.equal(tree[1].children.length, 2);
  assert.equal(tree[1].children[0].children.length, 1);

  // Cycling deepest leaf 'b1-1' to completed bubbles up through 'b1' (completed) and 'b' (in_progress because b2 is not_started)
  tree = cycleChecklistItemStatusInTree(tree, 'b1-1'); // in_progress
  assert.equal(tree[1].children[0].status, 'in_progress');
  assert.equal(tree[1].status, 'in_progress');

  tree = cycleChecklistItemStatusInTree(tree, 'b1-1'); // completed
  assert.equal(tree[1].children[0].status, 'completed');
  assert.equal(tree[1].status, 'in_progress');

  // Cycling parent 'b' while in_progress completes all remaining descendants
  tree = cycleChecklistItemStatusInTree(tree, 'b');
  assert.equal(tree[1].status, 'completed');
  assert.equal(tree[1].children[1].status, 'completed');

  // Cycling completed parent 'b' resets all descendants
  tree = cycleChecklistItemStatusInTree(tree, 'b');
  assert.equal(tree[1].status, 'not_started');
  assert.equal(tree[1].children[0].children[0].status, 'not_started');

  // Reorder, move, indent, outdent, update, collapse, delete
  tree = moveChecklistItemInTree(tree, 'b2', -1);
  assert.equal(tree[1].children[0].id, 'b2');

  tree = reorderChecklistSiblingsInTree(tree, 'b1', 'b2');
  assert.equal(tree[1].children[0].id, 'b1');

  tree = indentChecklistItemInTree(tree, 'b2'); // nest b2 inside b1
  assert.equal(tree[1].children.length, 1);
  assert.equal(tree[1].children[0].children.length, 2);

  tree = outdentChecklistItemInTree(tree, 'b2'); // bring b2 back under b
  assert.equal(tree[1].children.length, 2);

  tree = updateChecklistItemInTree(tree, 'b1-1', { title: 'Floor division // & Modulo %' });
  assert.equal(tree[1].children[0].children[0].title, 'Floor division // & Modulo %');

  tree = setAllChecklistCollapsedInTree(tree, true);
  assert.equal(tree[1].collapsed, true);
  assert.equal(tree[1].children[0].collapsed, true);

  const delRes = deleteChecklistItemInTree(tree, 'b1');
  assert.equal(delRes.removed.id, 'b1');
  assert.equal(delRes.items[1].children.length, 1);
});

test('parseOutlineToChecklistNodes parses heading + bullet lists and deep nested outlines', () => {
  const nodes = parseOutlineToChecklistNodes(`
    1. Operators:
    - Arithmetic: +, -, *, /, //, %, **
      - Exponentiation: **
    - Comparison: ==, !=, >, <, >=, <=
    - Logical: and, or, not
    - Membership: in, not in
    - Identity: is, is not
    - Bitwise: &, |, ^, ~, <<, >>
  `);

  assert.equal(nodes.length, 1);
  assert.equal(nodes[0].title, 'Operators');
  assert.equal(nodes[0].children.length, 6);
  assert.equal(nodes[0].children[0].title, 'Arithmetic: +, -, *, /, //, %, **');
  assert.equal(nodes[0].children[0].children.length, 1);
  assert.equal(nodes[0].children[0].children[0].title, 'Exponentiation: **');
  assert.equal(nodes[0].children[5].title, 'Bitwise: &, |, ^, ~, <<, >>');
});

test('parseOutlineToChecklistSections parses numbered headings into sections with nested points', () => {
  const sections = parseOutlineToChecklistSections(`
    2. Conditional statements and loops
    - if, elif, else
    - Nested conditions
      - Guard clauses
    - for loops
    - while loops
    - range()
    - break
    - continue
    - pass
    - Nested loops
    - Looping through strings, lists, dictionaries and sets
    - Enumerate using enumerate()
  `);

  assert.equal(sections.length, 1);
  assert.equal(sections[0].title, 'Conditional statements and loops');
  assert.equal(sections[0].items.length, 11);
  assert.equal(sections[0].items[0].title, 'if, elif, else');
  assert.equal(sections[0].items[1].children[0].title, 'Guard clauses');
  assert.equal(sections[0].items[10].title, 'Enumerate using enumerate()');

  const fallbackSections = parseOutlineToChecklistSections(
    '- if, elif, else\n- for loops',
    'Control Flow'
  );
  assert.equal(fallbackSections.length, 1);
  assert.equal(fallbackSections[0].title, 'Control Flow');
  assert.equal(fallbackSections[0].items.length, 2);
});

test('normalizeWorkspace seeds builtIn templates when missing and preserves custom templates', () => {
  const missingTemplates = normalizeWorkspace({
    projects: [{ id: 'p1', title: 'Reasoning', lists: [] }],
  });
  assert.equal(missingTemplates.projects[0].checklists.length, 0);
  assert.equal(missingTemplates.checklistTemplates.length, DEFAULT_CHECKLIST_TEMPLATES.length);
  assert.equal(missingTemplates.checklistTemplates.every((t) => t.builtIn), true);

  const withCustom = normalizeWorkspace({
    checklistTemplates: [
      {
        id: 'tpl-custom-1',
        name: 'My Bank PO Checklist',
        builtIn: false,
        sections: [{ title: 'Quant', items: [{ title: 'DI', points: 5 }] }],
      },
    ],
    projects: [
      {
        id: 'p1',
        title: 'Reasoning',
        lists: [],
        checklists: [
          {
            id: 'c1',
            title: 'Topics',
            sections: [
              {
                id: 's1',
                title: 'Core',
                items: [{ id: 'i1', title: 'Puzzles', status: 'invalid', points: 999 }],
              },
            ],
          },
        ],
      },
    ],
  });

  assert.equal(withCustom.checklistTemplates.length, DEFAULT_CHECKLIST_TEMPLATES.length + 1);
  assert.equal(withCustom.checklistTemplates.at(-1).name, 'My Bank PO Checklist');
  assert.equal(withCustom.projects[0].checklists[0].sections[0].items[0].status, 'not_started');
  assert.equal('points' in withCustom.projects[0].checklists[0].sections[0].items[0], false);
});

test('parseBulkChecklistLines strips optional trailing pipe weights safely', () => {
  const parsed = parseBulkChecklistLines(`
    Syllogisms | 3
    Input | Output | Puzzles | 5
    Critical Reasoning
  `);

  assert.deepEqual(parsed, [
    { title: 'Syllogisms' },
    { title: 'Input | Output | Puzzles' },
    { title: 'Critical Reasoning' },
  ]);
});

test('instantiateChecklistTemplate and createTemplateFromBoard preserve nested children and reset statuses', () => {
  const sourceBoard = {
    id: 'chk-src',
    title: 'Python',
    sections: [
      {
        id: 'sec-1',
        title: 'Fundamentals',
        items: [
          {
            id: 'item-1',
            title: 'Operators',
            status: 'completed',
            note: 'Core syntax',
            children: [
              { id: 'c1', title: 'Arithmetic', status: 'completed', note: '' },
              { id: 'c2', title: 'Bitwise', status: 'in_progress', note: '' },
            ],
          },
        ],
      },
    ],
  };

  const tpl = createTemplateFromBoard(sourceBoard, 'Python Blueprint', 'Core Python');
  assert.equal(tpl.builtIn, false);
  assert.equal(tpl.name, 'Python Blueprint');
  assert.equal(tpl.sections[0].items[0].children.length, 2);
  assert.equal(tpl.sections[0].items[0].status, undefined);

  const clonedA = instantiateChecklistTemplate(tpl, 'Python Batch 2');
  const clonedB = instantiateChecklistTemplate(tpl, 'Python Batch 3');
  assert.notEqual(clonedA.id, clonedB.id);
  assert.notEqual(clonedA.sections[0].id, clonedB.sections[0].id);
  assert.notEqual(clonedA.sections[0].items[0].id, clonedB.sections[0].items[0].id);
  assert.notEqual(
    clonedA.sections[0].items[0].children[0].id,
    clonedB.sections[0].items[0].children[0].id
  );
  assert.equal(clonedA.sections[0].items[0].status, 'not_started');
  assert.equal(clonedA.sections[0].items[0].children[0].status, 'not_started');
});

test('restoreChecklistTrashItem restores nested items back to parent or falls back cleanly', () => {
  const baseWs = {
    projects: [
      {
        id: 'proj-1',
        title: 'Python',
        lists: [],
        checklists: [
          {
            id: 'chk-1',
            title: 'Fundamentals',
            sections: [
              {
                id: 'sec-1',
                title: 'Core',
                items: [{ id: 'parent-1', title: 'Operators', status: 'not_started', children: [] }],
              },
            ],
          },
        ],
      },
    ],
    trashItems: [
      {
        id: 'tr-orphan',
        type: 'checklist-item',
        title: 'Orphan Topic',
        projectId: 'proj-deleted',
        checklistId: 'chk-x',
        sectionId: 'sec-x',
        data: { id: 'i-x', title: 'Orphan Topic', status: 'completed' },
      },
      {
        id: 'tr-child',
        type: 'checklist-item',
        title: 'Arithmetic',
        projectId: 'proj-1',
        checklistId: 'chk-1',
        sectionId: 'sec-1',
        parentItemId: 'parent-1',
        data: { id: 'child-1', title: 'Arithmetic', status: 'completed' },
      },
      {
        id: 'tr-missing-board',
        type: 'checklist-item',
        title: 'Blood Relations',
        projectId: 'proj-1',
        checklistId: 'chk-gone',
        sectionId: 'sec-gone',
        data: { id: 'i-2', title: 'Blood Relations', status: 'not_started' },
      },
      {
        id: 'tr-board',
        type: 'checklist',
        title: 'Mock Tracker',
        projectId: 'proj-1',
        data: {
          id: 'chk-1', // collides with existing board id
          title: 'Mock Tracker',
          sections: [{ id: 's1', title: 'Mocks', items: [{ id: 'm1', title: 'Mock 1' }] }],
        },
      },
    ],
  };

  const orphanRes = restoreChecklistTrashItem(baseWs, 'tr-orphan');
  assert.equal(orphanRes.restored, false);
  assert.equal(orphanRes.error, 'Parent project no longer exists');

  const childRes = restoreChecklistTrashItem(orphanRes.workspace, 'tr-child');
  assert.equal(childRes.restored, true);
  assert.equal(
    childRes.workspace.projects[0].checklists[0].sections[0].items[0].children[0].title,
    'Arithmetic'
  );
  assert.equal(
    childRes.workspace.projects[0].checklists[0].sections[0].items[0].status,
    'completed'
  );

  const missingBoardRes = restoreChecklistTrashItem(childRes.workspace, 'tr-missing-board');
  assert.equal(missingBoardRes.restored, true);
  assert.equal(missingBoardRes.workspace.projects[0].checklists.length, 2);

  const boardRes = restoreChecklistTrashItem(missingBoardRes.workspace, 'tr-board');
  assert.equal(boardRes.restored, true);
  assert.equal(boardRes.workspace.projects[0].checklists.length, 3);
  assert.notEqual(boardRes.workspace.projects[0].checklists[2].id, 'chk-1');
});

test('checklists remain 100% isolated from countProjectTodos and getMyTasksItems', () => {
  const todayIso = getRelativeDateInputValue(0);
  const project = {
    id: 'proj-iso',
    title: 'Reasoning',
    lists: [
      {
        id: 'list-1',
        title: 'Daily Study',
        todos: [{ id: 't1', title: 'Solve 20 puzzles', done: false, assigneeId: 'u1', dueDate: todayIso }],
      },
    ],
    checklists: [
      {
        id: 'chk-1',
        title: 'Syllabus',
        sections: [
          {
            id: 's1',
            title: 'Topics',
            items: [
              { id: 'c1', title: 'Syllogisms', status: 'not_started' },
              { id: 'c2', title: 'Blood Relations', status: 'completed' },
            ],
          },
        ],
      },
    ],
  };

  assert.deepEqual(countProjectTodos(project), { total: 1, done: 0, pct: 0 });
  const myTasks = getMyTasksItems({
    projects: [project],
    members: [{ id: 'u1', name: 'Nitesh' }],
    currentUser: { id: 'u1' },
  });
  assert.equal(myTasks.rows.length, 1);
  assert.equal(myTasks.rows[0].title, 'Solve 20 puzzles');
});
