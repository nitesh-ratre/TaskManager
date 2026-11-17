import { useState } from 'react';
import { signupOrganization } from '../services/taskApi.js';

export function SignupPage({ onRegistered, onNavigateToLogin }) {
  const [orgName, setOrgName] = useState('');
  const [orgSlug, setOrgSlug] = useState('');
  const [adminName, setAdminName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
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
      <div className="auth-card">
        <div className="auth-header">
          <div className="auth-logo-badge">
            <span className="material-symbols-outlined" style={{ fontSize: 28, color: 'var(--primary)' }}>
              corporate_fare
            </span>
          </div>
          <h1 className="serif" style={{ fontSize: '1.75rem', margin: '12px 0 6px', color: 'var(--on-surface)' }}>
            Register Your Organization
          </h1>
          <p style={{ margin: 0, fontSize: '0.9rem', color: 'var(--on-surface-variant)' }}>
            Set up your organization workspace and admin account
          </p>
        </div>

        <div className="auth-notice-banner">
          <span className="material-symbols-outlined" style={{ fontSize: 20, color: '#b45309' }}>
            verified_user
          </span>
          <div>
            <div style={{ fontWeight: 600, fontSize: '0.82rem', color: '#92400e' }}>
              Approval Gate Notice
            </div>
            <div style={{ fontSize: '0.78rem', color: '#b45309', marginTop: 2 }}>
              Newly registered organizations are placed in pending review until permitted by the platform Superadmin.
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
          <div className="form-group">
            <label className="form-label" htmlFor="orgName">
              Organization Name <span style={{ color: 'var(--error)' }}>*</span>
            </label>
            <input
              id="orgName"
              type="text"
              className="text-input"
              placeholder="e.g. Acme Corporation"
              value={orgName}
              onChange={(e) => handleOrgNameChange(e.target.value)}
              required
              disabled={loading}
            />
          </div>

          <div className="form-group">
            <label className="form-label" htmlFor="orgSlug">
              Organization URL Slug
            </label>
            <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
              <span style={{ fontSize: '0.82rem', color: 'var(--outline)' }}>app/</span>
              <input
                id="orgSlug"
                type="text"
                className="text-input"
                placeholder="acme-corporation"
                value={orgSlug}
                onChange={(e) => setOrgSlug(e.target.value)}
                disabled={loading}
              />
            </div>
          </div>

          <div className="form-group">
            <label className="form-label" htmlFor="adminName">
              Admin Full Name <span style={{ color: 'var(--error)' }}>*</span>
            </label>
            <input
              id="adminName"
              type="text"
              className="text-input"
              placeholder="e.g. Jane Doe"
              value={adminName}
              onChange={(e) => setAdminName(e.target.value)}
              required
              disabled={loading}
            />
          </div>

          <div className="form-group">
            <label className="form-label" htmlFor="email">
              Work Email <span style={{ color: 'var(--error)' }}>*</span>
            </label>
            <input
              id="email"
              type="email"
              className="text-input"
              placeholder="name@company.com"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              required
              disabled={loading}
            />
          </div>

          <div className="form-group">
            <label className="form-label" htmlFor="password">
              Password <span style={{ color: 'var(--error)' }}>*</span>
            </label>
            <input
              id="password"
              type="password"
              className="text-input"
              placeholder="At least 6 characters"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              required
              minLength={6}
              disabled={loading}
            />
          </div>

          <button
            type="submit"
            className="btn btn-primary"
            style={{ width: '100%', marginTop: 8, padding: '10px 16px', fontSize: '0.95rem' }}
            disabled={loading}
          >
            {loading ? 'Creating Organization...' : 'Create Organization Account'}
          </button>
        </form>

        <div className="auth-footer">
          <span>Already registered? </span>
          <button
            type="button"
            className="auth-link-btn"
            onClick={onNavigateToLogin}
          >
            Log in here
          </button>
        </div>
      </div>
    </div>
  );
}
