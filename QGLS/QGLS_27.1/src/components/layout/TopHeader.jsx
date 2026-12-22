import BrandMark from '../common/BrandMark.jsx';

export default function TopHeader({ username, onSignOut, onMenu }) {
  return (
    <header className="top-header">
      <div className="brand-lockup">
        <button className="icon-button mobile-menu" type="button" aria-label="Toggle navigation menu" onClick={onMenu}>
          <svg aria-hidden="true" viewBox="0 0 24 24"><path d="M4 6h16M4 12h16M4 18h16" /></svg>
        </button>
        <BrandMark />
        <div className="workspace-brand-copy">
          <span className="brand-name">QueryGrid</span>
          <span className="brand-subtitle">License Services</span>
          <span className="version-tag">27.1</span>
        </div>
      </div>
      <div className="header-actions">
        <div className="identity-chip" aria-label={`Signed in as ${username}, System Admin`}>
          <svg aria-hidden="true" viewBox="0 0 24 24"><path d="M16 7a4 4 0 1 1-8 0 4 4 0 0 1 8 0ZM5 21a7 7 0 0 1 14 0"/></svg>
          <span>{username}</span><span className="identity-role">System Admin</span>
        </div>
        <button className="header-signout" type="button" onClick={onSignOut} title="Sign out of QGLS">
          <svg aria-hidden="true" viewBox="0 0 24 24"><path d="M17 16l4-4-4-4m4 4H7m6 4v1a3 3 0 0 1-3 3H6a3 3 0 0 1-3-3V7a3 3 0 0 1 3-3h4a3 3 0 0 1 3 3v1"/></svg>
          <span>Sign out</span>
        </button>
      </div>
    </header>
  );
}
