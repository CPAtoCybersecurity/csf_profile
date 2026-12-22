import React, { useCallback, useEffect, useState } from 'react';
import { Link, useLocation } from 'react-router-dom';
import useFocusTrap from '../hooks/useFocusTrap';
import useUserStore from '../stores/userStore';
import {
  LayoutDashboard,
  ListChecks,
  GitCompareArrows,
  LineChart,
  Users,
  FileText,
  Award,
  FileArchive,
  ClipboardList,
  Home,
  Gauge,
  Server,
  Shield,
  Settings,
  Bot,
  AlertTriangle,
  History,
  Import,
  Menu,
  X
} from 'lucide-react';

// Single source of truth for the nav — used by BOTH the sidebar rail and the
// (<1024px) drawer so every route stays reachable in both.
export const NAV_GROUPS = [
  {
    title: 'Quarterly profile',
    items: [
      { to: '/', label: 'Overview', Icon: Home },
      { to: '/quarterly', view: 'assess', label: 'Assess', Icon: ListChecks },
      { to: '/quarterly?view=compare', view: 'compare', label: 'Compare', Icon: GitCompareArrows },
      { to: '/quarterly?view=trend', view: 'trend', label: 'Trend', Icon: LineChart },
    ],
  },
  {
    title: 'Detailed assessment',
    items: [
      { to: '/dashboard', label: 'Dashboard', Icon: LayoutDashboard },
      { to: '/requirements', label: 'Requirements', Icon: FileText },
      { to: '/controls', label: 'Controls', Icon: Shield },
      { to: '/assessments', label: 'Assessments', Icon: ClipboardList },
      { to: '/metrics', label: 'Metrics', Icon: Gauge },
    ],
  },
  {
    title: 'Evidence',
    items: [
      { to: '/inventory', label: 'Inventory', Icon: Server },
      { to: '/artifacts', label: 'Artifacts', Icon: FileArchive },
      { to: '/findings', label: 'Findings', Icon: AlertTriangle },
    ],
  },
  {
    title: 'Admin',
    items: [
      { to: '/scoring', label: 'Reference', Icon: Award },
      { to: '/history', label: 'History', Icon: History },
      { to: '/users', label: 'Users', Icon: Users },
      { to: '/notion', label: 'Notion Import', Icon: Import },
      { to: '/ai-assistant', label: 'AI', Icon: Bot },
      // The rail has room for a label, so Settings no longer goes icon-only
      // the way it had to on the old horizontal bar.
      { to: '/settings', label: 'Settings', Icon: Settings },
    ],
  },
];

/** The nav group and item for a location. Quarterly views share one path. */
export const findNavItem = ({ pathname, search }) => {
  const view = new URLSearchParams(search).get('view') || 'assess';
  for (const group of NAV_GROUPS) {
    const item = group.items.find(
      (candidate) =>
        candidate.to.split('?')[0] === pathname && (!candidate.view || candidate.view === view)
    );
    if (item) return { group, item };
  }
  return null;
};

const NavGroups = ({ current, onNavigate }) => (
  <>
    {NAV_GROUPS.map((group) => (
      <div key={group.title} className="app-nav-group" role="group" aria-label={group.title}>
        <div className="app-nav-group-title" aria-hidden="true">{group.title}</div>
        {group.items.map((item) => (
          <Link
            key={item.to}
            to={item.to}
            onClick={onNavigate}
            className={`app-nav-item${item === current ? ' is-active' : ''}`}
            aria-current={item === current ? 'page' : undefined}
          >
            <item.Icon size={16} className="app-nav-icon" aria-hidden="true" />
            <span>{item.label}</span>
          </Link>
        ))}
      </div>
    ))}
  </>
);

// Who comments and audit-log entries are attributed to. Honor-system by
// design — the app has no authentication; this is a directory pick.
const ActingUserSelect = ({ id }) => {
  const users = useUserStore((state) => state.users);
  const currentUserId = useUserStore((state) => state.currentUserId);
  const setCurrentUser = useUserStore((state) => state.setCurrentUser);

  return (
    <div className="app-acting-user">
      <label className="app-acting-user-label" htmlFor={id}>Acting as</label>
      <select
        id={id}
        value={currentUserId ?? ''}
        onChange={(e) => {
          const raw = e.target.value;
          if (raw === '') { setCurrentUser(null); return; }
          // ids are numeric for seeded users, uuid strings for created ones
          const user = users.find(u => String(u.id) === raw);
          setCurrentUser(user ? user.id : null);
        }}
      >
        <option value="">Not selected (System)</option>
        {users.map((user) => (
          <option key={user.id} value={String(user.id)}>{user.name}</option>
        ))}
      </select>
    </div>
  );
};

const Brand = () => (
  <div className="app-sidebar-brand">
    <div className="terminal-logo-disc">
      <img src="/SC_Logo.png" alt="" />
    </div>
    <div className="app-sidebar-brand-text">
      <span className="app-sidebar-brand-name">CSF Profile</span>
      <span className="app-sidebar-brand-sub">NIST CSF 2.0 Assessment Tool</span>
    </div>
  </div>
);

const Drawer = ({ current, onClose }) => {
  const ref = useFocusTrap(onClose);
  return (
    <div
      className="app-drawer-scrim"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div
        id="primary-nav-drawer"
        ref={ref}
        tabIndex={-1}
        className="app-drawer"
        role="dialog"
        aria-modal="true"
        aria-label="Navigation"
      >
        <button type="button" className="btn-icon app-drawer-close" onClick={onClose} aria-label="Close navigation">
          <X size={18} aria-hidden="true" />
        </button>
        <Brand />
        <nav className="app-sidebar-nav" aria-label="Primary">
          <NavGroups current={current} onNavigate={onClose} />
        </nav>
        <ActingUserSelect id="acting-user-drawer" />
      </div>
    </div>
  );
};

const Navigation = () => {
  const [drawerOpen, setDrawerOpen] = useState(false);
  const location = useLocation();
  const current = findNavItem(location)?.item;
  const closeDrawer = useCallback(() => setDrawerOpen(false), []);

  useEffect(() => {
    document.title = current ? `${current.label} | CSF Profile` : 'CSF Profile';
  }, [current]);

  return (
    <>
      {/* The rail: primary nav at 1024px and up. Below that the drawer carries
          the same NAV_GROUPS. */}
      <aside className="app-sidebar">
        <Brand />
        <nav className="app-sidebar-nav" aria-label="Primary">
          <NavGroups current={current} />
        </nav>
        <ActingUserSelect id="acting-user-select" />
      </aside>

      <button
        type="button"
        className="app-drawer-trigger"
        aria-expanded={drawerOpen}
        aria-haspopup="dialog"
        aria-label="Open navigation"
        onClick={() => setDrawerOpen(true)}
      >
        <Menu size={18} aria-hidden="true" />
      </button>

      {drawerOpen && <Drawer current={current} onClose={closeDrawer} />}
    </>
  );
};

export default Navigation;
