import React, { useState, useEffect } from 'react';
import { NavLink } from 'react-router-dom';
import {
  FaCar,
  FaTachometerAlt,
  FaUsers,
  FaCog,
  FaSignOutAlt,
  FaEnvelope,
  FaChartLine,
  FaShieldAlt,
  FaShoppingCart,
  FaDatabase,
  FaTags,
  FaCogs,
  FaPalette,
  FaListUl,
  FaLayerGroup,
  FaCircle,
  FaImage,
  FaRuler,
  FaWrench,
  FaPlug,
  FaBolt,
  FaTruck,
  FaBoxOpen,
  FaHandshake,
  FaTools,
  FaCarSide,
} from 'react-icons/fa';
import { useAuth } from '../../../context/AuthContext';
import { getResources } from '../services/crud';

const RESOURCE_ICONS = {
  'brands': <FaTags />, 'cars': <FaCar />, 'car-models': <FaCar />,
  'engines': <FaCogs />, 'transmissions': <FaWrench />, 'brakes': <FaCircle />, 'exhausts': <FaPlug />,
  'colors': <FaPalette />, 'feature-categories': <FaLayerGroup />, 'features': <FaListUl />,
  'wheel-designs': <FaCircle />, 'wheel-sizes': <FaRuler />, 'tyres': <FaCircle />,
  'tyre-sizes': <FaRuler />, 'wheel-packages': <FaCircle />,
  'model-engines': <FaCogs />, 'model-transmissions': <FaWrench />, 'model-brakes': <FaCircle />,
  'model-exhausts': <FaPlug />, 'model-wheel-packages': <FaCircle />, 'model-colors': <FaPalette />,
  'model-features': <FaListUl />, 'model-specs': <FaRuler />, 'model-images': <FaImage />,
  'accessories': <FaBolt />, 'accessory-images': <FaImage />, 'accessory-compatibility': <FaLayerGroup />,
  'deliveries': <FaTruck />, 'suppliers': <FaBoxOpen />, 'purchases': <FaBoxOpen />, 'purchase-items': <FaListUl />, 'referral-codes': <FaHandshake />, 'service-types': <FaTools />, 'order-accessories': <FaShoppingCart />,
};

const Sidebar = ({ sidebarOpen, setSidebarOpen, collapsed }) => {
  const { logout } = useAuth();
  const [groups, setGroups] = useState({});

  useEffect(() => {
    getResources().then((list) => {
      const g = {};
      list.forEach((r) => { (g[r.group] = g[r.group] || []).push(r); });
      setGroups(g);
    }).catch(() => {});
  }, []);

  const menuItems = [
    { path: '/admin/dashboard', icon: <FaTachometerAlt />, label: 'Dashboard', badge: 'Live' },
    { path: '/admin/cars', icon: <FaCar />, label: 'Cars' },
    { path: '/admin/orders', icon: <FaShoppingCart />, label: 'Orders' },
    { path: '/admin/units', icon: <FaLayerGroup />, label: 'Car Units' },
    { path: '/admin/service', icon: <FaTools />, label: 'Service jobs' },
    { path: '/admin/customer-cars', icon: <FaCarSide />, label: 'Customer cars' },
    { path: '/admin/warranty', icon: <FaShieldAlt />, label: 'Warranty claims' },
    { path: '/admin/leads', icon: <FaEnvelope />, label: 'Leads' },
    { path: '/admin/reports', icon: <FaChartLine />, label: 'Reports' },
    { path: '/admin/commissions', icon: <FaHandshake />, label: 'Commissions' },
    { path: '/admin/settings', icon: <FaCog />, label: 'Settings' },
  ];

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
          {menuItems.map((item) => (
            <NavLink
              key={item.path}
              to={item.path}
              title={item.label}
              className={({ isActive }) => `nav-link ${isActive ? 'active' : ''}`}
            >
              <span className="nav-icon">{item.icon}</span>
              <span className="nav-label">{item.label}</span>
              {item.badge && (
                <span className="nav-badge">{item.badge}</span>
              )}
            </NavLink>
          ))}
          {Object.entries(groups).map(([group, items]) => (
            <div key={group}>
              <div className="nav-group-title">{group}</div>
              {items.map((r) => (
                <NavLink
                  key={r.slug}
                  to={`/admin/data/${r.slug}`}
                  title={r.label}
                  className={({ isActive }) => `nav-link ${isActive ? 'active' : ''}`}
                >
                  <span className="nav-icon">{RESOURCE_ICONS[r.slug] || <FaDatabase />}</span>
                  <span className="nav-label">{r.label}</span>
                </NavLink>
              ))}
            </div>
          ))}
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