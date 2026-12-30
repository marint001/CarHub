import React, { useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { FaCopy, FaLock, FaPlus, FaTrash } from 'react-icons/fa';
import { toast } from 'react-toastify';
import LoadingSpinner from '../../common/LoadingSpinner';
import ConfirmDialog from '../../common/ConfirmDialog';
import { deleteRole, listAreas, listRoles } from '../services/users';

const RoleList = () => {
  const navigate = useNavigate();
  const [roles, setRoles] = useState(null);
  const [areas, setAreas] = useState([]);
  const [deleting, setDeleting] = useState(null);

  const load = () => Promise.all([listRoles(), listAreas()])
    .then(([r, a]) => { setRoles(r); setAreas(a); })
    .catch(() => toast.error('Failed to load the roles'));

  useEffect(() => { load(); }, []);

  const confirmDelete = async () => {
    const role = deleting;
    setDeleting(null);
    try {
      await deleteRole(role.id);
      toast.success(`${role.name} deleted`);
      load();
    } catch (err) {
      toast.error([].concat(err.response?.data?.detail || 'Could not delete').join(' '));
    }
  };

  if (!roles) return <LoadingSpinner />;

  const names = (role, level) => areas.filter((a) => role.access[a.key] === level).map((a) => a.label).join(', ');

  return (
    <div className="animate-fade-in">
      <div className="page-header">
        <div>
          <h1 className="page-title">Roles</h1>
          <p className="page-subtitle">What each group of staff may see and change</p>
        </div>
        <div className="header-actions">
          <Link to="/admin/users" className="btn btn-secondary">Users</Link>
          <Link to="/admin/roles/new" className="btn btn-primary"><FaPlus /> Add role</Link>
        </div>
      </div>
      <p className="page-help">Give a person a role on the Users page. A change here works for everybody with that role as soon as they open or reload a page.</p>

      <div className="table-container">
        <table>
          <thead><tr><th>Role</th><th>May change</th><th>May only look at</th><th>People</th><th>Actions</th></tr></thead>
          <tbody>
            {roles.map((r) => (
              <tr key={r.id} className="row-clickable" onClick={() => navigate(`/admin/roles/${r.id}`)}>
                <td>
                  <Link to={`/admin/roles/${r.id}`} onClick={(e) => e.stopPropagation()}><strong>{r.name}</strong></Link>
                  {r.is_locked && <FaLock title="Cannot be changed" style={{ marginLeft: 8, opacity: 0.6 }} />}
                  {r.description && <div className="text-muted">{r.description}</div>}
                </td>
                <td>{r.is_locked ? 'Everything, including users and roles' : names(r, 'edit') || '—'}</td>
                <td>{r.is_locked ? '—' : names(r, 'view') || '—'}</td>
                <td>{r.people}</td>
                <td onClick={(e) => e.stopPropagation()}>
                  <div className="action-btns">
                    <Link to={`/admin/roles/new?copy=${r.id}`} className="action-btn edit" title="Make a copy"><FaCopy /></Link>
                    {!r.is_locked && (
                      <button type="button" className="action-btn delete" title="Delete" onClick={() => setDeleting(r)}><FaTrash /></button>
                    )}
                  </div>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      <ConfirmDialog
        open={!!deleting}
        onClose={() => setDeleting(null)}
        onConfirm={confirmDelete}
        title="Delete role"
        message={`Delete the role "${deleting?.name}"? This only works when nobody has it any more.`}
      />
    </div>
  );
};

export default RoleList;
