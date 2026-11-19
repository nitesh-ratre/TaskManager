import { useEffect, useMemo, useState } from 'react';
import {
  listSuperadminOrganizations,
  updateSuperadminOrgStatus,
  fetchSuperadminSystemStatus,
} from '../services/taskApi.js';

const PORTAL_TABS = [
  { id: 'organizations', label: 'Organizations', icon: 'corporate_fare' },
  { id: 'pending', label: 'Pending Approvals', icon: 'pending_actions' },
  { id: 'system', label: 'System Status', icon: 'monitor_heart' },
];

export function SuperadminPanel({ currentUser, onLogout }) {
  const [activeTab, setActiveTab] = useState('organizations');
  const [statusFilter, setStatusFilter] = useState('ALL');
  const [searchQuery, setSearchQuery] = useState('');
  const [organizations, setOrganizations] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [updatingId, setUpdatingId] = useState(null);
  const [feedback, setFeedback] = useState('');
  const [systemStatus, setSystemStatus] = useState(null);
  const [systemLoading, setSystemLoading] = useState(false);

  async function loadOrgs() {
    setLoading(true);
    setError('');
    try {
      const data = await listSuperadminOrganizations();
      setOrganizations(Array.isArray(data) ? data : []);
    } catch (err) {
      setError(err.message || 'Failed to fetch organizations.');
    } finally {
      setLoading(false);
    }
  }

  async function loadSystemStatus() {
    setSystemLoading(true);
    try {
      const status = await fetchSuperadminSystemStatus();
      setSystemStatus(status);
    } catch {
      setSystemStatus(null);
    } finally {
      setSystemLoading(false);
    }
  }

  useEffect(() => {
    loadOrgs();
    loadSystemStatus();
  }, []);

  async function handleStatusChange(org, newStatus) {
    setUpdatingId(org.id);
    setFeedback('');
    setError('');
    try {
      await updateSuperadminOrgStatus(org.id, newStatus);
      const actionLabel =
        newStatus === 'ACTIVE'
          ? 'approved and activated'
          : newStatus === 'REJECTED'
          ? 'rejected'
          : 'moved to pending review';
      setFeedback(`"${org.name}" has been ${actionLabel}.`);
      await loadOrgs();
    } catch (err) {
      setError(err.message || 'Action failed.');
    } finally {
      setUpdatingId(null);
    }
  }

  const pendingCount = useMemo(
    () => organizations.filter((o) => o.status === 'PENDING').length,
    [organizations]
  );
  const activeCount = useMemo(
    () => organizations.filter((o) => o.status === 'ACTIVE').length,
    [organizations]
  );
  const rejectedCount = useMemo(
    () => organizations.filter((o) => o.status === 'REJECTED').length,
    [organizations]
  );
  const totalOrgUsers = useMemo(
    () => organizations.reduce((sum, o) => sum + Number(o.userCount || 0), 0),
    [organizations]
  );

  const effectiveFilter = activeTab === 'pending' ? 'PENDING' : statusFilter;

  const filteredOrganizations = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return organizations.filter((org) => {
      if (effectiveFilter !== 'ALL' && org.status !== effectiveFilter) {
        return false;
      }
      if (!q) return true;
      return (
        (org.name || '').toLowerCase().includes(q) ||
        (org.slug || '').toLowerCase().includes(q) ||
        (org.adminName || '').toLowerCase().includes(q) ||
        (org.adminEmail || '').toLowerCase().includes(q) ||
        (org.id || '').toLowerCase().includes(q)
      );
    });
  }, [organizations, effectiveFilter, searchQuery]);

  function handleSelectPortalTab(tabId) {
    setActiveTab(tabId);
    if (tabId === 'pending') {
      setStatusFilter('PENDING');
    } else if (tabId === 'organizations' && statusFilter === 'PENDING') {
      setStatusFilter('ALL');
    } else if (tabId === 'system') {
      loadSystemStatus();
    }
  }

  function handleSelectFilter(filter) {
    setStatusFilter(filter);
    if (activeTab === 'pending' && filter !== 'PENDING') {
      setActiveTab('organizations');
    }
  }

  return (
    <div className="admin-shell-root">
      {/* Dedicated Superadmin Topbar — Admin Portal Only */}
      <header className="topbar admin-topbar">
        <div className="topbar-inner">
          <div className="brand-group">
            <button
              type="button"
              className="brand-btn"
              onClick={() => handleSelectPortalTab('organizations')}
            >
              <span
                className="material-symbols-outlined"
                style={{ color: 'var(--primary)', fontSize: 24 }}
              >
                admin_panel_settings
              </span>
              <span className="brand-title">WorkBoard</span>
            </button>
            <span className="brand-slash">/</span>
            <span className="admin-portal-badge">
              <span className="material-symbols-outlined" style={{ fontSize: 15 }}>
                verified_user
              </span>
              <span>Superadmin Portal</span>
            </span>
          </div>

          <nav className="nav-pills" aria-label="Superadmin navigation">
            {PORTAL_TABS.map((tab) => (
              <button
                key={tab.id}
                type="button"
                className={`nav-pill ${activeTab === tab.id ? 'active' : ''}`}
                onClick={() => handleSelectPortalTab(tab.id)}
              >
                <span className="material-symbols-outlined" style={{ fontSize: 16 }}>
                  {tab.icon}
                </span>
                <span>{tab.label}</span>
                {tab.id === 'pending' && pendingCount > 0 && (
                  <span className="admin-nav-badge">{pendingCount}</span>
                )}
              </button>
            ))}
          </nav>

          <div className="topbar-right">
            <div className="admin-user-chip" title={currentUser?.email || 'Superadmin'}>
              <div
                className="avatar-circle"
                style={{
                  width: 30,
                  height: 30,
                  fontSize: '0.72rem',
                  background: currentUser?.avatarColor || '#0f172a',
                }}
              >
                {currentUser?.initials || 'SA'}
              </div>
              <div className="admin-user-meta">
                <span className="admin-user-name">{currentUser?.name || 'Superadmin'}</span>
                <span className="admin-user-email">{currentUser?.email || 'Platform Admin'}</span>
              </div>
            </div>

            <button
              type="button"
              className="btn btn-secondary btn-sm admin-logout-btn"
              onClick={onLogout}
            >
              <span className="material-symbols-outlined" style={{ fontSize: 16 }}>
                logout
              </span>
              <span>Sign Out</span>
            </button>
          </div>
        </div>
      </header>

      <main className="admin-page-container">
        {activeTab === 'system' ? (
          <>
            <div className="admin-top-bar">
              <div>
                <h1 className="serif" style={{ fontSize: '1.7rem', margin: 0, color: 'var(--on-surface)' }}>
                  Platform &amp; System Status
                </h1>
                <p style={{ margin: '4px 0 0', fontSize: '0.86rem', color: 'var(--on-surface-variant)' }}>
                  Monitor multi-tenant database connectivity and governance boundaries
                </p>
              </div>
              <button
                type="button"
                className="btn btn-secondary btn-sm"
                onClick={loadSystemStatus}
                disabled={systemLoading}
                style={{ display: 'flex', alignItems: 'center', gap: 6 }}
              >
                <span className="material-symbols-outlined" style={{ fontSize: 16 }}>
                  refresh
                </span>
                <span>{systemLoading ? 'Checking...' : 'Refresh Status'}</span>
              </button>
            </div>

            <div className="admin-status-grid">
              <section className="admin-table-card" style={{ padding: '22px 24px' }}>
                <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 16 }}>
                  <h2 style={{ fontSize: '1.05rem', margin: 0, fontWeight: 600 }}>Backend Service</h2>
                  <span className={`status-pill ${systemStatus?.health?.status === 'ok' ? 'active' : 'rejected'}`}>
                    {systemStatus?.health?.status === 'ok' ? 'ONLINE' : 'UNREACHABLE'}
                  </span>
                </div>
                <div className="admin-kv-list">
                  <div className="admin-kv-row">
                    <span>Service</span>
                    <strong>{systemStatus?.health?.service || 'WorkBoard Multi-Tenant Backend'}</strong>
                  </div>
                  <div className="admin-kv-row">
                    <span>Database Engine</span>
                    <strong>{systemStatus?.database?.engine || systemStatus?.health?.databaseEngine || 'PostgreSQL'}</strong>
                  </div>
                  <div className="admin-kv-row">
                    <span>Connection Mode</span>
                    <strong>{systemStatus?.database?.mode || 'Checking...'}</strong>
                  </div>
                  <div className="admin-kv-row">
                    <span>Host / Port</span>
                    <code>
                      {systemStatus?.database
                        ? `${systemStatus.database.host}:${systemStatus.database.port}/${systemStatus.database.database}`
                        : '—'}
                    </code>
                  </div>
                </div>
              </section>

              <section className="admin-table-card" style={{ padding: '22px 24px' }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 14 }}>
                  <span className="material-symbols-outlined" style={{ fontSize: 20, color: 'var(--primary)' }}>
                    shield_person
                  </span>
                  <h2 style={{ fontSize: '1.05rem', margin: 0, fontWeight: 600 }}>Role &amp; Access Separation</h2>
                </div>
                <ul className="admin-role-list">
                  <li>
                    <strong>Superadmin (You):</strong> Reviews, approves, suspends, or rejects organization registrations and monitors platform health. Project creation and workspace tasks are intentionally disabled for this role.
                  </li>
                  <li>
                    <strong>Organization Admins:</strong> Once approved, each organization manages its own projects, to-do lists, routines, and team members inside an isolated workspace.
                  </li>
                </ul>
                <div className="admin-sql-note">
                  <span>Manual SQL Approval Reference:</span>
                  <code>UPDATE organizations SET status = &apos;ACTIVE&apos; WHERE slug = &apos;...&apos;;</code>
                </div>
              </section>
            </div>
          </>
        ) : (
          <>
            {/* Organizations / Pending Approvals Header */}
            <div className="admin-top-bar">
              <div>
                <h1 className="serif" style={{ fontSize: '1.7rem', margin: 0, color: 'var(--on-surface)' }}>
                  {activeTab === 'pending' ? 'Pending Organization Approvals' : 'Organization Governance Console'}
                </h1>
                <p style={{ margin: '4px 0 0', fontSize: '0.86rem', color: 'var(--on-surface-variant)' }}>
                  Approve or reject registered organizations. Approved organization leads manage their own projects and teams.
                </p>
              </div>

              <button
                type="button"
                className="btn btn-secondary btn-sm"
                onClick={loadOrgs}
                disabled={loading}
                style={{ display: 'flex', alignItems: 'center', gap: 6 }}
              >
                <span className="material-symbols-outlined" style={{ fontSize: 16 }}>
                  refresh
                </span>
                <span>{loading ? 'Refreshing...' : 'Refresh'}</span>
              </button>
            </div>

            {/* Metric Cards */}
            <div className="admin-metrics-row">
              <button
                type="button"
                className={`admin-stat-card admin-stat-btn ${effectiveFilter === 'PENDING' ? 'selected' : ''}`}
                onClick={() => handleSelectFilter('PENDING')}
              >
                <span className="stat-label">Pending Approval</span>
                <div className="stat-value" style={{ color: pendingCount > 0 ? '#b45309' : 'var(--on-surface)' }}>
                  {pendingCount}
                </div>
                <span className="stat-sub">Awaiting your decision</span>
              </button>

              <button
                type="button"
                className={`admin-stat-card admin-stat-btn ${effectiveFilter === 'ACTIVE' ? 'selected' : ''}`}
                onClick={() => handleSelectFilter('ACTIVE')}
              >
                <span className="stat-label">Active Organizations</span>
                <div className="stat-value" style={{ color: 'var(--primary)' }}>
                  {activeCount}
                </div>
                <span className="stat-sub">Approved &amp; managing projects</span>
              </button>

              <button
                type="button"
                className={`admin-stat-card admin-stat-btn ${effectiveFilter === 'REJECTED' ? 'selected' : ''}`}
                onClick={() => handleSelectFilter('REJECTED')}
              >
                <span className="stat-label">Rejected</span>
                <div className="stat-value" style={{ color: rejectedCount > 0 ? 'var(--error)' : 'var(--on-surface)' }}>
                  {rejectedCount}
                </div>
                <span className="stat-sub">Access declined</span>
              </button>

              <button
                type="button"
                className={`admin-stat-card admin-stat-btn ${effectiveFilter === 'ALL' ? 'selected' : ''}`}
                onClick={() => handleSelectFilter('ALL')}
              >
                <span className="stat-label">Total Organizations</span>
                <div className="stat-value">{organizations.length}</div>
                <span className="stat-sub">
                  {totalOrgUsers} registered {totalOrgUsers === 1 ? 'member' : 'members'} across orgs
                </span>
              </button>
            </div>

            {feedback && (
              <div
                className="auth-error-banner success"
                style={{ background: '#ecfdf5', borderColor: '#10b981', color: '#047857', marginBottom: 16 }}
                role="status"
              >
                <span className="material-symbols-outlined" style={{ fontSize: 18 }}>
                  check_circle
                </span>
                <span>{feedback}</span>
              </div>
            )}

            {error && (
              <div className="auth-error-banner" style={{ marginBottom: 16 }} role="alert">
                <span className="material-symbols-outlined" style={{ fontSize: 18 }}>
                  error
                </span>
                <span>{error}</span>
              </div>
            )}

            {/* Organizations Table */}
            <section className="admin-table-card">
              <div className="admin-table-header admin-toolbar">
                <div className="admin-filter-tabs" role="tablist" aria-label="Filter organizations by status">
                  {[
                    { id: 'ALL', label: `All (${organizations.length})` },
                    { id: 'PENDING', label: `Pending (${pendingCount})` },
                    { id: 'ACTIVE', label: `Active (${activeCount})` },
                    { id: 'REJECTED', label: `Rejected (${rejectedCount})` },
                  ].map((tab) => (
                    <button
                      key={tab.id}
                      type="button"
                      role="tab"
                      aria-selected={effectiveFilter === tab.id}
                      className={`admin-filter-tab ${effectiveFilter === tab.id ? 'active' : ''}`}
                      onClick={() => handleSelectFilter(tab.id)}
                    >
                      {tab.label}
                    </button>
                  ))}
                </div>

                <div className="admin-search-box">
                  <span className="material-symbols-outlined" style={{ fontSize: 18, color: 'var(--outline)' }}>
                    search
                  </span>
                  <input
                    type="text"
                    placeholder="Search organization, slug, or admin..."
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                  />
                  {searchQuery && (
                    <button
                      type="button"
                      className="admin-search-clear"
                      onClick={() => setSearchQuery('')}
                      aria-label="Clear search"
                    >
                      <span className="material-symbols-outlined" style={{ fontSize: 16 }}>
                        close
                      </span>
                    </button>
                  )}
                </div>
              </div>

              {loading ? (
                <div style={{ padding: '44px 20px', textAlign: 'center', color: 'var(--on-surface-variant)' }}>
                  Loading registered organizations...
                </div>
              ) : (
                <div className="table-responsive">
                  <table className="admin-table">
                    <thead>
                      <tr>
                        <th>Organization</th>
                        <th>Workspace Slug</th>
                        <th>Organization Admin</th>
                        <th>Users</th>
                        <th>Registered</th>
                        <th>Status</th>
                        <th style={{ textAlign: 'right' }}>Decision / Actions</th>
                      </tr>
                    </thead>
                    <tbody>
                      {filteredOrganizations.map((org) => {
                        const isUpdating = updatingId === org.id;
                        const isPending = org.status === 'PENDING';
                        const isActive = org.status === 'ACTIVE';
                        const isRejected = org.status === 'REJECTED';

                        return (
                          <tr key={org.id}>
                            <td>
                              <div style={{ fontWeight: 600, color: 'var(--on-surface)' }}>{org.name}</div>
                              <div style={{ fontSize: '0.72rem', color: 'var(--outline)' }}>ID: {org.id}</div>
                            </td>
                            <td>
                              <span className="code-pill">/{org.slug}</span>
                            </td>
                            <td>
                              <div style={{ fontSize: '0.85rem', fontWeight: 500 }}>
                                {org.adminName || 'Organization Lead'}
                              </div>
                              <div style={{ fontSize: '0.75rem', color: 'var(--outline)' }}>
                                {org.adminEmail || '—'}
                              </div>
                            </td>
                            <td>
                              <span className="pill-tag">{org.userCount || 1}</span>
                            </td>
                            <td style={{ fontSize: '0.8rem', color: 'var(--outline)' }}>
                              <div>{new Date(org.createdAt).toLocaleDateString()}</div>
                              {isActive && org.approvedAt && (
                                <div style={{ fontSize: '0.7rem', color: 'var(--primary)' }}>
                                  Approved {new Date(org.approvedAt).toLocaleDateString()}
                                </div>
                              )}
                            </td>
                            <td>
                              <span
                                className={`status-pill ${
                                  isPending ? 'pending' : isActive ? 'active' : 'rejected'
                                }`}
                              >
                                {org.status}
                              </span>
                            </td>
                            <td style={{ textAlign: 'right' }}>
                              <div style={{ display: 'inline-flex', gap: 6, flexWrap: 'wrap', justifyContent: 'flex-end' }}>
                                {isPending && (
                                  <>
                                    <button
                                      type="button"
                                      className="btn btn-primary btn-xs"
                                      onClick={() => handleStatusChange(org, 'ACTIVE')}
                                      disabled={isUpdating}
                                    >
                                      {isUpdating ? '...' : 'Approve'}
                                    </button>
                                    <button
                                      type="button"
                                      className="btn btn-secondary btn-xs text-danger"
                                      onClick={() => handleStatusChange(org, 'REJECTED')}
                                      disabled={isUpdating}
                                    >
                                      Reject
                                    </button>
                                  </>
                                )}

                                {isActive && (
                                  <>
                                    <button
                                      type="button"
                                      className="btn btn-secondary btn-xs"
                                      onClick={() => handleStatusChange(org, 'PENDING')}
                                      disabled={isUpdating}
                                    >
                                      Suspend
                                    </button>
                                    <button
                                      type="button"
                                      className="btn btn-secondary btn-xs text-danger"
                                      onClick={() => handleStatusChange(org, 'REJECTED')}
                                      disabled={isUpdating}
                                    >
                                      Reject
                                    </button>
                                  </>
                                )}

                                {isRejected && (
                                  <button
                                    type="button"
                                    className="btn btn-primary btn-xs"
                                    onClick={() => handleStatusChange(org, 'ACTIVE')}
                                    disabled={isUpdating}
                                  >
                                    {isUpdating ? '...' : 'Approve / Re-activate'}
                                  </button>
                                )}
                              </div>
                            </td>
                          </tr>
                        );
                      })}

                      {filteredOrganizations.length === 0 && (
                        <tr>
                          <td colSpan={7} style={{ textAlign: 'center', padding: '42px 20px', color: 'var(--outline)' }}>
                            {organizations.length === 0
                              ? 'No organizations have registered yet. New signups will appear here for your approval.'
                              : 'No organizations match the current filter or search query.'}
                          </td>
                        </tr>
                      )}
                    </tbody>
                  </table>
                </div>
              )}
            </section>
          </>
        )}
      </main>

      <footer className="app-footer">
        <div className="app-footer-inner">
          <span>WorkBoard Platform Governance • Superadmin Portal</span>
          <span style={{ fontSize: '0.78rem', color: 'var(--outline)' }}>
            Signed in as {currentUser?.email || 'Superadmin'} (SUPERADMIN)
          </span>
        </div>
      </footer>
    </div>
  );
}
