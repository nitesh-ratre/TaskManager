import { useState } from 'react';
import { signupOrganization } from '../services/taskApi.js';

export function SignupPage({ onRegistered, onNavigateToLogin }) {
  const [orgName, setOrgName] = useState('');
  const [orgSlug, setOrgSlug] = useState('');
  const [adminName, setAdminName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);

  function handleOrgNameChange(val) {
    setOrgName(val);
    const slugified = val
      .toLowerCase()
      .trim()
      .replace(/[^a-z0-9-]/g, '-')
      .replace(/-+/g, '-');
    setOrgSlug(slugified);
  }

  async function handleSubmit(e) {
    e.preventDefault();
    setError('');

    if (!orgName.trim() || !adminName.trim() || !email.trim() || !password) {
      setError('Please fill in all required fields.');
      return;
    }
    if (password.length < 6) {
      setError('Password must be at least 6 characters.');
      return;
    }

    setLoading(true);
    try {
      const data = await signupOrganization({
        orgName: orgName.trim(),
        orgSlug: orgSlug.trim() || undefined,
        adminName: adminName.trim(),
        email: email.trim(),
        password,
      });

      if (onRegistered) {
        onRegistered(data.user, data.organization);
      }
    } catch (err) {
      setError(err.message || 'Registration failed. Please check your details.');
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="auth-page-container">
      <div className="auth-card" style={{ maxWidth: 520 }}>
        {/* Minimalist Segmented Pill Toggle */}
        <div className="auth-mode-switcher">
          <button
            type="button"
            className="auth-mode-tab"
            aria-selected="false"
            onClick={onNavigateToLogin}
          >
            <span className="material-symbols-outlined" style={{ fontSize: 17 }}>
              login
            </span>
            <span>Sign In</span>
          </button>
          <button
            type="button"
            className="auth-mode-tab active"
            aria-selected="true"
          >
            <span className="material-symbols-outlined" style={{ fontSize: 17 }}>
              corporate_fare
            </span>
            <span>Register Org</span>
          </button>
        </div>

        {/* Luminous Header */}
        <div className="auth-header">
          <div className="auth-logo-badge">
            <span className="material-symbols-outlined" style={{ fontSize: 28, color: '#34d399' }}>
              domain_add
            </span>
          </div>

          <div>
            <div className="auth-badge-pill">
              <span className="status-pulse-dot"></span>
              <span>New Tenant Onboarding</span>
            </div>
          </div>

          <h1 style={{ fontSize: '1.65rem', margin: '8px 0 6px', fontWeight: 700, color: '#f8fafc', letterSpacing: '-0.02em' }}>
            Register Your Organization
          </h1>
          <p style={{ margin: 0, fontSize: '0.88rem', color: '#94a3b8' }}>
            Create an isolated multi-tenant workspace for your enterprise team
          </p>
        </div>

        {/* Approval Gate Glass Banner */}
        <div className="auth-notice-banner">
          <span className="material-symbols-outlined" style={{ fontSize: 20, color: '#fbbf24', flexShrink: 0, marginTop: 2 }}>
            verified_user
          </span>
          <div>
            <div style={{ fontWeight: 600, fontSize: '0.82rem', color: '#fde68a' }}>
              Superadmin Approval Gate
            </div>
            <div style={{ fontSize: '0.78rem', color: '#fef3c7', marginTop: 2, lineHeight: 1.4 }}>
              Newly registered organizations are placed in pending status until approved by a platform administrator.
            </div>
          </div>
        </div>

        {error && (
          <div className="auth-error-banner" role="alert">
            <span className="material-symbols-outlined" style={{ fontSize: 18 }}>
              error
            </span>
            <span>{error}</span>
          </div>
        )}

        <form onSubmit={handleSubmit} className="auth-form">
          <div className="auth-input-group">
            <label className="auth-label" htmlFor="orgName">
              <span>Organization Name</span>
              <span style={{ color: '#f87171', fontSize: '0.8rem' }}>*</span>
            </label>
            <div className="auth-input-wrapper">
              <span className="material-symbols-outlined auth-input-icon">
                corporate_fare
              </span>
              <input
                id="orgName"
                type="text"
                className="auth-input"
                placeholder="e.g. Acme Corporation"
                value={orgName}
                onChange={(e) => handleOrgNameChange(e.target.value)}
                required
                disabled={loading}
              />
            </div>
          </div>

          <div className="auth-input-group">
            <label className="auth-label" htmlFor="orgSlug">
              <span>Workspace URL Slug</span>
            </label>
            <div className="auth-input-wrapper">
              <span className="material-symbols-outlined auth-input-icon">
                link
              </span>
              <input
                id="orgSlug"
                type="text"
                className="auth-input"
                placeholder="acme-corporation"
                value={orgSlug}
                onChange={(e) => setOrgSlug(e.target.value)}
                disabled={loading}
              />
            </div>
            {orgSlug && (
              <div className="auth-slug-preview">
                <span>Workspace URL:</span>
                <span className="auth-slug-badge">taskmanager.app/{orgSlug}</span>
              </div>
            )}
          </div>

          <div className="auth-input-group">
            <label className="auth-label" htmlFor="adminName">
              <span>Admin Full Name</span>
              <span style={{ color: '#f87171', fontSize: '0.8rem' }}>*</span>
            </label>
            <div className="auth-input-wrapper">
              <span className="material-symbols-outlined auth-input-icon">
                badge
              </span>
              <input
                id="adminName"
                type="text"
                className="auth-input"
                placeholder="e.g. Jane Doe"
                value={adminName}
                onChange={(e) => setAdminName(e.target.value)}
                required
                disabled={loading}
              />
            </div>
          </div>

          <div className="auth-input-group">
            <label className="auth-label" htmlFor="email">
              <span>Work Email</span>
              <span style={{ color: '#f87171', fontSize: '0.8rem' }}>*</span>
            </label>
            <div className="auth-input-wrapper">
              <span className="material-symbols-outlined auth-input-icon">
                mail
              </span>
              <input
                id="email"
                type="email"
                className="auth-input"
                placeholder="admin@acme.com"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                required
                disabled={loading}
              />
            </div>
          </div>

          <div className="auth-input-group">
            <label className="auth-label" htmlFor="password">
              <span>Password (minimum 6 characters)</span>
              <span style={{ color: '#f87171', fontSize: '0.8rem' }}>*</span>
            </label>
            <div className="auth-input-wrapper">
              <span className="material-symbols-outlined auth-input-icon">
                lock
              </span>
              <input
                id="password"
                type={showPassword ? 'text' : 'password'}
                className="auth-input"
                placeholder="••••••••"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                required
                minLength={6}
                disabled={loading}
              />
              <button
                type="button"
                className="auth-password-toggle"
                onClick={() => setShowPassword(!showPassword)}
                title={showPassword ? 'Hide password' : 'Show password'}
                aria-label={showPassword ? 'Hide password' : 'Show password'}
              >
                <span className="material-symbols-outlined" style={{ fontSize: 18 }}>
                  {showPassword ? 'visibility_off' : 'visibility'}
                </span>
              </button>
            </div>
          </div>

          <button
            type="submit"
            className="auth-btn-primary"
            disabled={loading}
          >
            <span className="material-symbols-outlined" style={{ fontSize: 18 }}>
              {loading ? 'hourglass_empty' : 'rocket_launch'}
            </span>
            <span>{loading ? 'Creating Organization...' : 'Create Organization Workspace'}</span>
          </button>
        </form>

        <div className="auth-footer">
          <span>Already registered with an organization? </span>
          <button
            type="button"
            className="auth-link-btn"
            onClick={onNavigateToLogin}
          >
            Sign in here
          </button>
        </div>
      </div>
    </div>
  );
}
