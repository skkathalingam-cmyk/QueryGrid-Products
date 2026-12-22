export default function SidebarNav({ open, onNavigate, onClose }) {
  return (
    <>
      <button className={`backdrop-clear ${open ? 'visible' : ''}`} type="button" aria-label="Close navigation" onClick={onClose} />
      <aside className={`sidebar ${open ? 'open' : ''}`}>
        <nav className="sidebar-nav" aria-label="Primary Workspace Navigation">
          <div className="nav-heading">License Management</div>
          <a className="nav-link" href="#partitions" aria-current="page" onClick={(event) => { event.preventDefault(); onNavigate(); }}>
            <svg aria-hidden="true" viewBox="0 0 24 24"><rect x="3" y="4" width="18" height="6" rx="1" /><rect x="3" y="14" width="18" height="6" rx="1" /></svg>
            <span>License Partitions</span>
          </a>
        </nav>
      </aside>
    </>
  );
}
