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
      await api.post('/api/accounts/register/', { username, email, password, phone: phone || '' });
    } catch (err) {
      throw new Error(errorMessage(err, 'Registration failed'));
    }
    return login(username, password);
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
    <AuthContext.Provider value={{ user, isAuthenticated, loading, login, register, logout }}>
      {children}
    </AuthContext.Provider>
  );
};
