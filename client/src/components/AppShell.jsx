import { useEffect, useMemo, useRef, useState } from 'react';

const NAV_ITEMS = [
  { id: 'home', label: 'Home & Projects', dotColor: '#3b82f6' },
  { id: 'my-tasks', label: 'My Tasks', dotColor: '#059669' },
  { id: 'schedule', label: 'Schedule', dotColor: '#8b5cf6' },
  { id: 'routines', label: 'Routines', dotColor: '#10b981' },
];

export const NAV_LINKS = NAV_ITEMS;

export function AppShell({
  workspace,
  activeNav,
  activeProject = null,
  currentUser,
  onSelectNav,
  onJumpToProject,
  onJumpToList,
  onOpenTrash,
  onOpenProfile,
  onLogout,
  children,
}) {
  const [query, setQuery] = useState('');
  const [searchFocused, setSearchFocused] = useState(false);
  const [topProfileMenuOpen, setTopProfileMenuOpen] = useState(false);
  const searchInputRef = useRef(null);
  const topProfileRef = useRef(null);

  useEffect(() => {
    function handleGlobalKeyDown(e) {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        searchInputRef.current?.focus();
      } else if (e.key === 'Escape') {
        setTopProfileMenuOpen(false);
        setSearchFocused(false);
      }
    }
    function handleDocumentClick(e) {
      if (topProfileRef.current && !topProfileRef.current.contains(e.target)) {
        setTopProfileMenuOpen(false);
      }
    }
    window.addEventListener('keydown', handleGlobalKeyDown);
    document.addEventListener('click', handleDocumentClick);
    return () => {
      window.removeEventListener('keydown', handleGlobalKeyDown);
      document.removeEventListener('click', handleDocumentClick);
    };
  }, []);

  const searchResults = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return [];
    const results = [];
    for (const ev of workspace.globalScheduleEvents || []) {
      if (String(ev.title || '').toLowerCase().includes(q)) {
        results.push({
          type: 'global-event',
          id: `gev-${ev.id}`,
          title: ev.title,
          sub: `Global Schedule • General (${ev.startDate})`,
          nav: 'schedule',
        });
      }
    }
    for (const project of workspace.projects) {
      if (project.title.toLowerCase().includes(q)) {
        results.push({
          type: 'project',
          id: project.id,
          title: project.title,
          sub: 'Project Hub • To-dos, Docs & Schedule',
          projectId: project.id,
          tool: 'hub',
        });
      }
      for (const doc of project.docs || []) {
        if (String(doc.title || '').toLowerCase().includes(q)) {
          results.push({
            type: 'doc',
            id: `doc-${doc.id}`,
            title: doc.title,
            sub: `${project.title} • Docs & Files`,
            projectId: project.id,
            tool: 'docs',
          });
        }
      }
      for (const ev of project.scheduleEvents || []) {
        if (String(ev.title || '').toLowerCase().includes(q)) {
          results.push({
            type: 'event',
            id: `ev-${ev.id}`,
            title: ev.title,
            sub: `${project.title} • Schedule (${ev.startDate})`,
            projectId: project.id,
            tool: 'schedule',
          });
        }
      }
      for (const board of project.checklists || []) {
        if (String(board.title || '').toLowerCase().includes(q)) {
          results.push({
            type: 'checklist',
            id: `chk-${project.id}-${board.id}`,
            title: board.title,
            sub: `${project.title} • Checklist`,
            projectId: project.id,
            tool: 'checklist',
            checklistId: board.id,
          });
        }
        for (const sec of board.sections || []) {
          const walkChecklistSearch = (items) => {
            for (const item of items || []) {
              if (!item) continue;
              if (String(item.title || '').toLowerCase().includes(q)) {
                results.push({
                  type: 'checklist-item',
                  id: `chki-${project.id}-${item.id}`,
                  title: item.title,
                  sub: `${project.title} • ${board.title}`,
                  projectId: project.id,
                  tool: 'checklist',
                  checklistId: board.id,
                });
              }
              if (Array.isArray(item.children) && item.children.length > 0) {
                walkChecklistSearch(item.children);
              }
            }
          };
          walkChecklistSearch(sec.items);
        }
      }
      for (const list of project.lists || []) {
        if (list.title.toLowerCase().includes(q)) {
          results.push({
            type: 'list',
            id: `${project.id}-${list.id}`,
            title: list.title,
            sub: `${project.title} • List`,
            projectId: project.id,
            listId: list.id,
          });
        }
        for (const todo of list.todos || []) {
          if (todo.title.toLowerCase().includes(q)) {
            results.push({
              type: 'todo',
              id: todo.id,
              title: todo.title,
              sub: `${project.title} / ${list.title}`,
              projectId: project.id,
              listId: list.id,
            });
          }
        }
      }
    }
    return results.slice(0, 7);
  }, [query, workspace.projects, workspace.globalScheduleEvents]);

  const displayFullName =
    workspace.userProfile?.name || workspace.userName || currentUser?.name || 'Nitesh Ratre';
  const displayFirstName = String(displayFullName).trim().split(/\s+/)[0] || 'Nitesh';
  const displayInitials =
    workspace.userProfile?.initials ||
    displayFirstName.slice(0, 2).toUpperCase();

  return (
    <div className="universal-shell wb-bento-shell">
      <div className="universal-main wb-bento-main">
        {/* Floating Pill TopNavBar */}
        <header className="wb-floating-header">
          <nav className="wb-floating-nav" aria-label="Top navigation">
            {/* Left: Brand Logo + Project Crumb */}
            <div className="wb-nav-left">
              <button
                type="button"
                className="wb-brand-link"
                onClick={() => onSelectNav('home')}
              >
                <span className="wb-brand-badge" aria-hidden="true">
                  <span className="material-symbols-outlined" style={{ fontSize: 18 }}>
                    grid_view
                  </span>
                </span>
                <span className="wb-brand-name">WorkBoard</span>
              </button>

              {activeProject && (
                <div className="wb-nav-project-crumb" title={activeProject.title}>
                  <span aria-hidden="true">/</span>
                  <span>{activeProject.title}</span>
                </div>
              )}
            </div>

            {/* Center: Navigation Links */}
            <div className="wb-nav-links">
              {NAV_ITEMS.map((tab) => {
                const isActive = activeNav === tab.id && !activeProject;
                return (
                  <button
                    key={tab.id}
                    type="button"
                    className={`wb-nav-link ${isActive ? 'is-active' : ''}`}
                    onClick={() => onSelectNav(tab.id)}
                  >
                    {tab.label}
                  </button>
                );
              })}
            </div>

            {/* Right: Search & Profile Pill */}
            <div className="wb-nav-right">
              <div className={`wb-search-pill ${searchFocused || query ? 'is-expanded' : ''}`}>
                <span className="material-symbols-outlined wb-search-icon" aria-hidden="true">
                  search
                </span>
                <input
                  ref={searchInputRef}
                  type="text"
                  placeholder="Search"
                  aria-label="Search projects, lists, tasks, and docs"
                  value={query}
                  onChange={(e) => setQuery(e.target.value)}
                  onFocus={() => setSearchFocused(true)}
                  onBlur={() => setTimeout(() => setSearchFocused(false), 180)}
                />
                {!query && <kbd className="wb-search-kbd">⌘K</kbd>}

                {searchFocused && query.trim() && (
                  <div className="jump-dropdown">
                    {searchResults.length === 0 ? (
                      <div
                        style={{
                          padding: '10px 12px',
                          fontSize: '0.82rem',
                          color: 'var(--outline)',
                        }}
                      >
                        No matches for &ldquo;{query}&rdquo;
                      </div>
                    ) : (
                      searchResults.map((res) => (
                        <button
                          key={res.id}
                          type="button"
                          className="jump-item"
                          onMouseDown={() => {
                            if (res.nav) {
                              onSelectNav(res.nav);
                            } else if (res.listId) {
                              onJumpToList(res.projectId, res.listId);
                            } else {
                              onJumpToProject(res.projectId, res.tool || 'hub', res.checklistId || null);
                            }
                            setQuery('');
                          }}
                        >
                          <div>
                            <div className="jump-item-title">{res.title}</div>
                            <div className="jump-item-sub">{res.sub}</div>
                          </div>
                          <span
                            className="material-symbols-outlined"
                            style={{ fontSize: 16, color: 'var(--outline)' }}
                          >
                            arrow_forward
                          </span>
                        </button>
                      ))
                    )}
                  </div>
                )}
              </div>

              <div className="wb-profile-wrap" ref={topProfileRef}>
                <button
                  type="button"
                  className="wb-profile-pill"
                  onClick={() => setTopProfileMenuOpen((open) => !open)}
                  aria-expanded={topProfileMenuOpen}
                  title="Profile, Workspace Settings & Trash"
                >
                  <span
                    className="wb-profile-avatar"
                    style={{ background: workspace.userProfile?.color || '#4f46e5' }}
                  >
                    {displayInitials}
                  </span>
                  <span className="wb-profile-name">{displayFirstName}</span>
                </button>

                {topProfileMenuOpen && (
                  <div
                    className="dropdown-menu wb-top-profile-menu"
                    onClick={() => setTopProfileMenuOpen(false)}
                  >
                    <div
                      style={{
                        padding: '10px 12px',
                        borderBottom: '1px solid #e2e8f0',
                        marginBottom: 4,
                      }}
                    >
                      <div style={{ fontWeight: 600, fontSize: '0.9rem', color: 'var(--on-surface)' }}>
                        {workspace.userProfile?.statusEmoji || '🌿'} {displayFullName}
                      </div>
                      <div style={{ fontSize: '0.74rem', color: 'var(--outline)' }}>
                        {workspace.userProfile?.title || 'Organization Lead'} • {workspace.workspaceName}
                      </div>
                    </div>

                    <button
                      type="button"
                      className="dropdown-item"
                      onClick={() => onOpenProfile?.('profile')}
                    >
                      <span className="material-symbols-outlined" style={{ fontSize: 18 }}>
                        person
                      </span>
                      View &amp; Edit Profile
                    </button>

                    <button
                      type="button"
                      className="dropdown-item"
                      onClick={() => onOpenProfile?.('settings')}
                    >
                      <span className="material-symbols-outlined" style={{ fontSize: 18 }}>
                        tune
                      </span>
                      Workspace Settings
                    </button>

                    <button
                      type="button"
                      className="dropdown-item"
                      onClick={() => onOpenTrash?.()}
                    >
                      <span className="material-symbols-outlined" style={{ fontSize: 18, color: 'var(--error)' }}>
                        delete
                      </span>
                      View Trash
                      {(workspace.trashItems?.length || 0) > 0 && (
                        <span className="trash-count-badge" style={{ marginLeft: 'auto' }}>
                          {workspace.trashItems.length}
                        </span>
                      )}
                    </button>

                    <div
                      style={{
                        borderTop: '1px solid #e2e8f0',
                        marginTop: 4,
                        paddingTop: 4,
                      }}
                    >
                      <button
                        type="button"
                        className="dropdown-item"
                        onClick={onLogout}
                        style={{ color: 'var(--error)' }}
                      >
                        <span className="material-symbols-outlined" style={{ fontSize: 18 }}>
                          logout
                        </span>
                        Sign Out
                      </button>
                    </div>
                  </div>
                )}
              </div>
            </div>
          </nav>
        </header>

        <main className="universal-content wb-bento-content">{children}</main>

        <footer className="app-footer">
          <div className="app-footer-inner">
            <span>Calm work, clear routes. WorkBoard — {workspace.workspaceName}.</span>
            <div className="footer-links">
              <button type="button" onClick={() => onSelectNav('home')}>
                All Projects
              </button>
              <button type="button" onClick={() => onSelectNav('my-tasks')}>
                My Tasks
              </button>
              <button type="button" onClick={() => onSelectNav('routines')}>
                Routines
              </button>
              <button type="button" onClick={() => onOpenTrash?.()}>
                Trash
                {(workspace.trashItems?.length || 0) > 0 && (
                  <span className="trash-count-badge">{workspace.trashItems.length}</span>
                )}
              </button>
            </div>
          </div>
        </footer>
      </div>
    </div>
  );
}
