import React, { useState, useEffect } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { FaPlus, FaBoxOpen } from 'react-icons/fa';
import { toast } from 'react-toastify';
import LoadingSpinner from '../../common/LoadingSpinner';
import { listSuppliers, money } from '../services/purchases';

const SupplierList = () => {
  const navigate = useNavigate();
  const [owing, setOwing] = useState(false);
  const [search, setSearch] = useState('');
  const [data, setData] = useState(null);

  useEffect(() => {
    const t = setTimeout(() => {
      listSuppliers({ owing: owing ? 1 : undefined, search })
        .then(setData)
        .catch(() => toast.error('Failed to load suppliers'));
    }, search ? 300 : 0);
    return () => clearTimeout(t);
  }, [owing, search]);

  return (
    <div className="animate-fade-in">
      <div className="page-header">
        <div>
          <h1 className="page-title">Suppliers</h1>
          <p className="page-subtitle">Who you buy from, and how much you still owe each one</p>
        </div>
        <div className="header-actions">
          <Link to="/admin/data/suppliers/new" className="btn btn-primary"><FaPlus /> Add supplier</Link>
        </div>
      </div>

      <div className="purchase-tabs">
        <button type="button" className={`purchase-tab ${!owing ? 'active' : ''}`} onClick={() => setOwing(false)}>All</button>
        <button type="button" className={`purchase-tab ${owing ? 'active' : ''}`} onClick={() => setOwing(true)}>We owe money</button>
      </div>
      <div className="filter-bar">
        <div className="filter-search">
          <input type="text" placeholder="Search name, contact, phone, email..." value={search} onChange={(e) => setSearch(e.target.value)} />
        </div>
      </div>

      {!data ? <LoadingSpinner /> : (
        <>
          <p className="page-help">{data.count} supplier(s). Total still owed: <strong>{money(data.owed_total)}</strong></p>
          <div className="table-container">
            <table>
              <thead>
                <tr><th>Supplier</th><th>Contact</th><th>Purchases</th><th>Bought</th><th>Paid</th><th>Still owed</th><th>Last purchase</th></tr>
              </thead>
              <tbody>
                {data.results.length ? data.results.map((s) => (
                  <tr key={s.id} className="row-clickable" onClick={() => navigate(`/admin/suppliers/${s.id}`)}>
                    <td><strong>{s.name}</strong>{!s.is_active && <div className="text-muted">Not active</div>}</td>
                    <td>{s.contact_name || '—'}<div className="text-muted">{s.phone}</div></td>
                    <td>{s.purchases}</td>
                    <td>{money(s.bought)}</td>
                    <td>{money(s.paid)}</td>
                    <td>
                      {Number(s.owed) > 0 ? <strong style={{ color: '#FFA726' }}>{money(s.owed)}</strong> : '—'}
                      {Number(s.refund_due) > 0 && <div className="text-muted">Owes you {money(s.refund_due)}</div>}
                    </td>
                    <td>{s.last_purchase ? new Date(s.last_purchase).toLocaleDateString() : '—'}</td>
                  </tr>
                )) : (
                  <tr><td colSpan="7" className="empty-state">
                    <FaBoxOpen className="empty-icon" /><div className="empty-title">No suppliers found</div>
                  </td></tr>
                )}
              </tbody>
            </table>
          </div>
        </>
      )}
    </div>
  );
};

export default SupplierList;
