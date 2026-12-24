import React, { useState, useEffect, useCallback } from 'react';
import { Link } from 'react-router-dom';
import { FaPlus, FaEdit, FaTrash, FaCar } from 'react-icons/fa';
import { toast } from 'react-toastify';
import LoadingSpinner from '../../common/LoadingSpinner';
import ConfirmDialog from '../../common/ConfirmDialog';
import { listUnits, deleteUnit, getUnitChoices } from '../services/units';

const STATUS_COLOR = { available: '#4CAF50', reserved: '#FFA726', sold: '#EF5350', on_order: '#42A5F5' };

const UnitList = () => {
  const [units, setUnits] = useState([]);
  const [choices, setChoices] = useState(null);
  const [status, setStatus] = useState('');
  const [search, setSearch] = useState('');
  const [loading, setLoading] = useState(true);
  const [del, setDel] = useState({ open: false, id: null });

  useEffect(() => { getUnitChoices().then(setChoices).catch(() => {}); }, []);

  const load = useCallback(() => {
    setLoading(true);
    listUnits({ status, search })
      .then(setUnits)
      .catch(() => toast.error('Failed to load units'))
      .finally(() => setLoading(false));
  }, [status, search]);
  useEffect(() => { load(); }, [load]);

  const confirmDelete = async () => {
    try { await deleteUnit(del.id); toast.success('Deleted'); load(); }
    catch (err) { toast.error(err.response?.data?.detail || 'Could not delete'); }
    setDel({ open: false, id: null });
  };

  return (
    <div className="animate-fade-in">
      <div className="page-header">
        <div>
          <h1 className="page-title">Cars in stock</h1>
          <p className="page-subtitle">Each physical new car, in stock or on order. New stock comes in through a purchase.</p>
        </div>
        <div className="header-actions wizard-next-links">
          <Link to="/admin/units/new" className="btn btn-secondary" title="Only for a single car, e.g. a factory order typed in for a customer">Add by hand</Link>
          <Link to="/admin/purchases/new" className="btn btn-primary"><FaPlus /> New purchase</Link>
        </div>
      </div>

      <div className="filter-bar">
        <div className="filter-search">
          <input type="text" placeholder="Search code, VIN, model..." value={search} onChange={(e) => setSearch(e.target.value)} />
        </div>
        <div className="filter-select-wrapper">
          <select value={status} onChange={(e) => setStatus(e.target.value)}>
            <option value="">All statuses</option>
            {choices?.statuses.map((s) => <option key={s.value} value={s.value}>{s.label}</option>)}
          </select>
        </div>
      </div>

      {loading ? <LoadingSpinner /> : (
        <div className="table-container">
          <table>
            <thead><tr><th>Code</th><th>Car</th><th>Color</th><th>Source</th><th>Status</th><th>VIN</th><th>Actions</th></tr></thead>
            <tbody>
              {units.length ? units.map((u) => (
                <tr key={u.id}>
                  <td>{u.code}</td>
                  <td>{u.car_model_label}</td>
                  <td>{u.color_label || '—'}</td>
                  <td>{u.source}</td>
                  <td><span className="badge" style={{ background: 'transparent', color: STATUS_COLOR[u.status], border: `1px solid ${STATUS_COLOR[u.status]}` }}>{u.status.replace('_', ' ')}</span></td>
                  <td>{u.vin || '—'}</td>
                  <td>
                    <div className="action-btns">
                      <Link to={`/admin/units/${u.id}`} className="action-btn edit" title="Edit"><FaEdit /></Link>
                      <button className="action-btn delete" title="Delete" onClick={() => setDel({ open: true, id: u.id })}><FaTrash /></button>
                    </div>
                  </td>
                </tr>
              )) : (
                <tr><td colSpan="7" className="empty-state"><FaCar className="empty-icon" /><div className="empty-title">No units</div></td></tr>
              )}
            </tbody>
          </table>
        </div>
      )}
      <ConfirmDialog open={del.open} onClose={() => setDel({ open: false, id: null })} onConfirm={confirmDelete}
        title="Delete unit" message="Delete this unit? This cannot be undone." />
    </div>
  );
};

export default UnitList;
