# Product

<!-- impeccable:product-schema 1 -->

## Platform

web

## Users

Individuals and small teams managing ongoing projects, milestone tracks, daily to-dos, nested sub-tasks, docs, schedules, and monthly routines within a multi-tenant workspace.

## Product Purpose

WorkBoard is a project management and team execution workspace where users organize projects into ordered to-do lists, capture tasks rapidly, track progress without losing list context, and collaborate across assignees, due dates, notes, and comments.

## Positioning

Combines multi-tenant team project tooling (projects, tracks/hill charts, docs, schedules, routines, 30-day trash recovery) with low-friction list execution: direct list arrangement, single-line auto-wrapping task capture, and in-place completion marking that preserves task order and surrounding hierarchy.

## Operating Context

- Desktop and mobile web browsers (`http://localhost:5173`), hash-based routing (`#/home`, `#/projects/:projectId/todos`, `#/projects/:projectId/todos/:listId`).
- Daily operational workflow: scanning project lists, reordering lists by priority, adding tasks inline in one line with automatic wrapping, toggling completion in place (ticked mark + strikethrough without jumping to a separate completed bucket), drilling into nested sub-tasks and task detail drawers, and filtering/searching across assignees and due dates.

## Capabilities and Constraints

- Must preserve all existing WorkBoard features, routes, and data structures: multi-list overview and focused list view, nested recursive sub-tasks, assignees, due dates, urgency badges, comments/notes drawer, search & filters, trash retention, and PostgreSQL/localStorage sync.
- Must support arranging the order of to-do lists, a compact one-liner task input with automatic text wrapping, and in-place ticked task completion (keeping completed items at their original list position).
- Redesign scope covers the full To-dos workspace experience (top navigation, list outline/navigation, lists overview, and focused list view).

## Brand Commitments

- Product name: **WorkBoard** (with workspace switcher and multi-project navigation).

## Product Principles

- Keep task context intact: completing or editing an item should never disorient the user by relocating it unexpectedly.
- Fast capture, zero bulk: adding a task starts as a crisp single line and expands naturally only when the text wraps.
- Structural clarity under density: list ordering, nested sub-tasks, assignees, and due dates stay scannable at a glance.
- Consistent cross-device operation across desktop and mobile viewports.
