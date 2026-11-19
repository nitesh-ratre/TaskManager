import { useState } from 'react';
import { fetchCurrentUser, clearSession } from '../services/taskApi.js';
import { PixelMagnet } from './PixelMagnet.jsx';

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
    <PixelMagnet
      className="auth-page-container"
      height="100dvh"
      backgroundColor="transparent"
      color="#d97706"
      hotColor="#fde68a"
      count={44}
      seed={3}
      resolution={210}
      flow="contract"
      speed={0.8}
      spread={0.9}
      sizeSpread={1.0}
      falloff={1.05}
      falloffCurve={0.5}
      blendMode="additive"
      opacity={0.75}
      cursorInteraction={true}
      follow={10.5}
      velocityActivation={true}
      velocityScale={1.5}
      idleStrength={0.25}
      decay={1.2}
    >
      <div className="auth-card" style={{ maxWidth: 520 }}>
        <div className="auth-header">
          <div
            className="auth-logo-badge"
            style={
              isRejected
                ? {
                    background: 'linear-gradient(135deg, rgba(239, 68, 68, 0.25) 0%, rgba(185, 28, 28, 0.12) 100%)',
                    border: '1px solid rgba(239, 68, 68, 0.45)',
                    boxShadow: '0 0 24px rgba(239, 68, 68, 0.25)',
                    color: '#f87171',
                  }
                : {
                    background: 'linear-gradient(135deg, rgba(245, 158, 11, 0.25) 0%, rgba(217, 119, 6, 0.12) 100%)',
                    border: '1px solid rgba(245, 158, 11, 0.4)',
                    boxShadow: '0 0 24px rgba(245, 158, 11, 0.25)',
                    color: '#fbbf24',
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
                      background: 'rgba(239, 68, 68, 0.14)',
                      borderColor: 'rgba(239, 68, 68, 0.35)',
                      color: '#fecaca',
                    }
                  : {
                      background: 'rgba(245, 158, 11, 0.12)',
                      borderColor: 'rgba(245, 158, 11, 0.3)',
                      color: '#fde68a',
                    }
              }
            >
              <span
                className="status-pulse-dot"
                style={
                  isRejected
                    ? { background: '#ef4444', boxShadow: '0 0 8px #ef4444' }
                    : { background: '#f59e0b', boxShadow: '0 0 8px #f59e0b' }
                }
              ></span>
              <span>{isRejected ? 'Organization Request Rejected' : 'Pending Superadmin Verification'}</span>
            </div>
          </div>

          <h1 style={{ fontSize: '1.65rem', margin: '8px 0 6px', fontWeight: 700, color: '#f8fafc', letterSpacing: '-0.02em' }}>
            {isRejected ? 'Organization Access Denied' : 'Awaiting Platform Approval'}
          </h1>
          <p style={{ margin: 0, fontSize: '0.88rem', color: '#94a3b8' }}>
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
                      background: 'rgba(239, 68, 68, 0.18)',
                      color: '#fecaca',
                      border: '1px solid rgba(239, 68, 68, 0.4)',
                      fontWeight: 600,
                      fontSize: '0.74rem',
                      padding: '3px 8px',
                      borderRadius: '6px',
                    }
                  : {
                      background: 'rgba(245, 158, 11, 0.18)',
                      color: '#fde68a',
                      border: '1px solid rgba(245, 158, 11, 0.35)',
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
            <strong style={{ color: '#f1f5f9' }}>Access Restricted:</strong>{' '}
            {isRejected ? (
              <>
                Workspace access for this organization has been declined by a platform{' '}
                <strong style={{ color: '#f87171' }}>Superadmin</strong>. Please contact platform support if you believe this was an error.
              </>
            ) : (
              <>
                Direct workspace activity, projects, routines, and to-do creation are locked until a platform{' '}
                <strong style={{ color: '#34d399' }}>Superadmin</strong> verifies and activates your organization.
              </>
            )}
          </p>
          <p style={{ margin: 0, fontSize: '0.82rem', color: '#94a3b8' }}>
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
            style={{
              width: '100%',
              background: 'rgba(255, 255, 255, 0.05)',
              border: '1px solid rgba(255, 255, 255, 0.12)',
              color: '#cbd5e1',
              padding: '10px 16px',
              borderRadius: '10px',
              cursor: 'pointer',
              fontWeight: 500,
              fontSize: '0.9rem',
              transition: 'all 0.2s',
            }}
            onClick={handleLogoutClick}
          >
            Log out / Switch User
          </button>
        </div>
      </div>
    </PixelMagnet>
  );
}
