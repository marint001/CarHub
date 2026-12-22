import React, { createContext, useState, useContext, useEffect } from 'react';
import api, { errorMessage } from '../services/api';
import { clearCatalogCache } from '../services/catalog';

const AuthContext = createContext();

export const useAuth = () => {
  const context = useContext(AuthContext);
  if (!context) {
    throw new Error('useAuth must be used within an AuthProvider');
  }
  return context;
};

const avatarFor = (name) =>
  `https://ui-avatars.com/api/?background=e63946&color=fff&name=${encodeURIComponent(name)}`;

// Turn the backend profile into the shape the pages already use.
const toUser = (profile) => ({
  name: profile.username,
  username: profile.username,
  email: profile.email,
  phone: profile.phone,
  address: profile.address,
  gender: profile.gender,
  memberSince: profile.member_since,
  avatar: avatarFor(profile.username),
});

export const AuthProvider = ({ children }) => {
  const [user, setUser] = useState(null);
  const [isAuthenticated, setIsAuthenticated] = useState(false);
  const [loading, setLoading] = useState(true);

  // On page load: if we have a token, ask the backend who the user is.
  useEffect(() => {
    const token = localStorage.getItem('carHubToken');
    if (!token) {
      setLoading(false);
      return;
    }
    api.get('/api/accounts/me/')
      .then(({ data }) => {
        const u = toUser(data);
        localStorage.setItem('carHubUser', JSON.stringify(u));
        setUser(u);
        setIsAuthenticated(true);
      })
      .catch(() => {
        localStorage.removeItem('carHubToken');
        localStorage.removeItem('carHubRefresh');
        localStorage.removeItem('carHubUser');
      })
      .finally(() => setLoading(false));
  }, []);

  // `username` is what the backend expects (not email).
  const login = async (username, password) => {
    try {
      const { data } = await api.post('/api/token/', { username, password });
      localStorage.setItem('carHubToken', data.access);
      localStorage.setItem('carHubRefresh', data.refresh);
      const me = await api.get('/api/accounts/me/');
      const u = toUser(me.data);
      localStorage.setItem('carHubUser', JSON.stringify(u));
      clearCatalogCache();
      setUser(u);
      setIsAuthenticated(true);
      return u;
    } catch (err) {
      if (err.response?.status === 401) throw new Error('Invalid username or password');
      throw new Error(errorMessage(err, 'Login failed'));
    }
  };

  const register = async (username, email, password, phone) => {
    try {
      // The backend refuses an empty phone (""), so only send it when one was typed.
      await api.post('/api/accounts/register/', { username, email, password, ...(phone ? { phone } : {}) });
    } catch (err) {
      throw new Error(errorMessage(err, 'Registration failed'));
    }
    return login(username, password);
  };

  // PATCH /api/accounts/me/ with only the fields that changed: { email?, phone?, address?, gender? }
  const updateProfile = async (changes) => {
    try {
      const { data } = await api.patch('/api/accounts/me/', changes);
      const u = toUser(data);
      localStorage.setItem('carHubUser', JSON.stringify(u));
      setUser(u);
      return u;
    } catch (err) {
      throw new Error(errorMessage(err, 'Could not save your details'));
    }
  };

  // The login token stays valid after the change, so the user stays signed in.
  const changePassword = async (currentPassword, newPassword) => {
    try {
      await api.post('/api/accounts/change-password/', { current_password: currentPassword, new_password: newPassword });
    } catch (err) {
      throw new Error(errorMessage(err, 'Could not change the password'));
    }
  };

  const logout = () => {
    localStorage.removeItem('carHubUser');
    localStorage.removeItem('carHubToken');
    localStorage.removeItem('carHubRefresh');
    clearCatalogCache();
    setUser(null);
    setIsAuthenticated(false);
  };

  return (
    <AuthContext.Provider value={{ user, isAuthenticated, loading, login, register, logout, updateProfile, changePassword }}>
      {children}
    </AuthContext.Provider>
  );
};
