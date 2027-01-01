import { useState } from 'react';
import { Link, NavLink, Outlet, useNavigate } from 'react-router-dom';
import {
  LayoutDashboard,
  Package,
  FolderTree,
  Award,
  Store,
  Tag,
  Image as ImageIcon,
  LayoutTemplate,
  MousePointerClick,
  Activity,
  Users,
  Heart,
  MessageSquare,
  TicketPercent,
  SearchCode,
  Bell,
  Settings,
  ScrollText,
  Menu,
  X,
  ExternalLink,
  LogOut,
} from 'lucide-react';
import { useAuth } from '../../contexts/AuthContext';
import { useSettings } from '../../contexts/SettingsContext';

const NAV_GROUPS = [
  {
    label: 'Overview',
    items: [
      { to: '/admin', label: 'Dashboard', icon: LayoutDashboard, end: true },
    ],
  },
  {
    label: 'Catalog',
    items: [
      { to: '/admin/products', label: 'Products', icon: Package },
      { to: '/admin/categories', label: 'Categories', icon: FolderTree },
      { to: '/admin/brands', label: 'Brands', icon: Award },
      { to: '/admin/stores', label: 'Affiliate Stores', icon: Store },
      { to: '/admin/deals', label: 'Deals & Offers', icon: Tag },
      { to: '/admin/coupons', label: 'Coupons', icon: TicketPercent },
    ],
  },
  {
    label: 'Storefront',
    items: [
      { to: '/admin/banners', label: 'Banners', icon: ImageIcon },
      { to: '/admin/homepage', label: 'Homepage Sections', icon: LayoutTemplate },
      { to: '/admin/notifications', label: 'Notifications', icon: Bell },
      { to: '/admin/seo', label: 'SEO Management', icon: SearchCode },
    ],
  },
  {
    label: 'Analytics & Community',
    items: [
      { to: '/admin/click-analytics', label: 'Click Analytics', icon: MousePointerClick },
      { to: '/admin/traffic-analytics', label: 'Traffic Analytics', icon: Activity },
      { to: '/admin/wishlist-analytics', label: 'Wishlist Analytics', icon: Heart },
      { to: '/admin/reviews', label: 'Reviews', icon: MessageSquare },
      { to: '/admin/users', label: 'Users', icon: Users },
    ],
  },
  {
    label: 'System',
    items: [
      { to: '/admin/settings', label: 'Website Settings', icon: Settings },
      { to: '/admin/logs', label: 'Admin Activity Logs', icon: ScrollText },
    ],
  },
];

export default function AdminLayout() {
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const { user, role, signOut } = useAuth();
  const { settings } = useSettings();
  const navigate = useNavigate();

  return (
    <div className="admin-shell">
      {sidebarOpen && <div className="drawer-backdrop" onClick={() => setSidebarOpen(false)} />}

      <aside className={`admin-sidebar ${sidebarOpen ? 'open' : ''}`} aria-label="Admin navigation">
        <div className="admin-sidebar-header">
          <Link to="/admin" className="brand-logo" style={{ fontSize: '1rem' }}>
            <span className="brand-logo-mark" style={{ width: 26, height: 26 }}>
              <Tag size={14} />
            </span>
            <span>{settings.site_name}</span>
          </Link>
          <button
            type="button"
            className="btn-icon admin-menu-toggle"
            aria-label="Close sidebar"
            onClick={() => setSidebarOpen(false)}
          >
            <X size={15} />
          </button>
        </div>

        <nav className="admin-nav-scroll">
          {NAV_GROUPS.map((group) => (
            <div key={group.label}>
              <div className="admin-nav-group-label">{group.label}</div>
              {group.items.map((item) => {
                const Icon = item.icon;
                return (
                  <NavLink
                    key={item.to}
                    to={item.to}
                    end={item.end}
                    onClick={() => setSidebarOpen(false)}
                    className={({ isActive }) => `admin-nav-item ${isActive ? 'active' : ''}`}
                  >
                    <Icon size={16} strokeWidth={1.85} />
                    <span>{item.label}</span>
                  </NavLink>
                );
              })}
            </div>
          ))}
        </nav>

        <div className="admin-sidebar-footer">
          <Link to="/" className="btn btn-secondary btn-sm" style={{ width: '100%' }}>
            <ExternalLink size={14} /> View Storefront
          </Link>
          <button
            type="button"
            className="btn btn-ghost btn-sm"
            style={{ width: '100%' }}
            onClick={async () => {
              await signOut();
              navigate('/');
            }}
          >
            <LogOut size={14} /> Sign out
          </button>
        </div>
      </aside>

      <div className="admin-main">
        <header className="admin-topbar">
          <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
            <button
              type="button"
              className="btn-icon admin-menu-toggle"
              aria-label="Open admin sidebar"
              onClick={() => setSidebarOpen(true)}
            >
              <Menu size={17} />
            </button>
            <span className="admin-topbar-title">Admin Panel</span>
          </div>
          <div style={{ display: 'flex', alignItems: 'center', gap: 10, fontSize: '0.82rem' }}>
            <span className="badge badge-brand" style={{ textTransform: 'capitalize' }}>
              {role}
            </span>
            <span style={{ color: 'var(--text-muted)' }} className="header-action-label">
              {user?.email}
            </span>
          </div>
        </header>

        <main className="admin-content">
          <Outlet />
        </main>
      </div>
    </div>
  );
}
