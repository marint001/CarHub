import React, { useEffect, useState } from 'react';
import { toast } from 'react-toastify';
import { FaEnvelope, FaSave, FaTimes, FaUser } from 'react-icons/fa';
import { useAuth } from '../../../context/AuthContext';
import { roleLabel } from '../access';
import { getMyProfile, saveMyProfile } from '../services/users';

const FIELDS = [
  ['first_name', 'First name', FaUser, 'text', 'given-name', 150],
  ['last_name', 'Last name', FaUser, 'text', 'family-name', 150],
  ['email', 'Email', FaEnvelope, 'email', 'email', 254],
];
const pick = (me) => Object.fromEntries(FIELDS.map(([key]) => [key, me[key] || '']));

// Name and email of the person who is logged in, saved on the server.
const ProfileCard = () => {
  const { user, updateUser } = useAuth();
  const [profile, setProfile] = useState(null); // null = not loaded yet
  const [errors, setErrors] = useState({});
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    getMyProfile()
      .then((me) => setProfile(pick(me)))
      .catch(() => setErrors({ detail: 'Your profile could not be loaded. Reload the page to try again.' }));
  }, []);

  const submit = async (e) => {
    e.preventDefault();
    setSaving(true);
    setErrors({});
    try {
      const me = await saveMyProfile(profile);
      setProfile(pick(me));
      updateUser(me); // the name in the top bar
      toast.success('Profile saved');
    } catch (err) {
      const data = err.response?.data;
      setErrors(err.response?.status === 400 && data ? data
        : { detail: data?.detail || 'Not saved. Check your connection and try again.' });
    } finally {
      setSaving(false);
    }
  };

  const name = user?.name || user?.username || '';
  const initials = name.split(' ').filter(Boolean).map((n) => n[0]).join('').toUpperCase().slice(0, 2);

  return (
    <div className="settings-card">
      <div className="settings-card-header">
        <FaUser className="settings-icon" />
        <h3>Profile</h3>
      </div>
      <form onSubmit={submit} className="settings-form">
        <div className="profile-avatar">
          <div className="avatar-circle">{initials}</div>
          <div className="avatar-info">
            <span className="avatar-name">{name}</span>
            <span className="avatar-role">{roleLabel(user?.role)} · logs in as {user?.username}</span>
          </div>
        </div>

        {FIELDS.map(([key, label, Icon, type, autoComplete, maxLength]) => (
          <div className="form-group" key={key}>
            <label htmlFor={`profile-${key}`}><Icon className="label-icon" /> {label}</label>
            <input
              id={`profile-${key}`}
              type={type}
              value={profile?.[key] ?? ''}
              onChange={(e) => setProfile({ ...profile, [key]: e.target.value })}
              autoComplete={autoComplete}
              maxLength={maxLength}
              disabled={!profile}
            />
            {errors[key] && <div className="password-error" role="alert"><FaTimes /> {[].concat(errors[key]).join(' ')}</div>}
          </div>
        ))}
        {errors.detail && <div className="password-error" role="alert"><FaTimes /> {errors.detail}</div>}

        <button type="submit" className="btn btn-primary" disabled={!profile || saving}>
          <FaSave /> {saving ? 'Saving...' : 'Save profile'}
        </button>
      </form>
    </div>
  );
};

export default ProfileCard;
