import { useEffect, useState } from 'react';
import { listSuperadminOrganizations, updateSuperadminOrgStatus } from '../services/taskApi.js';

export function SuperadminPanel({ currentUser, onBackToWorkspace }) {
  const [organizations, setOrganizations] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [updatingId, setUpdatingId] = useState(null);
  const [feedback, setFeedback] = useState('');

  async function loadOrgs() {
    setLoading(true);
    setError('');
    try {
      const data = await listSuperadminOrganizations();
      setOrganizations(data);
    } catch (err) {
      setError(err.message || 'Failed to fetch organizations.');
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    loadOrgs();
  }, []);

  async function handleStatusChange(orgId, newStatus) {
    setUpdatingId(orgId);
    setFeedback('');
    try {
      await updateSuperadminOrgStatus(orgId, newStatus);
      setFeedback(`Organization status updated to ${newStatus}.`);
      await loadOrgs();
    } catch (err) {
      setError(err.message || 'Action failed.');
    } finally {
      setUpdatingId(null);
    }
  }

  const pendingCount = organizations.filter((o) => o.status === 'PENDING').length;
  const activeCount = organizations.filter((o) => o.status === 'ACTIVE').length;

  return (
    <main className="admin-page-container">
      {/* Top Header */}
      <div className="admin-top-bar">
        <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
          <button
            type="button"
            className="btn btn-secondary btn-sm"
            onClick={onBackToWorkspace}
            style={{ display: 'flex', alignItems: 'center', gap: 4 }}
          >
            <span className="material-symbols-outlined" style={{ fontSize: 16 }}>
              arrow_back
            </span>
            <span>Back to Workspace</span>
          </button>
          <div>
            <h1 className="serif" style={{ fontSize: '1.6rem', margin: 0, color: 'var(--on-surface)' }}>
              Superadmin Organization Console
            </h1>
            <p style={{ margin: 0, fontSize: '0.82rem', color: 'var(--on-surface-variant)' }}>
              Review, approve, and manage registered organizations across the platform
            </p>
          </div>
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
          <span>Refresh</span>
        </button>
      </div>

      {/* Metric Cards */}
      <div className="admin-metrics-row">
        <div className="admin-stat-card">
          <span className="stat-label">Pending Approval</span>
          <div className="stat-value" style={{ color: pendingCount > 0 ? '#b45309' : 'var(--on-surface)' }}>
            {pendingCount}
          </div>
          <span className="stat-sub">Awaiting verification</span>
        </div>
        <div className="admin-stat-card">
          <span className="stat-label">Active Organizations</span>
          <div className="stat-value" style={{ color: 'var(--primary)' }}>
            {activeCount}
          </div>
          <span className="stat-sub">Permitted &amp; operational</span>
        </div>
        <div className="admin-stat-card">
          <span className="stat-label">Total Organizations</span>
          <div className="stat-value">{organizations.length}</div>
          <span className="stat-sub">Platform registered</span>
        </div>
      </div>

      {feedback && (
        <div className="auth-error-banner success" style={{ background: '#ecfdf5', borderColor: '#10b981', color: '#047857' }}>
          <span className="material-symbols-outlined" style={{ fontSize: 18 }}>
            check_circle
          </span>
          <span>{feedback}</span>
        </div>
      )}

      {error && (
        <div className="auth-error-banner" role="alert">
          <span className="material-symbols-outlined" style={{ fontSize: 18 }}>
            error
          </span>
          <span>{error}</span>
        </div>
      )}

      {/* Organizations Table */}
      <section className="admin-table-card">
        <div className="admin-table-header">
          <h2 style={{ fontSize: '1.1rem', margin: 0, fontWeight: 600 }}>Registered Organizations</h2>
          <span style={{ fontSize: '0.8rem', color: 'var(--outline)' }}>
            Direct DB command: <code>UPDATE organizations SET status = 'ACTIVE' WHERE slug = '...';</code>
          </span>
        </div>

        {loading ? (
          <div style={{ padding: '40px 20px', textAlign: 'center', color: 'var(--on-surface-variant)' }}>
            Loading organizations...
          </div>
        ) : (
          <div className="table-responsive">
            <table className="admin-table">
              <thead>
                <tr>
                  <th>Organization</th>
                  <th>Slug</th>
                  <th>Admin Contact</th>
                  <th>Users</th>
                  <th>Registered</th>
                  <th>Status</th>
                  <th style={{ textAlign: 'right' }}>Actions</th>
                </tr>
              </thead>
              <tbody>
                {organizations.map((org) => {
                  const isUpdating = updatingId === org.id;
                  const isPending = org.status === 'PENDING';
                  const isActive = org.status === 'ACTIVE';

                  return (
                    <tr key={org.id}>
                      <td>
                        <div style={{ fontWeight: 600, color: 'var(--on-surface)' }}>{org.name}</div>
                        <div style={{ fontSize: '0.72rem', color: 'var(--outline)' }}>ID: {org.id}</div>
                      </td>
                      <td>
                        <span className="code-pill">{org.slug}</span>
                      </td>
                      <td>
                        <div style={{ fontSize: '0.85rem' }}>{org.adminName || 'Admin'}</div>
                        <div style={{ fontSize: '0.75rem', color: 'var(--outline)' }}>{org.adminEmail}</div>
                      </td>
                      <td>
                        <span className="pill-tag">{org.userCount || 1}</span>
                      </td>
                      <td style={{ fontSize: '0.8rem', color: 'var(--outline)' }}>
                        {new Date(org.createdAt).toLocaleDateString()}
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
                        <div style={{ display: 'inline-flex', gap: 6 }}>
                          {isPending && (
                            <>
                              <button
                                type="button"
                                className="btn btn-primary btn-xs"
                                onClick={() => handleStatusChange(org.id, 'ACTIVE')}
                                disabled={isUpdating}
                              >
                                {isUpdating ? '...' : 'Approve'}
                              </button>
                              <button
                                type="button"
                                className="btn btn-secondary btn-xs text-danger"
                                onClick={() => handleStatusChange(org.id, 'REJECTED')}
                                disabled={isUpdating}
                              >
                                Reject
                              </button>
                            </>
                          )}

                          {isActive && org.slug !== 'system' && (
                            <button
                              type="button"
                              className="btn btn-secondary btn-xs text-danger"
                              onClick={() => handleStatusChange(org.id, 'PENDING')}
                              disabled={isUpdating}
                            >
                              Suspend / Revoke
                            </button>
                          )}

                          {org.status === 'REJECTED' && (
                            <button
                              type="button"
                              className="btn btn-primary btn-xs"
                              onClick={() => handleStatusChange(org.id, 'ACTIVE')}
                              disabled={isUpdating}
                            >
                              Re-activate
                            </button>
                          )}
                        </div>
                      </td>
                    </tr>
                  );
                })}

                {organizations.length === 0 && (
                  <tr>
                    <td colSpan={7} style={{ textAlign: 'center', padding: '30px', color: 'var(--outline)' }}>
                      No organizations registered yet.
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </main>
  );
}
