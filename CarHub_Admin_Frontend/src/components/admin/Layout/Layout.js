import React, { useState } from 'react';
import { Outlet, useLocation } from 'react-router-dom';
import { useAuth } from '../../../context/AuthContext';
import { canOpen, isViewOnly, roleLabel } from '../access';
import Sidebar from './Sidebar';
import Header from './Header';

const Layout = () => {
  const { user } = useAuth();
  const { pathname } = useLocation();
  const viewOnly = isViewOnly(user, pathname);
  const [sidebarOpen, setSidebarOpen] = useState(true);
  const [collapsed, setCollapsed] = useState(localStorage.getItem('sidebarCollapsed') === '1');

  const toggleCollapsed = () => {
    const next = !collapsed;
    setCollapsed(next);
    localStorage.setItem('sidebarCollapsed', next ? '1' : '0');
  };

  return (
    <div className="flex h-screen" style={{ background: 'var(--bg)' }}>
      <Sidebar sidebarOpen={sidebarOpen} setSidebarOpen={setSidebarOpen} collapsed={collapsed} />
      
      <div className={`flex-1 flex flex-col overflow-hidden main-content ${collapsed ? 'sidebar-collapsed' : ''}`}>
        <Header sidebarOpen={sidebarOpen} setSidebarOpen={setSidebarOpen} toggleCollapsed={toggleCollapsed} />
        
        <main className="flex-1 overflow-y-auto">
          <div className={`page-content ${viewOnly ? 'view-only' : ''}`}>
            {canOpen(user, pathname) ? (
              <>
                {viewOnly && <p className="page-help">View only: your role can look at this page but not change anything.</p>}
                <Outlet />
              </>
            ) : (
              <div className="empty-state">
                <div className="empty-title">You cannot open this page</div>
                <div className="empty-subtitle">Your role is {roleLabel(user)}. Ask an administrator if you need access.</div>
              </div>
            )}
          </div>
        </main>
      </div>
    </div>
  );
};

export default Layout;