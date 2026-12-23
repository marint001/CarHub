import React, { useState, useEffect, useCallback } from 'react';
import { useParams, useNavigate, Link } from 'react-router-dom';
import { toast } from 'react-toastify';
import { FaArrowLeft, FaTrash, FaCheckCircle, FaTimesCircle, FaMoneyBillWave, FaEdit } from 'react-icons/fa';
import LoadingSpinner from '../../common/LoadingSpinner';
import {
  getPurchase, receivePurchase, cancelPurchase, addSupplierPayment, deleteSupplierPayment, money,
  STATUS_BADGE, PAYMENT_LABEL, PAYMENT_BADGE,
} from '../services/purchases';

const KIND_LABEL = { new_car: 'New car', used_car: 'Used car', accessory: 'Accessory', other: 'Other' };
const METHODS = [{ value: 'cash', label: 'Cash' }, { value: 'bank_transfer', label: 'Bank transfer' }, { value: 'card', label: 'Card' }];
const today = () => new Date().toISOString().slice(0, 10);

const PurchaseDetail = () => {
  const { id } = useParams();
  const navigate = useNavigate();
  const [p, setP] = useState(null);
  const [pay, setPay] = useState({ amount: '', method: 'cash', paid_on: today(), note: '' });
  const [payError, setPayError] = useState('');
  const [busy, setBusy] = useState(false);

  const load = useCallback(() => {
    getPurchase(id).then(setP).catch(() => toast.error('Could not load this purchase'));
  }, [id]);
  useEffect(() => { load(); }, [load]);

  const refundMode = p && Number(p.refund_due) > 0;
  const suggested = p ? (refundMode ? p.refund_due : p.balance_due) : '';

  const action = async (fn, confirmText, done) => {
    if (!window.confirm(confirmText)) return;
    setBusy(true);
    try {
      await fn(id);
      toast.success(done);
      load();
    } catch (err) {
      toast.error(err.response?.data?.error || 'Failed');
    } finally {
      setBusy(false);
    }
  };

  const submitPayment = async (e) => {
    e.preventDefault();
    setBusy(true);
    setPayError('');
    try {
      const data = await addSupplierPayment(id, {
        ...pay, amount: pay.amount || suggested, kind: refundMode ? 'refund' : 'payment',
      });
      setP(data);
      setPay({ amount: '', method: 'cash', paid_on: today(), note: '' });
      toast.success(refundMode ? 'Refund recorded' : 'Payment recorded');
    } catch (err) {
      setPayError(err.response?.data?.error || 'Failed');
    } finally {
      setBusy(false);
    }
  };

  const removePayment = async (sp) => {
    if (!window.confirm(`Delete this ${sp.kind_label.toLowerCase()} of ${money(sp.amount)}? Only do this for a mistake.`)) return;
    try {
      setP(await deleteSupplierPayment(sp.id));
      toast.success('Deleted');
    } catch (err) {
      toast.error('Could not delete');
    }
  };

  if (!p) return <LoadingSpinner />;
  const canPay = p.status !== 'cancelled' ? Number(p.balance_due) > 0 : refundMode;
  const usedCars = p.lines.filter((l) => l.kind === 'used_car' && l.link);

  return (
    <div className="form-page animate-fade-in">
      <div className="form-page-header">
        <div className="header-left">
          <button type="button" onClick={() => navigate('/admin/purchases')} className="btn-back"><FaArrowLeft /> All purchases</button>
          <div>
            <h1 className="page-title">Purchase #{p.id} — <Link to={`/admin/suppliers/${p.supplier}`}>{p.supplier_name}</Link></h1>
            <p className="page-subtitle">
              {new Date(p.created_at).toLocaleDateString()}{' '}
              <span className={`badge ${STATUS_BADGE[p.status]}`}>{p.status_label}</span>{' '}
              {PAYMENT_BADGE[p.payment_status] && <span className={`badge ${PAYMENT_BADGE[p.payment_status]}`}>{PAYMENT_LABEL[p.payment_status]}</span>}
            </p>
          </div>
        </div>
      </div>

      {p.status === 'ordered' && (
        <div className="form-section">
          <h3 className="form-section-title">Not received yet{p.expected_date ? ` · expected ${new Date(p.expected_date).toLocaleDateString()}` : ''}</h3>
          <p className="page-help">When the goods arrive, click Receive: new cars go into Cars in stock (or to customers waiting for that build), used cars go on sale, accessory stock goes up. This happens once.</p>
          <div className="wizard-next-links">
            <button type="button" className="btn btn-primary" disabled={busy} onClick={() => action(receivePurchase, 'Mark as received and add everything to stock?', 'Received, stock added')}>
              <FaCheckCircle /> Receive (add to stock)
            </button>
            <button type="button" className="btn btn-secondary" disabled={busy} onClick={() => action(cancelPurchase, 'Cancel this purchase? Anything already paid becomes a refund the supplier owes you.', 'Purchase cancelled')}>
              <FaTimesCircle /> Cancel purchase
            </button>
            <Link to={`/admin/data/purchases/${p.id}`} className="btn btn-secondary"><FaEdit /> Change lines (advanced)</Link>
          </div>
        </div>
      )}

      <div className="pos-layout">
        <div>
          <div className="form-section">
            <h3 className="form-section-title">What was bought</h3>
            <div className="table-container">
              <table>
                <thead><tr><th>Item</th><th>Qty</th><th>Cost each</th><th>Total</th></tr></thead>
                <tbody>
                  {p.lines.map((l) => (
                    <tr key={l.id}>
                      <td>
                        <div className="text-muted" style={{ fontSize: 11 }}>{KIND_LABEL[l.kind]}</div>
                        {l.link ? <Link to={l.link}>{l.item}</Link> : l.item}
                        {l.options.length > 0 && (
                          <div className="purchase-options">
                            {l.options.map((o) => <span key={o.label}>{o.label}: {o.value}</span>)}
                          </div>
                        )}
                      </td>
                      <td>{l.quantity}</td>
                      <td>{money(l.unit_cost)}</td>
                      <td className="car-price">{money(l.line_total)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            {usedCars.length > 0 && (
              <p className="page-help" style={{ marginTop: 12 }}>
                Used cars bought here: click the car name to add photos and a description before customers see it.
              </p>
            )}
            {p.note && <p style={{ color: 'var(--text-2)' }}><strong>Note:</strong> {p.note}</p>}
          </div>

          <div className="form-section">
            <h3 className="form-section-title">Payments to the supplier</h3>
            {p.payments.length === 0 ? <p style={{ opacity: 0.7 }}>Nothing paid yet.</p> : (
              <div className="table-container">
                <table>
                  <thead><tr><th>Date</th><th>Type</th><th>Method</th><th>Amount</th><th>Note</th><th>By</th><th></th></tr></thead>
                  <tbody>
                    {p.payments.map((sp) => (
                      <tr key={sp.id}>
                        <td>{new Date(sp.paid_on).toLocaleDateString()}</td>
                        <td>{sp.kind_label}</td>
                        <td>{sp.method_label}</td>
                        <td className="car-price">{sp.kind === 'refund' ? '−' : ''}{money(sp.amount)}</td>
                        <td>{sp.note || '—'}</td>
                        <td>{sp.created_by || '—'}</td>
                        <td><button type="button" className="action-btn delete" title="Delete (mistake)" onClick={() => removePayment(sp)}><FaTrash /></button></td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </div>

        <aside className="pos-panel">
          <div className="pos-totals">
            <div className="pos-total-row pos-grand"><span>Total</span><span>{money(p.total)}</span></div>
            <div className="pos-total-row"><span>Paid</span><span>{money(p.paid)}</span></div>
          </div>
          {refundMode ? (
            <div className="pos-owed has-debt"><span>Supplier owes you back</span><strong>{money(p.refund_due)}</strong></div>
          ) : (
            <div className={`pos-owed ${Number(p.balance_due) > 0 ? 'has-debt' : ''}`}><span>Still owed to supplier</span><strong>{money(p.balance_due)}</strong></div>
          )}

          {canPay && (
            <form onSubmit={submitPayment} style={{ marginTop: 16 }}>
              <h3 className="form-section-title"><FaMoneyBillWave /> {refundMode ? 'Record money given back' : 'Record a payment'}</h3>
              <div className="form-group">
                <label>Amount ($)</label>
                <input type="number" min="0.01" step="0.01" value={pay.amount} placeholder={suggested}
                  onChange={(e) => setPay({ ...pay, amount: e.target.value })} />
                <small>Empty = {refundMode ? 'the full refund' : 'everything still owed'} ({money(suggested)}).</small>
              </div>
              <div className="form-group">
                <label>Method</label>
                <div className="pos-methods">
                  {METHODS.map((m) => (
                    <button key={m.value} type="button" className={`pos-method ${pay.method === m.value ? 'active' : ''}`} onClick={() => setPay({ ...pay, method: m.value })}>{m.label}</button>
                  ))}
                </div>
              </div>
              <div className="form-group">
                <label>Date</label>
                <input type="date" value={pay.paid_on} onChange={(e) => setPay({ ...pay, paid_on: e.target.value })} />
              </div>
              <div className="form-group">
                <label>Note</label>
                <input type="text" maxLength={200} value={pay.note} placeholder="Receipt number..." onChange={(e) => setPay({ ...pay, note: e.target.value })} />
              </div>
              {payError && <div className="error-message" style={{ marginBottom: 10 }}>{payError}</div>}
              <button type="submit" className="btn btn-primary pos-save" disabled={busy}>
                {refundMode ? 'Save refund' : 'Save payment'}
              </button>
            </form>
          )}
        </aside>
      </div>
    </div>
  );
};

export default PurchaseDetail;
