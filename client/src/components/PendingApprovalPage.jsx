import { useState } from 'react';
import { fetchCurrentUser, clearSession } from '../services/taskApi.js';

export function PendingApprovalPage({ user, onStatusChanged, onLogout }) {
  const [checking, setChecking] = useState(false);
  const [message, setMessage] = useState('');

  const org = user?.organization || {};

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
      } else {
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
    <div className="auth-page-container">
      <div className="auth-card" style={{ maxWidth: 520 }}>
        <div className="auth-header">
          <div
            className="auth-logo-badge"
            style={{ background: '#fef3c7', color: '#b45309' }}
          >
            <span className="material-symbols-outlined" style={{ fontSize: 32 }}>
              hourglass_top
            </span>
          </div>
          <h1 className="serif" style={{ fontSize: '1.65rem', margin: '14px 0 6px', color: 'var(--on-surface)' }}>
            Awaiting Superadmin Approval
          </h1>
          <p style={{ margin: 0, fontSize: '0.88rem', color: 'var(--on-surface-variant)' }}>
            Your organization is registered but not yet permitted to perform actions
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
            <span className="pill-tag" style={{ background: '#fef3c7', color: '#92400e', fontWeight: 600 }}>
              PENDING APPROVAL
            </span>
          </div>
        </div>

        <div className="pending-explanation-text">
          <p>
            <strong>Access Restricted:</strong> Direct workspace activity, projects, routines, and to-do creation are locked until a platform <strong>Superadmin</strong> verifies and activates your organization.
          </p>
          <p style={{ marginTop: 8, fontSize: '0.82rem', color: 'var(--outline)' }}>
            You can wait on this screen and click below to check if your account has been approved in the database or admin panel.
          </p>
        </div>

        {message && (
          <div
            className={`auth-error-banner ${message.includes('approved') ? 'success' : ''}`}
            style={{
              background: message.includes('approved') ? '#ecfdf5' : 'var(--surface-container-high)',
              borderColor: message.includes('approved') ? '#10b981' : 'var(--outline-variant)',
              color: message.includes('approved') ? '#047857' : 'var(--on-surface)',
            }}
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
            className="btn btn-primary"
            style={{ width: '100%', padding: '10px 16px', display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 8 }}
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
            className="btn btn-secondary"
            style={{ width: '100%' }}
            onClick={handleLogoutClick}
          >
            Log out / Switch User
          </button>
        </div>
      </div>
    </div>
  );
}
