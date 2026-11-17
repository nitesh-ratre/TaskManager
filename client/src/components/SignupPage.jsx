import { useState } from 'react';
import { signupOrganization } from '../services/taskApi.js';
import { PixelMagnet } from './PixelMagnet.jsx';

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
    <PixelMagnet
      className="auth-page-container"
      height="100dvh"
      backgroundColor="transparent"
      color="#16a34a"
      hotColor="#bbf7d0"
      count={52}
      seed={2}
      resolution={210}
      flow="contract"
      speed={0.95}
      spread={0.9}
      sizeSpread={1.0}
      falloff={1.05}
      falloffCurve={0.5}
      blendMode="additive"
      opacity={0.9}
      cursorInteraction={true}
      follow={10.5}
      velocityActivation={true}
      velocityScale={1.4}
      idleStrength={0.28}
      decay={1.2}
    >
      <div className="auth-card auth-card-wide">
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

        {/* Luminous Header — compact for signup */}
        <div className="auth-header" style={{ marginBottom: 14 }}>
          <div style={{ marginBottom: 6 }}>
            <div className="auth-badge-pill" style={{ marginBottom: 0 }}>
              <span className="status-pulse-dot"></span>
              <span>New Tenant Onboarding</span>
            </div>
          </div>
          <h1 style={{ fontSize: '1.45rem', margin: '4px 0 4px', fontWeight: 700, color: '#f8fafc', letterSpacing: '-0.02em' }}>
            Register Your Organization
          </h1>
          <p style={{ margin: 0, fontSize: '0.84rem', color: '#94a3b8' }}>
            Create an isolated multi-tenant workspace for your team
          </p>
        </div>

        {/* Approval Gate — compact inline */}
        <div className="auth-notice-banner" style={{ padding: '9px 12px', marginBottom: 14, alignItems: 'center' }}>
          <span className="material-symbols-outlined" style={{ fontSize: 18, color: '#fbbf24', flexShrink: 0 }}>
            verified_user
          </span>
          <div style={{ fontSize: '0.78rem', color: '#fef3c7', lineHeight: 1.35 }}>
            <strong style={{ color: '#fde68a' }}>Approval Gate:</strong> New organizations require platform admin approval before workspace activation.
          </div>
        </div>

        {error && (
          <div className="auth-error-banner" role="alert" style={{ padding: '9px 12px', marginBottom: 12 }}>
            <span className="material-symbols-outlined" style={{ fontSize: 18 }}>
              error
            </span>
            <span>{error}</span>
          </div>
        )}

        <form onSubmit={handleSubmit} className="auth-form">
          <div className="auth-form-grid">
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
                  placeholder="Acme Corporation"
                  value={orgName}
                  onChange={(e) => handleOrgNameChange(e.target.value)}
                  required
                  disabled={loading}
                />
              </div>
            </div>

            <div className="auth-input-group">
              <label className="auth-label" htmlFor="orgSlug">
                <span>Workspace Slug</span>
                {orgSlug && (
                  <span style={{ color: '#34d399', fontSize: '0.72rem', fontFamily: 'monospace' }}>
                    /{orgSlug}
                  </span>
                )}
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
            </div>
          </div>

          <div className="auth-form-grid">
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
                  placeholder="Jane Doe"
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
          </div>

          <div className="auth-input-group">
            <label className="auth-label" htmlFor="password">
              <span>Password (min. 6 characters)</span>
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
    </PixelMagnet>
  );
}
