import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { FaCar, FaCarSide, FaBolt, FaBox, FaTrash, FaChevronDown, FaChevronRight, FaImage } from 'react-icons/fa';
import { FkSelect } from '../Data/FormFields';
import { toCents, money } from '../services/purchases';

// The four kinds of line on the "New purchase" screen. A purchase line is as complete as the
// "car in stock" and "used car" forms, because buying is how cars get into stock.

export const OPTION_FIELDS = [
  ['engine', 'Engine'], ['transmission', 'Transmission'], ['color', 'Paint color'],
  ['wheel_package', 'Wheels'], ['brake', 'Brakes'], ['exhaust', 'Exhaust'],
];

export const KINDS = {
  new_car: { label: 'New car', icon: <FaCar /> },
  used_car: { label: 'Used car', icon: <FaCarSide /> },
  accessory: { label: 'Accessory', icon: <FaBolt /> },
  other: { label: 'Other', icon: <FaBox /> },
};

let nextKey = 1;
export const newLine = (kind) => {
  const base = { key: nextKey++, kind, open: true, quantity: 1, unit_cost: '' };
  if (kind === 'new_car') {
    return { ...base, car_model: '', modelOpts: null, engine: '', transmission: '', brake: '', exhaust: '', wheel_package: '', color: '', feature_ids: [], vins: [] };
  }
  if (kind === 'used_car') {
    return {
      ...base, photos: [],
      used_car: { car: '', year: '', vin: '', mileage: '', condition: 'good', fuel_type: 'petrol', transmission: '', exterior_color: '', price: '', vip_price: '', description: '' },
    };
  }
  if (kind === 'accessory') return { ...base, accessory: '' };
  return { ...base, description: '' };
};

const qty = (l) => (l.kind === 'used_car' ? 1 : Math.max(parseInt(l.quantity, 10) || 0, 0));
export const lineCents = (l) => toCents(l.unit_cost) * qty(l);

// Website price of ONE car/item (cents), or null if unknown
export const sellingCents = (l, opts) => {
  if (l.kind === 'new_car') {
    if (!l.modelOpts) return null;
    let c = toCents(l.modelOpts.base_price);
    OPTION_FIELDS.forEach(([f]) => {
      const o = (l.modelOpts[f] || []).find((x) => String(x.id) === String(l[f]));
      if (o) c += toCents(o.price);
    });
    (l.modelOpts.features || []).forEach((f) => { if (l.feature_ids.includes(f.id)) c += toCents(f.price); });
    return c;
  }
  if (l.kind === 'used_car') return l.used_car.price === '' ? null : toCents(l.used_car.price);
  if (l.kind === 'accessory') {
    const a = opts.accessories.find((x) => String(x.id) === String(l.accessory));
    return a && a.price ? toCents(a.price) : null;
  }
  return null;
};

// One line of text for a folded card and the totals panel
export const lineTitle = (l, opts) => {
  if (l.kind === 'new_car') {
    const m = opts.car_models.find((x) => String(x.id) === String(l.car_model));
    if (!m) return 'New car';
    const color = l.modelOpts && (l.modelOpts.color || []).find((x) => String(x.id) === String(l.color));
    return `${m.label}${color ? ` · ${color.label}` : ''}`;
  }
  if (l.kind === 'used_car') {
    const c = opts.cars.find((x) => String(x.id) === String(l.used_car.car));
    return c ? `${c.label} ${l.used_car.year || ''} (used)` : 'Used car';
  }
  if (l.kind === 'accessory') {
    const a = opts.accessories.find((x) => String(x.id) === String(l.accessory));
    return a ? a.label : 'Accessory';
  }
  return l.description || 'Other';
};

const plus = (price) => (Number(price) ? ` (+${money(price)})` : ' (included)');

const Num = ({ value, onChange, ...props }) => (
  <input type="number" value={value} onChange={(e) => onChange(e.target.value)} {...props} />
);

// Website price vs cost: shows the profit for one car/item
const PriceBox = ({ sell, cost, quantity, children }) => {
  const profit = sell != null && cost != null ? sell - cost : null;
  return (
    <div className="pos-pricebox">
      {children}
      <div><span>Website price each</span><strong>{sell != null ? money(sell / 100) : '—'}</strong></div>
      <div><span>Your cost each</span><strong>{cost != null ? money(cost / 100) : '—'}</strong></div>
      {profit != null && (
        <div className={profit < 0 ? 'pos-loss' : 'pos-profit'}>
          <span>Profit each</span>
          <strong>{money(profit / 100)}{sell > 0 ? ` (${Math.round((profit / sell) * 100)}%)` : ''}</strong>
        </div>
      )}
      {quantity > 1 && cost != null && <div><span>Line total ({quantity} × cost)</span><strong>{money((cost * quantity) / 100)}</strong></div>}
    </div>
  );
};

// ---------- new car ----------
const NewCarFields = ({ l, opts, update, chooseModel, receiveNow }) => {
  const mo = l.modelOpts;
  const groups = {};
  (mo?.features || []).forEach((f) => {
    (groups[f.category] = groups[f.category] || { configurable: f.configurable, items: [] }).items.push(f);
  });
  const setGroup = (items, fid) => {
    const ids = items.map((i) => i.id);
    update({ feature_ids: [...l.feature_ids.filter((x) => !ids.includes(x)), ...(fid ? [Number(fid)] : [])] });
  };
  const toggle = (fid, on) => update({ feature_ids: on ? [...l.feature_ids, fid] : l.feature_ids.filter((x) => x !== fid) });
  const n = qty(l);

  return (
    <>
      <div className="pos-sub">1. Which car</div>
      <div className="form-group">
        <label>Car model <span className="required">*</span></label>
        <select value={l.car_model} onChange={(e) => chooseModel(e.target.value)}>
          <option value="">Select...</option>
          {opts.car_models.map((m) => <option key={m.id} value={m.id}>{m.label}</option>)}
        </select>
        <small>
          {mo ? `Base price ${money(mo.base_price)}${mo.vip_price ? ` · VIP ${money(mo.vip_price)}` : ''}. ` : ''}
          Not in the list? <Link to="/admin/new-cars/new" target="_blank">Add a new car</Link> (new tab), then choose it again.
        </small>
      </div>
      {l.car_model && !mo && <p style={{ opacity: 0.6 }}>Loading options...</p>}

      {mo && (
        <>
          <div className="pos-sub">2. Options</div>
          {OPTION_FIELDS.every(([f]) => !(mo[f] || []).length) && <p className="pos-hint">This car model has no options set up.</p>}
          <div className="form-row">
            {OPTION_FIELDS.filter(([f]) => (mo[f] || []).length > 0).map(([f, label]) => (
              <div className="form-group" key={f}>
                <label>{label} <span className="required">*</span></label>
                <select value={l[f]} onChange={(e) => update({ [f]: e.target.value })}>
                  <option value="">Select...</option>
                  {mo[f].map((o) => <option key={o.id} value={o.id}>{o.label}{plus(o.price)}</option>)}
                </select>
              </div>
            ))}
          </div>

          <div className="pos-sub">3. Features</div>
          {Object.keys(groups).length === 0 && <p className="pos-hint">This car model has no features set up.</p>}
          <div className="pos-feature-groups">
            {Object.entries(groups).map(([cat, g]) => (
              <div key={cat} className="form-group">
                <label>{cat} <span className="pos-hint-inline">{g.configurable ? 'choose one' : 'standard equipment'}</span></label>
                {g.configurable ? (
                  <select value={g.items.find((i) => l.feature_ids.includes(i.id))?.id ?? ''} onChange={(e) => setGroup(g.items, e.target.value)}>
                    <option value="">None</option>
                    {g.items.map((i) => <option key={i.id} value={i.id}>{i.name}{plus(i.price)}</option>)}
                  </select>
                ) : g.items.map((i) => (
                  <label key={i.id} className="checkbox-line pos-feature-check">
                    <input type="checkbox" checked={l.feature_ids.includes(i.id)} onChange={(e) => toggle(i.id, e.target.checked)} />
                    {i.name}{Number(i.price) ? ` (+${money(i.price)})` : ''}
                  </label>
                ))}
              </div>
            ))}
          </div>
        </>
      )}

      <div className="pos-sub">{mo ? '4.' : '2.'} Quantity and cost</div>
      <div className="form-row">
        <div className="form-group"><label>How many cars</label><Num value={l.quantity} min={1} step={1} onChange={(v) => update({ quantity: v })} /></div>
        <div className="form-group">
          <label>Cost each ($) <span className="required">*</span></label>
          <Num value={l.unit_cost} min={0} step="0.01" onChange={(v) => update({ unit_cost: v })} />
          <small>What you pay the supplier for one car with these options and features.</small>
        </div>
      </div>
      <PriceBox sell={sellingCents(l, opts)} cost={l.unit_cost === '' ? null : toCents(l.unit_cost)} quantity={n} />

      {receiveNow && n > 0 && n <= 20 && (
        <>
          <div className="pos-sub">VIN of each car <span className="pos-hint-inline">optional, can be added later under Cars in stock</span></div>
          <div className="pos-vins">
            {Array.from({ length: n }).map((_, i) => (
              <input key={i} type="text" maxLength={17} placeholder={`Car ${i + 1} VIN`} value={l.vins[i] || ''}
                onChange={(e) => {
                  const vins = [...l.vins];
                  vins[i] = e.target.value.toUpperCase();
                  update({ vins });
                }} />
            ))}
          </div>
        </>
      )}
      {!receiveNow && <p className="pos-hint">The VINs are added when the cars arrive (Cars in stock).</p>}
    </>
  );
};

// ---------- used car ----------
const UsedCarFields = ({ l, opts, update, updateUsed, setOptList }) => {
  const u = l.used_car;
  const [previews, setPreviews] = useState([]);
  useEffect(() => {
    const urls = l.photos.map((f) => URL.createObjectURL(f));
    setPreviews(urls);
    return () => urls.forEach((x) => URL.revokeObjectURL(x));
  }, [l.photos]);

  return (
    <>
      <div className="pos-sub">1. Which car</div>
      <div className="form-row">
        <div className="form-group">
          <label>Car name <span className="required">*</span></label>
          <FkSelect target="cars" value={u.car} required options={opts.cars} setOptions={setOptList('cars')} onChange={(v) => updateUsed({ car: v })} />
        </div>
        <div className="form-group"><label>Year <span className="required">*</span></label><Num value={u.year} min={1990} onChange={(v) => updateUsed({ year: v })} /></div>
        <div className="form-group">
          <label>VIN <span className="required">*</span></label>
          <input type="text" value={u.vin} maxLength={17} placeholder="17 characters" onChange={(e) => updateUsed({ vin: e.target.value.toUpperCase() })} />
          <small>{u.vin.length}/17</small>
        </div>
      </div>

      <div className="pos-sub">2. Condition</div>
      <div className="form-row">
        <div className="form-group"><label>Mileage <span className="required">*</span></label><Num value={u.mileage} min={0} onChange={(v) => updateUsed({ mileage: v })} /></div>
        <div className="form-group">
          <label>Condition</label>
          <select value={u.condition} onChange={(e) => updateUsed({ condition: e.target.value })}>
            {opts.conditions.map((c) => <option key={c.value} value={c.value}>{c.label}</option>)}
          </select>
        </div>
        <div className="form-group">
          <label>Fuel</label>
          <select value={u.fuel_type} onChange={(e) => updateUsed({ fuel_type: e.target.value })}>
            {opts.fuel_types.map((c) => <option key={c.value} value={c.value}>{c.label}</option>)}
          </select>
        </div>
      </div>
      <div className="form-row">
        <div className="form-group">
          <label>Transmission <span className="required">*</span></label>
          <FkSelect target="transmissions" value={u.transmission} required options={opts.transmissions} setOptions={setOptList('transmissions')} onChange={(v) => updateUsed({ transmission: v })} />
        </div>
        <div className="form-group">
          <label>Color <span className="required">*</span></label>
          <FkSelect target="colors" value={u.exterior_color} required options={opts.colors} setOptions={setOptList('colors')} onChange={(v) => updateUsed({ exterior_color: v })} />
        </div>
      </div>

      <div className="pos-sub">3. Price</div>
      <div className="form-row">
        <div className="form-group"><label>Price paid ($) <span className="required">*</span></label><Num value={l.unit_cost} min={0} step="0.01" onChange={(v) => update({ unit_cost: v })} /></div>
        <div className="form-group"><label>Selling price ($) <span className="required">*</span></label><Num value={u.price} min={0} step="0.01" onChange={(v) => updateUsed({ price: v })} /></div>
        <div className="form-group">
          <label>VIP price ($)</label><Num value={u.vip_price} min={0} step="0.01" onChange={(v) => updateUsed({ vip_price: v })} />
          <small>Optional.</small>
        </div>
      </div>
      <PriceBox sell={sellingCents(l, opts)} cost={l.unit_cost === '' ? null : toCents(l.unit_cost)} quantity={1} />

      <div className="pos-sub">4. On the website</div>
      <div className="form-group">
        <label>Description</label>
        <textarea rows="3" value={u.description} placeholder="History, service record, extras, scratches..." onChange={(e) => updateUsed({ description: e.target.value })} />
      </div>
      <div className="form-group">
        <label><FaImage /> Photos</label>
        <input type="file" multiple accept="image/*" onChange={(e) => { update({ photos: [...l.photos, ...Array.from(e.target.files)] }); e.target.value = ''; }} />
        {previews.length > 0 && (
          <div className="upload-preview">
            {previews.map((src, i) => (
              <div key={src} className="preview-item">
                <img src={src} alt={`Used car ${i + 1}`} />
                <button type="button" className="preview-remove" title="Remove photo" onClick={() => update({ photos: l.photos.filter((_, j) => j !== i) })}><FaTrash /></button>
              </div>
            ))}
          </div>
        )}
        <small>The first photo is the main one. Photos are uploaded right after the purchase is saved.</small>
      </div>
      <p className="pos-hint">The car goes on the website as soon as it is received.</p>
    </>
  );
};

// ---------- accessory / other ----------
const AccessoryFields = ({ l, opts, update, setOpts }) => {
  const a = opts.accessories.find((x) => String(x.id) === String(l.accessory));
  return (
    <>
      <div className="form-row">
        <div className="form-group">
          <label>Accessory <span className="required">*</span></label>
          <FkSelect target="accessories" value={l.accessory} required
            options={opts.accessories.map((x) => ({ id: x.id, label: `${x.label} · in stock ${x.stock ?? 0}` }))}
            setOptions={(list, row) => row && setOpts((o) => ({ ...o, accessories: [...o.accessories, { id: row.id, label: row._label, cost: '', stock: 0, price: row.price }] }))}
            onChange={(v) => {
              const x = opts.accessories.find((y) => String(y.id) === String(v));
              update({ accessory: v, unit_cost: l.unit_cost || x?.cost || '' });
            }} />
          {a && <small>In stock now: {a.stock ?? 0}. {a.cost ? `Last cost ${money(a.cost)}.` : ''}</small>}
        </div>
        <div className="form-group"><label>How many</label><Num value={l.quantity} min={1} step={1} onChange={(v) => update({ quantity: v })} /></div>
        <div className="form-group"><label>Cost each ($) <span className="required">*</span></label><Num value={l.unit_cost} min={0} step="0.01" onChange={(v) => update({ unit_cost: v })} /></div>
      </div>
      <PriceBox sell={sellingCents(l, opts)} cost={l.unit_cost === '' ? null : toCents(l.unit_cost)} quantity={qty(l)} />
    </>
  );
};

const OtherFields = ({ l, update }) => (
  <div className="form-row">
    <div className="form-group">
      <label>What was bought <span className="required">*</span></label>
      <input type="text" value={l.description} maxLength={200} placeholder="e.g. Tools, cleaning products" onChange={(e) => update({ description: e.target.value })} />
    </div>
    <div className="form-group"><label>How many</label><Num value={l.quantity} min={1} step={1} onChange={(v) => update({ quantity: v })} /></div>
    <div className="form-group"><label>Cost each ($) <span className="required">*</span></label><Num value={l.unit_cost} min={0} step="0.01" onChange={(v) => update({ unit_cost: v })} /></div>
  </div>
);

// ---------- one card ----------
export const PurchaseLineCard = React.forwardRef(({ l, index, opts, setOpts, error, receiveNow, update, updateUsed, remove, chooseModel }, ref) => {
  const setOptList = (key) => (list) => setOpts((o) => ({ ...o, [key]: list }));
  return (
    <div ref={ref} className={`pos-line ${error ? 'pos-line-error' : ''}`}>
      <div className="pos-line-head">
        <button type="button" className="pos-line-toggle" onClick={() => update({ open: !l.open })} title={l.open ? 'Fold' : 'Open'}>
          {l.open ? <FaChevronDown /> : <FaChevronRight />}
          <span className="pos-line-kind">{KINDS[l.kind].icon} {index + 1}. {KINDS[l.kind].label}</span>
          {!l.open && <span className="pos-line-summary">{lineTitle(l, opts)}{qty(l) > 1 ? ` × ${qty(l)}` : ''}</span>}
        </button>
        <span className="pos-line-total">{money(lineCents(l) / 100)}</span>
        <button type="button" className="action-btn delete" title="Remove this line" onClick={remove}><FaTrash /></button>
      </div>
      {error && <div className="error-message" style={{ marginBottom: 10 }}>{error}</div>}
      {l.open && (
        <>
          {l.kind === 'new_car' && <NewCarFields l={l} opts={opts} update={update} chooseModel={chooseModel} receiveNow={receiveNow} />}
          {l.kind === 'used_car' && <UsedCarFields l={l} opts={opts} update={update} updateUsed={updateUsed} setOptList={setOptList} />}
          {l.kind === 'accessory' && <AccessoryFields l={l} opts={opts} update={update} setOpts={setOpts} />}
          {l.kind === 'other' && <OtherFields l={l} update={update} />}
        </>
      )}
    </div>
  );
});
