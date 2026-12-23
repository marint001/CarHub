import React, { useState, useEffect } from 'react';
import { toast } from 'react-toastify';
import { useAuth } from '../../../context/AuthContext';
import { getShopSettings, saveShopSettings } from '../services/settings';
import { ACCENTS, useTheme } from '../../../theme';
import { FaSun, FaMoon } from 'react-icons/fa';
import { 
  FaSave, 
  FaUser, 
  FaLock, 
  FaBell, 
  FaPalette,
  FaEnvelope,
  FaPhone,
  FaEye,
  FaEyeSlash,
  FaShieldAlt,
  FaCheckCircle,
  FaTimes,
  FaUserCircle,
  FaPercent
} from 'react-icons/fa';

const AdminSettings = () => {
  const { user, updateUser } = useAuth(); // Add updateUser from context
  
  const [profile, setProfile] = useState({
    name: user?.name || 'John Admin',
    email: user?.email || 'admin@autoshow.com',
    phone: user?.phone || '+1 (555) 123-4567'
  });

  const [password, setPassword] = useState({
    current: '',
    new: '',
    confirm: ''
  });

  const [showPassword, setShowPassword] = useState({
    current: false,
    new: false,
    confirm: false
  });

  const [notifications, setNotifications] = useState({
    email: true,
    leads: true,
    inventory: false,
    testDrives: true,
    marketing: false
  });

  const [deposit, setDeposit] = useState('');
  const [savingDeposit, setSavingDeposit] = useState(false);
  const REFERRAL_FIELDS = [
    ['referral_discount_percent', "Discount with someone else's code (%)"],
    ['own_code_discount_percent', 'Discount with your own code (%)'],
    ['referral_commission_percent', 'Commission to the referrer (%)'],
  ];
  const [referral, setReferral] = useState({});
  const SERVICE_FIELDS = [
    ['warranty_years', 'New car warranty (years)'],
    ['free_service_years', 'Free services valid for (years after the sale)'],
    ['free_regular_services', 'Free regular services per car'],
    ['free_big_services', 'Free big services per car'],
    ['service_interval_months', 'Next service due after (months)'],
    ['service_interval_km', '... or after (km), whichever first'],
  ];
  const [serviceSettings, setServiceSettings] = useState({});
  const [savingService, setSavingService] = useState(false);
  const handleServiceSubmit = async (e) => {
    e.preventDefault();
    setSavingService(true);
    try {
      const d = await saveShopSettings(serviceSettings);
      setServiceSettings(Object.fromEntries(SERVICE_FIELDS.map(([k]) => [k, String(d[k])])));
      toast.success('Warranty and service settings saved');
    } catch (err) {
      toast.error('Each value must be a whole number');
    } finally {
      setSavingService(false);
    }
  };
  const [savingReferral, setSavingReferral] = useState(false);

  useEffect(() => {
    getShopSettings()
      .then((d) => {
        setDeposit(String(Number(d.deposit_percent)));
        setReferral(Object.fromEntries(REFERRAL_FIELDS.map(([k]) => [k, String(Number(d[k]))])));
        setServiceSettings(Object.fromEntries(SERVICE_FIELDS.map(([k]) => [k, String(d[k])])));
      })
      .catch(() => toast.error('Failed to load shop settings'));
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  const handleReferralSubmit = async (e) => {
    e.preventDefault();
    setSavingReferral(true);
    try {
      const d = await saveShopSettings(referral);
      setReferral(Object.fromEntries(REFERRAL_FIELDS.map(([k]) => [k, String(Number(d[k]))])));
      toast.success('Referral percentages saved');
    } catch (err) {
      toast.error('Each value must be a number between 0 and 100');
    } finally {
      setSavingReferral(false);
    }
  };

  const handleDepositSubmit = async (e) => {
    e.preventDefault();
    setSavingDeposit(true);
    try {
      const d = await saveShopSettings(deposit);
      setDeposit(String(Number(d.deposit_percent)));
      toast.success('Deposit percentage saved');
    } catch (err) {
      toast.error('Enter a number between 0 and 100');
    } finally {
      setSavingDeposit(false);
    }
  };

  const [theme, setTheme] = useTheme();
  const [loading, setLoading] = useState({
    profile: false,
    password: false
  });


  const handleProfileSubmit = (e) => {
    e.preventDefault();
    setLoading({ ...loading, profile: true });
    
    // Update user in context
    updateUser({
      name: profile.name,
      email: profile.email,
      phone: profile.phone
    });
    
    // Update localStorage
    const userData = JSON.parse(localStorage.getItem('adminUser') || '{}');
    localStorage.setItem('adminUser', JSON.stringify({
      ...userData,
      name: profile.name,
      email: profile.email,
      phone: profile.phone
    }));
    
    setTimeout(() => {
      toast.success('Profile updated successfully! ✅');
      setLoading({ ...loading, profile: false });
      // Refresh the page to update header
      setTimeout(() => {
        window.location.reload();
      }, 500);
    }, 1000);
  };

  const handlePasswordSubmit = (e) => {
    e.preventDefault();
    
    if (password.new !== password.confirm) {
      toast.error('Passwords do not match ❌');
      return;
    }
    
    if (password.new.length < 8) {
      toast.error('Password must be at least 8 characters ❌');
      return;
    }

    setLoading({ ...loading, password: true });
    
    setTimeout(() => {
      toast.success('Password changed successfully! 🔒');
      setPassword({ current: '', new: '', confirm: '' });
      setLoading({ ...loading, password: false });
    }, 1500);
  };

  const handleNotificationToggle = (key) => {
    setNotifications({ ...notifications, [key]: !notifications[key] });
    toast.success(`${key.charAt(0).toUpperCase() + key.slice(1)} notifications ${!notifications[key] ? 'enabled' : 'disabled'}`);
  };


  // Get user initials for avatar
  const getInitials = (name) => {
    return name.split(' ').map(n => n[0]).join('').toUpperCase();
  };

  return (
    <div className="settings-page animate-fade-in">
      <div className="page-header">
        <div>
          <h1 className="page-title">Settings</h1>
          <p className="page-subtitle">Manage your account preferences and configuration</p>
        </div>
        <div className="header-actions">
          <span className="form-status">
            <FaShieldAlt /> Secure Settings
          </span>
        </div>
      </div>

      <div className="settings-grid">
        {/* Shop Settings (live data) */}
        <div className="settings-card">
          <div className="settings-card-header">
            <FaPercent className="settings-icon" />
            <h3>Order Deposit</h3>
          </div>
          <form onSubmit={handleDepositSubmit} className="settings-form">
            <div className="form-group">
              <label>Deposit percentage (%)</label>
              <input
                type="number" min="0" max="100" step="0.01"
                value={deposit}
                onChange={(e) => setDeposit(e.target.value)}
                required
              />
              <small>Applies to new orders only. Existing orders keep their deposit.</small>
            </div>
            <button type="submit" className="btn btn-primary" disabled={savingDeposit}>
              <FaSave /> {savingDeposit ? 'Saving...' : 'Save'}
            </button>
          </form>
        </div>

        {/* Referral (live data) */}
        <div className="settings-card">
          <div className="settings-card-header">
            <FaPercent className="settings-icon" />
            <h3>Referral</h3>
          </div>
          <form onSubmit={handleReferralSubmit} className="settings-form">
            {REFERRAL_FIELDS.map(([k, label]) => (
              <div className="form-group" key={k}>
                <label>{label}</label>
                <input type="number" min="0" max="100" step="0.01" required value={referral[k] ?? ''}
                       onChange={(e) => setReferral({ ...referral, [k]: e.target.value })} />
              </div>
            ))}
            <small>Discounts apply to cars only (not accessories or delivery). Commission is paid on the cars' price after the discount, when the order is fully paid. New orders only.</small>
            <button type="submit" className="btn btn-primary" disabled={savingReferral}>
              <FaSave /> {savingReferral ? 'Saving...' : 'Save'}
            </button>
          </form>
        </div>

        {/* Warranty and free service (live data) */}
        <div className="settings-card">
          <div className="settings-card-header">
            <FaPercent className="settings-icon" />
            <h3>Warranty and service</h3>
          </div>
          <form onSubmit={handleServiceSubmit} className="settings-form">
            {SERVICE_FIELDS.map(([k, label]) => (
              <div className="form-group" key={k}>
                <label>{label}</label>
                <input type="number" min="0" step="1" required value={serviceSettings[k] ?? ''}
                       onChange={(e) => setServiceSettings({ ...serviceSettings, [k]: e.target.value })} />
              </div>
            ))}
            <small>Used for cars sold from now on; cars already sold keep what they got. Used cars get free services but no warranty.</small>
            <button type="submit" className="btn btn-primary" disabled={savingService}>
              <FaSave /> {savingService ? 'Saving...' : 'Save'}
            </button>
          </form>
        </div>

        {/* Profile Settings */}
        <div className="settings-card">
          <div className="settings-card-header">
            <FaUser className="settings-icon" />
            <h3>Profile</h3>
          </div>
          <form onSubmit={handleProfileSubmit} className="settings-form">
            <div className="profile-avatar">
              <div className="avatar-circle">
                {getInitials(profile.name)}
              </div>
              <div className="avatar-info">
                <span className="avatar-name">{profile.name}</span>
                <span className="avatar-role">Administrator</span>
              </div>
              <button type="button" className="avatar-upload-btn">
                <FaUserCircle /> Change Photo
              </button>
            </div>

            <div className="form-group">
              <label>
                <FaUser className="label-icon" /> Full Name
              </label>
              <input
                type="text"
                value={profile.name}
                onChange={(e) => setProfile({ ...profile, name: e.target.value })}
                placeholder="Enter your full name"
              />
            </div>

            <div className="form-group">
              <label>
                <FaEnvelope className="label-icon" /> Email
              </label>
              <input
                type="email"
                value={profile.email}
                onChange={(e) => setProfile({ ...profile, email: e.target.value })}
                placeholder="Enter your email"
              />
            </div>

            <div className="form-group">
              <label>
                <FaPhone className="label-icon" /> Phone
              </label>
              <input
                type="tel"
                value={profile.phone}
                onChange={(e) => setProfile({ ...profile, phone: e.target.value })}
                placeholder="Enter your phone number"
              />
            </div>

            <button
              type="submit"
              className="btn btn-primary"
              disabled={loading.profile}
            >
              <FaSave />
              {loading.profile ? 'Updating...' : 'Update Profile'}
            </button>
          </form>
        </div>

        {/* Change Password */}
        <div className="settings-card">
          <div className="settings-card-header">
            <FaLock className="settings-icon" />
            <h3>Change Password</h3>
          </div>
          <form onSubmit={handlePasswordSubmit} className="settings-form">
            <div className="password-strength">
              <span>Password must be at least 8 characters</span>
            </div>

            <div className="form-group">
              <label>Current Password</label>
              <div className="password-input-wrapper">
                <input
                  type={showPassword.current ? 'text' : 'password'}
                  value={password.current}
                  onChange={(e) => setPassword({ ...password, current: e.target.value })}
                  placeholder="Enter current password"
                  required
                />
                <button
                  type="button"
                  className="toggle-password-btn"
                  onClick={() => setShowPassword({ ...showPassword, current: !showPassword.current })}
                >
                  {showPassword.current ? <FaEyeSlash /> : <FaEye />}
                </button>
              </div>
            </div>

            <div className="form-group">
              <label>New Password</label>
              <div className="password-input-wrapper">
                <input
                  type={showPassword.new ? 'text' : 'password'}
                  value={password.new}
                  onChange={(e) => setPassword({ ...password, new: e.target.value })}
                  placeholder="Enter new password"
                  required
                  minLength="8"
                />
                <button
                  type="button"
                  className="toggle-password-btn"
                  onClick={() => setShowPassword({ ...showPassword, new: !showPassword.new })}
                >
                  {showPassword.new ? <FaEyeSlash /> : <FaEye />}
                </button>
              </div>
            </div>

            <div className="form-group">
              <label>Confirm New Password</label>
              <div className="password-input-wrapper">
                <input
                  type={showPassword.confirm ? 'text' : 'password'}
                  value={password.confirm}
                  onChange={(e) => setPassword({ ...password, confirm: e.target.value })}
                  placeholder="Confirm new password"
                  required
                />
                <button
                  type="button"
                  className="toggle-password-btn"
                  onClick={() => setShowPassword({ ...showPassword, confirm: !showPassword.confirm })}
                >
                  {showPassword.confirm ? <FaEyeSlash /> : <FaEye />}
                </button>
              </div>
              {password.new && password.confirm && password.new !== password.confirm && (
                <div className="password-error">
                  <FaTimes /> Passwords do not match
                </div>
              )}
              {password.new && password.new.length >= 8 && password.confirm && password.new === password.confirm && (
                <div className="password-success">
                  <FaCheckCircle /> Passwords match
                </div>
              )}
            </div>

            <button
              type="submit"
              className="btn btn-primary"
              disabled={loading.password}
            >
              <FaLock />
              {loading.password ? 'Changing...' : 'Change Password'}
            </button>
          </form>
        </div>

        {/* Notifications */}
        <div className="settings-card">
          <div className="settings-card-header">
            <FaBell className="settings-icon" />
            <h3>Notifications</h3>
          </div>
          <div className="settings-form">
            <div className="notification-item">
              <div className="notification-info">
                <div className="notification-icon">
                  <FaEnvelope />
                </div>
                <div className="notification-details">
                  <span className="notification-title">Email notifications</span>
                  <span className="notification-desc">Receive updates via email</span>
                </div>
              </div>
              <label className="toggle-switch">
                <input
                  type="checkbox"
                  checked={notifications.email}
                  onChange={() => handleNotificationToggle('email')}
                />
                <span className="toggle-slider"></span>
              </label>
            </div>

            <div className="notification-item">
              <div className="notification-info">
                <div className="notification-icon">
                  <FaUser />
                </div>
                <div className="notification-details">
                  <span className="notification-title">New lead alerts</span>
                  <span className="notification-desc">Get notified when a new lead arrives</span>
                </div>
              </div>
              <label className="toggle-switch">
                <input
                  type="checkbox"
                  checked={notifications.leads}
                  onChange={() => handleNotificationToggle('leads')}
                />
                <span className="toggle-slider"></span>
              </label>
            </div>

            <div className="notification-item">
              <div className="notification-info">
                <div className="notification-icon">
                  <FaBell />
                </div>
                <div className="notification-details">
                  <span className="notification-title">Inventory updates</span>
                  <span className="notification-desc">Get notified about inventory changes</span>
                </div>
              </div>
              <label className="toggle-switch">
                <input
                  type="checkbox"
                  checked={notifications.inventory}
                  onChange={() => handleNotificationToggle('inventory')}
                />
                <span className="toggle-slider"></span>
              </label>
            </div>

            <div className="notification-item">
              <div className="notification-info">
                <div className="notification-icon">
                  <FaShieldAlt />
                </div>
                <div className="notification-details">
                  <span className="notification-title">Test drive reminders</span>
                  <span className="notification-desc">Get reminded of upcoming test drives</span>
                </div>
              </div>
              <label className="toggle-switch">
                <input
                  type="checkbox"
                  checked={notifications.testDrives}
                  onChange={() => handleNotificationToggle('testDrives')}
                />
                <span className="toggle-slider"></span>
              </label>
            </div>

            <div className="notification-item">
              <div className="notification-info">
                <div className="notification-icon">
                  <FaBell />
                </div>
                <div className="notification-details">
                  <span className="notification-title">Marketing updates</span>
                  <span className="notification-desc">Receive marketing and promotional emails</span>
                </div>
              </div>
              <label className="toggle-switch">
                <input
                  type="checkbox"
                  checked={notifications.marketing}
                  onChange={() => handleNotificationToggle('marketing')}
                />
                <span className="toggle-slider"></span>
              </label>
            </div>
          </div>
        </div>

        {/* Theme Settings */}
        <div className="settings-card">
          <div className="settings-card-header">
            <FaPalette className="settings-icon" />
            <h3>Theme</h3>
          </div>
          <div className="settings-form">
            <div className="theme-info">
              <p>Saved in this browser. Each staff member can pick their own.</p>
              <span className="active-theme">
                Active: <strong>{theme.mode === 'light' ? 'Light' : 'Dark'} · {ACCENTS.find((a) => a.id === theme.accent)?.label}</strong>
              </span>
            </div>

            <div className="mode-switch">
              <button type="button" className={`mode-option ${theme.mode === 'dark' ? 'active' : ''}`} onClick={() => setTheme({ mode: 'dark' })}>
                <FaMoon /> Dark
              </button>
              <button type="button" className={`mode-option ${theme.mode === 'light' ? 'active' : ''}`} onClick={() => setTheme({ mode: 'light' })}>
                <FaSun /> Light
              </button>
            </div>

            <div className="theme-grid">
              {ACCENTS.map((a) => (
                <button
                  type="button"
                  key={a.id}
                  className={`theme-option ${theme.accent === a.id ? 'active' : ''}`}
                  onClick={() => setTheme({ accent: a.id })}
                  style={{ '--theme-color': a.color }}
                >
                  <div className="theme-preview" style={{ background: a.color }}>
                    {theme.accent === a.id && <FaCheckCircle className="theme-check" />}
                  </div>
                  <span className="theme-label">{a.label}</span>
                </button>
              ))}
            </div>

            <div className="theme-preview-card">
              <div className="preview-header">
                <span>Preview</span>
                <span className="preview-badge">Badge</span>
              </div>
              <div className="preview-body">
                <div className="preview-card">
                  <div className="preview-title">Sample card</div>
                  <div className="preview-text">Buttons, the active menu item and highlights use this color.</div>
                  <button type="button" className="btn btn-primary" style={{ marginTop: 10 }}>Button</button>
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};

export default AdminSettings;