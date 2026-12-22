import React, { useEffect, useState, useCallback } from 'react';
import { useNavigate } from 'react-router-dom';
import { motion } from 'framer-motion';
import api, { errorMessage } from '../services/api';
import { useAuth } from '../context/AuthContext';
import { money, shortDate } from '../services/catalog';

// My Vehicles = the customer's cars (made by the backend when an order is completed),
// their warranty and free services, and booking / following a service visit.

const WARRANTY_LABELS = {
  active: { text: 'Warranty active', color: '#2e7d32' },
  expired: { text: 'Warranty expired', color: '#888' },
  void: { text: 'Warranty void', color: '#e63946' },
  none: { text: 'No warranty', color: '#888' },
};

const JOB_LABELS = {
  requested: 'Requested (waiting for the shop to confirm)',
  confirmed: 'Confirmed',
  in_progress: 'In progress',
  done: 'Done, ready to collect',
  collected: 'Collected',
  cancelled: 'Cancelled',
};

const LINE_LABELS = { service: 'Service', part: 'Part', labour: 'Labour', repair: 'Repair' };

const box = { background: '#151515', border: '1px solid #333', borderRadius: 10, padding: 16, marginBottom: 16 };
const row = { display: 'flex', justifyContent: 'space-between', padding: '3px 0', gap: 12 };

const MyVehiclesPage = () => {
  const navigate = useNavigate();
  const { isAuthenticated, loading: authLoading } = useAuth();
  const [cars, setCars] = useState([]);
  const [jobs, setJobs] = useState([]);
  const [types, setTypes] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  // booking form: car id or null when closed
  const [bookFor, setBookFor] = useState(null);
  const [bookDate, setBookDate] = useState('');
  const [bookNote, setBookNote] = useState('');
  const [bookError, setBookError] = useState('');
  const [busy, setBusy] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const [c, j, t] = await Promise.all([
        api.get('/api/cars/my-cars/'),
        api.get('/api/cars/services/'),
        api.get('/api/cars/service-types/'),
      ]);
      setCars(c.data);
      setJobs(j.data);
      setTypes(t.data);
      setError('');
    } catch (err) {
      setError(errorMessage(err, 'Could not load your vehicles'));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    if (isAuthenticated) load();
  }, [isAuthenticated, load]);

  const openBooking = (carId) => {
    setBookFor(carId);
    setBookDate('');
    setBookNote('');
    setBookError('');
  };

  const book = async () => {
    setBusy(true);
    setBookError('');
    try {
      await api.post('/api/cars/services/book/', {
        car: bookFor,
        ...(bookDate ? { requested_date: bookDate } : {}),
        note: bookNote.trim(),
      });
      setBookFor(null);
      setNotice('Your service request was sent. The shop will confirm the date.');
      await load();
    } catch (err) {
      setBookError(errorMessage(err, 'Could not book the service'));
    } finally {
      setBusy(false);
    }
  };

  const cancelJob = async (job) => {
    if (!window.confirm(`Cancel the service visit for ${job.car_label}?`)) return;
    try {
      await api.post(`/api/cars/services/${job.id}/cancel/`);
      setNotice('The service visit was cancelled.');
      await load();
    } catch (err) {
      setNotice(errorMessage(err, 'Could not cancel the service'));
    }
  };

  if (!authLoading && !isAuthenticated) {
    return (
      <div className="myvehicles-page"><div className="myvehicles-container">
        <div className="no-vehicles">
          <span>🔒</span>
          <h3>Please sign in to see your vehicles</h3>
          <button className="shop-now-btn" onClick={() => window.dispatchEvent(new Event('carhub:login'))}>Sign in</button>
        </div>
      </div></div>
    );
  }

  // today's date as YYYY-MM-DD in local time (the earliest date that can be booked)
  const now = new Date();
  const today = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`;

  return (
    <div className="myvehicles-page">
      <div className="myvehicles-container">
        <div className="myvehicles-header">
          <button className="back-btn" onClick={() => navigate(-1)}>← Back</button>
          <h1>My Vehicles</h1>
          <div className="header-stats">
            <div className="header-stat">
              <span className="stat-number">{cars.length}</span>
              <span className="stat-label">Vehicles</span>
            </div>
          </div>
        </div>

        {error && <div style={{ color: '#e63946', margin: '12px 0' }}>{error}</div>}
        {notice && <div style={{ ...box, borderColor: '#2a9d8f' }}>{notice}</div>}
        {loading && <p style={{ color: '#888' }}>Loading…</p>}

        <div className="myvehicles-list">
          {!loading && cars.length === 0 && !error && (
            <div className="no-vehicles">
              <span>🚗</span>
              <h3>No vehicles yet</h3>
              <p>Your car appears here once your order is completed (fully paid).</p>
              <button className="shop-now-btn" onClick={() => navigate('/new-cars')}>Browse cars →</button>
            </div>
          )}

          {cars.map((car) => {
            const w = WARRANTY_LABELS[car.warranty] || WARRANTY_LABELS.none;
            const fs = car.free_services || {};
            return (
              <motion.div key={car.id} className="vehicle-card" initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }} style={{ display: 'block' }}>
                <div className="vehicle-info">
                  <div style={row}>
                    <h3 style={{ margin: 0 }}>{car.label}</h3>
                    <span style={{ color: w.color, fontWeight: 600 }}>{w.text}</span>
                  </div>
                  <div className="vehicle-details">
                    {car.plate && <div style={row}><span>Plate</span><span>{car.plate}</span></div>}
                    {car.sold_at && <div style={row}><span>Bought on</span><span>{shortDate(car.sold_at)}</span></div>}
                    {car.current_mileage != null && <div style={row}><span>Mileage</span><span>{Number(car.current_mileage).toLocaleString()} km</span></div>}
                    {car.warranty_until && <div style={row}><span>Warranty until</span><span>{shortDate(car.warranty_until)}</span></div>}
                    <div style={row}>
                      <span>Free services left</span>
                      <span>
                        {fs.expired
                          ? 'None (expired)'
                          : `${fs.regular_left} regular, ${fs.big_left} big${fs.until ? ` (until ${shortDate(fs.until)})` : ''}`}
                      </span>
                    </div>
                    {(car.next_service_date || car.next_service_km) && (
                      <div style={row}>
                        <span>Next service due</span>
                        <span>
                          {[car.next_service_date && shortDate(car.next_service_date),
                            car.next_service_km && `${Number(car.next_service_km).toLocaleString()} km`]
                            .filter(Boolean).join(' or ')}
                          {car.next_service_date && car.next_service_km ? ', whichever comes first' : ''}
                        </span>
                      </div>
                    )}
                  </div>

                  {car.jobs.length > 0 && (
                    <div style={{ marginTop: 8, fontSize: 13, color: '#aaa' }}>
                      <strong>Service history:</strong>{' '}
                      {car.jobs.map((j) => `${shortDate(j.date)}${j.mileage ? `, ${Number(j.mileage).toLocaleString()} km` : ''}${j.is_warranty ? ', warranty' : ''} (${(JOB_LABELS[j.status] || j.status).split(' (')[0]})`).join(' · ')}
                    </div>
                  )}

                  {bookFor === car.id ? (
                    <div style={{ marginTop: 12, borderTop: '1px solid #2a2a2a', paddingTop: 12 }}>
                      <div className="form-group">
                        <label>Preferred date (optional)</label>
                        <input type="date" min={today} value={bookDate} onChange={(e) => setBookDate(e.target.value)} />
                      </div>
                      <div className="form-group">
                        <label>What do you need? (optional)</label>
                        <input type="text" value={bookNote} placeholder="e.g. regular service, strange noise when braking" onChange={(e) => setBookNote(e.target.value)} />
                      </div>
                      {bookError && <p style={{ color: '#e63946' }}>{bookError}</p>}
                      <button className="shop-now-btn" onClick={book} disabled={busy}>{busy ? 'Sending…' : 'Send request'}</button>{' '}
                      <button style={{ background: 'none', border: 'none', color: '#888', cursor: 'pointer' }} onClick={() => setBookFor(null)}>Cancel</button>
                    </div>
                  ) : (
                    <button className="shop-now-btn" style={{ marginTop: 12 }} onClick={() => openBooking(car.id)}>🔧 Book a service</button>
                  )}
                </div>
              </motion.div>
            );
          })}
        </div>

        {/* Service visits */}
        {jobs.length > 0 && (
          <>
            <h2 style={{ marginTop: 24 }}>My service visits</h2>
            {jobs.map((job) => (
              <div key={job.id} style={box}>
                <div style={row}>
                  <strong>{job.car_label}{job.is_warranty ? ' · warranty repair' : ''}</strong>
                  <span>{JOB_LABELS[job.status] || job.status}</span>
                </div>
                <div style={{ fontSize: 13, color: '#aaa' }}>
                  {job.scheduled_date ? `Scheduled for ${shortDate(job.scheduled_date)}` : job.requested_date ? `Requested for ${shortDate(job.requested_date)}` : `Requested on ${shortDate(job.created_at)}`}
                  {job.customer_note ? ` · "${job.customer_note}"` : ''}
                </div>
                {job.lines.length > 0 && (
                  <div style={{ marginTop: 8 }}>
                    {job.lines.map((l) => (
                      <div key={l.id} style={{ ...row, fontSize: 14 }}>
                        <span>{LINE_LABELS[l.kind] || l.kind}: {l.description || '—'}{l.quantity > 1 ? ` × ${l.quantity}` : ''}</span>
                        <span>{l.free ? 'Free' : money(l.line_total)}</span>
                      </div>
                    ))}
                    <div style={{ ...row, borderTop: '1px solid #2a2a2a', marginTop: 4 }}><strong>Total</strong><strong>{money(job.total)}</strong></div>
                    <div style={row}><span>Paid</span><span>{money(job.paid)}</span></div>
                    {Number(job.balance_due) > 0 && <div style={row}><span>To pay at the shop</span><strong>{money(job.balance_due)}</strong></div>}
                  </div>
                )}
                {(job.status === 'requested' || job.status === 'confirmed') && (
                  <button style={{ marginTop: 8, background: 'none', border: '1px solid #e63946', color: '#e63946', padding: '4px 12px', borderRadius: 6, cursor: 'pointer' }} onClick={() => cancelJob(job)}>
                    Cancel visit
                  </button>
                )}
              </div>
            ))}
          </>
        )}

        {/* Price list */}
        {types.length > 0 && (
          <div style={box}>
            <h3>Service prices</h3>
            <p style={{ fontSize: 13, color: '#888' }}>Free services are used automatically while you have some left.</p>
            {types.map((t) => (
              <div key={t.id} style={row}>
                <span>{t.name}{t.description ? <span style={{ color: '#888', fontSize: 13 }}> · {t.description}</span> : null}</span>
                <span>{money(t.price)}</span>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
};

export default MyVehiclesPage;
