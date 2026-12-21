import React, { useState, useEffect } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import { FaArrowLeft, FaTrash, FaPlus } from 'react-icons/fa';
import { toast } from 'react-toastify';
import LoadingSpinner from '../../common/LoadingSpinner';
import { getSuggestions, assignUnit, addPayment, deletePayment } from '../services/units';
import { getOrder, getOrderStatuses, updateOrderStatus, statusStyle, statusLabel, money } from '../services/orders';

const OrderDetail = () => {
  const { id } = useParams();
  const navigate = useNavigate();
  const [order, setOrder] = useState(null);
  const [statuses, setStatuses] = useState([]);
  const [newStatus, setNewStatus] = useState('');
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [suggest, setSuggest] = useState({}); // itemId -> [{id,label,exact}]
  const [pay, setPay] = useState({ kind: 'deposit', method: 'cash', amount: '' });
  const [payErr, setPayErr] = useState('');

  const reload = () => getOrder(id).then((o) => { setOrder(o); setNewStatus(o.status); });

  const loadSuggestions = async (itemId) => {
    try { setSuggest({ ...suggest, [itemId]: await getSuggestions(itemId) }); }
    catch (e) { toast.error('Could not load suggestions'); }
  };

  const assign = async (itemId, unitId) => {
    try {
      await assignUnit(itemId, unitId || null);
      toast.success(unitId ? 'Unit assigned' : 'Unit removed');
      setSuggest({});
      await reload();
    } catch (err) {
      toast.error(err.response?.data?.unit || 'Could not assign unit');
    }
  };

  const submitPayment = async (e) => {
    e.preventDefault();
    setPayErr('');
    try {
      await addPayment(id, pay);
      toast.success('Payment recorded');
      setPay({ ...pay, amount: '' });
      await reload();
    } catch (err) {
      const d = err.response?.data;
      setPayErr(d && typeof d === 'object' ? Object.values(d).flat().join(' ') : 'Failed');
    }
  };

  const removePayment = async (pid) => {
    if (!window.confirm('Delete this payment record?')) return;
    try { await deletePayment(pid); await reload(); } catch (e) { toast.error('Could not delete'); }
  };

  useEffect(() => {
    Promise.all([getOrder(id), getOrderStatuses()])
      .then(([o, s]) => { setOrder(o); setNewStatus(o.status); setStatuses(s); })
      .catch(() => toast.error('Failed to load order'))
      .finally(() => setLoading(false));
  }, [id]);

  const save = async () => {
    setSaving(true);
    try {
      const o = await updateOrderStatus(id, newStatus);
      setOrder({ ...order, status: o.status });
      toast.success('Status updated');
    } catch (err) {
      toast.error('Could not update status');
    } finally {
      setSaving(false);
    }
  };

  if (loading) return <LoadingSpinner />;
  if (!order) return <div className="empty-state">Order not found</div>;
  const st = statusStyle(order.status);

  return (
    <div className="form-page animate-fade-in">
      <div className="form-page-header">
        <div className="header-left">
          <button onClick={() => navigate('/admin/orders')} className="btn-back"><FaArrowLeft /> Back</button>
          <div>
            <h1 className="page-title">Order #{order.id}</h1>
            <p className="page-subtitle">
              {order.customer_name} · {order.customer_phone || 'no phone'} · {new Date(order.created_at).toLocaleString()}
            </p>
          </div>
        </div>
        <span className="badge" style={{ background: st.bg, color: st.text }}>{statusLabel(order.status)}</span>
      </div>

      <div className="form-container">
        <div className="form-section">
          <h3 className="form-section-title">Summary</h3>
          <p>Total: <strong>{money(order.total_price)}</strong></p>
          <p>Deposit ({Number(order.deposit_percent)}%): <strong>{money(order.deposit_amount)}</strong></p>
          <p>Paid so far: <strong>{money(order.paid)}</strong></p>
        </div>

        <div className="form-section">
          <h3 className="form-section-title">Status</h3>
          <div className="form-row">
            <div className="form-group">
              <select value={newStatus} onChange={(e) => setNewStatus(e.target.value)}>
                {statuses.map((s) => <option key={s.value} value={s.value}>{s.label}</option>)}
              </select>
            </div>
            <button className="btn btn-primary" onClick={save} disabled={saving || newStatus === order.status}>
              {saving ? 'Saving...' : 'Update status'}
            </button>
          </div>
        </div>

        <div className="form-section">
          <h3 className="form-section-title">Cars</h3>
          {order.items.map((it) => (
            <div key={it.id} style={{ marginBottom: 16 }}>
              <strong>{it.car}</strong> — {money(it.price)}
              <div style={{ opacity: 0.8, fontSize: 14 }}>
                {Object.entries(it.options).filter(([k, v]) => k !== 'features' && v).map(([k, v]) => `${k.replace('_', ' ')}: ${v}`).join(' · ')}
                {it.options.features.length > 0 && ` · features: ${it.options.features.join(', ')}`}
              </div>
              <div style={{ opacity: 0.9, fontSize: 14, marginTop: 6 }}>
                Unit: {it.unit_code ? `${it.unit_code} (${it.unit_status})` : 'not assigned'}{' '}
                {it.unit_code && <button type="button" className="btn btn-secondary" onClick={() => assign(it.id, null)}>Remove</button>}{' '}
                <button type="button" className="btn btn-secondary" onClick={() => loadSuggestions(it.id)}>Find in-stock unit</button>
              </div>
              {suggest[it.id] && (
                <div style={{ marginTop: 6 }}>
                  {suggest[it.id].length === 0 && <span style={{ opacity: 0.7 }}>No available unit of this car model.</span>}
                  {suggest[it.id].map((u) => (
                    <div key={u.id}>
                      <button type="button" className="btn btn-primary" onClick={() => assign(it.id, u.id)} style={{ marginRight: 8 }}>Assign</button>
                      {u.label} — {u.exact ? 'exact match' : 'similar (same model, different options)'}
                    </div>
                  ))}
                </div>
              )}
            </div>
          ))}
        </div>

        <div className="form-section">
          <h3 className="form-section-title">Payments</h3>
          {order.payments.length ? order.payments.map((p) => (
            <p key={p.id}>
              {new Date(p.created_at).toLocaleString()} — {p.kind} via {p.method.replace('_', ' ')}: <strong>{money(p.amount)}</strong>{' '}
              <button type="button" className="action-btn delete" onClick={() => removePayment(p.id)} title="Delete payment"><FaTrash /></button>
            </p>
          )) : <p>No payments yet.</p>}
          <form onSubmit={submitPayment} style={{ display: 'flex', gap: 8, flexWrap: 'wrap', alignItems: 'center', marginTop: 12 }}>
            <select value={pay.kind} onChange={(e) => setPay({ ...pay, kind: e.target.value })}>
              <option value="deposit">Deposit</option><option value="final">Final</option><option value="refund">Refund</option>
            </select>
            <select value={pay.method} onChange={(e) => setPay({ ...pay, method: e.target.value })}>
              <option value="cash">Cash</option><option value="qr_code">QR code</option><option value="card">Card</option>
            </select>
            <input type="number" step="0.01" min="0" placeholder="Amount" value={pay.amount}
              onChange={(e) => setPay({ ...pay, amount: e.target.value })} required />
            <button type="submit" className="btn btn-primary"><FaPlus /> Record payment</button>
            {payErr && <span className="error-message">{payErr}</span>}
          </form>
        </div>
      </div>
    </div>
  );
};

export default OrderDetail;
