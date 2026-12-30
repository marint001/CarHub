import React, { useState, useEffect } from 'react';
import { Link, useLocation } from 'react-router-dom';
import {
  FaCar, FaTachometerAlt, FaCog, FaSignOutAlt, FaEnvelope, FaChartLine, FaShieldAlt, FaShoppingCart,
  FaTags, FaCogs, FaPalette, FaListUl, FaLayerGroup, FaCircle, FaRuler, FaWrench, FaPlug, FaBolt,
  FaTruck, FaBoxOpen, FaHandshake, FaTools, FaCarSide, FaPlus, FaWarehouse, FaChevronDown, FaChevronRight,
  FaCashRegister, FaTicketAlt, FaIdBadge, FaClipboardList, FaDotCircle, FaUsers, FaUserShield, FaQuoteRight, FaLink,
} from 'react-icons/fa';
import { useAuth } from '../../../context/AuthContext';
import { canOpen } from '../access';

// The whole menu. Each section can be folded; the open/closed state is remembered in the browser.
// match(pathname) = optional custom rule for when a link is highlighted.
const startsWith = (p, base) => p === base || p.startsWith(`${base}/`);

const SECTIONS = [
  {
    title: 'Overview',
    items: [
      { path: '/admin/dashboard', icon: <FaTachometerAlt />, label: 'Dashboard' },
      { path: '/admin/reports', icon: <FaChartLine />, label: 'Reports' },
    ],
  },
  {
    title: 'Sales',
    items: [
      { path: '/admin/orders', icon: <FaShoppingCart />, label: 'Orders', match: (p) => startsWith(p, '/admin/orders') && p !== '/admin/orders/new' },
      { path: '/admin/orders/new', icon: <FaCashRegister />, label: 'New sale (in store)' },
      { path: '/admin/data/deliveries', icon: <FaTruck />, label: 'Deliveries' },
      { path: '/admin/commissions', icon: <FaHandshake />, label: 'Commissions' },
      { path: '/admin/data/referral-codes', icon: <FaTicketAlt />, label: 'Referral codes' },
      { path: '/admin/leads', icon: <FaEnvelope />, label: 'Leads' },
    ],
  },
  {
    title: 'New cars',
    items: [
      { path: '/admin/new-cars/new', icon: <FaPlus />, label: 'Add a new car' },
      {
        path: '/admin/data/car-models', icon: <FaCar />, label: 'All new cars',
        match: (p) => startsWith(p, '/admin/data/car-models') || (startsWith(p, '/admin/new-cars') && p !== '/admin/new-cars/new'),
      },
      { path: '/admin/units', icon: <FaWarehouse />, label: 'Cars in stock' },
    ],
  },
  {
    title: 'Used cars',
    items: [
      { path: '/admin/cars', icon: <FaCarSide />, label: 'All used cars' },
    ],
  },
  {
    title: 'Brands & names',
    items: [
      { path: '/admin/data/brands', icon: <FaTags />, label: 'Brands' },
      { path: '/admin/data/cars', icon: <FaIdBadge />, label: 'Car names' },
    ],
  },
  {
    title: 'Car parts',
    items: [
      { path: '/admin/data/engines', icon: <FaCogs />, label: 'Engines' },
      { path: '/admin/data/transmissions', icon: <FaWrench />, label: 'Transmissions' },
      { path: '/admin/data/brakes', icon: <FaDotCircle />, label: 'Brakes' },
      { path: '/admin/data/exhausts', icon: <FaPlug />, label: 'Exhausts' },
      { path: '/admin/data/colors', icon: <FaPalette />, label: 'Colors' },
      { path: '/admin/data/wheel-packages', icon: <FaCircle />, label: 'Wheel packages' },
      { path: '/admin/data/wheel-designs', icon: <FaCircle />, label: 'Wheel designs' },
      { path: '/admin/data/wheel-sizes', icon: <FaRuler />, label: 'Wheel sizes' },
      { path: '/admin/data/tyres', icon: <FaCircle />, label: 'Tyres' },
      { path: '/admin/data/tyre-sizes', icon: <FaRuler />, label: 'Tyre sizes' },
    ],
  },
  {
    title: 'Features',
    items: [
      { path: '/admin/data/feature-categories', icon: <FaLayerGroup />, label: 'Feature groups' },
      { path: '/admin/data/features', icon: <FaListUl />, label: 'Features' },
    ],
  },
  {
    title: 'Accessories',
    items: [
      { path: '/admin/data/accessories', icon: <FaBolt />, label: 'Accessories' },
    ],
  },
  {
    title: 'Buying stock',
    items: [
      { path: '/admin/purchases/new', icon: <FaPlus />, label: 'New purchase' },
      {
        path: '/admin/purchases', icon: <FaClipboardList />, label: 'Purchases',
        match: (p) => (startsWith(p, '/admin/purchases') && p !== '/admin/purchases/new') || startsWith(p, '/admin/data/purchases'),
      },
      { path: '/admin/suppliers', icon: <FaBoxOpen />, label: 'Suppliers', match: (p) => startsWith(p, '/admin/suppliers') || startsWith(p, '/admin/data/suppliers') },
    ],
  },
  {
    title: 'Service',
    items: [
      { path: '/admin/service', icon: <FaTools />, label: 'Service jobs' },
      { path: '/admin/customer-cars', icon: <FaCarSide />, label: 'Customer cars' },
      { path: '/admin/warranty', icon: <FaShieldAlt />, label: 'Warranty claims' },
      { path: '/admin/data/service-types', icon: <FaListUl />, label: 'Service prices' },
    ],
  },
  {
    title: 'Website',
    items: [
      { path: '/admin/data/testimonials', icon: <FaQuoteRight />, label: 'Testimonials' },
      { path: '/admin/website/footer', icon: <FaLink />, label: 'Footer' },
    ],
  },
  {
    title: 'System',
    items: [
      { path: '/admin/users', icon: <FaUsers />, label: 'Users' },
      { path: '/admin/roles', icon: <FaUserShield />, label: 'Roles' },
      { path: '/admin/settings', icon: <FaCog />, label: 'Settings' },
    ],
  },
];

const isActive = (item, p) => (item.match ? item.match(p) : startsWith(p, item.path));

const STORAGE_KEY = 'adminSidebarSections';
const DEFAULT_OPEN = { Overview: true, Sales: true, 'New cars': true, 'Used cars': true };

const loadOpen = () => {
  try { return { ...DEFAULT_OPEN, ...JSON.parse(localStorage.getItem(STORAGE_KEY) || '{}') }; } catch (e) { return DEFAULT_OPEN; }
};

const Sidebar = ({ sidebarOpen, setSidebarOpen, collapsed }) => {
  const { user, logout } = useAuth();
  const { pathname } = useLocation();
  const [open, setOpen] = useState(loadOpen);
  // only what this role may open (rules in ../access.js)
  const sections = SECTIONS
    .map((s) => ({ ...s, items: s.items.filter((i) => canOpen(user, i.path)) }))
    .filter((s) => s.items.length);

  // Always unfold the section of the page you are on
  useEffect(() => {
    const current = SECTIONS.find((s) => s.items.some((i) => isActive(i, pathname)));
    if (current && !open[current.title]) setOpen((o) => ({ ...o, [current.title]: true }));
  }, [pathname]); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => { localStorage.setItem(STORAGE_KEY, JSON.stringify(open)); }, [open]);

  const toggle = (title) => setOpen((o) => ({ ...o, [title]: !o[title] }));

  return (
    <>
      {!sidebarOpen && (
        <div
          className="fixed inset-0 z-20 lg:hidden sidebar-overlay"
          style={{ background: 'rgba(0,0,0,0.8)' }}
          onClick={() => setSidebarOpen(true)}
        />
      )}

      <aside className={`sidebar ${sidebarOpen ? 'open' : ''} ${collapsed ? 'collapsed' : ''}`}>
        <div className="sidebar-brand">
          <FaCar className="brand-icon" />
          <span className="brand-text">CAR HUB</span>
          <span className="brand-badge">Admin</span>
        </div>

        <nav className="sidebar-nav">
          {sections.map((section) => {
            const isOpen = collapsed || open[section.title];
            const hasActive = section.items.some((i) => isActive(i, pathname));
            return (
              <div key={section.title} className="nav-section">
                <button
                  type="button"
                  className={`nav-group-title nav-group-toggle ${hasActive ? 'has-active' : ''}`}
                  onClick={() => toggle(section.title)}
                  aria-expanded={!!isOpen}
                >
                  <span>{section.title}</span>
                  {isOpen ? <FaChevronDown /> : <FaChevronRight />}
                </button>
                {isOpen && section.items.map((item) => (
                  <Link
                    key={item.path}
                    to={item.path}
                    title={item.label}
                    className={`nav-link ${isActive(item, pathname) ? 'active' : ''}`}
                  >
                    <span className="nav-icon">{item.icon}</span>
                    <span className="nav-label">{item.label}</span>
                  </Link>
                ))}
              </div>
            );
          })}
        </nav>

        <div className="sidebar-footer">
          <button onClick={logout} className="logout-btn">
            <FaSignOutAlt style={{ marginRight: collapsed ? 0 : 12 }} />
            <span>Logout</span>
          </button>
          <div className="secure-badge">
            <FaShieldAlt />
            <span>Secure Session</span>
          </div>
        </div>
      </aside>
    </>
  );
};

export default Sidebar;
