import { useState } from 'react';
import { fetchCurrentUser, clearSession } from '../services/taskApi.js';
import { AuthBrandShowcase } from './AuthBrandShowcase.jsx';

export function PendingApprovalPage({ user, onStatusChanged, onUserUpdated, onLogout }) {
  const [checking, setChecking] = useState(false);
  const [message, setMessage] = useState('');

  const org = user?.organization || {};
  const isRejected = org.status === 'REJECTED';

  async function handleCheckStatus() {
    setChecking(true);
    setMessage('');
    try {
      const freshUser = await fetchCurrentUser();
      if (freshUser && freshUser.organization?.status === 'ACTIVE') {
        setMessage('Your organization has been approved! Redirecting...');
        setTimeout(() => {
          if (onStatusChanged) onStatusChanged(freshUser);
        }, 800);
      } else if (freshUser && freshUser.organization?.status === 'REJECTED') {
        if (onUserUpdated) onUserUpdated(freshUser);
        setMessage('Your organization registration was rejected by the platform administrator.');
      } else {
        if (freshUser && onUserUpdated) onUserUpdated(freshUser);
        setMessage('Your organization is still pending approval. Please check back shortly.');
      }
    } catch {
      setMessage('Could not verify status. Please make sure the server is reachable.');
    } finally {
      setChecking(false);
    }
  }

  function handleLogoutClick() {
    clearSession();
    if (onLogout) onLogout();
  }

  return (
    <div className="auth-split-shell">
      <AuthBrandShowcase mode="approval" />
      <main className="auth-split-main">
        <div className="auth-card auth-card-porcelain" style={{ maxWidth: 520 }}>
          <div className="auth-header">
            <div
              className="auth-logo-badge"
              style={
                isRejected
                  ? {
                      background: '#fef2f2',
                      border: '1px solid #fecaca',
                      boxShadow: 'none',
                      color: '#dc2626',
                    }
                  : {
                      background: '#fffbeb',
                      border: '1px solid #fde68a',
                      boxShadow: 'none',
                      color: '#d97706',
                    }
              }
            >
              <span className="material-symbols-outlined" style={{ fontSize: 30 }}>
                {isRejected ? 'block' : 'hourglass_top'}
              </span>
            </div>

            <div>
              <div
                className="auth-badge-pill"
                style={
                  isRejected
                    ? {
                        background: '#fef2f2',
                        borderColor: '#fecaca',
                        color: '#b91c1c',
                      }
                    : {
                        background: '#fffbeb',
                        borderColor: '#fde68a',
                        color: '#b45309',
                      }
                }
              >
                <span
                  className="status-pulse-dot"
                  style={
                    isRejected
                      ? { background: '#ef4444', boxShadow: '0 0 8px rgba(239, 68, 68, 0.45)' }
                      : { background: '#f59e0b', boxShadow: '0 0 8px rgba(245, 158, 11, 0.45)' }
                  }
                ></span>
                <span>{isRejected ? 'Organization Request Rejected' : 'Pending Superadmin Verification'}</span>
              </div>
            </div>

            <h1 className="auth-card-title" style={{ margin: '8px 0 6px' }}>
              {isRejected ? 'Organization Access Denied' : 'Awaiting Platform Approval'}
            </h1>
            <p className="auth-card-subtitle">
              {isRejected
                ? 'A platform superadmin rejected your organization registration request'
                : 'Your organization is registered but restricted from workspace activity until approved'}
            </p>
          </div>

          <div className="pending-org-summary-box">
            <div className="summary-row">
              <span className="summary-label">Organization:</span>
              <span className="summary-val font-semibold">{org.name || 'Your Organization'}</span>
            </div>
            <div className="summary-row">
              <span className="summary-label">Organization Slug:</span>
              <span className="summary-val code-font">{org.slug || 'pending'}</span>
            </div>
            <div className="summary-row">
              <span className="summary-label">Admin Account:</span>
              <span className="summary-val">{user?.email || 'admin'}</span>
            </div>
            <div className="summary-row">
              <span className="summary-label">Current Status:</span>
              <span
                className="pill-tag"
                style={
                  isRejected
                    ? {
                        background: '#fef2f2',
                        color: '#b91c1c',
                        border: '1px solid #fecaca',
                        fontWeight: 600,
                        fontSize: '0.74rem',
                        padding: '3px 8px',
                        borderRadius: '6px',
                      }
                    : {
                        background: '#fffbeb',
                        color: '#b45309',
                        border: '1px solid #fde68a',
                        fontWeight: 600,
                        fontSize: '0.74rem',
                        padding: '3px 8px',
                        borderRadius: '6px',
                      }
                }
              >
                {isRejected ? 'REJECTED' : 'PENDING APPROVAL'}
              </span>
            </div>
          </div>

          <div className="pending-explanation-text">
            <p style={{ margin: '0 0 8px 0' }}>
              <strong>Access Restricted:</strong>{' '}
              {isRejected ? (
                <>
                  Workspace access for this organization has been declined by a platform{' '}
                  <strong style={{ color: '#dc2626' }}>Superadmin</strong>. Please contact platform support if you believe this was an error.
                </>
              ) : (
                <>
                  Direct workspace activity, projects, routines, and to-do creation are locked until a platform{' '}
                  <strong style={{ color: '#059669' }}>Superadmin</strong> verifies and activates your organization.
                </>
              )}
            </p>
            <p style={{ margin: 0, fontSize: '0.82rem', color: '#64748b' }}>
              You can wait on this screen and click below to check if your account status has been updated by the Superadmin.
            </p>
          </div>

          {message && (
            <div
              className={`auth-error-banner ${message.includes('approved') ? 'success' : ''}`}
            >
              <span className="material-symbols-outlined" style={{ fontSize: 18 }}>
                {message.includes('approved') ? 'check_circle' : 'info'}
              </span>
              <span>{message}</span>
            </div>
          )}

          <div style={{ display: 'flex', flexDirection: 'column', gap: 10, marginTop: 16 }}>
            <button
              type="button"
              className="auth-btn-primary"
              onClick={handleCheckStatus}
              disabled={checking}
            >
              <span className="material-symbols-outlined" style={{ fontSize: 18 }}>
                refresh
              </span>
              <span>{checking ? 'Checking Status...' : 'Check Approval Status Now'}</span>
            </button>

            <button
              type="button"
              className="auth-btn-secondary"
              onClick={handleLogoutClick}
            >
              Log out / Switch User
            </button>
          </div>
        </div>
      </main>
    </div>
  );
}
