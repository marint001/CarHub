import React, { useEffect, useState, useCallback } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import { errorMessage } from '../services/api';
import { money, shortDate } from '../services/catalog';
import {
  getOrder, cancelPreview, cancelOrder, CANCELLABLE,
  DELIVERY_LABELS, PAYMENT_LABELS, METHOD_LABELS,
} from '../services/orders';
import { StatusBadge } from './MyPurchasesPage';
import PayDeposit from './PayDeposit';

// What the unit (the physical car) status means for the customer.
const UNIT_LABELS = {
  available: 'In stock',
  reserved: 'Reserved for you',
  on_order: 'Ordered from the factory',
  sold: 'Handed over',
};

// The six main options of a new car, in the order they are shown.
const SPEC_FIELDS = [
  ['engine', 'Engine'],
  ['transmission', 'Transmission'],
  ['brake', 'Brakes'],
  ['exhaust', 'Exhaust'],
  ['color', 'Colour'],
  ['wheel', 'Wheels'],
];

const box = { background: '#151515', border: '1px solid #333', borderRadius: 10, padding: 16, marginBottom: 16 };
const row = { display: 'flex', justifyContent: 'space-between', padding: '4px 0', gap: 12 };

const OrderDetailPage = () => {
  const { id } = useParams();
  const navigate = useNavigate();
  const { isAuthenticated } = useAuth();
  const [order, setOrder] = useState(null);
  const [error, setError] = useState('');
  const [showPay, setShowPay] = useState(false);
  // cancel dialog: null = closed, otherwise the preview from the backend
  const [cancelInfo, setCancelInfo] = useState(null);
  const [reason, setReason] = useState('');
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState('');

  const load = useCallback(async () => {
    try {
      setOrder(await getOrder(id));
      setError('');
    } catch (err) {
      setError(err?.response?.status === 404 ? 'Order not found.' : errorMessage(err, 'Could not load the order'));
    }
  }, [id]);

  useEffect(() => {
    if (isAuthenticated) load();
  }, [isAuthenticated, load]);

  // Step 1 of cancelling: ask the backend what would happen to the money.
  const startCancel = async () => {
    setNotice('');
    try {
      setCancelInfo(await cancelPreview(id));
    } catch (err) {
      setNotice(errorMessage(err, 'Could not check if the order can be cancelled'));
    }
  };

  // Step 2: the customer confirmed.
  const confirmCancel = async () => {
    setBusy(true);
    try {
      await cancelOrder(id, reason.trim());
      setCancelInfo(null);
      setReason('');
      setNotice('Your order was cancelled.');
      await load();
    } catch (err) {
      setCancelInfo({ ...cancelInfo, error: errorMessage(err, 'Could not cancel the order') });
    } finally {
      setBusy(false);
    }
  };

  if (!isAuthenticated) {
    return <div className="purchases-page"><div className="purchases-container"><p>Please sign in to see this order.</p></div></div>;
  }
  if (error) {
    return (
      <div className="purchases-page"><div className="purchases-container">
        <p style={{ color: '#e63946' }}>{error}</p>
        <button className="back-btn" onClick={() => navigate('/purchases')}>← My Purchases</button>
      </div></div>
    );
  }
  if (!order) return <div className="purchases-page"><div className="purchases-container"><p>Loading…</p></div></div>;

  const cancelled = order.status === 'cancelled_by_customer' || order.status === 'cancelled_by_shop';
  const d = order.delivery;

  return (
    <div className="purchases-page">
      <div className="purchases-container">
        <div className="purchases-header">
          <button className="back-btn" onClick={() => navigate('/purchases')}>← My Purchases</button>
          <h1>Order #{order.id}</h1>
          <StatusBadge status={order.status} />
        </div>
        <p style={{ color: '#888' }}>Placed on {shortDate(order.created_at)}</p>

        {notice && <div style={{ ...box, borderColor: '#2a9d8f' }}>{notice}</div>}

        {/* Waiting for deposit */}
        {order.status === 'pending_deposit' && (
          <div style={{ ...box, borderColor: '#f4a261' }}>
            <strong>Pay the deposit of {money(order.deposit_amount)} by {new Date(order.pay_by).toLocaleString('en-GB')}</strong>
            <p style={{ fontSize: 13, color: '#aaa', margin: '4px 0 0' }}>If it is not paid in time, the order expires.</p>
            {!showPay && <button className="place-order-btn-single" style={{ marginTop: 10 }} onClick={() => setShowPay(true)}>Pay deposit</button>}
          </div>
        )}
        {showPay && order.status === 'pending_deposit' && (
          <PayDeposit
            orderId={order.id}
            amount={order.deposit_amount}
            onPaid={async () => { setShowPay(false); setNotice('Deposit paid. Your order is reserved.'); await load(); }}
          />
        )}

        {/* Cancelled */}
        {cancelled && (
          <div style={{ ...box, borderColor: '#e63946' }}>
            <strong>{order.status === 'cancelled_by_shop' ? 'Cancelled by the shop' : 'Cancelled by you'}</strong>
            {order.cancelled_at && <span> on {shortDate(order.cancelled_at)}</span>}
            {order.cancel_reason && <p style={{ margin: '6px 0' }}>Reason: {order.cancel_reason}</p>}
            <div style={row}><span>Kept by the shop</span><span>{money(order.kept_amount)}</span></div>
            <div style={row}><span>Refund still due to you</span><strong>{money(order.refund_due)}</strong></div>
          </div>
        )}
        {order.status === 'expired' && (
          <div style={box}>This order expired because the deposit was not paid within 7 days.</div>
        )}

        {/* New cars */}
        {order.items.length > 0 && (
          <div style={box}>
            <h3>New cars</h3>
            {order.items.map((it) => (
              <div key={it.id} style={{ display: 'flex', flexWrap: 'wrap', gap: 16, padding: '14px 0', borderTop: '1px solid #2a2a2a' }}>
                {it.thumbnail && <img src={it.thumbnail} alt={it.car} style={{ width: 220, height: 140, objectFit: 'cover', borderRadius: 8 }} />}
                <div style={{ flex: 1, minWidth: 260 }}>
                  <div style={{ ...row, fontSize: 18 }}><strong>{it.car}</strong><strong>{money(it.price)}</strong></div>
                  <div className="order-subtitle">Options</div>
                  <div className="order-specs">
                    {SPEC_FIELDS.filter(([key]) => it[key]).map(([key, label]) => (
                      <div key={key}><span>{label}</span><strong>{it[key]}</strong></div>
                    ))}
                  </div>
                  {it.feature_details.length > 0 && (
                    <>
                      <div className="order-subtitle">Features</div>
                      <div className="order-specs">
                        {it.feature_details.map((f) => (
                          <div key={`${f.category}-${f.name}`}><span>{f.category}</span><strong>{f.name}</strong></div>
                        ))}
                      </div>
                    </>
                  )}
                  {it.from_stock && <div className="catalog-badge" style={{ color: '#2ecc71', borderColor: '#2ecc71', marginTop: 6 }}>✓ Bought from stock</div>}
                  {it.unit_status && <div style={{ fontSize: 13, marginTop: 4 }}>🚗 {UNIT_LABELS[it.unit_status] || it.unit_status}</div>}
                </div>
              </div>
            ))}
          </div>
        )}

        {/* Used cars */}
        {order.used_cars.length > 0 && (
          <div style={box}>
            <h3>Used cars</h3>
            {order.used_cars.map((u) => (
              <div key={u.id} style={{ display: 'flex', gap: 12, padding: '10px 0', borderTop: '1px solid #2a2a2a' }}>
                {u.thumbnail && <img src={u.thumbnail} alt={u.car} style={{ width: 120, height: 80, objectFit: 'cover', borderRadius: 6 }} />}
                <div style={{ flex: 1 }}>
                  <div style={row}><strong>{u.car}</strong><strong>{money(u.price)}</strong></div>
                  {u.mileage != null && <div style={{ fontSize: 13, color: '#aaa' }}>{Number(u.mileage).toLocaleString()} km</div>}
                </div>
              </div>
            ))}
          </div>
        )}

        {/* Accessories */}
        {order.accessories.length > 0 && (
          <div style={box}>
            <h3>Accessories</h3>
            {order.accessories.map((a) => (
              <div key={a.id} style={row}>
                <span>{a.name} × {a.quantity} ({money(a.unit_price)} each)</span>
                <span>{money(a.line_total)}</span>
              </div>
            ))}
          </div>
        )}

        {/* Delivery */}
        <div style={box}>
          <h3>{d ? '🚚 Delivery' : '📍 Pickup'}</h3>
          {d ? (
            <>
              <div style={row}><span>Status</span><span>{DELIVERY_LABELS[d.status] || d.status}</span></div>
              <div style={row}><span>Address</span><span>{d.address}</span></div>
              {d.phone && <div style={row}><span>Phone</span><span>{d.phone}</span></div>}
              {d.scheduled_date && <div style={row}><span>Scheduled</span><span>{shortDate(d.scheduled_date)}</span></div>}
              {d.delivered_at && <div style={row}><span>Delivered</span><span>{shortDate(d.delivered_at)}</span></div>}
              <div style={row}><span>Fee</span><span>{d.fee != null ? money(d.fee) : 'To be confirmed'}</span></div>
              {d.fee_note && <p style={{ fontSize: 13, color: '#888' }}>{d.fee_note}</p>}
            </>
          ) : (
            <p>You collect your order at our showroom.</p>
          )}
        </div>

        {/* Money */}
        <div style={box}>
          <h3>💰 Payment</h3>
          {Number(order.discount_amount) > 0 && (
            <div style={row}>
              <span>Referral discount ({Number(order.discount_percent)}%{order.referral_code ? `, code ${order.referral_code}` : ''})</span>
              <span>-{money(order.discount_amount)}</span>
            </div>
          )}
          <div style={row}><strong>Total</strong><strong>{money(order.total_price)}</strong></div>
          <div style={row}><span>Deposit ({Number(order.deposit_percent)}%)</span><span>{money(order.deposit_amount)}</span></div>
          {!cancelled && order.status !== 'expired' && (
            <div style={row}><span>Still to pay in store</span><strong>{money(order.balance_due)}</strong></div>
          )}
          {order.payments.length > 0 && (
            <>
              <h4 style={{ marginTop: 12 }}>Payments</h4>
              {order.payments.map((p) => (
                <div key={p.id} style={{ ...row, fontSize: 14 }}>
                  <span>{shortDate(p.created_at)} · {PAYMENT_LABELS[p.kind] || p.kind} · {METHOD_LABELS[p.method] || p.method}</span>
                  <span>{p.kind === 'refund' ? '-' : ''}{money(p.amount)}</span>
                </div>
              ))}
            </>
          )}
        </div>

        {/* Cancel */}
        {CANCELLABLE.includes(order.status) && !cancelInfo && (
          <button className="order-btn" style={{ background: 'none', border: '1px solid #e63946', color: '#e63946', padding: '8px 16px', borderRadius: 6, cursor: 'pointer' }} onClick={startCancel}>
            Cancel order
          </button>
        )}

        {cancelInfo && (
          <div className="finance-modal" onClick={() => !busy && setCancelInfo(null)}>
            <div className="finance-modal-content" onClick={(e) => e.stopPropagation()}>
              <div className="finance-modal-header">
                <h3>Cancel order #{order.id}?</h3>
                <button className="close-modal" onClick={() => setCancelInfo(null)} disabled={busy}>×</button>
              </div>
              <div className="finance-modal-body">
                <p>{cancelInfo.message}</p>
                {cancelInfo.can_cancel && (
                  <>
                    <div className="form-group">
                      <label>Reason (optional)</label>
                      <input type="text" value={reason} onChange={(e) => setReason(e.target.value)} />
                    </div>
                    {cancelInfo.error && <p style={{ color: '#e63946' }}>{cancelInfo.error}</p>}
                    <button className="apply-finance" onClick={confirmCancel} disabled={busy}>
                      {busy ? 'Cancelling…' : 'Yes, cancel the order'}
                    </button>
                  </>
                )}
                <button style={{ marginTop: 8, background: 'none', border: 'none', cursor: 'pointer', color: '#888' }} onClick={() => setCancelInfo(null)} disabled={busy}>
                  Keep my order
                </button>
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
};

export default OrderDetailPage;
