import React, { useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { FaEye, FaTools, FaPlus } from 'react-icons/fa';
import { toast } from 'react-toastify';
import LoadingSpinner from '../../common/LoadingSpinner';
import api from '../services/api';
import { money, statusLabel } from '../services/orders';

export const JOB_STATUSES = ['requested', 'confirmed', 'in_progress', 'done', 'collected', 'cancelled'];
const STYLE = {
  requested: ['rgba(136,136,136,0.15)', '#aaa'], confirmed: ['rgba(66,165,245,0.15)', '#42A5F5'],
  in_progress: ['rgba(255,167,38,0.15)', '#FFA726'], done: ['rgba(171,71,188,0.15)', '#AB47BC'],
  collected: ['rgba(76,175,80,0.15)', '#4CAF50'], cancelled: ['rgba(239,83,80,0.15)', '#EF5350'],
};
export const JobBadge = ({ status }) => (
  <span className="badge" style={{ background: STYLE[status]?.[0], color: STYLE[status]?.[1] }}>{statusLabel(status)}</span>
);

// Service jobs = workshop visits. New job: pick one of the customer cars (sold cars are added automatically).
const ServiceJobs = () => {
  const navigate = useNavigate();
  const [jobs, setJobs] = useState([]);
  const [status, setStatus] = useState('');
  const [search, setSearch] = useState('');
  const [loading, setLoading] = useState(true);
  const [newJob, setNewJob] = useState(null); // {q, cars, car, scheduled_date, customer_note}

  useEffect(() => {
    setLoading(true);
    api.get('/api/cars/staff/service-jobs/', { params: { status: status || undefined, search: search || undefined, page_size: 50 } })
      .then((r) => setJobs(r.data.results))
      .catch(() => toast.error('Failed to load service jobs'))
      .finally(() => setLoading(false));
  }, [status, search]);

  useEffect(() => {
    if (!newJob) return undefined;
    const t = setTimeout(() => api.get('/api/cars/staff/customer-cars/', { params: { search: newJob.q, page_size: 20 } })
      .then((r) => setNewJob((j) => j && { ...j, cars: r.data.results })).catch(() => {}), 300);
    return () => clearTimeout(t);
  }, [newJob?.q]); // eslint-disable-line react-hooks/exhaustive-deps

  const create = async (e) => {
    e.preventDefault();
    try {
      const job = (await api.post('/api/cars/staff/service-jobs/', {
        car: newJob.car, scheduled_date: newJob.scheduled_date, customer_note: newJob.customer_note,
      })).data;
      navigate(`/admin/service/${job.id}`);
    } catch (err) {
      toast.error(err.response?.data?.error || 'Could not create the job');
    }
  };

  return (
    <div className="animate-fade-in">
      <div className="page-header">
        <div>
          <h1 className="page-title">Service jobs</h1>
          <p className="page-subtitle">Maintenance and repairs. Free services are used automatically while the car has some left.</p>
        </div>
        <div className="header-actions">
          <button className="btn btn-primary" onClick={() => setNewJob({ q: '', cars: [], car: '', scheduled_date: '', customer_note: '' })}>
            <FaPlus /> New job
          </button>
        </div>
      </div>

      {newJob && (
        <form className="form-section" onSubmit={create} style={{ marginBottom: 20 }}>
          <h3 className="form-section-title">New service job</h3>
          <input placeholder="Search customer, phone, plate, VIN, model..." value={newJob.q}
                 onChange={(e) => setNewJob({ ...newJob, q: e.target.value })} />
          <select required value={newJob.car} onChange={(e) => setNewJob({ ...newJob, car: e.target.value })} style={{ marginTop: 6 }}>
            <option value="">Choose the car...</option>
            {newJob.cars.map((c) => (
              <option key={c.id} value={c.id}>{c.label} · {c.customer_name} · {c.plate || c.vin || 'no plate'}</option>
            ))}
          </select>
          <div style={{ display: 'flex', gap: 8, marginTop: 6, flexWrap: 'wrap' }}>
            <input type="date" value={newJob.scheduled_date} onChange={(e) => setNewJob({ ...newJob, scheduled_date: e.target.value })} />
            <input placeholder="What the customer asks for" value={newJob.customer_note} style={{ minWidth: 300 }}
                   onChange={(e) => setNewJob({ ...newJob, customer_note: e.target.value })} />
            <button type="submit" className="btn btn-primary"><FaPlus /> Create</button>
            <button type="button" className="btn btn-secondary" onClick={() => setNewJob(null)}>Cancel</button>
          </div>
          <small>Car not in the list (bought elsewhere)? Add it on the Customer cars page first.</small>
        </form>
      )}

      <div className="filter-bar">
        <div className="filter-search">
          <input type="text" placeholder="Search job #, customer, phone, plate, mechanic..." value={search} onChange={(e) => setSearch(e.target.value)} />
        </div>
        <div className="filter-select-wrapper">
          <select value={status} onChange={(e) => setStatus(e.target.value)}>
            <option value="">All statuses</option>
            {JOB_STATUSES.map((s) => <option key={s} value={s}>{statusLabel(s)}</option>)}
          </select>
        </div>
      </div>

      {loading ? <LoadingSpinner /> : (
        <div className="table-container">
          <table>
            <thead><tr><th>Job</th><th>Customer</th><th>Car</th><th>Date</th><th>Status</th><th>Total</th><th>Still to pay</th><th></th></tr></thead>
            <tbody>
              {jobs.length ? jobs.map((j) => (
                <tr key={j.id}>
                  <td>#{j.id}{j.is_warranty && <div className="text-muted">warranty</div>}</td>
                  <td>{j.customer_name}<div className="text-muted">{j.customer_phone}</div></td>
                  <td>{j.car_label}</td>
                  <td>{j.scheduled_date || (j.requested_date ? `asked ${j.requested_date}` : '—')}</td>
                  <td><JobBadge status={j.status} /></td>
                  <td>{money(j.total)}</td>
                  <td>{money(j.balance_due)}</td>
                  <td><Link to={`/admin/service/${j.id}`} className="action-btn view"><FaEye /></Link></td>
                </tr>
              )) : (
                <tr><td colSpan="8" className="empty-state"><FaTools className="empty-icon" /><div className="empty-title">No service jobs</div></td></tr>
              )}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
};

export default ServiceJobs;
