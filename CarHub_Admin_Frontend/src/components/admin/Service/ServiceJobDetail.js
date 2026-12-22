import React, { useEffect, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { FaArrowLeft, FaPlus, FaTrash, FaSave } from 'react-icons/fa';
import { toast } from 'react-toastify';
import LoadingSpinner from '../../common/LoadingSpinner';
import api from '../services/api';
import { money, statusLabel } from '../services/orders';
import { getOptions } from '../services/crud';
import { JobBadge } from './ServiceJobs';

// what the next step can be (same rules as the backend, cars/service.py NEXT_STATUS)
const NEXT = {
  requested: ['confirmed', 'cancelled'], confirmed: ['in_progress', 'cancelled'], in_progress: ['done', 'cancelled'],
  done: ['collected', 'in_progress'], collected: [], cancelled: [],
};
const STEP_LABEL = { confirmed: 'Confirm', in_progress: 'Start work', done: 'Mark done', collected: 'Customer collected', cancelled: 'Cancel job' };

const ServiceJobDetail = () => {
  const { id } = useParams();
  const navigate = useNavigate();
  const [job, setJob] = useState(null);
  const [types, setTypes] = useState([]);
  const [parts, setParts] = useState([]);
  const [line, setLine] = useState({ kind: 'service', service_type: '', accessory: '', description: '', quantity: 1, unit_price: '', use_free: true });
  const [edit, setEdit] = useState({});
  const [mileage, setMileage] = useState('');
  const [pay, setPay] = useState({ kind: 'payment', method: 'cash', amount: '' });

  const base = `/api/cars/staff/service-jobs/${id}/`;
  const show = (data) => {
    setJob(data);
    setEdit({ scheduled_date: data.scheduled_date || '', mechanic_name: data.mechanic_name, staff_note: data.staff_note });
    setMileage(data.mileage ?? '');
  };
  const reload = () => api.get(base).then((r) => show(r.data));
  const fail = (err, fallback) => toast.error(err.response?.data?.error || fallback);

  useEffect(() => {
    reload().catch(() => toast.error('Failed to load the job'));
    api.get('/api/cars/service-types/').then((r) => setTypes(r.data)).catch(() => {});
    getOptions('accessories').then(setParts).catch(() => {});
  }, [id]); // eslint-disable-line react-hooks/exhaustive-deps

  if (!job) return <LoadingSpinner />;
  const closed = ['collected', 'cancelled'].includes(job.status);

  const saveDetails = async () => {
    try { show((await api.patch(base, { ...edit, scheduled_date: edit.scheduled_date || null, mileage: mileage === '' ? null : mileage })).data); toast.success('Saved'); }
    catch (err) { fail(err, 'Could not save'); }
  };
  const step = async (status) => {
    if (status === 'cancelled' && !window.confirm('Cancel this job? Parts go back to stock.')) return;
    try { show((await api.post(`${base}status/`, { status, mileage })).data); }
    catch (err) { fail(err, 'Could not change the status'); }
  };
  const addLine = async (e) => {
    e.preventDefault();
    try {
      show((await api.post(`${base}lines/`, line)).data);
      setLine({ ...line, service_type: '', accessory: '', description: '', quantity: 1, unit_price: '' });
    } catch (err) { fail(err, 'Could not add the line'); }
  };
  const removeLine = async (lineId) => {
    try { await api.delete(`/api/cars/staff/service-lines/${lineId}/`); await reload(); }
    catch (err) { fail(err, 'Could not remove'); }
  };
  const addPayment = async (e) => {
    e.preventDefault();
    try { show((await api.post(`${base}payments/`, pay)).data); setPay({ ...pay, amount: '' }); }
    catch (err) { fail(err, 'Could not record the payment'); }
  };

  const c = job.credits;
  return (
    <div className="form-page animate-fade-in">
      <div className="form-page-header">
        <div className="header-left">
          <button onClick={() => navigate('/admin/service')} className="btn-back"><FaArrowLeft /> Back</button>
          <div>
            <h1 className="page-title">Service job #{job.id}{job.is_warranty ? ' (warranty repair)' : ''}</h1>
            <p className="page-subtitle">{job.customer_name} · {job.customer_phone || 'no phone'} · {job.car_label}</p>
          </div>
        </div>
        <JobBadge status={job.status} />
      </div>

      <div className="form-container">
        <div className="form-section">
          <h3 className="form-section-title">Summary</h3>
          {job.customer_note && <p>Customer asks: {job.customer_note}</p>}
          {job.is_warranty
            ? <p>Warranty repair: the customer pays nothing. Cost to the shop so far: <strong>{money(job.cost)}</strong></p>
            : <p>Free services left: <strong>{c.regular_left}</strong> regular, <strong>{c.big_left}</strong> big
                {c.until ? ` (until ${c.until}${c.expired ? ', expired' : ''})` : ' (none for this car)'}</p>}
          <p>Total: <strong>{money(job.total)}</strong> · Paid: <strong>{money(job.paid)}</strong> · Still to pay: <strong>{money(job.balance_due)}</strong>
            {!job.is_warranty && <> · Parts cost: {money(job.cost)}</>}</p>
        </div>

        <div className="form-section">
          <h3 className="form-section-title">Details and status</h3>
          <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', alignItems: 'center' }}>
            <label>Date <input type="date" value={edit.scheduled_date} disabled={closed} onChange={(e) => setEdit({ ...edit, scheduled_date: e.target.value })} /></label>
            <label>Mileage (km) <input type="number" min="0" value={mileage} disabled={closed} onChange={(e) => setMileage(e.target.value)} style={{ width: 120 }} /></label>
            <label>Mechanic <input value={edit.mechanic_name || ''} disabled={closed} onChange={(e) => setEdit({ ...edit, mechanic_name: e.target.value })} /></label>
            <input placeholder="Staff note" value={edit.staff_note || ''} disabled={closed} style={{ minWidth: 240 }}
                   onChange={(e) => setEdit({ ...edit, staff_note: e.target.value })} />
            {!closed && <button className="btn btn-secondary" onClick={saveDetails}><FaSave /> Save</button>}
          </div>
          <div style={{ display: 'flex', gap: 8, marginTop: 12 }}>
            {NEXT[job.status].map((s) => (
              <button key={s} className={`btn ${s === 'cancelled' ? 'btn-danger' : 'btn-primary'}`} onClick={() => step(s)}>
                {s === 'in_progress' && job.status === 'done' ? 'Reopen' : STEP_LABEL[s]}
              </button>
            ))}
          </div>
          {job.status === 'in_progress' && <small>Enter the mileage before marking it done: it sets the next service due.</small>}
        </div>

        <div className="form-section">
          <h3 className="form-section-title">Work and parts</h3>
          <div className="table-container">
            <table>
              <thead><tr><th>Type</th><th>Description</th><th>Qty</th><th>Price</th><th>Total</th><th></th></tr></thead>
              <tbody>
                {job.lines.length ? job.lines.map((l) => (
                  <tr key={l.id}>
                    <td>{statusLabel(l.kind)}</td>
                    <td>{l.description}{l.free && <span className="badge" style={{ marginLeft: 6, background: 'rgba(76,175,80,0.15)', color: '#4CAF50' }}>Free service</span>}</td>
                    <td>{l.quantity}</td><td>{money(l.unit_price)}</td>
                    <td>{l.free ? <s>{money(l.line_total)}</s> : money(l.line_total)}</td>
                    <td>{!closed && <button className="action-btn delete" onClick={() => removeLine(l.id)}><FaTrash /></button>}</td>
                  </tr>
                )) : <tr><td colSpan="6" className="empty-state">No work added yet</td></tr>}
              </tbody>
            </table>
          </div>
          {!closed && (
            <form onSubmit={addLine} style={{ display: 'flex', gap: 8, flexWrap: 'wrap', alignItems: 'center', marginTop: 12 }}>
              <select value={line.kind} onChange={(e) => setLine({ ...line, kind: e.target.value })}>
                <option value="service">Service from the list</option><option value="part">Part from stock</option>
                <option value="labour">Labour</option><option value="repair">Other repair</option>
              </select>
              {line.kind === 'service' && (
                <>
                  <select required value={line.service_type} onChange={(e) => setLine({ ...line, service_type: e.target.value })}>
                    <option value="">Choose a service...</option>
                    {types.map((t) => <option key={t.id} value={t.id}>{t.name} ({money(t.price)})</option>)}
                  </select>
                  {!job.is_warranty && (
                    <label><input type="checkbox" checked={line.use_free} onChange={(e) => setLine({ ...line, use_free: e.target.checked })} /> use a free service if one is left</label>
                  )}
                </>
              )}
              {line.kind === 'part' && (
                <>
                  <select required value={line.accessory} onChange={(e) => setLine({ ...line, accessory: e.target.value })}>
                    <option value="">Choose a part...</option>
                    {parts.map((p) => <option key={p.id} value={p.id}>{p.label}</option>)}
                  </select>
                  <input type="number" min="1" value={line.quantity} onChange={(e) => setLine({ ...line, quantity: e.target.value })} style={{ width: 70 }} />
                </>
              )}
              {['labour', 'repair'].includes(line.kind) && (
                <>
                  <input required placeholder="Description" value={line.description} onChange={(e) => setLine({ ...line, description: e.target.value })} />
                  <input type="number" min="1" value={line.quantity} onChange={(e) => setLine({ ...line, quantity: e.target.value })} style={{ width: 70 }} />
                </>
              )}
              <input type="number" min="0" step="0.01" placeholder={line.kind === 'labour' || line.kind === 'repair' ? 'Price' : 'Normal price'}
                     required={['labour', 'repair'].includes(line.kind)} value={line.unit_price}
                     onChange={(e) => setLine({ ...line, unit_price: e.target.value })} style={{ width: 120 }} />
              <button type="submit" className="btn btn-primary"><FaPlus /> Add</button>
            </form>
          )}
        </div>

        {!job.is_warranty && (
          <div className="form-section">
            <h3 className="form-section-title">Payments</h3>
            {job.payments.length ? job.payments.map((p) => (
              <p key={p.id}>{new Date(p.created_at).toLocaleString()} — {p.kind} via {p.method.replace('_', ' ')}: <strong>{money(p.amount)}</strong></p>
            )) : <p>No payments yet.</p>}
            {job.status !== 'cancelled' && (
              <form onSubmit={addPayment} style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
                <select value={pay.kind} onChange={(e) => setPay({ ...pay, kind: e.target.value })}>
                  <option value="payment">Payment</option><option value="refund">Refund</option>
                </select>
                <select value={pay.method} onChange={(e) => setPay({ ...pay, method: e.target.value })}>
                  <option value="cash">Cash</option><option value="qr_code">QR code</option><option value="card">Card</option>
                </select>
                <input type="number" min="0.01" step="0.01" required placeholder={`Amount (owed ${job.balance_due})`} value={pay.amount}
                       onChange={(e) => setPay({ ...pay, amount: e.target.value })} />
                <button type="submit" className="btn btn-primary"><FaPlus /> Record</button>
              </form>
            )}
          </div>
        )}
      </div>
    </div>
  );
};

export default ServiceJobDetail;
