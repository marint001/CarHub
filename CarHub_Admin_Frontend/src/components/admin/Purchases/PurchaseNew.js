import React, { useState, useEffect, useRef } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { toast } from 'react-toastify';
import { FaArrowLeft, FaSave, FaPlus } from 'react-icons/fa';
import LoadingSpinner from '../../common/LoadingSpinner';
import { FkSelect } from '../Data/FormFields';
import {
  getPurchaseOptions, getModelOptions, createPurchase, uploadUsedCarPhotos, toCents, centsToStr, money,
} from '../services/purchases';
import { KINDS, OPTION_FIELDS, newLine, lineCents, lineTitle, PurchaseLineCard } from './PurchaseLines';

// "New purchase": like a shop POS, and the normal way cars get into stock.
// Pick the supplier, add lines (new car with options/features/VINs, used car with photos, accessory, other),
// see the total and the profit, say how much is paid now (or credit = pay later), save. One call saves everything.

const METHODS = [
  { value: 'cash', label: 'Cash' },
  { value: 'bank_transfer', label: 'Bank transfer' },
  { value: 'card', label: 'Card' },
  { value: 'credit', label: 'Credit (pay later)' },
];

// What the API wants for one line (screen-only fields removed)
const toApi = (l, receiveNow) => {
  const { key, open, modelOpts, photos, vins, ...rest } = l;
  if (l.kind === 'new_car') {
    OPTION_FIELDS.forEach(([f]) => { if (!rest[f]) rest[f] = null; });
    return { ...rest, vins: receiveNow ? (vins || []).filter((v) => v && v.trim()) : [] };
  }
  if (l.kind === 'used_car') {
    const used = { ...rest.used_car };
    if (used.vip_price === '') delete used.vip_price;
    return { ...rest, used_car: used };
  }
  return rest;
};

const PurchaseNew = () => {
  const navigate = useNavigate();
  const [params] = useSearchParams();
  const [opts, setOpts] = useState(null);
  const [supplier, setSupplier] = useState(params.get('supplier') || '');
  const [receiveNow, setReceiveNow] = useState(true);
  const [expectedDate, setExpectedDate] = useState('');
  const [note, setNote] = useState('');
  const [lines, setLines] = useState([]);
  const [method, setMethod] = useState('cash');
  const [payAmount, setPayAmount] = useState('');
  const [payTouched, setPayTouched] = useState(false);
  const [error, setError] = useState(null); // {message, line}
  const [saving, setSaving] = useState(false);
  const lineRefs = useRef({});

  useEffect(() => {
    getPurchaseOptions().then(setOpts).catch(() => toast.error('Failed to load the form'));
  }, []);

  const totalCents = lines.reduce((sum, l) => sum + lineCents(l), 0);
  const payCents = method === 'credit' ? 0 : (payTouched ? toCents(payAmount) : totalCents);
  const owedCents = Math.max(totalCents - payCents, 0);

  const updateLine = (key, patch) => {
    setLines((ls) => ls.map((l) => (l.key === key ? { ...l, ...patch } : l)));
    setError(null);
  };
  const updateUsed = (key, patch) => {
    setLines((ls) => ls.map((l) => (l.key === key ? { ...l, used_car: { ...l.used_car, ...patch } } : l)));
    setError(null);
  };
  // Adding a line folds the others, so the screen stays short
  const addLine = (kind) => setLines((ls) => [...ls.map((l) => ({ ...l, open: false })), newLine(kind)]);
  const removeLine = (key) => setLines((ls) => ls.filter((l) => l.key !== key));

  const chooseModel = async (line, carModel) => {
    const model = opts.car_models.find((m) => String(m.id) === String(carModel));
    updateLine(line.key, {
      car_model: carModel, modelOpts: null, engine: '', transmission: '', brake: '', exhaust: '', wheel_package: '', color: '',
      feature_ids: [], unit_cost: line.unit_cost || model?.cost || '',
    });
    if (!carModel) return;
    try {
      const mo = await getModelOptions(carModel);
      const auto = {};
      // an option with only one choice is picked for you; standard features are ticked like on a new car
      OPTION_FIELDS.forEach(([f]) => { if ((mo[f] || []).length === 1) auto[f] = String(mo[f][0].id); });
      updateLine(line.key, { modelOpts: mo, feature_ids: mo.default_feature_ids || [], ...auto });
    } catch (e) {
      toast.error('Could not load this car\'s options');
    }
  };

  const submit = async () => {
    if (!supplier) { setError({ message: 'Choose the supplier.', line: null }); return; }
    if (!lines.length) { setError({ message: 'Add at least one line.', line: null }); return; }
    if (method !== 'credit' && payCents > totalCents) {
      setError({ message: 'Paid now cannot be more than the total.', line: null }); return;
    }
    const body = {
      supplier, receive_now: receiveNow, expected_date: receiveNow ? null : (expectedDate || null), note,
      lines: lines.map((l) => toApi(l, receiveNow)),
      payment: payCents > 0 ? { amount: centsToStr(payCents), method } : null,
    };
    setSaving(true);
    try {
      const p = await createPurchase(body);
      // photos of the used cars, now that the cars exist
      const uploads = lines.map((l, i) => ({ l, id: p.created_used_cars?.[i] }))
        .filter(({ l, id }) => id && l.photos?.length);
      let photoFailed = false;
      for (const { l, id } of uploads) {
        // eslint-disable-next-line no-await-in-loop
        try { await uploadUsedCarPhotos(id, l.photos); } catch (e) { photoFailed = true; }
      }
      if (photoFailed) toast.warn('Purchase saved, but some photos did not upload. Add them on the used car page.');
      toast.success(receiveNow ? `Purchase #${p.id} saved, stock added` : `Purchase #${p.id} saved`);
      navigate(`/admin/purchases/${p.id}`);
    } catch (err) {
      const d = err.response?.data || {};
      setError({ message: d.error || 'Save failed', line: d.line ?? null });
      if (d.line != null && lines[d.line]) {
        const key = lines[d.line].key;
        setLines((ls) => ls.map((l) => (l.key === key ? { ...l, open: true } : l)));
        setTimeout(() => lineRefs.current[key]?.scrollIntoView({ behavior: 'smooth', block: 'center' }), 50);
      }
    } finally {
      setSaving(false);
    }
  };

  if (!opts) return <LoadingSpinner />;

  return (
    <div className="form-page animate-fade-in">
      <div className="form-page-header">
        <div className="header-left">
          <button type="button" onClick={() => navigate('/admin/purchases')} className="btn-back"><FaArrowLeft /> All purchases</button>
          <div>
            <h1 className="page-title">New purchase</h1>
            <p className="page-subtitle">Cars and items bought from a supplier. This is how new and used cars get into stock.</p>
          </div>
        </div>
      </div>

      <div className="pos-layout">
        <div className="pos-lines">
          <div className="pos-add-buttons">
            {Object.entries(KINDS).map(([kind, k]) => (
              <button key={kind} type="button" className="pos-add-btn" onClick={() => addLine(kind)}>
                <FaPlus /> {k.icon} {k.label}
              </button>
            ))}
          </div>
          {lines.length === 0 && (
            <div className="pos-empty">
              Click a button above to add what you bought. One purchase can mix new cars, used cars, accessories and other items.
            </div>
          )}
          {lines.map((l, i) => (
            <PurchaseLineCard
              key={l.key}
              ref={(el) => { lineRefs.current[l.key] = el; }}
              l={l} index={i} opts={opts} setOpts={setOpts} receiveNow={receiveNow}
              error={error && error.line === i ? error.message : null}
              update={(patch) => updateLine(l.key, patch)}
              updateUsed={(patch) => updateUsed(l.key, patch)}
              remove={() => removeLine(l.key)}
              chooseModel={(v) => chooseModel(l, v)}
            />
          ))}
        </div>

        <aside className="pos-panel">
          <div className="form-group">
            <label>Supplier <span className="required">*</span></label>
            <FkSelect target="suppliers" value={supplier} required options={opts.suppliers}
              setOptions={(list) => setOpts((o) => ({ ...o, suppliers: list }))}
              onChange={(v) => { setSupplier(v); setError(null); }} />
          </div>

          <label className="pos-check">
            <input type="checkbox" checked={receiveNow} onChange={(e) => setReceiveNow(e.target.checked)} />
            <span><strong>Goods received now</strong><small>Adds everything to stock when you save. Untick for a factory order that arrives later.</small></span>
          </label>
          {!receiveNow && (
            <div className="form-group">
              <label>Expected arrival</label>
              <input type="date" value={expectedDate} onChange={(e) => setExpectedDate(e.target.value)} />
            </div>
          )}

          <div className="pos-totals">
            {lines.map((l, i) => (
              <div key={l.key} className="pos-total-row">
                <span>{i + 1}. {lineTitle(l, opts)}{l.kind !== 'used_car' && Number(l.quantity) > 1 ? ` × ${l.quantity}` : ''}</span>
                <span>{money(lineCents(l) / 100)}</span>
              </div>
            ))}
            <div className="pos-total-row pos-grand"><span>Total</span><span>{money(totalCents / 100)}</span></div>
          </div>

          <div className="form-group">
            <label>Payment</label>
            <div className="pos-methods">
              {METHODS.map((m) => (
                <button key={m.value} type="button" className={`pos-method ${method === m.value ? 'active' : ''}`} onClick={() => setMethod(m.value)}>{m.label}</button>
              ))}
            </div>
          </div>
          {method !== 'credit' && (
            <div className="form-group">
              <label>Paid now ($)</label>
              <div className="fk-select">
                <input type="number" min="0" step="0.01" value={payTouched ? payAmount : centsToStr(totalCents)}
                  onChange={(e) => { setPayTouched(true); setPayAmount(e.target.value); }} />
                <button type="button" className="btn-quick-add" onClick={() => { setPayTouched(false); setPayAmount(''); }}>Full</button>
              </div>
              <small>Pay part now and the rest later: type the amount paid today.</small>
            </div>
          )}
          <div className={`pos-owed ${owedCents > 0 ? 'has-debt' : ''}`}>
            <span>Still owed to supplier</span><strong>{money(owedCents / 100)}</strong>
          </div>

          <div className="form-group">
            <label>Note</label>
            <textarea rows="2" value={note} placeholder="Invoice number, anything to remember" onChange={(e) => setNote(e.target.value)} />
          </div>

          {error && (
            <div className="error-message" style={{ marginBottom: 10 }}>
              {error.line != null ? `Line ${error.line + 1}: ` : ''}{error.message}
            </div>
          )}
          <button type="button" className="btn btn-primary pos-save" disabled={saving} onClick={submit}>
            <FaSave /> {saving ? 'Saving...' : 'Save purchase'}
          </button>
        </aside>
      </div>
    </div>
  );
};

export default PurchaseNew;
