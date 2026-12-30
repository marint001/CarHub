import React, { useEffect, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { FaArrowLeft, FaKey, FaSave } from 'react-icons/fa';
import { toast } from 'react-toastify';
import LoadingSpinner from '../../common/LoadingSpinner';
import { useAuth } from '../../../context/AuthContext';
import { getUser, listRoles, resetPassword, saveUser } from '../services/users';

const EMPTY = { username: '', password: '', first_name: '', last_name: '', email: '', phone: '', role: null, is_vip: false, is_active: true };
const PASSWORD_HELP = 'At least 8 characters, not only numbers, not a common password and not like the username.';

const errorsFrom = (err) => {
  const d = err.response?.data;
  if (d && typeof d === 'object') return Object.fromEntries(Object.entries(d).map(([k, v]) => [k, [].concat(v).join(' ')]));
  return { detail: err.response ? `Save failed (error ${err.response.status}).` : 'Could not reach the server. Try again.' };
};

// /admin/users/new and /admin/users/:id
const UserForm = () => {
  const { id } = useParams();
  const navigate = useNavigate();
  const { user: me } = useAuth();
  const [roles, setRoles] = useState([]);
  const [saved, setSaved] = useState(null); // the user as stored on the server
  const [values, setValues] = useState(EMPTY);
  const [errors, setErrors] = useState({});
  const [saving, setSaving] = useState(false);
  const [newPassword, setNewPassword] = useState('');
  const [passwordError, setPasswordError] = useState('');

  const show = (u) => {
    setSaved(u);
    setValues(Object.fromEntries(Object.keys(EMPTY).map((k) => [k, u[k] ?? ''])));
  };

  useEffect(() => { listRoles().then(setRoles).catch(() => toast.error('Failed to load the roles')); }, []);

  useEffect(() => {
    setErrors({});
    setNewPassword('');
    setPasswordError('');
    if (!id) { setSaved(null); setValues(EMPTY); return; }
    getUser(id).then(show).catch(() => { toast.error('User not found'); navigate('/admin/users'); });
  }, [id]); // eslint-disable-line react-hooks/exhaustive-deps

  if (id && String(saved?.id) !== String(id)) return <LoadingSpinner />;

  const isMe = !!saved && saved.id === me?.id;
  const locked = !!saved?.is_superuser && !me?.is_superuser; // the server refuses this too
  const isCustomer = values.role === '';

  const set = (name, value) => {
    setValues((v) => ({ ...v, [name]: value }));
    setErrors((e) => ({ ...e, [name]: '', detail: '' }));
  };

  const submit = async (e) => {
    e.preventDefault();
    if (values.role === null) { setErrors({ role: 'Choose a role.' }); return; }
    if (saved?.is_active && !values.is_active
      && !window.confirm(`Deactivate ${saved.username}? They can no longer log in. Their orders and history stay.`)) return;
    const { username, password, role, phone, is_vip: isVip, ...body } = values;
    if (!id) Object.assign(body, { username, password });
    if (role !== 'none') body.role = role; // 'none' = nobody chose a role yet
    if (isCustomer) Object.assign(body, { phone, is_vip: isVip });
    setSaving(true);
    try {
      const u = await saveUser(id, body);
      toast.success(id ? 'Saved' : `${u.username} created`);
      setErrors({});
      if (id) show(u); else navigate('/admin/users');
    } catch (err) {
      setErrors(errorsFrom(err));
    } finally {
      setSaving(false);
    }
  };

  const submitPassword = async (e) => {
    e.preventDefault();
    setSaving(true);
    try {
      toast.success((await resetPassword(id, newPassword)).message);
      setNewPassword('');
      setPasswordError('');
      setSaved((s) => ({ ...s, has_password: true }));
    } catch (err) {
      const d = errorsFrom(err);
      setPasswordError(d.password || d.detail);
    } finally {
      setSaving(false);
    }
  };

  const input = (name, label, props = {}) => (
    <div className="form-group">
      <label htmlFor={`user-${name}`}>{label}{props.required && <span className="required"> *</span>}</label>
      <input id={`user-${name}`} type="text" value={values[name]} className={errors[name] ? 'error' : ''}
             onChange={(e) => set(name, e.target.value)} {...props} />
      {errors[name] && <span className="error-message">{errors[name]}</span>}
    </div>
  );

  return (
    <div className="animate-fade-in">
      <div className="page-header">
        <div>
          <button type="button" onClick={() => navigate('/admin/users')} className="btn-back"><FaArrowLeft /> All users</button>
          <h1 className="page-title">{id ? saved.username : 'Add user'}</h1>
          {saved && <p className="page-subtitle">Joined {new Date(saved.date_joined).toLocaleDateString()}{isMe && ' · this is you'}</p>}
        </div>
      </div>

      {locked && <p className="page-help">This is a main administrator (superuser). Only another main administrator can change it.</p>}

      <form onSubmit={submit}>
        <fieldset disabled={locked || saving} style={{ border: 'none', padding: 0, margin: 0 }}>
          <div className="form-section">
            <h3 className="form-section-title">Account</h3>
            {errors.detail && <div className="error-message" style={{ marginBottom: 12 }}>{errors.detail}</div>}
            {!id && (
              <div className="form-row">
                {input('username', 'Username (used to log in)', { required: true, maxLength: 150, autoComplete: 'off' })}
                {input('password', 'Password', { required: true, type: 'password', autoComplete: 'new-password' })}
              </div>
            )}
            {!id && <p className="page-help">{PASSWORD_HELP}</p>}
            <div className="form-row">
              {input('first_name', 'First name', { maxLength: 150 })}
              {input('last_name', 'Last name', { maxLength: 150 })}
              {input('email', 'Email', { type: 'email' })}
              {isCustomer && input('phone', 'Phone', { maxLength: 20 })}
            </div>
          </div>

          <div className="form-section">
            <h3 className="form-section-title">Role</h3>
            {[...roles, { slug: '', name: 'Customer', description: 'Can only use the website, not this dashboard' }].map((r) => (
              <div key={r.slug || 'customer'} style={{ marginBottom: 10 }}>
                <label className="checkbox-line">
                  <input type="radio" name="role" checked={values.role === r.slug} onChange={() => set('role', r.slug)}
                         disabled={isMe || saved?.is_superuser} />
                  <span><strong>{r.name}</strong>{r.description && ` — ${r.description}`}</span>
                </label>
              </div>
            ))}
            <small>What each role may do: <Link to="/admin/roles">Roles</Link></small>
            {values.role === 'none' && <p className="page-help">This staff account has no role yet, so it cannot open anything. Choose one.</p>}
            {isMe && <small>You cannot change your own role or deactivate yourself.</small>}
            {errors.role && <span className="error-message">{errors.role}</span>}
            {isCustomer && (
              <label className="checkbox-line" style={{ marginTop: 8 }}>
                <input type="checkbox" checked={values.is_vip} onChange={(e) => set('is_vip', e.target.checked)} />
                VIP customer (sees and pays VIP prices)
              </label>
            )}
          </div>

          {id && (
            <div className="form-section">
              <h3 className="form-section-title">Access</h3>
              <label className="checkbox-line">
                <input type="checkbox" checked={values.is_active} disabled={isMe} onChange={(e) => set('is_active', e.target.checked)} />
                Active (can log in). Untick to deactivate; nothing is deleted.
              </label>
            </div>
          )}

          <div className="form-actions">
            <button type="button" className="btn btn-secondary" onClick={() => navigate('/admin/users')}>Cancel</button>
            <button type="submit" className="btn btn-primary"><FaSave /> {saving ? 'Saving...' : 'Save'}</button>
          </div>
        </fieldset>
      </form>

      {id && !locked && (
        <form className="form-section" onSubmit={submitPassword} style={{ marginTop: 20 }}>
          <h3 className="form-section-title">Reset password</h3>
          {!saved.has_password && <p className="page-help">This account has no password yet, so it cannot log in on the website.</p>}
          <div className="form-group">
            <label htmlFor="user-new-password">New password</label>
            <input id="user-new-password" type="password" autoComplete="new-password" required value={newPassword}
                   onChange={(e) => { setNewPassword(e.target.value); setPasswordError(''); }} />
            <small>{PASSWORD_HELP} Tell the user the new password yourself.</small>
            {passwordError && <span className="error-message">{passwordError}</span>}
          </div>
          <button type="submit" className="btn btn-secondary" disabled={saving} style={{ marginTop: 10 }}><FaKey /> Set new password</button>
        </form>
      )}
    </div>
  );
};

export default UserForm;
