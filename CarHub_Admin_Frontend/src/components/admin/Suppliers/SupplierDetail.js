import React, { useState, useEffect, useCallback } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { toast } from 'react-toastify';
import { FaArrowLeft, FaEdit, FaPlus, FaMoneyBillWave, FaPhone, FaEnvelope, FaMapMarkerAlt, FaUser } from 'react-icons/fa';
import LoadingSpinner from '../../common/LoadingSpinner';
import { getSupplier, paySupplier, money, STATUS_BADGE, PAYMENT_LABEL, PAYMENT_BADGE } from '../services/purchases';

const METHODS = [{ value: 'cash', label: 'Cash' }, { value: 'bank_transfer', label: 'Bank transfer' }, { value: 'card', label: 'Card' }];
const today = () => new Date().toISOString().slice(0, 10);

// One supplier's account: contact, what was bought, paid, still owed, every purchase and payment.
const SupplierDetail = () => {
  const { id } = useParams();
  const navigate = useNavigate();
  const [s, setS] = useState(null);
  const [pay, setPay] = useState({ amount: '', method: 'cash', paid_on: today(), note: '' });
  const [payError, setPayError] = useState('');
  const [busy, setBusy] = useState(false);

  const load = useCallback(() => {
    getSupplier(id).then(setS).catch(() => toast.error('Could not load this supplier'));
  }, [id]);
  useEffect(() => { load(); }, [load]);

  const submitPay = async (e) => {
    e.preventDefault();
    setBusy(true);
    setPayError('');
    try {
      const r = await paySupplier(id, { ...pay, amount: pay.amount || s.totals.owed });
      toast.success(`Payment saved on ${r.payments} purchase(s)`);
      setPay({ amount: '', method: 'cash', paid_on: today(), note: '' });
      load();
    } catch (err) {
      setPayError(err.response?.data?.error || 'Failed');
    } finally {
      setBusy(false);
    }
  };

  if (!s) return <LoadingSpinner />;
  const t = s.totals;
  const owes = Number(t.owed) > 0;

  return (
    <div className="form-page animate-fade-in">
      <div className="form-page-header">
        <div className="header-left">
          <button type="button" onClick={() => navigate('/admin/suppliers')} className="btn-back"><FaArrowLeft /> All suppliers</button>
          <div>
            <h1 className="page-title">{s.name}</h1>
            <p className="page-subtitle">{s.is_active ? 'Supplier account' : 'Not active'}</p>
          </div>
        </div>
        <div className="header-right wizard-next-links">
          <Link to={`/admin/data/suppliers/${s.id}`} className="btn btn-secondary"><FaEdit /> Edit details</Link>
          <Link to={`/admin/purchases/new?supplier=${s.id}`} className="btn btn-primary"><FaPlus /> New purchase</Link>
        </div>
      </div>

      <div className="pos-layout">
        <div>
          <div className="form-section supplier-contact">
            {s.contact_name && <span><FaUser /> {s.contact_name}</span>}
            {s.phone && <span><FaPhone /> {s.phone}</span>}
            {s.email && <span><FaEnvelope /> {s.email}</span>}
            {s.address && <span><FaMapMarkerAlt /> {s.address}</span>}
            {!s.contact_name && !s.phone && !s.email && !s.address && <span className="text-muted">No contact details yet.</span>}
            {s.notes && <p className="page-help" style={{ marginTop: 10, marginBottom: 0 }}>{s.notes}</p>}
          </div>

          <div className="form-section">
            <h3 className="form-section-title">Purchases ({s.purchases.length})</h3>
            <div className="table-container">
              <table>
                <thead><tr><th>#</th><th>Date</th><th>What</th><th>Total</th><th>Paid</th><th>Still owed</th><th>Stock</th><th>Payment</th></tr></thead>
                <tbody>
                  {s.purchases.length ? s.purchases.map((p) => (
                    <tr key={p.id} className="row-clickable" onClick={() => navigate(`/admin/purchases/${p.id}`)}>
                      <td>#{p.id}</td>
                      <td>{new Date(p.created_at).toLocaleDateString()}</td>
                      <td className="purchase-what">{p.summary}</td>
                      <td>{money(p.total)}</td>
                      <td>{money(p.paid)}</td>
                      <td>{Number(p.balance_due) > 0 ? <strong>{money(p.balance_due)}</strong> : '—'}</td>
                      <td><span className={`badge ${STATUS_BADGE[p.status]}`}>{p.status_label}</span></td>
                      <td>{PAYMENT_BADGE[p.payment_status] ? <span className={`badge ${PAYMENT_BADGE[p.payment_status]}`}>{PAYMENT_LABEL[p.payment_status]}</span> : '—'}</td>
                    </tr>
                  )) : <tr><td colSpan="8" className="empty-state">No purchases yet.</td></tr>}
                </tbody>
              </table>
            </div>
          </div>

          <div className="form-section">
            <h3 className="form-section-title">Payment history</h3>
            <div className="table-container">
              <table>
                <thead><tr><th>Date</th><th>Purchase</th><th>Type</th><th>Method</th><th>Amount</th><th>Note</th><th>By</th></tr></thead>
                <tbody>
                  {s.payments.length ? s.payments.map((sp) => (
                    <tr key={sp.id}>
                      <td>{new Date(sp.paid_on).toLocaleDateString()}</td>
                      <td><Link to={`/admin/purchases/${sp.purchase_id}`}>#{sp.purchase_id}</Link></td>
                      <td>{sp.kind_label}</td>
                      <td>{sp.method_label}</td>
                      <td className="car-price">{sp.kind === 'refund' ? '−' : ''}{money(sp.amount)}</td>
                      <td>{sp.note || '—'}</td>
                      <td>{sp.created_by || '—'}</td>
                    </tr>
                  )) : <tr><td colSpan="7" className="empty-state">No payments yet.</td></tr>}
                </tbody>
              </table>
            </div>
          </div>
        </div>

        <aside className="pos-panel">
          <div className="pos-totals">
            <div className="pos-total-row"><span>Purchases</span><span>{t.purchases}</span></div>
            <div className="pos-total-row"><span>Bought (not cancelled)</span><span>{money(t.bought)}</span></div>
            <div className="pos-total-row"><span>Paid</span><span>{money(t.paid)}</span></div>
          </div>
          <div className={`pos-owed ${owes ? 'has-debt' : ''}`}><span>Still owed</span><strong>{money(t.owed)}</strong></div>
          {Number(t.refund_due) > 0 && (
            <div className="pos-owed has-debt"><span>Supplier owes you back</span><strong>{money(t.refund_due)}</strong></div>
          )}
          {Number(t.refund_due) > 0 && <p className="pos-hint">Record a refund on the cancelled purchase's page.</p>}

          {owes && (
            <form onSubmit={submitPay} style={{ marginTop: 16 }}>
              <h3 className="form-section-title"><FaMoneyBillWave /> Pay this supplier</h3>
              <p className="pos-hint" style={{ marginTop: 0 }}>The money goes to the oldest unpaid purchases first.</p>
              <div className="form-group">
                <label>Amount ($)</label>
                <input type="number" min="0.01" step="0.01" value={pay.amount} placeholder={t.owed} onChange={(e) => setPay({ ...pay, amount: e.target.value })} />
                <small>Empty = everything owed ({money(t.owed)}).</small>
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
              <button type="submit" className="btn btn-primary pos-save" disabled={busy}>Save payment</button>
            </form>
          )}
        </aside>
      </div>
    </div>
  );
};

export default SupplierDetail;
