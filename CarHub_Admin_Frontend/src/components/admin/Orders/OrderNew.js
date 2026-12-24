import React, { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { FaArrowLeft, FaPlus, FaTrash, FaCalculator, FaSave, FaUserPlus } from 'react-icons/fa';
import { toast } from 'react-toastify';
import api from '../services/api';
import { money } from '../services/orders';
import { getUnitChoices, getUnitOptions } from '../services/units';
import { getOptions } from '../services/crud';

// Walk-in sale: staff build an order in store. The backend (cars/walkin.py) checks everything and works out
// the prices; "Calculate" shows them without saving. Payments are recorded on the order page afterwards.
const OPTION_FIELDS = [
  ['engine', 'Engine'], ['transmission', 'Transmission'], ['brake', 'Brake'],
  ['exhaust', 'Exhaust'], ['wheel_package', 'Wheels'], ['color', 'Color'],
];

const errorText = (err, fallback) => {
  const d = err.response?.data;
  if (d?.error) return d.error;
  if (d && typeof d === 'object') return Object.entries(d).map(([k, v]) => `${k}: ${[].concat(v).join(' ')}`).join(' ');
  return fallback;
};

// a small search box + results list, used for customers, stock cars and used cars
const SearchPick = ({ placeholder, search, render, onPick }) => {
  const [q, setQ] = useState('');
  const [rows, setRows] = useState([]);
  useEffect(() => {
    const t = setTimeout(() => search(q).then(setRows).catch(() => setRows([])), 300);
    return () => clearTimeout(t);
  }, [q]); // eslint-disable-line react-hooks/exhaustive-deps
  return (
    <div>
      <input type="text" placeholder={placeholder} value={q} onChange={(e) => setQ(e.target.value)} />
      <div style={{ maxHeight: 180, overflowY: 'auto', marginTop: 6 }}>
        {rows.map((r) => (
          <div key={r.id} style={{ display: 'flex', justifyContent: 'space-between', gap: 8, padding: '4px 0', borderBottom: '1px solid var(--line)' }}>
            <span>{render(r)}</span>
            <button type="button" className="btn btn-secondary" onClick={() => onPick(r)}><FaPlus /> Choose</button>
          </div>
        ))}
        {!rows.length && <small className="text-muted">Nothing found</small>}
      </div>
    </div>
  );
};

const OrderNew = () => {
  const navigate = useNavigate();
  const [customer, setCustomer] = useState(null);
  const [newCustomer, setNewCustomer] = useState(null); // form values while creating one
  const [cars, setCars] = useState([]);          // {unit, label, price} or {car_model, ...options, feature_ids, label, price}
  const [used, setUsed] = useState([]);          // {used_car, label, price}
  const [accessories, setAccessories] = useState([]); // {accessory, label, quantity, unit_price}
  const [referralCode, setReferralCode] = useState('');
  const [delivery, setDelivery] = useState({ on: false, address: '', phone: '' });
  const [preview, setPreview] = useState(null);
  const [saving, setSaving] = useState(false);

  // configure-a-car form
  const [carModels, setCarModels] = useState([]);
  const [config, setConfig] = useState({ car_model: '' });
  const [configOptions, setConfigOptions] = useState(null);
  const [accessoryOptions, setAccessoryOptions] = useState([]);
  const [accPick, setAccPick] = useState({ accessory: '', quantity: 1 });

  useEffect(() => {
    getUnitChoices().then((c) => setCarModels(c.car_models)).catch(() => {});
    getOptions('accessories').then(setAccessoryOptions).catch(() => {});
  }, []);

  // anything changed -> the old calculation is out of date
  useEffect(() => setPreview(null), [customer, cars, used, accessories, referralCode, delivery]);

  const searchCustomers = async (q) =>
    (await api.get('/api/cars/staff/customers/', { params: { search: q, page_size: 20 } })).data.results;
  const searchUnits = async (q) =>
    (await api.get('/api/cars/staff/units/', { params: { status: 'available', search: q, page_size: 50 } })).data.results;
  const searchUsed = async (q) =>
    (await api.get('/api/cars/staff/used-cars/', { params: { status: 'available', search: q, page_size: 50 } })).data.results;

  const createCustomer = async (e) => {
    e.preventDefault();
    try {
      const c = (await api.post('/api/cars/staff/customers/', newCustomer)).data;
      setCustomer(c);
      setNewCustomer(null);
      toast.success(`Customer ${c.username} created`);
    } catch (err) {
      toast.error(errorText(err, 'Could not create the customer'));
    }
  };

  const chooseModel = async (id) => {
    setConfig({ car_model: id });
    setConfigOptions(null);
    if (id) setConfigOptions(await getUnitOptions(id));
  };

  const toggleFeature = (f) => {
    const ids = config.feature_ids || (configOptions.features.filter((x) => !x.configurable).map((x) => x.id));
    const next = ids.includes(f.id) ? ids.filter((x) => x !== f.id) : [...ids, f.id];
    setConfig({ ...config, feature_ids: next });
  };

  const addConfigured = () => {
    if (!config.car_model) return;
    const model = carModels.find((m) => String(m.id) === String(config.car_model));
    setCars([...cars, { ...config, label: `${model?.label || 'Car'} (configured)`, price: '' }]);
    setConfig({ car_model: '' });
    setConfigOptions(null);
  };

  const body = (extra = {}) => ({
    customer: customer?.id,
    cars: cars.map(({ label, ...c }) => c),
    used_cars: used.map(({ label, ...u }) => u),
    accessories: accessories.map(({ label, ...a }) => a),
    referral_code: referralCode,
    delivery: delivery.on, delivery_address: delivery.address, delivery_phone: delivery.phone,
    ...extra,
  });

  const calculate = async () => {
    try {
      setPreview((await api.post('/api/cars/staff/orders/new/', body({ preview: true }))).data);
    } catch (err) {
      toast.error(errorText(err, 'Could not calculate'));
    }
  };

  const create = async () => {
    setSaving(true);
    try {
      const order = (await api.post('/api/cars/staff/orders/new/', body())).data;
      toast.success(`Order #${order.id} created. Record the deposit or full payment.`);
      navigate(`/admin/orders/${order.id}`);
    } catch (err) {
      toast.error(errorText(err, 'Could not create the order'));
    } finally {
      setSaving(false);
    }
  };

  const setLine = (list, setList, i, key) => (e) => setList(list.map((x, j) => (j === i ? { ...x, [key]: e.target.value } : x)));
  const removeLine = (list, setList, i) => setList(list.filter((_, j) => j !== i));
  const priceInput = (list, setList, i, key = 'price') => (
    <input type="number" min="0" step="0.01" placeholder="Normal price" value={list[i][key]}
           onChange={setLine(list, setList, i, key)} style={{ width: 140 }}
           title="Leave empty for the normal price; type a lower price for a discount" />
  );

  const featureIds = config.feature_ids || (configOptions ? configOptions.features.filter((x) => !x.configurable).map((x) => x.id) : []);

  return (
    <div className="form-page animate-fade-in">
      <div className="form-page-header">
        <div className="header-left">
          <button onClick={() => navigate('/admin/orders')} className="btn-back"><FaArrowLeft /> Back</button>
          <div>
            <h1 className="page-title">New order (in store)</h1>
            <p className="page-subtitle">For a customer who buys at the shop. Leave a price empty to use the normal price.</p>
          </div>
        </div>
      </div>

      <div className="form-container">
        {/* 1. customer */}
        <div className="form-section">
          <h3 className="form-section-title">1. Customer</h3>
          {customer ? (
            <p>
              <strong>{[customer.first_name, customer.last_name].filter(Boolean).join(' ') || customer.username}</strong>
              {' '}· {customer.phone || 'no phone'} · {customer.username}{customer.is_vip ? ' · VIP prices' : ''}{' '}
              <button type="button" className="btn btn-secondary" onClick={() => setCustomer(null)}>Change</button>
            </p>
          ) : newCustomer ? (
            <form onSubmit={createCustomer} className="form-row" style={{ flexWrap: 'wrap', gap: 8 }}>
              <input required placeholder="First name" value={newCustomer.first_name} onChange={(e) => setNewCustomer({ ...newCustomer, first_name: e.target.value })} />
              <input placeholder="Last name" value={newCustomer.last_name} onChange={(e) => setNewCustomer({ ...newCustomer, last_name: e.target.value })} />
              <input required placeholder="Phone" value={newCustomer.phone} onChange={(e) => setNewCustomer({ ...newCustomer, phone: e.target.value })} />
              <input type="email" placeholder="Email (optional)" value={newCustomer.email} onChange={(e) => setNewCustomer({ ...newCustomer, email: e.target.value })} />
              <button type="submit" className="btn btn-primary"><FaSave /> Create customer</button>
              <button type="button" className="btn btn-secondary" onClick={() => setNewCustomer(null)}>Cancel</button>
              <small>No password is set; the customer can set up a website login later.</small>
            </form>
          ) : (
            <>
              <SearchPick placeholder="Search name, phone, username or email..." search={searchCustomers} onPick={setCustomer}
                          render={(c) => `${[c.first_name, c.last_name].filter(Boolean).join(' ') || c.username} · ${c.phone || 'no phone'} · ${c.username}`} />
              <button type="button" className="btn btn-secondary" style={{ marginTop: 8 }}
                      onClick={() => setNewCustomer({ first_name: '', last_name: '', phone: '', email: '' })}>
                <FaUserPlus /> New customer
              </button>
            </>
          )}
        </div>

        {/* 2. cars */}
        <div className="form-section">
          <h3 className="form-section-title">2. New cars</h3>
          {cars.map((c, i) => (
            <p key={i} style={{ display: 'flex', gap: 8, alignItems: 'center', flexWrap: 'wrap' }}>
              {c.label} {priceInput(cars, setCars, i)}
              <button type="button" className="action-btn delete" onClick={() => removeLine(cars, setCars, i)}><FaTrash /></button>
            </p>
          ))}
          <div className="form-row" style={{ gap: 24, alignItems: 'flex-start', flexWrap: 'wrap' }}>
            <div className="form-group" style={{ minWidth: 320 }}>
              <label>From stock (a car on the lot)</label>
              <SearchPick placeholder="Search code, VIN, model..." search={searchUnits}
                          render={(u) => `${u.code} · ${u.car_model_label}${u.color_label ? ` · ${u.color_label}` : ''}${u.vin ? ` · ${u.vin}` : ''}`}
                          onPick={(u) => !cars.some((c) => c.unit === u.id) && setCars([...cars, { unit: u.id, label: `${u.car_model_label} (stock ${u.code})`, price: '' }])} />
            </div>
            <div className="form-group" style={{ minWidth: 320 }}>
              <label>Configure a car (ordered from the factory if no stock matches)</label>
              <select value={config.car_model} onChange={(e) => chooseModel(e.target.value)}>
                <option value="">Choose a car model...</option>
                {carModels.map((m) => <option key={m.id} value={m.id}>{m.label}</option>)}
              </select>
              {configOptions && (
                <>
                  {OPTION_FIELDS.filter(([k]) => configOptions[k].length).map(([k, label]) => (
                    <select key={k} value={config[k] || ''} onChange={(e) => setConfig({ ...config, [k]: e.target.value })} style={{ marginTop: 6 }}>
                      <option value="">{label}: cheapest</option>
                      {configOptions[k].map((o) => <option key={o.id} value={o.id}>{label}: {o.label}</option>)}
                    </select>
                  ))}
                  {configOptions.features.length > 0 && (
                    <div style={{ marginTop: 6 }}>
                      {configOptions.features.map((f) => (
                        <label key={f.id} style={{ display: 'block', fontSize: 13 }}>
                          <input type="checkbox" checked={featureIds.includes(f.id)} onChange={() => toggleFeature(f)} />{' '}
                          {f.category}: {f.name} (+{money(f.price)}){!f.configurable && ' · standard'}
                        </label>
                      ))}
                    </div>
                  )}
                  <button type="button" className="btn btn-primary" style={{ marginTop: 8 }} onClick={addConfigured}><FaPlus /> Add this car</button>
                </>
              )}
            </div>
          </div>
        </div>

        {/* 3. used cars */}
        <div className="form-section">
          <h3 className="form-section-title">3. Used cars</h3>
          {used.map((u, i) => (
            <p key={i} style={{ display: 'flex', gap: 8, alignItems: 'center', flexWrap: 'wrap' }}>
              {u.label} {priceInput(used, setUsed, i)}
              <button type="button" className="action-btn delete" onClick={() => removeLine(used, setUsed, i)}><FaTrash /></button>
            </p>
          ))}
          <SearchPick placeholder="Search code, VIN, model..." search={searchUsed}
                      render={(u) => `${u.code} · ${u.brand} ${u.model} ${u.year} · ${Number(u.mileage).toLocaleString()} km · ${money(u.price)}`}
                      onPick={(u) => !used.some((x) => x.used_car === u.id) && setUsed([...used, { used_car: u.id, label: `${u.brand} ${u.model} ${u.year} (${u.code})`, price: '' }])} />
        </div>

        {/* 4. accessories */}
        <div className="form-section">
          <h3 className="form-section-title">4. Accessories</h3>
          {accessories.map((a, i) => (
            <p key={i} style={{ display: 'flex', gap: 8, alignItems: 'center', flexWrap: 'wrap' }}>
              {a.label}
              <input type="number" min="1" value={a.quantity} onChange={setLine(accessories, setAccessories, i, 'quantity')} style={{ width: 70 }} />
              {priceInput(accessories, setAccessories, i, 'unit_price')} each
              <button type="button" className="action-btn delete" onClick={() => removeLine(accessories, setAccessories, i)}><FaTrash /></button>
            </p>
          ))}
          <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
            <select value={accPick.accessory} onChange={(e) => setAccPick({ ...accPick, accessory: e.target.value })}>
              <option value="">Choose an accessory...</option>
              {accessoryOptions.map((o) => <option key={o.id} value={o.id}>{o.label}</option>)}
            </select>
            <input type="number" min="1" value={accPick.quantity} onChange={(e) => setAccPick({ ...accPick, quantity: e.target.value })} style={{ width: 70 }} />
            <button type="button" className="btn btn-secondary" disabled={!accPick.accessory} onClick={() => {
              const o = accessoryOptions.find((x) => String(x.id) === String(accPick.accessory));
              setAccessories([...accessories, { accessory: Number(accPick.accessory), label: o?.label, quantity: accPick.quantity, unit_price: '' }]);
              setAccPick({ accessory: '', quantity: 1 });
            }}><FaPlus /> Add</button>
          </div>
        </div>

        {/* 5. referral and delivery */}
        <div className="form-section">
          <h3 className="form-section-title">5. Referral code and delivery</h3>
          <div style={{ display: 'flex', gap: 12, flexWrap: 'wrap', alignItems: 'center' }}>
            <input placeholder="Referral code (optional)" value={referralCode} onChange={(e) => setReferralCode(e.target.value.toUpperCase())} />
            <label><input type="checkbox" checked={delivery.on} onChange={(e) => setDelivery({ ...delivery, on: e.target.checked })} /> Deliver to the customer</label>
            {delivery.on && (
              <>
                <input placeholder="Delivery address" value={delivery.address} onChange={(e) => setDelivery({ ...delivery, address: e.target.value })} style={{ minWidth: 280 }} />
                <input placeholder="Delivery phone" value={delivery.phone} onChange={(e) => setDelivery({ ...delivery, phone: e.target.value })} />
              </>
            )}
          </div>
        </div>

        {/* 6. totals */}
        <div className="form-section">
          <h3 className="form-section-title">6. Check and create</h3>
          {preview && (
            <div className="table-container" style={{ marginBottom: 12 }}>
              <table>
                <thead><tr><th>Item</th><th>Qty</th><th>Normal price</th><th>Price</th></tr></thead>
                <tbody>
                  {preview.lines.map((l, i) => (
                    <tr key={i}>
                      <td>{l.item}</td><td>{l.quantity}</td><td>{money(l.list_price)}</td>
                      <td>{l.price !== l.list_price ? <strong>{money(l.price)}</strong> : money(l.price)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
              <p>Manual discount: <strong>{money(preview.manual_discount)}</strong>
                {preview.referral_code && <> · Referral {preview.referral_code} ({Number(preview.referral_discount_percent)}% off the cars): <strong>−{money(preview.referral_discount)}</strong></>}
              </p>
              <p>Total: <strong>{money(preview.total)}</strong> · Deposit ({Number(preview.deposit_percent)}%): <strong>{money(preview.deposit)}</strong>
                {preview.delivery && ' · delivery fee is set on the order page'}</p>
            </div>
          )}
          <div style={{ display: 'flex', gap: 8 }}>
            <button type="button" className="btn btn-secondary" onClick={calculate} disabled={!customer}><FaCalculator /> Calculate</button>
            <button type="button" className="btn btn-primary" onClick={create} disabled={!customer || !preview || saving}
                    title={!preview ? 'Calculate first to check the prices' : ''}>
              <FaSave /> {saving ? 'Creating...' : 'Create order'}
            </button>
          </div>
          <small>After creating, record the deposit, or a full payment if the customer pays everything now.</small>
        </div>
      </div>
    </div>
  );
};

export default OrderNew;
