import { useState } from 'react';
import { loginUser } from '../services/taskApi.js';
import { PixelMagnet } from './PixelMagnet.jsx';

export function LoginPage({ onLoggedIn, onNavigateToSignup }) {
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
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

  return (
    <PixelMagnet
      className="auth-page-container"
      height="100dvh"
      backgroundColor="transparent"
      color="#16a34a"
      hotColor="#bbf7d0"
      count={52}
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
      <div className="auth-card">
        {/* Minimalist Segmented Pill Toggle (Option 2 layout) */}
        <div className="auth-mode-switcher">
          <button
            type="button"
            className="auth-mode-tab active"
            aria-selected="true"
          >
            <span className="material-symbols-outlined" style={{ fontSize: 17 }}>
              login
            </span>
            <span>Sign In</span>
          </button>
          <button
            type="button"
            className="auth-mode-tab"
            aria-selected="false"
            onClick={onNavigateToSignup}
          >
            <span className="material-symbols-outlined" style={{ fontSize: 17 }}>
              corporate_fare
            </span>
            <span>Register Org</span>
          </button>
        </div>

        {/* Luminous Header & Gateway Indicator (Option 3 aesthetic) */}
        <div className="auth-header">
          <div className="auth-logo-badge">
            <span className="material-symbols-outlined" style={{ fontSize: 28, color: '#34d399' }}>
              security
            </span>
          </div>

          <div>
            <div className="auth-badge-pill">
              <span className="status-pulse-dot"></span>
              <span>Universal Gateway</span>
            </div>
          </div>

          <h1 style={{ fontSize: '1.65rem', margin: '8px 0 6px', fontWeight: 700, color: '#f8fafc', letterSpacing: '-0.02em' }}>
            Log in to TaskManager
          </h1>
          <p style={{ margin: 0, fontSize: '0.88rem', color: '#94a3b8' }}>
            Unified access for Platform Administrators and Organizations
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

        {/* Universal Credentials Form with Icon Adornments */}
        <form onSubmit={handleSubmit} className="auth-form">
          <div className="auth-input-group">
            <label className="auth-label" htmlFor="loginEmail">
              Work / Admin Email
            </label>
            <div className="auth-input-wrapper">
              <span className="material-symbols-outlined auth-input-icon">
                mail
              </span>
              <input
                id="loginEmail"
                type="email"
                className="auth-input"
                placeholder="admin@gmail.com or name@company.com"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                required
                autoComplete="email"
                disabled={loading}
              />
            </div>
          </div>

          <div className="auth-input-group">
            <label className="auth-label" htmlFor="loginPassword">
              <span>Password</span>
            </label>
            <div className="auth-input-wrapper">
              <span className="material-symbols-outlined auth-input-icon">
                lock
              </span>
              <input
                id="loginPassword"
                type={showPassword ? 'text' : 'password'}
                className="auth-input"
                placeholder="••••••••"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                required
                autoComplete="current-password"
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
              {loading ? 'hourglass_empty' : 'arrow_forward'}
            </span>
            <span>{loading ? 'Authenticating...' : 'Sign In to Workspace'}</span>
          </button>
        </form>

        <div className="auth-footer">
          <span>Need to register a new company or workspace? </span>
          <button
            type="button"
            className="auth-link-btn"
            onClick={onNavigateToSignup}
          >
            Create Organization
          </button>
        </div>
      </div>
    </PixelMagnet>
  );
}
