import React, { useEffect, useState } from 'react';
import { FaCarSide, FaPlus, FaShieldAlt, FaBan } from 'react-icons/fa';
import { toast } from 'react-toastify';
import LoadingSpinner from '../../common/LoadingSpinner';
import api from '../services/api';

const WARRANTY = {
  active: ['rgba(76,175,80,0.15)', '#4CAF50', 'Active'], expired: ['rgba(136,136,136,0.15)', '#aaa', 'Expired'],
  void: ['rgba(239,83,80,0.15)', '#EF5350', 'Void'], none: ['rgba(136,136,136,0.1)', '#777', 'None'],
};

// Cars the shop services: sold cars appear here automatically; staff add cars bought elsewhere.
const CustomerCars = () => {
  const [cars, setCars] = useState([]);
  const [search, setSearch] = useState('');
  const [due, setDue] = useState(false);
  const [loading, setLoading] = useState(true);
  const [adding, setAdding] = useState(null);   // {q, customers, customer, description, plate, vin, current_mileage}

  const load = () => {
    setLoading(true);
    api.get('/api/cars/staff/customer-cars/', { params: { search: search || undefined, due: due ? 1 : undefined, page_size: 50 } })
      .then((r) => setCars(r.data.results)).catch(() => toast.error('Failed to load cars')).finally(() => setLoading(false));
  };
  useEffect(load, [search, due]); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    if (!adding) return undefined;
    const t = setTimeout(() => api.get('/api/cars/staff/customers/', { params: { search: adding.q, page_size: 20 } })
      .then((r) => setAdding((a) => a && { ...a, customers: r.data.results })).catch(() => {}), 300);
    return () => clearTimeout(t);
  }, [adding?.q]); // eslint-disable-line react-hooks/exhaustive-deps

  const add = async (e) => {
    e.preventDefault();
    const { q, customers, ...body } = adding;
    try {
      await api.post('/api/cars/staff/customer-cars/', { ...body, current_mileage: body.current_mileage || 0 });
      toast.success('Car added');
      setAdding(null);
      load();
    } catch (err) {
      const d = err.response?.data;
      toast.error(d && typeof d === 'object' ? Object.values(d).flat().join(' ') : 'Could not add the car');
    }
  };

  const voidWarranty = async (car) => {
    const reason = window.prompt('Why is the warranty void? (e.g. accident damage)');
    if (!reason) return;
    try { await api.patch(`/api/cars/staff/customer-cars/${car.id}/`, { warranty_void: true, warranty_void_reason: reason }); load(); }
    catch (err) { toast.error('Could not update'); }
  };

  const claim = async (car) => {
    const problem = window.prompt(`Warranty claim for ${car.label}: describe the problem`);
    if (!problem) return;
    try { await api.post('/api/cars/staff/warranty-claims/', { car: car.id, problem }); toast.success('Claim opened: decide it on the Warranty claims page'); }
    catch (err) { toast.error(err.response?.data?.error || 'Could not open the claim'); }
  };

  return (
    <div className="animate-fade-in">
      <div className="page-header">
        <div>
          <h1 className="page-title">Customer cars</h1>
          <p className="page-subtitle">Warranty, free services left and next service due. Sold cars are added automatically.</p>
        </div>
        <div className="header-actions">
          <button className="btn btn-primary" onClick={() => setAdding({ q: '', customers: [], customer: '', description: '', plate: '', vin: '', current_mileage: '' })}>
            <FaPlus /> Car bought elsewhere
          </button>
        </div>
      </div>

      {adding && (
        <form className="form-section" onSubmit={add} style={{ marginBottom: 20 }}>
          <h3 className="form-section-title">Add a car bought elsewhere (paid services only, no warranty)</h3>
          <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
            <input placeholder="Search customer..." value={adding.q} onChange={(e) => setAdding({ ...adding, q: e.target.value })} />
            <select required value={adding.customer} onChange={(e) => setAdding({ ...adding, customer: e.target.value })}>
              <option value="">Choose the customer...</option>
              {adding.customers.map((c) => <option key={c.id} value={c.id}>{[c.first_name, c.last_name].filter(Boolean).join(' ') || c.username} · {c.phone}</option>)}
            </select>
            <input required placeholder='Car, e.g. "Honda Civic 2015"' value={adding.description} onChange={(e) => setAdding({ ...adding, description: e.target.value })} />
            <input placeholder="Plate" value={adding.plate} onChange={(e) => setAdding({ ...adding, plate: e.target.value })} />
            <input placeholder="VIN" maxLength="17" value={adding.vin} onChange={(e) => setAdding({ ...adding, vin: e.target.value.toUpperCase() })} />
            <input type="number" min="0" placeholder="Mileage (km)" value={adding.current_mileage} onChange={(e) => setAdding({ ...adding, current_mileage: e.target.value })} />
            <button type="submit" className="btn btn-primary"><FaPlus /> Add</button>
            <button type="button" className="btn btn-secondary" onClick={() => setAdding(null)}>Cancel</button>
          </div>
          <small>New customer? Create them on Orders → New order first.</small>
        </form>
      )}

      <div className="filter-bar">
        <div className="filter-search">
          <input type="text" placeholder="Search customer, phone, plate, VIN, model..." value={search} onChange={(e) => setSearch(e.target.value)} />
        </div>
        <label style={{ alignSelf: 'center' }}><input type="checkbox" checked={due} onChange={(e) => setDue(e.target.checked)} /> Service due now</label>
      </div>

      {loading ? <LoadingSpinner /> : (
        <div className="table-container">
          <table>
            <thead><tr><th>Car</th><th>Customer</th><th>Plate / VIN</th><th>Sold</th><th>Mileage</th><th>Warranty</th><th>Free services left</th><th>Next service</th><th>Actions</th></tr></thead>
            <tbody>
              {cars.length ? cars.map((c) => {
                const w = WARRANTY[c.warranty];
                const f = c.free_services;
                return (
                  <tr key={c.id}>
                    <td>{c.label}</td>
                    <td>{c.customer_name}<div className="text-muted">{c.customer_phone}</div></td>
                    <td>{c.plate || '—'}<div className="text-muted">{c.vin}</div></td>
                    <td>{c.sold_at || 'elsewhere'}</td>
                    <td>{Number(c.current_mileage).toLocaleString()} km</td>
                    <td>
                      <span className="badge" style={{ background: w[0], color: w[1] }}>{w[2]}</span>
                      {c.warranty_until && <div className="text-muted">until {c.warranty_until}</div>}
                      {c.warranty === 'void' && <div className="text-muted">{c.warranty_void_reason}</div>}
                    </td>
                    <td>{f.until ? `${f.regular_left} regular, ${f.big_left} big` : '—'}{f.until && <div className="text-muted">until {f.until}</div>}</td>
                    <td>{c.next_service_date || '—'}{c.next_service_km != null && <div className="text-muted">or {Number(c.next_service_km).toLocaleString()} km</div>}</td>
                    <td>
                      <div className="action-btns">
                        {c.warranty === 'active' && (
                          <>
                            <button className="action-btn view" title="Open a warranty claim" onClick={() => claim(c)}><FaShieldAlt /></button>
                            <button className="action-btn delete" title="Void the warranty" onClick={() => voidWarranty(c)}><FaBan /></button>
                          </>
                        )}
                      </div>
                    </td>
                  </tr>
                );
              }) : <tr><td colSpan="9" className="empty-state"><FaCarSide className="empty-icon" /><div className="empty-title">No cars</div></td></tr>}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
};

export default CustomerCars;
