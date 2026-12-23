import React, { useState, useEffect } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { FaPlus, FaBoxOpen } from 'react-icons/fa';
import { toast } from 'react-toastify';
import LoadingSpinner from '../../common/LoadingSpinner';
import { listPurchases, money, STATUS_LABEL, STATUS_BADGE, PAYMENT_LABEL, PAYMENT_BADGE } from '../services/purchases';

const TABS = [
  { value: '', label: 'All' },
  { value: 'unpaid', label: 'Unpaid' },
  { value: 'partly_paid', label: 'Part paid' },
  { value: 'paid', label: 'Paid' },
  { value: 'refund_due', label: 'Supplier owes refund' },
];

const PurchaseList = () => {
  const navigate = useNavigate();
  const [params, setParams] = useSearchParams();
  const payment = params.get('payment') || '';
  const status = params.get('status') || '';
  const page = parseInt(params.get('page') || '1', 10);
  const [search, setSearch] = useState('');
  const [data, setData] = useState(null);

  const setParam = (key, value) => {
    const next = new URLSearchParams(params);
    if (value) next.set(key, value); else next.delete(key);
    if (key !== 'page') next.delete('page');
    setParams(next);
  };

  useEffect(() => {
    const t = setTimeout(() => {
      listPurchases({ payment, status, page, search })
        .then(setData)
        .catch(() => toast.error('Failed to load purchases'));
    }, search ? 300 : 0);
    return () => clearTimeout(t);
  }, [payment, status, page, search]);

  const pages = data ? Math.max(1, Math.ceil(data.count / data.page_size)) : 1;

  return (
    <div className="animate-fade-in">
      <div className="page-header">
        <div>
          <h1 className="page-title">Purchases</h1>
          <p className="page-subtitle">Cars and accessories bought from suppliers, and what you still owe them</p>
        </div>
        <div className="header-actions">
          <Link to="/admin/purchases/new" className="btn btn-primary"><FaPlus /> New purchase</Link>
        </div>
      </div>

      <div className="purchase-tabs">
        {TABS.map((t) => (
          <button key={t.value} type="button" className={`purchase-tab ${payment === t.value ? 'active' : ''}`}
            onClick={() => setParam('payment', t.value)}>{t.label}</button>
        ))}
      </div>

      <div className="filter-bar">
        <div className="filter-search">
          <input type="text" placeholder="Search supplier, car, accessory, VIN or purchase #..." value={search}
            onChange={(e) => { setSearch(e.target.value); setParam('page', ''); }} />
        </div>
        <div className="filter-select-wrapper">
          <select value={status} onChange={(e) => setParam('status', e.target.value)}>
            <option value="">Received or not: all</option>
            {Object.entries(STATUS_LABEL).map(([v, l]) => <option key={v} value={v}>{l}</option>)}
          </select>
        </div>
      </div>

      {!data ? <LoadingSpinner /> : (
        <>
          <p className="page-help">
            {data.count} purchase(s). Still owed to suppliers for these: <strong>{money(data.owed_total)}</strong>
          </p>
          <div className="table-container">
            <table>
              <thead>
                <tr><th>#</th><th>Date</th><th>Supplier</th><th>What</th><th>Total</th><th>Paid</th><th>Still owed</th><th>Stock</th><th>Payment</th></tr>
              </thead>
              <tbody>
                {data.results.length ? data.results.map((p) => (
                  <tr key={p.id} className="row-clickable" onClick={() => navigate(`/admin/purchases/${p.id}`)}>
                    <td>#{p.id}</td>
                    <td>{new Date(p.created_at).toLocaleDateString()}</td>
                    <td>{p.supplier_name}</td>
                    <td className="purchase-what">{p.summary}</td>
                    <td className="car-price">{money(p.total)}</td>
                    <td>{money(p.paid)}</td>
                    <td>{Number(p.balance_due) > 0 ? <strong>{money(p.balance_due)}</strong> : '—'}</td>
                    <td><span className={`badge ${STATUS_BADGE[p.status]}`}>{p.status_label}</span></td>
                    <td>{PAYMENT_BADGE[p.payment_status]
                      ? <span className={`badge ${PAYMENT_BADGE[p.payment_status]}`}>{PAYMENT_LABEL[p.payment_status]}</span>
                      : '—'}</td>
                  </tr>
                )) : (
                  <tr><td colSpan="9" className="empty-state">
                    <FaBoxOpen className="empty-icon" />
                    <div className="empty-title">No purchases found</div>
                  </td></tr>
                )}
              </tbody>
            </table>
          </div>
          {pages > 1 && (
            <div className="wizard-nav">
              <button type="button" className="btn btn-secondary" disabled={page <= 1} onClick={() => setParam('page', String(page - 1))}>Previous</button>
              <span style={{ color: 'var(--text-3)' }}>Page {page} of {pages}</span>
              <button type="button" className="btn btn-secondary" disabled={page >= pages} onClick={() => setParam('page', String(page + 1))}>Next</button>
            </div>
          )}
        </>
      )}
    </div>
  );
};

export default PurchaseList;
