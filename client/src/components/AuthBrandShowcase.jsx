/**
 * Shared left-hand Midnight Enamel showcase column for split-screen Auth & Approval routes.
 * Renders the WorkBoard transit-route SVG map and a crisp Porcelain live checklist preview.
 */
export function AuthBrandShowcase({ mode = 'auth' }) {
  const isApproval = mode === 'approval';

  return (
    <aside className="auth-showcase" aria-label="WorkBoard overview">
      <div className="auth-showcase-inner">
        <div className="auth-showcase-brand">
          <span className="transit-brand-mark" aria-hidden="true">
            <span className="material-symbols-outlined" style={{ fontSize: 17 }}>
              route
            </span>
          </span>
          <span className="transit-brand-name" style={{ fontSize: '1.08rem' }}>
            WorkBoard
          </span>
          <span className="auth-showcase-pill">
            {isApproval ? 'Org Verification' : 'Project Hub'}
          </span>
        </div>

        <div className="auth-showcase-copy">
          <h1>
            {isApproval
              ? 'Your organization route is queued for activation.'
              : 'Every team route, milestone, and to-do on one clear map.'}
          </h1>
          <p>
            {isApproval
              ? 'Multi-tenant isolation ensures every workspace is verified before member collaboration, docs, and schedules open.'
              : 'Calm project hubs for to-do lists, rich docs, schedules, and daily routines — charted without noise.'}
          </p>
        </div>

        {/* Transit Route SVG Diagram + Mini Preview Card */}
        <div className="auth-showcase-preview" aria-hidden="true">
          <svg
            className="auth-transit-svg"
            viewBox="0 0 360 72"
            fill="none"
            xmlns="http://www.w3.org/2000/svg"
          >
            <path
              d="M22 36 H130 C150 36 160 18 182 18 H336"
              stroke="#3b82f6"
              strokeWidth="3"
              strokeLinecap="round"
            />
            <path
              d="M92 36 C118 36 130 54 156 54 H296"
              stroke="#10b981"
              strokeWidth="3"
              strokeLinecap="round"
            />
            <circle cx="22" cy="36" r="6" fill="#0f1c38" stroke="#60a5fa" strokeWidth="3" />
            <circle cx="92" cy="36" r="6" fill="#3b82f6" stroke="#ffffff" strokeWidth="2" />
            <circle cx="182" cy="18" r="6" fill="#0f1c38" stroke="#60a5fa" strokeWidth="3" />
            <circle cx="268" cy="18" r="6" fill="#f59e0b" stroke="#ffffff" strokeWidth="2" />
            <circle cx="336" cy="18" r="6" fill="#8b5cf6" stroke="#ffffff" strokeWidth="2" />
            <circle cx="156" cy="54" r="6" fill="#059669" stroke="#ffffff" strokeWidth="2" />
            <circle cx="296" cy="54" r="6" fill="#10b981" stroke="#ffffff" strokeWidth="2" />
          </svg>

          <div className="auth-preview-card">
            <div className="auth-preview-card-head">
              <span className="transit-line-badge" style={{ background: '#3b82f6', height: 16, width: 6 }} />
              <strong>Website Redesign · Launch Line</strong>
              <span className="auth-preview-ratio">2/3 done</span>
            </div>
            <div className="auth-preview-row done">
              <span className="auth-preview-tick checked">
                <span className="material-symbols-outlined" style={{ fontSize: 12 }}>
                  check
                </span>
              </span>
              <span>Finalize responsive typography &amp; tokens</span>
            </div>
            <div className="auth-preview-row done">
              <span className="auth-preview-tick checked">
                <span className="material-symbols-outlined" style={{ fontSize: 12 }}>
                  check
                </span>
              </span>
              <span>Publish interactive route sidebar navigation</span>
            </div>
            <div className="auth-preview-row">
              <span className="auth-preview-tick" />
              <span>Run end-to-end production QA sign-off</span>
            </div>
          </div>
        </div>

        <div className="auth-showcase-foot">
          <span>Midnight Transit Enamel · Workspace v2</span>
        </div>
      </div>
    </aside>
  );
}
