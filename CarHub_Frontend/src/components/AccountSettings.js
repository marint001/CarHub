import React, { useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import { shortDate } from '../services/catalog';

// Account tab in Settings: edit my details (PATCH /api/accounts/me/)
// and change my password (POST /api/accounts/change-password/).
// The username cannot be changed because it is what the customer signs in with.

const message = (ok, text) => (
  <p style={{ fontSize: 14, color: ok ? '#2ecc71' : '#ff4444', margin: '8px 0' }}>{ok ? '✓ ' : '⚠️ '}{text}</p>
);

const AccountSettings = () => {
  const navigate = useNavigate();
  const { user, updateProfile, changePassword, logout } = useAuth();

  // ---- profile form ----
  const fromUser = () => ({
    email: user?.email || '',
    phone: user?.phone || '',
    address: user?.address || '',
    gender: user?.gender || '',
  });
  const [profile, setProfile] = useState(fromUser);
  const [profileMsg, setProfileMsg] = useState(null);
  const [savingProfile, setSavingProfile] = useState(false);

  // when the user data arrives or changes, refill the form
  // eslint-disable-next-line react-hooks/exhaustive-deps
  useEffect(() => setProfile(fromUser()), [user]);

  const editProfile = (field) => (e) => {
    setProfile({ ...profile, [field]: e.target.value });
    setProfileMsg(null);
  };

  const saveProfile = async (e) => {
    e.preventDefault();
    // send only what changed
    const original = fromUser();
    const changes = {};
    Object.keys(profile).forEach((k) => {
      if (profile[k].trim() !== original[k]) changes[k] = profile[k].trim();
    });
    if (!Object.keys(changes).length) {
      setProfileMsg({ ok: true, text: 'Nothing to save.' });
      return;
    }
    setSavingProfile(true);
    try {
      await updateProfile(changes);
      setProfileMsg({ ok: true, text: 'Your details were saved.' });
    } catch (err) {
      setProfileMsg({ ok: false, text: err.message });
    } finally {
      setSavingProfile(false);
    }
  };

  // ---- password form ----
  const emptyPw = { current: '', next: '', confirm: '' };
  const [pw, setPw] = useState(emptyPw);
  const [pwMsg, setPwMsg] = useState(null);
  const [savingPw, setSavingPw] = useState(false);
  const [showPw, setShowPw] = useState(false);

  const editPw = (field) => (e) => {
    setPw({ ...pw, [field]: e.target.value });
    setPwMsg(null);
  };

  const savePassword = async (e) => {
    e.preventDefault();
    if (pw.next !== pw.confirm) {
      setPwMsg({ ok: false, text: 'The two new passwords do not match.' });
      return;
    }
    setSavingPw(true);
    try {
      // the backend checks the rules (length, too common, only numbers...) and explains what is wrong
      await changePassword(pw.current, pw.next);
      setPw(emptyPw);
      setPwMsg({ ok: true, text: 'Your password was changed.' });
    } catch (err) {
      setPwMsg({ ok: false, text: err.message });
    } finally {
      setSavingPw(false);
    }
  };

  return (
    <div className="settings-section">
      <div className="settings-card">
        <div className="card-header">
          <div className="header-icon">👤</div>
          <div>
            <h3>My details</h3>
            <p>
              Signed in as <strong>{user?.username}</strong>
              {user?.memberSince ? ` · member since ${shortDate(user.memberSince)}` : ''}
            </p>
          </div>
        </div>
        <form onSubmit={saveProfile}>
          <div className="form-group">
            <label>Email</label>
            <input type="email" value={profile.email} onChange={editProfile('email')} autoComplete="email" />
          </div>
          <div className="form-group">
            <label>Phone</label>
            <input type="tel" value={profile.phone} onChange={editProfile('phone')} autoComplete="tel" />
          </div>
          <div className="form-group">
            <label>Address</label>
            <input type="text" value={profile.address} onChange={editProfile('address')} autoComplete="street-address" />
          </div>
          <div className="form-group">
            <label>Gender</label>
            <select value={profile.gender} onChange={editProfile('gender')}>
              <option value="">Prefer not to say</option>
              <option value="male">Male</option>
              <option value="female">Female</option>
              <option value="other">Other</option>
              {/* keep a value saved earlier in another spelling */}
              {profile.gender && !['male', 'female', 'other'].includes(profile.gender) && (
                <option value={profile.gender}>{profile.gender}</option>
              )}
            </select>
          </div>
          {profileMsg && message(profileMsg.ok, profileMsg.text)}
          <button type="submit" className="settings-btn" disabled={savingProfile}>
            {savingProfile ? 'Saving…' : 'Save details'}
          </button>
        </form>
      </div>

      <div className="settings-card">
        <div className="card-header">
          <div className="header-icon">🔐</div>
          <div>
            <h3>Change password</h3>
            <p>At least 8 characters, not only numbers, and not too easy to guess</p>
          </div>
        </div>
        <form onSubmit={savePassword}>
          <div className="form-group">
            <label>Current password</label>
            <input type={showPw ? 'text' : 'password'} value={pw.current} onChange={editPw('current')} autoComplete="current-password" required />
          </div>
          <div className="form-group">
            <label>New password</label>
            <input type={showPw ? 'text' : 'password'} value={pw.next} onChange={editPw('next')} autoComplete="new-password" required />
          </div>
          <div className="form-group">
            <label>Confirm new password</label>
            <input type={showPw ? 'text' : 'password'} value={pw.confirm} onChange={editPw('confirm')} autoComplete="new-password" required />
          </div>
          <label style={{ fontSize: 13, color: '#aaa', display: 'block', marginBottom: 8 }}>
            <input type="checkbox" checked={showPw} onChange={(e) => setShowPw(e.target.checked)} /> Show passwords
          </label>
          {pwMsg && message(pwMsg.ok, pwMsg.text)}
          <button type="submit" className="settings-btn" disabled={savingPw}>
            {savingPw ? 'Changing…' : 'Change password'}
          </button>
        </form>
      </div>

      <div className="settings-card">
        <p style={{ fontSize: 13, color: '#888' }}>To delete your account, please contact the shop.</p>
        <button className="settings-btn-danger" onClick={() => { logout(); navigate('/'); }}>Log out</button>
      </div>
    </div>
  );
};

export default AccountSettings;
