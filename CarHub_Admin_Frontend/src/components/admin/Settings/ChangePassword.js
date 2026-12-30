import React, { useState } from 'react';
import { toast } from 'react-toastify';
import { FaCheckCircle, FaEye, FaEyeSlash, FaLock, FaTimes } from 'react-icons/fa';
import { changeMyPassword } from '../services/users';

const EMPTY = { current: '', new: '', confirm: '' };
const FIELDS = [
  ['current', 'Current Password', 'Enter current password', 'current-password'],
  ['new', 'New Password', 'Enter new password', 'new-password'],
  ['confirm', 'Confirm New Password', 'Confirm new password', 'new-password'],
];

// Changes the password of the person who is logged in. Someone else's password: Users page.
const ChangePassword = () => {
  const [password, setPassword] = useState(EMPTY);
  const [visible, setVisible] = useState({});
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');

  const matches = password.new === password.confirm;

  const submit = async (e) => {
    e.preventDefault();
    if (!matches) {
      setError('The two new passwords are not the same.');
      return;
    }
    setSaving(true);
    setError('');
    try {
      await changeMyPassword(password.current, password.new);
      setPassword(EMPTY);
      toast.success('Password changed. Use the new one next time you log in.');
    } catch (err) {
      setError(err.response?.data?.error || 'The password was not changed. Check your connection and try again.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="settings-card">
      <div className="settings-card-header">
        <FaLock className="settings-icon" />
        <h3>Change Password</h3>
      </div>
      <form onSubmit={submit} className="settings-form">
        <div className="password-strength">
          <span>At least 8 characters, not only numbers, not a common password</span>
        </div>

        {FIELDS.map(([key, label, placeholder, autoComplete]) => (
          <div className="form-group" key={key}>
            <label htmlFor={`password-${key}`}>{label}</label>
            <div className="password-input-wrapper">
              <input
                id={`password-${key}`}
                type={visible[key] ? 'text' : 'password'}
                value={password[key]}
                onChange={(e) => setPassword({ ...password, [key]: e.target.value })}
                placeholder={placeholder}
                autoComplete={autoComplete}
                required
              />
              <button
                type="button"
                className="toggle-password-btn"
                aria-label={visible[key] ? 'Hide password' : 'Show password'}
                onClick={() => setVisible({ ...visible, [key]: !visible[key] })}
              >
                {visible[key] ? <FaEyeSlash /> : <FaEye />}
              </button>
            </div>
          </div>
        ))}

        {password.new && password.confirm && (matches
          ? <div className="password-success"><FaCheckCircle /> Passwords match</div>
          : <div className="password-error"><FaTimes /> Passwords do not match</div>)}
        {error && <div className="password-error" role="alert"><FaTimes /> {error}</div>}

        <button type="submit" className="btn btn-primary" disabled={saving}>
          <FaLock /> {saving ? 'Changing...' : 'Change Password'}
        </button>
      </form>
    </div>
  );
};

export default ChangePassword;
