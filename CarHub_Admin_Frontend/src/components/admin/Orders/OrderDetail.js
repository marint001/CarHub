import React, { useState, useEffect } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import { FaArrowLeft, FaTrash, FaPlus } from 'react-icons/fa';
import { toast } from 'react-toastify';
import LoadingSpinner from '../../common/LoadingSpinner';
import { getSuggestions, assignUnit, addPayment, deletePayment } from '../services/units';
import { getOrder, getOrderStatuses, updateOrderStatus, statusStyle, statusLabel, money } from '../services/orders';
import { getOptions } from '../services/crud';
import api from '../services/api';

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
  const [usedOptions, setUsedOptions] = useState([]);
  const [usedPick, setUsedPick] = useState('');
  const [payErr, setPayErr] = useState('');
  const [accessoryOptions, setAccessoryOptions] = useState([]);
  const [acc, setAcc] = useState({ accessory: '', quantity: 1 });
  const [dlv, setDlv] = useState(null); // editable copy of order.delivery
  const [cancelPreview, setCancelPreview] = useState(null); // {customer: {...}, shop: {...}}
  const [cancelReason, setCancelReason] = useState('');
  const [cancelling, setCancelling] = useState(false);

  const reload = () => getOrder(id).then((o) => { setOrder(o); setNewStatus(o.status); setDlv(o.delivery); });

  const saveDelivery = async (e) => {
    e.preventDefault();
    try {
      await api.patch(`/api/cars/staff/crud/deliveries/${dlv.id}/`, {
        status: dlv.status, fee: dlv.fee === '' ? null : dlv.fee,
        scheduled_date: dlv.scheduled_date || null, driver_name: dlv.driver_name || '',
      });
      toast.success('Delivery saved');
      await reload();
    } catch (err) {
      const d = err.response?.data;
      toast.error(d && typeof d === 'object' ? Object.values(d).flat().join(' ') : 'Could not save delivery');
    }
  };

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

  const addAccessory = async (e) => {
    e.preventDefault();
    try {
      await api.post('/api/cars/staff/crud/order-accessories/', { order: id, accessory: acc.accessory, quantity: acc.quantity });
      toast.success('Accessory added - stock reduced');
      setAcc({ accessory: '', quantity: 1 });
      await reload();
    } catch (err) {
      const d = err.response?.data;
      toast.error(d && typeof d === 'object' ? Object.values(d).flat().join(' ') : 'Could not add accessory');
    }
  };

  const loadUsedOptions = () => {
    if (usedOptions.length) return;
    api.get('/api/cars/staff/used-cars/', { params: { status: 'available', page_size: 200 } })
      .then((r) => setUsedOptions(r.data.results || r.data)).catch(() => {});
  };

  const addUsedCar = async (e) => {
    e.preventDefault();
    try {
      await api.post(`/api/cars/staff/orders/${id}/used-cars/`, { used_car: usedPick });
      toast.success('Used car added to the order');
      setUsedPick('');
      setUsedOptions([]);
      await reload();
    } catch (err) {
      const d = err.response?.data;
      toast.error(d && typeof d === 'object' ? Object.values(d).flat().join(' ') : 'Could not add the used car');
    }
  };

  const removeUsedCar = async (lineId) => {
    if (!window.confirm('Remove this used car from the order? It goes back on sale.')) return;
    try { await api.delete(`/api/cars/staff/order-used-cars/${lineId}/`); await reload(); }
    catch (err) { toast.error(err.response?.data?.detail || 'Could not remove'); }
  };

  const removeAccessory = async (lineId) => {
    if (!window.confirm('Remove this accessory? Its stock goes back.')) return;
    try { await api.delete(`/api/cars/staff/crud/order-accessories/${lineId}/`); await reload(); }
    catch (e) { toast.error('Could not remove'); }
  };

  const removePayment = async (pid) => {
    if (!window.confirm('Delete this payment record?')) return;
    try { await deletePayment(pid); await reload(); } catch (e) { toast.error('Could not delete'); }
  };

  useEffect(() => {
    Promise.all([getOrder(id), getOrderStatuses()])
      .then(([o, s]) => { setOrder(o); setNewStatus(o.status); setStatuses(s); setDlv(o.delivery); })
      .catch(() => toast.error('Failed to load order'))
      .finally(() => setLoading(false));
  }, [id]);

  const CANCELLABLE = ['pending_deposit', 'reserved', 'ready_for_pickup'];
  useEffect(() => {
    if (order && CANCELLABLE.includes(order.status)) {
      api.get(`/api/cars/staff/orders/${id}/cancel/`, { params: { by: 'both' } })
        .then((r) => setCancelPreview(r.data)).catch(() => setCancelPreview(null));
    } else {
      setCancelPreview(null);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [id, order && order.status, order && order.paid]);

  const cancelOrder = async (by) => {
    const pv = cancelPreview && cancelPreview[by];
    if (by === 'shop' && !cancelReason.trim()) { toast.error('Give a reason: the customer will see it.'); return; }
    const who = by === 'shop' ? 'the shop' : 'the customer';
    if (!window.confirm(`Cancel order #${order.id} on behalf of ${who}?\n\n${pv ? pv.message : ''}\n\nThis cannot be undone.`)) return;
    setCancelling(true);
    try {
      await api.post(`/api/cars/staff/orders/${id}/cancel/`, { by, reason: cancelReason });
      toast.success('Order cancelled');
      setCancelReason('');
      await reload();
    } catch (err) {
      toast.error(err.response?.data?.error || 'Could not cancel the order');
    } finally {
      setCancelling(false);
    }
  };

  const save = async () => {
    setSaving(true);
    try {
      const o = await updateOrderStatus(id, newStatus);
      setOrder({ ...order, status: o.status });
      toast.success('Status updated');
    } catch (err) {
      const d = err.response?.data;
      toast.error((d && d.status && [].concat(d.status)[0]) || 'Could not update status');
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
              {order.created_by_name ? ` · in store by ${order.created_by_name}` : ' · website order'}
            </p>
          </div>
        </div>
        <span className="badge" style={{ background: st.bg, color: st.text }}>{statusLabel(order.status)}</span>
      </div>

      <div className="form-container">
        <div className="form-section">
          <h3 className="form-section-title">Summary</h3>
          <p>Total: <strong>{money(order.total_price)}</strong></p>
          {order.referral_code && (
            <p>
              Referral code {order.referral_code}: {Number(order.discount_percent)}% off the cars (−{money(order.discount_amount)})
              {order.referrer_name ? `, referred by ${order.referrer_name} (${Number(order.commission_percent)}% commission` : ' (customer\'s own code'}
              {order.commission ? `: ${money(order.commission.amount)} ${order.commission.status})` : ')'}
            </p>
          )}
          <p>Deposit ({Number(order.deposit_percent)}%): <strong>{money(order.deposit_amount)}</strong></p>
          <p>Paid so far: <strong>{money(order.paid)}</strong></p>
          {order.cancelled_at ? (
            <>
              <p>
                Cancelled {new Date(order.cancelled_at).toLocaleString()}
                {order.cancelled_by_name ? ` by ${order.cancelled_by_name}` : ''}
                {order.cancel_reason ? ` — reason: ${order.cancel_reason}` : ''}
              </p>
              <p>Kept by the shop: <strong>{money(order.kept_amount)}</strong></p>
              <p>Refund due: <strong style={{ color: Number(order.refund_due) > 0 ? '#f87171' : undefined }}>{money(order.refund_due)}</strong>
                {Number(order.refund_due) > 0 ? ' (record it below as a Refund payment when you give the money back)' : ''}</p>
            </>
          ) : (
            <p>Still to pay in store{order.delivery ? ' (incl. delivery fee)' : ''}: <strong>{money(order.balance_due)}</strong></p>
          )}
        </div>

        <div className="form-section">
          <h3 className="form-section-title">Status</h3>
          {['reserved', 'ready_for_pickup'].includes(order.status) ? (
            <div className="form-row">
              <div className="form-group">
                <select value={newStatus} onChange={(e) => setNewStatus(e.target.value)}>
                  {statuses.filter((s) => ['reserved', 'ready_for_pickup'].includes(s.value))
                    .map((s) => <option key={s.value} value={s.value}>{s.label}</option>)}
                </select>
              </div>
              <button className="btn btn-primary" onClick={save} disabled={saving || newStatus === order.status}>
                {saving ? 'Saving...' : 'Update status'}
              </button>
            </div>
          ) : (
            <p style={{ opacity: 0.8 }}>
              {order.status === 'pending_deposit' ? 'Waiting for the deposit. It becomes Reserved when the deposit is recorded.'
                : order.status === 'completed' ? 'Paid in full. A completed order cannot be cancelled.'
                : 'This order is closed.'}
            </p>
          )}

          {cancelPreview && (
            <div style={{ marginTop: 16, paddingTop: 12, borderTop: '1px solid rgba(var(--fg-rgb),0.1)' }}>
              <h4 style={{ margin: '0 0 8px' }}>Cancel this order</h4>
              <p style={{ opacity: 0.85, fontSize: 14, margin: '4px 0' }}>Customer asked: {cancelPreview.customer.message}</p>
              <p style={{ opacity: 0.85, fontSize: 14, margin: '4px 0' }}>Shop cancels: {cancelPreview.shop.message}</p>
              <div className="form-group" style={{ marginTop: 8 }}>
                <input type="text" maxLength={300} placeholder="Reason (required when the shop cancels; the customer sees it)"
                  value={cancelReason} onChange={(e) => setCancelReason(e.target.value)} />
              </div>
              <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
                <button type="button" className="btn btn-secondary" disabled={cancelling} onClick={() => cancelOrder('customer')}>
                  Cancel: customer asked
                </button>
                <button type="button" className="btn btn-danger" disabled={cancelling} onClick={() => cancelOrder('shop')}>
                  Cancel: shop cannot supply
                </button>
              </div>
            </div>
          )}
        </div>

        <div className="form-section">
          <h3 className="form-section-title">Cars</h3>
          {order.items.map((it) => (
            <div key={it.id} style={{ marginBottom: 16 }}>
              <strong>{it.car}</strong> — {money(it.price)}{it.list_price ? ` (normal ${money(it.list_price)})` : ''}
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
          <h3 className="form-section-title">Used cars</h3>
          {order.used_cars && order.used_cars.length ? order.used_cars.map((u) => (
            <p key={u.id}>
              {u.car} — {u.code}{u.vin ? ` / ${u.vin}` : ''} — {money(u.price)}{u.list_price ? ` (normal ${money(u.list_price)})` : ''} — {statusLabel(u.status)}{' '}
              {order.status !== 'completed' && (
                <button type="button" className="action-btn delete" onClick={() => removeUsedCar(u.id)} title="Remove"><FaTrash /></button>
              )}
            </p>
          )) : <p>No used cars.</p>}
          {!['completed', 'cancelled_by_customer', 'cancelled_by_shop', 'expired'].includes(order.status) && (
            <form onSubmit={addUsedCar} style={{ display: 'flex', gap: 8, flexWrap: 'wrap', alignItems: 'center', marginTop: 12 }}>
              <select value={usedPick} onFocus={loadUsedOptions} onChange={(e) => setUsedPick(e.target.value)} required>
                <option value="">Add a used car on sale...</option>
                {usedOptions.map((u) => (
                  <option key={u.id} value={u.id}>{u.code} — {u.brand || ''} {u.car_name || u.model || ''} {u.year} — ${u.price}</option>
                ))}
              </select>
              <button type="submit" className="btn btn-primary"><FaPlus /> Add used car</button>
            </form>
          )}
        </div>

        <div className="form-section">
          <h3 className="form-section-title">Accessories</h3>
          {order.accessories && order.accessories.length ? order.accessories.map((a) => (
            <p key={a.id}>
              {a.quantity} x {a.name} — {money(a.unit_price)} each{a.list_price ? ` (normal ${money(a.list_price)})` : ''}{' '}
              <button type="button" className="action-btn delete" onClick={() => removeAccessory(a.id)} title="Remove"><FaTrash /></button>
            </p>
          )) : <p>No accessories.</p>}
          <form onSubmit={addAccessory} style={{ display: 'flex', gap: 8, flexWrap: 'wrap', alignItems: 'center', marginTop: 12 }}>
            <select value={acc.accessory} onFocus={() => !accessoryOptions.length && getOptions('accessories').then(setAccessoryOptions)}
                    onChange={(e) => setAcc({ ...acc, accessory: e.target.value })} required>
              <option value="">Accessory sold in store...</option>
              {accessoryOptions.map((o) => <option key={o.id} value={o.id}>{o.label}</option>)}
            </select>
            <input type="number" min="1" value={acc.quantity} onChange={(e) => setAcc({ ...acc, quantity: e.target.value })} style={{ width: 80 }} />
            <button type="submit" className="btn btn-primary"><FaPlus /> Add</button>
          </form>
        </div>

        {dlv && (
          <div className="form-section">
            <h3 className="form-section-title">Delivery</h3>
            <p>To: {dlv.address}{dlv.phone ? ` · ${dlv.phone}` : ''}</p>
            {dlv.delivered_at && <p>Delivered: {new Date(dlv.delivered_at).toLocaleString()}</p>}
            <form onSubmit={saveDelivery} style={{ display: 'flex', gap: 8, flexWrap: 'wrap', alignItems: 'center' }}>
              <select value={dlv.status} onChange={(e) => setDlv({ ...dlv, status: e.target.value })}>
                <option value="requested">Requested</option><option value="scheduled">Scheduled</option>
                <option value="out_for_delivery">Out for delivery</option><option value="delivered">Delivered</option>
                <option value="cancelled">Cancelled</option>
              </select>
              <input type="number" step="0.01" min="0" placeholder="Fee (set before final payment)" value={dlv.fee ?? ''}
                     onChange={(e) => setDlv({ ...dlv, fee: e.target.value })} style={{ width: 220 }} />
              <input type="date" value={dlv.scheduled_date || ''} onChange={(e) => setDlv({ ...dlv, scheduled_date: e.target.value })} />
              <input type="text" placeholder="Driver" value={dlv.driver_name || ''} onChange={(e) => setDlv({ ...dlv, driver_name: e.target.value })} />
              <button type="submit" className="btn btn-primary">Save delivery</button>
            </form>
          </div>
        )}

        <div className="form-section">
          <h3 className="form-section-title">Payments</h3>
          {order.payments.length ? order.payments.map((p) => (
            <p key={p.id}>
              {new Date(p.created_at).toLocaleString()} — {p.kind} via {p.method.replace('_', ' ')}: <strong>{money(p.amount)}</strong>{' '}
              <button type="button" className="action-btn delete" onClick={() => removePayment(p.id)} title="Delete payment"><FaTrash /></button>
            </p>
          )) : <p>No payments yet.</p>}
          <form onSubmit={submitPayment} style={{ display: 'flex', gap: 8, flexWrap: 'wrap', alignItems: 'center', marginTop: 12 }}>
            <select value={pay.kind} onChange={(e) => setPay({
              ...pay, kind: e.target.value,
              // a full payment must be exactly what is owed: fill it in
              amount: e.target.value === 'full' ? String(order.balance_due)
                : (e.target.value === 'refund' && Number(order.refund_due) > 0) ? String(order.refund_due) : pay.amount,
            })}>
              <option value="deposit">Deposit</option><option value="full">Full payment (pay everything now)</option>
              <option value="stage">Stage (car still on its way)</option>
              <option value="final">Final</option><option value="refund">Refund</option>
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
