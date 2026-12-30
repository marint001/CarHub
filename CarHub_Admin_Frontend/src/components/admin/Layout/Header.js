import React from 'react';
import { FaBars, FaSearch, FaShieldAlt, FaSun, FaMoon } from 'react-icons/fa';
import { useTheme } from '../../../theme';
import { useAuth } from '../../../context/AuthContext';
import { roleLabel } from '../access';
import NotificationDropdown from '../../common/NotificationDropdown';

const Header = ({ sidebarOpen, setSidebarOpen, toggleCollapsed }) => {
  const { user } = useAuth();
  const [theme, setTheme] = useTheme();

  // Get user initials
  const getInitials = (name) => {
    if (!name) return 'A';
    return name.split(' ').map(n => n[0]).join('').toUpperCase().slice(0, 2);
  };

  return (
    <header className="header">
      <div className="header-left">
        <button 
          className="menu-toggle" 
          onClick={() => (window.innerWidth <= 768 ? setSidebarOpen(!sidebarOpen) : toggleCollapsed())}
          title="Toggle sidebar"
        >
          <FaBars />
        </button>
        
        <div className="search-box">
          <FaSearch className="search-icon" />
          <input type="text" placeholder="Search cars, leads..." />
        </div>
      </div>

      <div className="header-right">
        <button
          type="button"
          className="theme-toggle"
          onClick={() => setTheme({ mode: theme.mode === 'light' ? 'dark' : 'light' })}
          title={theme.mode === 'light' ? 'Switch to dark mode' : 'Switch to light mode'}
        >
          {theme.mode === 'light' ? <FaMoon /> : <FaSun />}
        </button>
        {/* Notification Dropdown */}
        <NotificationDropdown />
        
        <div className="user-profile">
          <div className="user-avatar">
            {getInitials(user?.name)}
          </div>
          <div className="user-info">
            <span className="user-name">{user?.name || 'John Admin'}</span>
            <span className="user-role">{roleLabel(user?.role)}</span>
          </div>
          <div className="secure-badge">
            <FaShieldAlt />
            <span>Secure</span>
          </div>
        </div>
      </div>
    </header>
  );
};

export default Header;