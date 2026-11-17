import { useState } from 'react';
import { loginUser } from '../services/taskApi.js';

export function LoginPage({ onLoggedIn, onNavigateToSignup }) {
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);

  async function handleLogin(emailToUse, passToUse) {
    setError('');
    setLoading(true);
    try {
      const data = await loginUser({
        email: (emailToUse || email).trim(),
        password: passToUse || password,
      });

      if (onLoggedIn) {
        onLoggedIn(data.user);
      }
    } catch (err) {
      setError(err.message || 'Login failed. Please verify your credentials.');
    } finally {
      setLoading(false);
    }
  }

  function handleSubmit(e) {
    e.preventDefault();
    if (!email.trim() || !password) {
      setError('Please provide both email and password.');
      return;
    }
    handleLogin();
  }

  function handleQuickSuperadminLogin() {
    setEmail('superadmin@taskmanager.local');
    setPassword('Admin@123');
    handleLogin('superadmin@taskmanager.local', 'Admin@123');
  }

  return (
    <div className="auth-page-container">
      <div className="auth-card">
        <div className="auth-header">
          <div className="auth-logo-badge">
            <span className="material-symbols-outlined" style={{ fontSize: 28, color: 'var(--primary)' }}>
              lock_open
            </span>
          </div>
          <h1 className="serif" style={{ fontSize: '1.75rem', margin: '12px 0 6px', color: 'var(--on-surface)' }}>
            Log in to TaskManager
          </h1>
          <p style={{ margin: 0, fontSize: '0.9rem', color: 'var(--on-surface-variant)' }}>
            Access your team workspace and projects
          </p>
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
            <label className="form-label" htmlFor="loginEmail">
              Work Email
            </label>
            <input
              id="loginEmail"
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
            <label className="form-label" htmlFor="loginPassword">
              Password
            </label>
            <input
              id="loginPassword"
              type="password"
              className="text-input"
              placeholder="••••••••"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              required
              disabled={loading}
            />
          </div>

          <button
            type="submit"
            className="btn btn-primary"
            style={{ width: '100%', marginTop: 8, padding: '10px 16px', fontSize: '0.95rem' }}
            disabled={loading}
          >
            {loading ? 'Logging in...' : 'Sign In'}
          </button>
        </form>

        {/* Quick Superadmin Helper */}
        <div className="auth-quick-demo-box">
          <div style={{ fontSize: '0.78rem', color: 'var(--on-surface-variant)', marginBottom: 6 }}>
            Platform Administrator Access:
          </div>
          <button
            type="button"
            className="btn btn-secondary btn-sm"
            style={{ width: '100%', display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 6 }}
            onClick={handleQuickSuperadminLogin}
            disabled={loading}
          >
            <span className="material-symbols-outlined" style={{ fontSize: 16 }}>
              admin_panel_settings
            </span>
            <span>Sign in as Platform Superadmin</span>
          </button>
        </div>

        <div className="auth-footer">
          <span>Need a new organization? </span>
          <button
            type="button"
            className="auth-link-btn"
            onClick={onNavigateToSignup}
          >
            Register your organization
          </button>
        </div>
      </div>
    </div>
  );
}
