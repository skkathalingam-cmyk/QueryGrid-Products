import { useState } from 'react';
import BrandMark from '../common/BrandMark.jsx';

const invalidCredentialsMessage = 'Invalid administrator username or password. Verify the deployment credentials configured for this node.';

export default function SignInScreen({
  onLogin,
  docbases = [],
  selectedDocbase = '',
  onDocbaseChange,
  configurationError = ''
}) {
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [submitted, setSubmitted] = useState(false);

  async function submit(event) {
    event.preventDefault();
    setSubmitted(true);
    if (!username.trim() || !password) return;
    setError('');
    setBusy(true);
    try {
      await onLogin(username.trim(), password, selectedDocbase);
    } catch (loginError) {
      setError(loginError.status === 401 ? invalidCredentialsMessage : loginError.message || 'Unable to connect to QGLS.');
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="signin-screen">
      <header className="signin-header">
        <div className="signin-brand">
          <BrandMark />
          <div className="signin-brand-copy">
            <span className="brand-name">QueryGrid</span>
            <span className="brand-subtitle">License Services</span>
            <span className="version-tag">27.1</span>
          </div>
        </div>
      </header>
      <main className="signin-main">
        <section className="signin-card" aria-labelledby="signin-title">
          <div className="signin-card-heading">
            <BrandMark className="signin-card-mark" />
            <div>
              <h1 id="signin-title">Sign in to QGLS 27.1</h1>
              <p>QueryGrid License Services Administrator</p>
            </div>
          </div>

          {error && (
            <div className="signin-error" role="alert">
              <span className="signin-error-icon" aria-hidden="true">ⓘ</span>
              <div>
                <strong>Authentication failed</strong>
                <p>{error}</p>
              </div>
            </div>
          )}

          <form className="signin-form" onSubmit={submit} noValidate>
            <div className="signin-field">
              <label htmlFor="signin-docbase">QGLS docbase <span>*</span></label>
              <select
                id="signin-docbase"
                className="input-field"
                value={selectedDocbase}
                onChange={(event) => onDocbaseChange?.(event.target.value)}
                disabled={!docbases.length || busy}
                required
              >
                {!docbases.length && <option value="">No QGLS docbases configured</option>}
                {docbases.map((docbase) => (
                  <option key={docbase.name} value={docbase.name}>{docbase.name}</option>
                ))}
              </select>
              {configurationError && <p className="signin-field-error" role="alert">{configurationError}</p>}
            </div>
            <div className="signin-field">
              <label htmlFor="signin-username">Administrator username <span>*</span></label>
              <input
                id="signin-username"
                className="input-field"
                type="text"
                value={username}
                onChange={(event) => setUsername(event.target.value)}
                required
                autoComplete="username"
                placeholder="Enter username"
              />
              {submitted && !username.trim() && <p className="signin-field-error">Username is required.</p>}
            </div>
            <div className="signin-field">
              <label htmlFor="signin-password">Password <span>*</span></label>
              <div className="signin-password-wrap">
                <input
                  id="signin-password"
                  className="input-field"
                  type={showPassword ? 'text' : 'password'}
                  value={password}
                  onChange={(event) => setPassword(event.target.value)}
                  required
                  autoComplete="current-password"
                  placeholder="Enter password"
                />
                <button
                  className="signin-password-toggle"
                  type="button"
                  onClick={() => setShowPassword((visible) => !visible)}
                  aria-label={showPassword ? 'Hide password' : 'Show password'}
                  aria-pressed={showPassword}
                >
                  {showPassword ? 'Hide' : 'Show'}
                </button>
              </div>
              {submitted && !password && <p className="signin-field-error">Password is required.</p>}
            </div>
            <button className="signin-submit" type="submit" disabled={busy || !docbases.length}>
              {busy ? 'Signing in…' : 'Sign in'}
            </button>
          </form>

        </section>
      </main>
    </div>
  );
}
