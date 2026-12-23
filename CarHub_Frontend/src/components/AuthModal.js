import React, { useState, useEffect } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { useAuth } from '../context/AuthContext';

// Login and register window. The look comes from global.css (.auth-*), so
// there are no colour or size animations here; only the window fades in.
// Login uses the USERNAME (the backend does not log in by email).

const emptyRegister = { username: '', email: '', phone: '', password: '', confirmPassword: '' };

const PasswordInput = ({ value, onChange, placeholder, show, onToggle, autoComplete }) => (
  <div className="form-group">
    <span className="input-icon">🔒</span>
    <input
      type={show ? 'text' : 'password'}
      placeholder={placeholder}
      value={value}
      onChange={onChange}
      autoComplete={autoComplete}
      required
    />
    {onToggle && (
      <button type="button" className="password-toggle" onClick={onToggle}>
        {show ? 'Hide' : 'Show'}
      </button>
    )}
  </div>
);

const AuthModal = ({ isOpen, onClose }) => {
  const { login, register } = useAuth();
  const [isLogin, setIsLogin] = useState(true);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [loginForm, setLoginForm] = useState({ username: '', password: '' });
  const [registerForm, setRegisterForm] = useState(emptyRegister);

  // Start clean every time the window opens.
  useEffect(() => {
    if (isOpen) {
      setError('');
      setShowPassword(false);
      setLoading(false);
    }
  }, [isOpen]);

  // Close with the Escape key.
  useEffect(() => {
    if (!isOpen) return undefined;
    const onKey = (e) => { if (e.key === 'Escape') onClose(); };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [isOpen, onClose]);

  const switchTo = (login) => {
    setIsLogin(login);
    setError('');
    setShowPassword(false);
  };

  // The error stays until the user types again, so there is time to read it.
  const editLogin = (field) => (e) => { setLoginForm({ ...loginForm, [field]: e.target.value }); setError(''); };
  const editRegister = (field) => (e) => { setRegisterForm({ ...registerForm, [field]: e.target.value }); setError(''); };

  const handleLogin = async (e) => {
    e.preventDefault();
    setLoading(true);
    setError('');
    try {
      await login(loginForm.username.trim(), loginForm.password);
      setLoginForm({ username: '', password: '' });
      onClose();
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  };

  const handleRegister = async (e) => {
    e.preventDefault();
    if (registerForm.password !== registerForm.confirmPassword) {
      setError('The two passwords do not match.');
      return;
    }
    if (registerForm.password.length < 8) {
      setError('The password must be at least 8 characters, not only numbers.');
      return;
    }
    setLoading(true);
    setError('');
    try {
      await register(registerForm.username.trim(), registerForm.email.trim(), registerForm.password, registerForm.phone.trim());
      setRegisterForm(emptyRegister);
      onClose();
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  };

  return (
    <AnimatePresence>
      {isOpen && (
        <motion.div
          className="auth-modal-overlay"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          onClick={onClose}
        >
          <motion.div
            className="auth-modal"
            initial={{ opacity: 0, y: 30 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: 30 }}
            transition={{ duration: 0.2 }}
            onClick={(e) => e.stopPropagation()}
          >
            <button type="button" className="auth-modal-close" onClick={onClose} aria-label="Close">×</button>

            <div className="auth-modal-header">
              <div className="auth-tabs">
                <button type="button" className={`auth-tab ${isLogin ? 'active' : ''}`} onClick={() => switchTo(true)}>
                  Sign In
                </button>
                <button type="button" className={`auth-tab ${!isLogin ? 'active' : ''}`} onClick={() => switchTo(false)}>
                  Create Account
                </button>
              </div>
            </div>

            <div className="auth-modal-body">
              {error && <div className="auth-error">⚠️ {error}</div>}

              {isLogin ? (
                <form onSubmit={handleLogin}>
                  <div className="form-group">
                    <span className="input-icon">👤</span>
                    <input
                      type="text"
                      placeholder="Username"
                      value={loginForm.username}
                      onChange={editLogin('username')}
                      autoComplete="username"
                      autoFocus
                      required
                    />
                  </div>
                  <PasswordInput
                    placeholder="Password"
                    value={loginForm.password}
                    onChange={editLogin('password')}
                    show={showPassword}
                    onToggle={() => setShowPassword(!showPassword)}
                    autoComplete="current-password"
                  />
                  <p className="auth-hint">Forgot your password? Please contact the shop.</p>
                  <button type="submit" className="auth-submit-btn" disabled={loading}>
                    {loading ? 'Signing in…' : 'Sign In'}
                  </button>
                </form>
              ) : (
                <form onSubmit={handleRegister}>
                  <div className="form-group">
                    <span className="input-icon">👤</span>
                    <input
                      type="text"
                      placeholder="Username (used to sign in)"
                      value={registerForm.username}
                      onChange={editRegister('username')}
                      autoComplete="username"
                      autoFocus
                      required
                    />
                  </div>
                  <div className="form-group">
                    <span className="input-icon">📧</span>
                    <input
                      type="email"
                      placeholder="Email address"
                      value={registerForm.email}
                      onChange={editRegister('email')}
                      autoComplete="email"
                      required
                    />
                  </div>
                  <div className="form-group">
                    <span className="input-icon">📞</span>
                    <input
                      type="tel"
                      placeholder="Phone number (optional)"
                      value={registerForm.phone}
                      onChange={editRegister('phone')}
                      autoComplete="tel"
                    />
                  </div>
                  <PasswordInput
                    placeholder="Password (at least 8 characters)"
                    value={registerForm.password}
                    onChange={editRegister('password')}
                    show={showPassword}
                    onToggle={() => setShowPassword(!showPassword)}
                    autoComplete="new-password"
                  />
                  <PasswordInput
                    placeholder="Confirm password"
                    value={registerForm.confirmPassword}
                    onChange={editRegister('confirmPassword')}
                    show={showPassword}
                    autoComplete="new-password"
                  />
                  <button type="submit" className="auth-submit-btn" disabled={loading}>
                    {loading ? 'Creating account…' : 'Create Account'}
                  </button>
                </form>
              )}

              <div className="auth-footer">
                {isLogin ? (
                  <p>Don't have an account?{' '}
                    <button type="button" className="switch-auth" onClick={() => switchTo(false)}>Sign up</button>
                  </p>
                ) : (
                  <p>Already have an account?{' '}
                    <button type="button" className="switch-auth" onClick={() => switchTo(true)}>Sign in</button>
                  </p>
                )}
              </div>
            </div>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
};

export default AuthModal;
