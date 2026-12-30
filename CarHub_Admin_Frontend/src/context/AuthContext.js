import React, { createContext, useState, useContext, useEffect } from 'react';

import api from '../components/admin/services/api';

const AuthContext = createContext();

// what the server says about the logged-in person -> what the pages use
const toUser = (me) => {
  const name = `${me.first_name} ${me.last_name}`.trim() || me.username;
  return {
    id: me.id,
    name,
    username: me.username,
    email: me.email,
    role: me.role, // 'admin' or the slug of a role from the Roles page
    role_name: me.role_name,
    access: me.access || {}, // {orders: 'edit', used_cars: 'view'}, see components/admin/access.js
    is_superuser: me.is_superuser,
    avatar: `https://ui-avatars.com/api/?name=${encodeURIComponent(name)}&background=FFD700&color=000&size=36`
  };
};

export const useAuth = () => useContext(AuthContext);

export const AuthProvider = ({ children }) => {
  const [user, setUser] = useState(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    // Check if user is logged in
    const token = localStorage.getItem('adminToken');
    const userData = localStorage.getItem('adminUser');
    
    if (!token || !userData) {
      setLoading(false);
      return;
    }
    const stored = JSON.parse(userData);
    // Ask the server again: an administrator may have changed the role or name since the last visit.
    api.get('/api/accounts/staff/me/')
      .then(({ data: me }) => {
        const fresh = toUser(me);
        localStorage.setItem('adminUser', JSON.stringify(fresh));
        setUser(fresh);
      })
      .catch((err) => {
        if (err.response?.status === 403) logout(); // no longer staff, or without a role
        else setUser(stored);
      })
      .finally(() => setLoading(false));
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  const login = async (username, password) => {
    const { data } = await api.post('/api/token/', { username, password });
    localStorage.setItem('adminToken', data.access);
    localStorage.setItem('adminRefresh', data.refresh);

    try {
      // 403 here means the account is not staff or has no role.
      const { data: me } = await api.get('/api/accounts/staff/me/');
      const userData = toUser(me);
      localStorage.setItem('adminUser', JSON.stringify(userData));
      setUser(userData);
      return userData;
    } catch (err) {
      localStorage.removeItem('adminToken');
      localStorage.removeItem('adminRefresh');
      throw err;
    }
  };

  const logout = () => {
    localStorage.removeItem('adminRefresh');
    localStorage.removeItem('adminToken');
    localStorage.removeItem('adminUser');
    setUser(null);
  };

  // after saving your own profile: `me` is the server's answer
  const updateUser = (me) => {
    const fresh = toUser(me);
    localStorage.setItem('adminUser', JSON.stringify(fresh));
    setUser(fresh);
  };

  const value = {
    user,
    login,
    logout,
    updateUser,
    loading,
    isAuthenticated: !!user
  };

  return (
    <AuthContext.Provider value={value}>
      {children}
    </AuthContext.Provider>
  );
};