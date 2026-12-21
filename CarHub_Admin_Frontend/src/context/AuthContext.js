import React, { createContext, useState, useContext, useEffect } from 'react';

import api from '../components/admin/services/api';

const AuthContext = createContext();

export const useAuth = () => useContext(AuthContext);

export const AuthProvider = ({ children }) => {
  const [user, setUser] = useState(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    // Check if user is logged in
    const token = localStorage.getItem('adminToken');
    const userData = localStorage.getItem('adminUser');
    
    if (token && userData) {
      setUser(JSON.parse(userData));
    }
    setLoading(false);
  }, []);

  const login = async (username, password) => {
    const { data } = await api.post('/api/token/', { username, password });
    localStorage.setItem('adminToken', data.access);
    localStorage.setItem('adminRefresh', data.refresh);

    try {
      // 403 here means the account is not staff.
      const { data: me } = await api.get('/api/accounts/staff/me/');
      const name = `${me.first_name} ${me.last_name}`.trim() || me.username;
      const userData = {
        id: me.id,
        name,
        username: me.username,
        email: me.email,
        role: me.is_superuser ? 'super_admin' : 'staff',
        avatar: `https://ui-avatars.com/api/?name=${encodeURIComponent(name)}&background=FFD700&color=000&size=36`
      };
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

  // Add updateUser function
  const updateUser = (updatedData) => {
    const currentUser = user || JSON.parse(localStorage.getItem('adminUser') || '{}');
    const newUserData = { ...currentUser, ...updatedData };
    setUser(newUserData);
    localStorage.setItem('adminUser', JSON.stringify(newUserData));
  };

  const value = {
    user,
    login,
    logout,
    updateUser, // Add this to the context value
    loading,
    isAuthenticated: !!user
  };

  return (
    <AuthContext.Provider value={value}>
      {children}
    </AuthContext.Provider>
  );
};