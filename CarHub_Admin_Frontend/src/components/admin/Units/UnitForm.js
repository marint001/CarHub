import React, { useState, useEffect } from 'react';
import { useNavigate, useParams, Link } from 'react-router-dom';
import { FaArrowLeft, FaSave } from 'react-icons/fa';
import { toast } from 'react-toastify';
import LoadingSpinner from '../../common/LoadingSpinner';
import { getUnit, createUnit, updateUnit, getUnitChoices, getUnitOptions } from '../services/units';

const OPTION_FIELDS = [
  ['engine', 'Engine'], ['transmission', 'Transmission'], ['brake', 'Brake'],
  ['exhaust', 'Exhaust'], ['wheel_package', 'Wheel package'], ['color', 'Color'],
];

const UnitForm = () => {
  const { id } = useParams();
  const navigate = useNavigate();
  const isEditing = !!id;

  const [choices, setChoices] = useState(null);
  const [options, setOptions] = useState(null);
  const [v, setV] = useState({ car_model: '', source: 'factory', status: 'on_order', vin: '', cost: '', features: [] });
  const [opt, setOpt] = useState({});
  const [errors, setErrors] = useState({});
  const [saving, setSaving] = useState(false);
  const [label, setLabel] = useState('');

  useEffect(() => {
    getUnitChoices().then(setChoices).catch(() => toast.error('Failed to load'));
    if (isEditing) {
      getUnit(id).then((u) => {
        setV({ car_model: u.car_model, source: u.source, status: u.status, vin: u.vin || '', cost: u.cost ?? '', features: u.features });
        setOpt(Object.fromEntries(OPTION_FIELDS.map(([k]) => [k, u[k] ?? ''])));
        setLabel(`${u.code} — ${u.car_model_label}`);
        return getUnitOptions(u.car_model).then(setOptions);
      }).catch(() => toast.error('Failed to load unit'));
    }
  }, [id]); // eslint-disable-line react-hooks/exhaustive-deps

  const submit = async (e) => {
    e.preventDefault();
    setSaving(true);
    try {
      if (isEditing) {
        const body = { source: v.source, status: v.status, vin: v.vin || null, cost: v.cost === '' ? null : v.cost, features: v.features };
        OPTION_FIELDS.forEach(([k]) => { body[k] = opt[k] || null; });
        await updateUnit(id, body);
        toast.success('Saved');
        navigate('/admin/units');
      } else {
        const created = await createUnit({ car_model: v.car_model, source: v.source, status: v.status, vin: v.vin || null, cost: v.cost === '' ? null : v.cost });
        toast.success('Unit created — now choose its options');
        navigate(`/admin/units/${created.id}`, { replace: true });
      }
    } catch (err) {
      const d = err.response?.data;
      if (d && typeof d === 'object') setErrors(Object.fromEntries(Object.entries(d).map(([k, x]) => [k, [].concat(x).join(' ')])));
      toast.error('Save failed - check the form');
    } finally { setSaving(false); }
  };

  if (!choices || (isEditing && !options)) return <LoadingSpinner />;

  // group features by category
  const groups = {};
  (options?.features || []).forEach((f) => { (groups[f.category] = groups[f.category] || { configurable: f.configurable, items: [] }).items.push(f); });
  const toggleFeature = (fid, checked) =>
    setV({ ...v, features: checked ? [...v.features, fid] : v.features.filter((x) => x !== fid) });
  const setCategory = (items, fid) => {
    const ids = items.map((i) => i.id);
    setV({ ...v, features: [...v.features.filter((x) => !ids.includes(x)), ...(fid ? [Number(fid)] : [])] });
  };

  const err = (k) => errors[k] && <span className="error-message">{errors[k]}</span>;

  return (
    <div className="form-page animate-fade-in">
      <div className="form-page-header">
        <div className="header-left">
          <button onClick={() => navigate('/admin/units')} className="btn-back"><FaArrowLeft /> Back</button>
          <div>
            <h1 className="page-title">{isEditing ? 'Edit unit' : 'Add unit'}</h1>
            {isEditing && <p className="page-subtitle">{label}</p>}
          </div>
        </div>
      </div>

      {!isEditing && (
        <p className="page-help">
          Bought cars from a supplier? Use <Link to="/admin/purchases/new">Buying stock → New purchase</Link> instead: it adds the
          cars to stock with their options, features and VINs, and records the cost and what you owe. Use this form only for a
          single car you need to add by hand (for example a factory order typed in for a customer).
        </p>
      )}

      <form onSubmit={submit} className="form-container">
        <div className="form-section">
          <div className="form-group" style={{ marginBottom: 16 }}>
            <label>Car model <span className="required">*</span></label>
            <select value={v.car_model} disabled={isEditing} onChange={(e) => setV({ ...v, car_model: e.target.value })} required>
              <option value="">Select...</option>
              {choices.car_models.map((c) => <option key={c.id} value={c.id}>{c.label}</option>)}
            </select>
            {isEditing && <small>The car model cannot be changed after creation.</small>}
            {err('car_model')}
          </div>
          <div className="form-row">
            <div className="form-group">
              <label>Source</label>
              <select value={v.source} onChange={(e) => setV({ ...v, source: e.target.value })}>
                {choices.sources.map((s) => <option key={s.value} value={s.value}>{s.label}</option>)}
              </select>
            </div>
            <div className="form-group">
              <label>Status</label>
              <select value={v.status} onChange={(e) => setV({ ...v, status: e.target.value })}>
                {choices.statuses.map((s) => <option key={s.value} value={s.value}>{s.label}</option>)}
              </select>
              {err('status')}
            </div>
          </div>
          <div className="form-group" style={{ marginTop: 16 }}>
            <label>VIN (optional)</label>
            <input type="text" maxLength="17" value={v.vin}
              onChange={(e) => setV({ ...v, vin: e.target.value.toUpperCase() })} placeholder="17 characters" />
            {err('vin')}
          </div>
          <div className="form-group" style={{ marginTop: 16 }}>
            <label>Cost (what the shop paid)</label>
            <input type="number" min="0" step="0.01" value={v.cost}
              onChange={(e) => setV({ ...v, cost: e.target.value })}
              placeholder="Filled from the purchase when received; type it for a factory order" />
            {err('cost')}
          </div>
        </div>

        {isEditing && (
          <>
            <div className="form-section">
              <h3 className="form-section-title">Options</h3>
              {OPTION_FIELDS.map(([k, name]) => (
                <div className="form-group" key={k} style={{ marginBottom: 12 }}>
                  <label>{name}</label>
                  <select value={opt[k] ?? ''} onChange={(e) => setOpt({ ...opt, [k]: e.target.value })}>
                    <option value="">---</option>
                    {options[k].map((o) => <option key={o.id} value={o.id}>{o.label}</option>)}
                  </select>
                  {err(k)}
                </div>
              ))}
            </div>

            <div className="form-section">
              <h3 className="form-section-title">Features</h3>
              {err('features')}
              {Object.entries(groups).map(([cat, g]) => (
                <div key={cat} className="form-group" style={{ marginBottom: 12 }}>
                  <label>{cat} {g.configurable ? '(choose one)' : '(standard equipment)'}</label>
                  {g.configurable ? (
                    <select value={g.items.find((i) => v.features.includes(i.id))?.id ?? ''}
                      onChange={(e) => setCategory(g.items, e.target.value)}>
                      <option value="">None</option>
                      {g.items.map((i) => <option key={i.id} value={i.id}>{i.name}{Number(i.price) ? ` (+$${i.price})` : ''}</option>)}
                    </select>
                  ) : g.items.map((i) => (
                    <label key={i.id} style={{ display: 'block' }}>
                      <input type="checkbox" checked={v.features.includes(i.id)} onChange={(e) => toggleFeature(i.id, e.target.checked)} /> {i.name}
                    </label>
                  ))}
                </div>
              ))}
              {Object.keys(groups).length === 0 && <p style={{ opacity: 0.7 }}>This car model has no features set up.</p>}
            </div>
          </>
        )}
        {!isEditing && <p style={{ opacity: 0.7 }}>After creating, you can pick the options and features. Standard features are pre-selected automatically.</p>}

        <div className="form-actions">
          <button type="button" className="btn btn-secondary" onClick={() => navigate('/admin/units')}>Cancel</button>
          <button type="submit" className="btn btn-primary" disabled={saving}><FaSave /> {saving ? 'Saving...' : isEditing ? 'Save' : 'Create'}</button>
        </div>
      </form>
    </div>
  );
};

export default UnitForm;
