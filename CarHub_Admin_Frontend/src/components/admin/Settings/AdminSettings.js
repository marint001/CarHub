import React, { useState, useEffect } from 'react';
import { toast } from 'react-toastify';
import { useAuth } from '../../../context/AuthContext';
import { getShopSettings, saveShopSettings } from '../services/settings';
import ChangePassword from './ChangePassword';
import ProfileCard from './ProfileCard';
import { ACCENTS, useTheme } from '../../../theme';
import { FaSun, FaMoon } from 'react-icons/fa';
import { 
  FaSave, 
  FaUser, 
  FaBell, 
  FaPalette,
  FaEnvelope,
  FaShieldAlt,
  FaCheckCircle,
  FaPercent
} from 'react-icons/fa';

const AdminSettings = () => {
  const { user } = useAuth();
  const isAdmin = user?.role === 'admin'; // Sales and Stock only see their profile, password and the theme
  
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
    if (!isAdmin) return;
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
  const handleNotificationToggle = (key) => {
    setNotifications({ ...notifications, [key]: !notifications[key] });
    toast.success(`${key.charAt(0).toUpperCase() + key.slice(1)} notifications ${!notifications[key] ? 'enabled' : 'disabled'}`);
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
        {isAdmin && (<>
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

        </>)}

        <ProfileCard />

        <ChangePassword />

        {isAdmin && (<>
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

        </>)}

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