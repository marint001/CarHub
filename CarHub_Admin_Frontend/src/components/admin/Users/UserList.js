import React, { useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { FaPlus, FaUsers } from 'react-icons/fa';
import { toast } from 'react-toastify';
import LoadingSpinner from '../../common/LoadingSpinner';
import { listUsers } from '../services/users';
import { roleLabel } from '../access';

const TABS = [
  ['Staff', { type: 'staff' }],
  ['Customers', { type: 'customer' }],
  ['Deactivated', { active: 0 }],
];
const ROLE_COLORS = {
  admin: ['rgba(171,71,188,0.15)', '#AB47BC'], sales: ['rgba(66,165,245,0.15)', '#42A5F5'],
  stock: ['rgba(76,175,80,0.15)', '#4CAF50'], none: ['rgba(255,167,38,0.15)', '#FFA726'],
};
const CUSTOM = ['rgba(38,166,154,0.15)', '#26A69A']; // a role made on the Roles page
const GREY = ['rgba(136,136,136,0.15)', '#888'];
const Badge = ({ colors, children }) => <span className="badge" style={{ background: colors[0], color: colors[1] }}>{children}</span>;

const UserList = () => {
  const navigate = useNavigate();
  const [tab, setTab] = useState(0);
  const [search, setSearch] = useState('');
  const [page, setPage] = useState(1);
  const [data, setData] = useState(null);

  useEffect(() => {
    let current = true; // ignore a slow answer for a tab or search that is no longer shown
    const t = setTimeout(() => {
      listUsers({ ...TABS[tab][1], search: search || undefined, page })
        .then((d) => { if (current) setData(d); })
        .catch(() => { if (current) toast.error('Failed to load users'); });
    }, search ? 300 : 0);
    return () => { current = false; clearTimeout(t); };
  }, [tab, search, page]);

  const pages = data ? Math.max(1, Math.ceil(data.count / 20)) : 1;

  return (
    <div className="animate-fade-in">
      <div className="page-header">
        <div>
          <h1 className="page-title">Users</h1>
          <p className="page-subtitle">Staff accounts with their role, and customers</p>
        </div>
        <div className="header-actions">
          <Link to="/admin/roles" className="btn btn-secondary">Roles</Link>
          <Link to="/admin/users/new" className="btn btn-primary"><FaPlus /> Add user</Link>
        </div>
      </div>

      <div className="purchase-tabs">
        {TABS.map(([label], i) => (
          <button key={label} type="button" className={`purchase-tab ${tab === i ? 'active' : ''}`}
                  onClick={() => { setTab(i); setPage(1); setData(null); }}>{label}</button>
        ))}
      </div>
      <div className="filter-bar">
        <div className="filter-search">
          <input type="text" placeholder="Search username, name, email, phone..." value={search}
                 onChange={(e) => { setSearch(e.target.value); setPage(1); }} />
        </div>
      </div>

      {!data ? <LoadingSpinner /> : (
        <>
          <div className="table-container">
            <table>
              <thead><tr><th>Username</th><th>Name</th><th>Contact</th><th>Role</th><th>Status</th><th>Last login</th></tr></thead>
              <tbody>
                {data.results.length ? data.results.map((u) => (
                  <tr key={u.id} className="row-clickable" onClick={() => navigate(`/admin/users/${u.id}`)}>
                    <td><Link to={`/admin/users/${u.id}`} onClick={(e) => e.stopPropagation()}><strong>{u.username}</strong></Link></td>
                    <td>{`${u.first_name} ${u.last_name}`.trim() || '—'}</td>
                    <td>{u.email || u.phone || '—'}{u.email && u.phone && <div className="text-muted">{u.phone}</div>}</td>
                    <td>
                      <Badge colors={ROLE_COLORS[u.role] || (u.role ? CUSTOM : GREY)}>{roleLabel(u)}</Badge>{' '}
                      {u.is_vip && <Badge colors={['rgba(255,215,0,0.15)', '#D4A800']}>VIP</Badge>}
                    </td>
                    <td>
                      {u.is_active ? 'Active' : <Badge colors={['rgba(239,83,80,0.15)', '#EF5350']}>Deactivated</Badge>}
                      {!u.has_password && <div className="text-muted">No password yet</div>}
                    </td>
                    <td>{u.last_login ? new Date(u.last_login).toLocaleString() : '—'}</td>
                  </tr>
                )) : (
                  <tr><td colSpan="6" className="empty-state"><FaUsers className="empty-icon" /><div className="empty-title">No users found</div></td></tr>
                )}
              </tbody>
            </table>
          </div>
          {pages > 1 && (
            <div style={{ display: 'flex', gap: 12, alignItems: 'center', justifyContent: 'center', marginTop: 16 }}>
              <button type="button" className="btn btn-secondary" disabled={page <= 1} onClick={() => setPage(page - 1)}>Previous</button>
              <span>Page {page} of {pages}</span>
              <button type="button" className="btn btn-secondary" disabled={page >= pages} onClick={() => setPage(page + 1)}>Next</button>
            </div>
          )}
        </>
      )}
    </div>
  );
};

export default UserList;
