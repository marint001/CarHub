import React, { useState } from 'react';
import { motion } from 'framer-motion';
import { useNavigate } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import ReferralCard from './ReferralCard';
import AccountSettings from './AccountSettings';

// Settings = the customer's referral code, and their details + password (AccountSettings).
// Deleting an account is done by the shop. (The old page had switches for 2FA, privacy
// and notifications that saved nothing; they were removed.)
const SettingsPage = () => {
  const navigate = useNavigate();
  const { isAuthenticated } = useAuth();
  const [activeTab, setActiveTab] = useState('referral');

  const tabs = [
    { id: 'referral', name: 'Referral code', icon: '🎁' },
    { id: 'account', name: 'Account', icon: '👤' },
  ];

  if (!isAuthenticated) {
    return (
      <div className="settings-page">
        <div className="settings-container">
          <div className="settings-header">
            <button className="back-btn" onClick={() => navigate(-1)}>← Back</button>
            <h1>Settings</h1>
            <div className="settings-header-right"></div>
          </div>
          <div className="settings-card">
            <p>Please sign in to see your settings.</p>
            <button className="settings-btn" onClick={() => window.dispatchEvent(new Event('carhub:login'))}>Sign in →</button>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="settings-page">
      <div className="settings-container">
        <div className="settings-header">
          <button className="back-btn" onClick={() => navigate(-1)}>← Back</button>
          <h1>Settings</h1>
          <div className="settings-header-right"></div>
        </div>

        <div className="settings-tabs">
          {tabs.map((tab) => (
            <button
              key={tab.id}
              className={`settings-tab ${activeTab === tab.id ? 'active' : ''}`}
              onClick={() => setActiveTab(tab.id)}
            >
              <span className="tab-icon">{tab.icon}</span>
              <span>{tab.name}</span>
            </button>
          ))}
        </div>

        <div className="settings-content">
          {activeTab === 'referral' && (
            <motion.div initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }}>
              <div className="settings-card"><ReferralCard /></div>
            </motion.div>
          )}

          {activeTab === 'account' && (
            <motion.div initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }}>
              <AccountSettings />
            </motion.div>
          )}
        </div>
      </div>
    </div>
  );
};

export default SettingsPage;
