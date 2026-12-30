import React, { useEffect, useState } from 'react';
import { useNavigate, useParams, useSearchParams } from 'react-router-dom';
import { FaArrowLeft, FaSave } from 'react-icons/fa';
import { toast } from 'react-toastify';
import LoadingSpinner from '../../common/LoadingSpinner';
import { getRole, listAreas, saveRole } from '../services/users';

const LEVELS = [['', 'No access'], ['view', 'View'], ['edit', 'Edit']];

// /admin/roles/new, /admin/roles/new?copy=<id> and /admin/roles/:id
const RoleForm = () => {
  const { id } = useParams();
  const [searchParams] = useSearchParams();
  const copy = searchParams.get('copy');
  const navigate = useNavigate();
  const [areas, setAreas] = useState(null); // [{key, label, help, levels}]
  const [role, setRole] = useState({ name: '', description: '', access: {} });
  const [errors, setErrors] = useState({});
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    const source = id || copy;
    Promise.all([listAreas(), source ? getRole(source) : null])
      .then(([a, r]) => {
        if (r) setRole(id ? r : { name: `${r.name} (copy)`, description: '', access: r.access });
        else setRole({ name: '', description: '', access: {} });
        setAreas(a);
      })
      .catch(() => { toast.error('Role not found'); navigate('/admin/roles'); });
  }, [id, copy]); // eslint-disable-line react-hooks/exhaustive-deps

  if (!areas) return <LoadingSpinner />;

  const set = (name) => (e) => {
    setRole({ ...role, [name]: e.target.value });
    setErrors({ ...errors, [name]: '' });
  };
  const setLevel = (key, level) => setRole((r) => ({ ...r, access: { ...r.access, [key]: level } }));
  // "all" for a whole column; an area without that level keeps what it has
  const setAll = (level) => setRole((r) => ({
    ...r, access: Object.fromEntries(areas.map((a) => [a.key, !level || a.levels.includes(level) ? level : r.access[a.key] || ''])),
  }));

  const submit = async (e) => {
    e.preventDefault();
    setSaving(true);
    try {
      await saveRole(id, { name: role.name, description: role.description, access: role.access });
      toast.success('Role saved');
      navigate('/admin/roles');
    } catch (err) {
      const d = err.response?.data;
      setErrors(d && typeof d === 'object'
        ? Object.fromEntries(Object.entries(d).map(([k, v]) => [k, [].concat(v).join(' ')]))
        : { detail: 'Could not save. Try again.' });
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="animate-fade-in">
      <div className="page-header">
        <div>
          <button type="button" onClick={() => navigate('/admin/roles')} className="btn-back"><FaArrowLeft /> All roles</button>
          <h1 className="page-title">{id ? role.name || 'Role' : 'Add role'}</h1>
          {id && <p className="page-subtitle">{role.people} user(s) have this role</p>}
        </div>
      </div>
      {role.is_locked && <p className="page-help">Admin always has full access, so nobody can lock the shop out. It cannot be changed.</p>}

      <form onSubmit={submit}>
        <fieldset disabled={role.is_locked || saving} style={{ border: 'none', padding: 0, margin: 0 }}>
          {errors.detail && <div className="error-message" style={{ marginBottom: 12 }}>{errors.detail}</div>}
          <div className="form-section">
            <h3 className="form-section-title">Name</h3>
            <div className="form-row">
              <div className="form-group">
                <label htmlFor="role-name">Role name <span className="required">*</span></label>
                <input id="role-name" type="text" required maxLength={60} placeholder="For example: Mechanic"
                       value={role.name} onChange={set('name')} className={errors.name ? 'error' : ''} />
                {errors.name && <span className="error-message">{errors.name}</span>}
              </div>
              <div className="form-group">
                <label htmlFor="role-description">Short description</label>
                <input id="role-description" type="text" maxLength={200} placeholder="Shown when you choose a role for a user"
                       value={role.description} onChange={set('description')} />
                {errors.description && <span className="error-message">{errors.description}</span>}
              </div>
            </div>
          </div>

          <div className="form-section">
            <h3 className="form-section-title">What this role may do</h3>
            {errors.access && <div className="error-message" style={{ marginBottom: 12 }}>{errors.access}</div>}
            <div className="table-container">
              <table className="role-table">
                <thead>
                  <tr>
                    <th>Part of the dashboard</th>
                    {LEVELS.map(([level, label]) => (
                      <th key={level}>{label}<br />
                        <button type="button" className="btn-filter-clear" onClick={() => setAll(level)}>all</button></th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {areas.map((a) => (
                    <tr key={a.key}>
                      <td><strong>{a.label}</strong><div className="text-muted">{a.help}</div></td>
                      {LEVELS.map(([level, label]) => (
                        <td key={level}>
                          {!level || a.levels.includes(level) ? (
                            <input type="radio" name={`area-${a.key}`} aria-label={`${a.label}: ${label}`}
                                   checked={(role.access[a.key] || '') === level} onChange={() => setLevel(a.key, level)} />
                          ) : '—'}
                        </td>
                      ))}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <small>
              Every role also sees the dashboard page and their own profile. Users and roles are for Admin only.
              A role that works with orders, service or purchases can still pick from the lists it needs (cars, brands, accessories),
              even when those pages are set to "No access".
            </small>
          </div>

          <div className="form-actions">
            <button type="button" className="btn btn-secondary" onClick={() => navigate('/admin/roles')}>Cancel</button>
            {!role.is_locked && <button type="submit" className="btn btn-primary"><FaSave /> {saving ? 'Saving...' : 'Save role'}</button>}
          </div>
        </fieldset>
      </form>
    </div>
  );
};

export default RoleForm;
