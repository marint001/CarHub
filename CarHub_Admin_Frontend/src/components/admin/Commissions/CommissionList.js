import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { FaHandshake, FaCheck, FaUndo } from 'react-icons/fa';
import { toast } from 'react-toastify';
import LoadingSpinner from '../../common/LoadingSpinner';
import api from '../services/api';
import { useAuth } from '../../../context/AuthContext';
import { money } from '../services/orders';

// Commissions are created by the backend when a referred order is fully paid. Staff only mark them paid.
const CommissionList = () => {
  const isAdmin = useAuth().user?.role === 'admin'; // only Admin pays out commissions
  const [rows, setRows] = useState([]);
  const [status, setStatus] = useState('unpaid');
  const [search, setSearch] = useState('');
  const [loading, setLoading] = useState(true);
  const [myCode, setMyCode] = useState('');

  const load = () => {
    setLoading(true);
    api.get('/api/cars/staff/commissions/', { params: { status: status || undefined, search: search || undefined, page_size: 200 } })
      .then((r) => setRows(r.data.results || r.data))
      .catch(() => toast.error('Failed to load commissions'))
      .finally(() => setLoading(false));
  };

  useEffect(() => {
    api.get('/api/accounts/staff/me/').then((r) => setMyCode(r.data.referral_code)).catch(() => {});
  }, []);

  useEffect(load, [status, search]); // eslint-disable-line react-hooks/exhaustive-deps

  const setPaid = async (row, paid) => {
    const msg = paid ? `Mark ${money(row.amount)} to ${row.referrer_name} as paid?` : 'Mark this commission as unpaid again?';
    if (!window.confirm(msg)) return;
    try {
      await api.patch(`/api/cars/staff/commissions/${row.id}/`, { status: paid ? 'paid' : 'unpaid' });
      toast.success(paid ? 'Marked paid' : 'Marked unpaid');
      load();
    } catch (e) {
      toast.error('Could not update');
    }
  };

  const total = rows.reduce((sum, r) => sum + Number(r.amount), 0);

  return (
    <div className="animate-fade-in">
      <div className="page-header">
        <div>
          <h1 className="page-title">Commissions</h1>
          <p className="page-subtitle">
            Referral payouts, created when a referred order is fully paid.
            {myCode && <> Your own referral code: <strong>{myCode}</strong></>}
          </p>
        </div>
      </div>

      <div className="filter-bar">
        <div className="filter-search">
          <input type="text" placeholder="Search referrer, buyer, code or order #..." value={search}
                 onChange={(e) => setSearch(e.target.value)} />
        </div>
        <div className="filter-select-wrapper">
          <select value={status} onChange={(e) => setStatus(e.target.value)}>
            <option value="unpaid">Unpaid</option>
            <option value="paid">Paid</option>
            <option value="">All</option>
          </select>
        </div>
        <div style={{ alignSelf: 'center', color: 'var(--text-2)' }}>Total shown: <strong>{money(total)}</strong></div>
      </div>

      {loading ? <LoadingSpinner /> : (
        <div className="table-container">
          <table>
            <thead>
              <tr>
                <th>Order</th><th>Referrer</th><th>Buyer</th><th>Code</th><th>Cars price</th>
                <th>%</th><th>Commission</th><th>Status</th><th>Earned</th><th>Paid</th>{isAdmin && <th>Actions</th>}
              </tr>
            </thead>
            <tbody>
              {rows.length ? rows.map((r) => (
                <tr key={r.id}>
                  <td><Link to={`/admin/orders/${r.order}`}>#{r.order}</Link></td>
                  <td>{r.referrer_name}{r.referrer_is_staff && <span className="text-muted"> (staff)</span>}</td>
                  <td>{r.buyer_name}</td>
                  <td>{r.code}</td>
                  <td>{money(r.base_amount)}</td>
                  <td>{Number(r.percent)}%</td>
                  <td className="car-price">{money(r.amount)}</td>
                  <td>
                    <span className="badge" style={r.status === 'paid'
                      ? { background: 'rgba(76,175,80,0.15)', color: '#4CAF50' }
                      : { background: 'rgba(255,167,38,0.15)', color: '#FFA726' }}>
                      {r.status === 'paid' ? 'Paid' : 'Unpaid'}
                    </span>
                  </td>
                  <td>{new Date(r.created_at).toLocaleDateString()}</td>
                  <td>{r.paid_at ? new Date(r.paid_at).toLocaleDateString() : '—'}</td>
                  {isAdmin && <td>
                    {r.status === 'paid' ? (
                      <button className="btn btn-secondary" onClick={() => setPaid(r, false)} title="Undo"><FaUndo /></button>
                    ) : (
                      <button className="btn btn-primary" onClick={() => setPaid(r, true)}><FaCheck /> Mark paid</button>
                    )}
                  </td>}
                </tr>
              )) : (
                <tr>
                  <td colSpan="11" className="empty-state">
                    <FaHandshake className="empty-icon" />
                    <div className="empty-title">No commissions</div>
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
};

export default CommissionList;
