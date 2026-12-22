import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { FaShieldAlt, FaCheck, FaTimes } from 'react-icons/fa';
import { toast } from 'react-toastify';
import LoadingSpinner from '../../common/LoadingSpinner';
import api from '../services/api';
import { money, statusLabel } from '../services/orders';
import { getOptions } from '../services/crud';

// Claims are opened from Customer cars (shield button). Approving one creates a free repair job.
const WarrantyClaims = () => {
  const [claims, setClaims] = useState([]);
  const [status, setStatus] = useState('open');
  const [loading, setLoading] = useState(true);
  const [suppliers, setSuppliers] = useState([]);
  const [deciding, setDeciding] = useState(null); // {id, approve, note, covered_by, supplier}

  const load = () => {
    setLoading(true);
    api.get('/api/cars/staff/warranty-claims/', { params: { status: status || undefined, page_size: 50 } })
      .then((r) => setClaims(r.data.results)).catch(() => toast.error('Failed to load claims')).finally(() => setLoading(false));
  };
  useEffect(load, [status]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => { getOptions('suppliers').then(setSuppliers).catch(() => {}); }, []);

  const decide = async (e) => {
    e.preventDefault();
    try {
      const r = (await api.post(`/api/cars/staff/warranty-claims/${deciding.id}/decide/`, deciding)).data;
      toast.success(r.status === 'approved' ? `Approved: repair job #${r.job} created` : 'Rejected');
      setDeciding(null);
      load();
    } catch (err) {
      toast.error(err.response?.data?.error || 'Could not save the decision');
    }
  };

  return (
    <div className="animate-fade-in">
      <div className="page-header">
        <div>
          <h1 className="page-title">Warranty claims</h1>
          <p className="page-subtitle">Open a claim from Customer cars. Approved claims become repair jobs the customer does not pay for.</p>
        </div>
      </div>

      {deciding && (
        <form className="form-section" onSubmit={decide} style={{ marginBottom: 20 }}>
          <h3 className="form-section-title">{deciding.approve ? 'Approve' : 'Reject'} claim #{deciding.id}</h3>
          <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
            {deciding.approve && (
              <>
                <select value={deciding.covered_by} onChange={(e) => setDeciding({ ...deciding, covered_by: e.target.value })}>
                  <option value="shop">Shop pays the repair</option><option value="supplier">Supplier / factory pays</option>
                </select>
                {deciding.covered_by === 'supplier' && (
                  <select required value={deciding.supplier} onChange={(e) => setDeciding({ ...deciding, supplier: e.target.value })}>
                    <option value="">Choose the supplier...</option>
                    {suppliers.map((s) => <option key={s.id} value={s.id}>{s.label}</option>)}
                  </select>
                )}
              </>
            )}
            <input placeholder={deciding.approve ? 'Note (optional)' : 'Reason (e.g. wear and tear)'} value={deciding.note}
                   onChange={(e) => setDeciding({ ...deciding, note: e.target.value })} style={{ minWidth: 280 }} />
            <button type="submit" className={`btn ${deciding.approve ? 'btn-primary' : 'btn-danger'}`}>{deciding.approve ? 'Approve' : 'Reject'}</button>
            <button type="button" className="btn btn-secondary" onClick={() => setDeciding(null)}>Cancel</button>
          </div>
        </form>
      )}

      <div className="filter-bar">
        <div className="filter-select-wrapper">
          <select value={status} onChange={(e) => setStatus(e.target.value)}>
            <option value="open">Open</option><option value="approved">Approved</option>
            <option value="rejected">Rejected</option><option value="">All</option>
          </select>
        </div>
      </div>

      {loading ? <LoadingSpinner /> : (
        <div className="table-container">
          <table>
            <thead><tr><th>Claim</th><th>Date</th><th>Customer</th><th>Car</th><th>Problem</th><th>Status</th><th>Paid by</th><th>Repair</th><th>Actions</th></tr></thead>
            <tbody>
              {claims.length ? claims.map((c) => (
                <tr key={c.id}>
                  <td>#{c.id}</td>
                  <td>{new Date(c.created_at).toLocaleDateString()}</td>
                  <td>{c.customer_name}</td>
                  <td>{c.car_label}</td>
                  <td>{c.problem}{c.decision_note && <div className="text-muted">{c.decision_note}</div>}</td>
                  <td>{statusLabel(c.status)}</td>
                  <td>{c.status === 'approved' ? (c.covered_by === 'supplier' ? c.supplier_name : 'Shop') : '—'}</td>
                  <td>{c.job ? <><Link to={`/admin/service/${c.job}`}>Job #{c.job}</Link> · {statusLabel(c.job_status)}<div className="text-muted">cost {money(c.repair_cost)}</div></> : '—'}</td>
                  <td>
                    {c.status === 'open' && (
                      <div className="action-btns">
                        <button className="action-btn view" title="Approve" onClick={() => setDeciding({ id: c.id, approve: true, note: '', covered_by: 'shop', supplier: '' })}><FaCheck /></button>
                        <button className="action-btn delete" title="Reject" onClick={() => setDeciding({ id: c.id, approve: false, note: '' })}><FaTimes /></button>
                      </div>
                    )}
                  </td>
                </tr>
              )) : <tr><td colSpan="9" className="empty-state"><FaShieldAlt className="empty-icon" /><div className="empty-title">No claims</div></td></tr>}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
};

export default WarrantyClaims;
