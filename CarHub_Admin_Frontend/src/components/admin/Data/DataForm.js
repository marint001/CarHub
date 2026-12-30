import React, { useState, useEffect } from 'react';
import { useNavigate, useParams, useSearchParams, Navigate } from 'react-router-dom';
import { FaArrowLeft, FaSave } from 'react-icons/fa';
import { toast } from 'react-toastify';
import LoadingSpinner from '../../common/LoadingSpinner';
import { getMeta, getRow, getOptions, saveRow } from '../services/crud';
import api from '../services/api';
import InlineTable from './InlineTable';
import { FieldInput } from './FormFields';
import { PAGE_HELP } from './labels';

// Child tables shown under a parent's edit form (like Django admin inlines).
export const INLINES = {
  'car-models': [
    { slug: 'model-colors', parentField: 'car_model', title: 'Colors' },
    { slug: 'model-engines', parentField: 'car_model', title: 'Engines' },
    { slug: 'model-transmissions', parentField: 'car_model', title: 'Transmissions' },
    { slug: 'model-brakes', parentField: 'car_model', title: 'Brakes' },
    { slug: 'model-exhausts', parentField: 'car_model', title: 'Exhausts' },
    { slug: 'model-wheel-packages', parentField: 'car_model', title: 'Wheel packages' },
    { slug: 'model-features', parentField: 'car_model', title: 'Features' },
    { slug: 'model-specs', parentField: 'car_model', title: 'Specifications', single: true },
    { slug: 'model-images', parentField: 'car_model', title: 'Images' },
  ],
  'accessories': [
    { slug: 'accessory-images', parentField: 'accessory', title: 'Images' },
    { slug: 'accessory-compatibility', parentField: 'accessory', title: 'Compatible cars' },
  ],
  'feature-categories': [{ slug: 'features', parentField: 'category', title: 'Features in this group' }],
  'brands': [{ slug: 'cars', parentField: 'brand', title: 'Car names' }],
  'purchases': [{ slug: 'purchase-items', parentField: 'purchase', title: 'Items bought (new car model with its options, used car, or accessory)' }],
};

// New car models have their own step-by-step page.
const DataForm = () => {
  const { slug, id } = useParams();
  if (slug === 'car-models') return <Navigate to={`/admin/new-cars/${id || 'new'}`} replace />;
  return <GenericDataForm key={`${slug}-${id || 'new'}`} slug={slug} id={id} />;
};

const GenericDataForm = ({ slug, id }) => {
  const [searchParams] = useSearchParams();
  const navigate = useNavigate();
  const isEditing = !!id;

  const [meta, setMeta] = useState(null);
  const [values, setValues] = useState({});
  const [options, setOptions] = useState({}); // target slug -> [{id,label}]
  const [errors, setErrors] = useState({});
  const [saving, setSaving] = useState(false);
  const [existing, setExisting] = useState({});

  useEffect(() => {
    (async () => {
      try {
        const m = await getMeta(slug);
        setMeta(m);
        const targets = [...new Set(m.fields.filter((f) => f.type === 'fk' && f.target).map((f) => f.target))];
        const opts = {};
        await Promise.all(targets.map(async (t) => { opts[t] = await getOptions(t); }));
        setOptions(opts);

        const init = {};
        m.fields.forEach((f) => {
          init[f.name] = f.type === 'boolean' ? !!f.default : '';
          if (searchParams.get(f.name)) init[f.name] = searchParams.get(f.name); // prefill from ?field=
        });
        if (isEditing) {
          const row = await getRow(slug, id);
          m.fields.forEach((f) => {
            if (f.type === 'image') return;
            init[f.name] = row[f.name] ?? (f.type === 'boolean' ? false : '');
          });
          setExisting(row);
        }
        setValues(init);
      } catch (e) {
        toast.error('Failed to load form');
      }
    })();
  }, [slug, id]); // eslint-disable-line react-hooks/exhaustive-deps

  const set = (name, v) => {
    setValues({ ...values, [name]: v });
    if (errors[name]) setErrors({ ...errors, [name]: '' });
  };

  const submit = async (e) => {
    e.preventDefault();
    setSaving(true);
    try {
      const saved = await saveRow(slug, id, values, meta.fields);
      toast.success('Saved');
      if (!isEditing && INLINES[slug]) {
        // Go straight to the edit page so the child tables can be filled in.
        navigate(`/admin/data/${slug}/${saved.id}`, { replace: true });
      } else {
        navigate(-1);
      }
    } catch (err) {
      const d = err.response?.data;
      if (d && typeof d === 'object') {
        setErrors(Object.fromEntries(Object.entries(d).map(([k, v]) => [k, [].concat(v).join(' ')])));
      }
      toast.error('Save failed - check the form');
    } finally {
      setSaving(false);
    }
  };

  const purchaseAction = async (action) => {
    if (!window.confirm(action === 'receive' ? 'Mark as received and add everything to stock?' : 'Cancel this purchase?')) return;
    try {
      const { data } = await api.post(`/api/cars/staff/purchases/${id}/${action}/`);
      setExisting({ ...existing, ...data });
      toast.success(action === 'receive' ? 'Received - stock added' : 'Purchase cancelled');
    } catch (err) {
      toast.error(err.response?.data?.error || 'Failed');
    }
  };

  if (!meta) return <LoadingSpinner />;
  const fields = meta.fields.filter((f) => !f.read_only);
  const readOnly = meta.fields.filter((f) => f.read_only && existing[f.name] !== undefined && isEditing);
  const nonField = errors.non_field_errors || errors.detail;

  const input = (f) => (
    <FieldInput
      f={f} value={values[f.name]} error={errors[f.name]} existing={existing} options={options}
      setOptions={(t, list) => setOptions((o) => ({ ...o, [t]: list }))}
      onChange={(v) => set(f.name, v)}
    />
  );

  return (
    <div className="form-page animate-fade-in">
      <div className="form-page-header">
        <div className="header-left">
          <button onClick={() => navigate(-1)} className="btn-back"><FaArrowLeft /> Back</button>
          <div>
            <h1 className="page-title">{isEditing ? 'Edit' : 'Add'} — {meta.label}</h1>
            {isEditing && <p className="page-subtitle">{existing._label}</p>}
          </div>
        </div>
      </div>
      {PAGE_HELP[slug] && <p className="page-help">{PAGE_HELP[slug]}</p>}

      <form onSubmit={submit} className="form-container">
        <div className="form-section">
          {nonField && <div className="error-message" style={{ marginBottom: 12 }}>{[].concat(nonField).join(' ')}</div>}
          {fields.map((f) => (
            <div className="form-group" key={f.name} style={{ marginBottom: 16 }}>
              <label>{f.label}{f.required && <span className="required"> *</span>}</label>
              {input(f)}
              {f.help && <small>{f.help}</small>}
              {errors[f.name] && <span className="error-message">{errors[f.name]}</span>}
            </div>
          ))}
          {readOnly.map((f) => (
            <div className="form-group" key={f.name} style={{ marginBottom: 16, opacity: 0.7 }}>
              <label>{f.label}</label>
              <div>{String(existing[f.name])}</div>
            </div>
          ))}
        </div>
        <div className="form-actions">
          <button type="button" className="btn btn-secondary" onClick={() => navigate(-1)}>Cancel</button>
          <button type="submit" className="btn btn-primary" disabled={saving}>
            <FaSave /> {saving ? 'Saving...' : 'Save'}
          </button>
        </div>
      </form>

      {slug === 'purchases' && isEditing && existing.status === 'ordered' && (
        <div className="form-section" style={{ marginTop: 16 }}>
          <h3 className="form-section-title">Purchase status: ordered</h3>
          <p style={{ opacity: 0.8 }}>
            When the goods arrive, click Receive: new cars become Car Units, used cars become available,
            accessory stock goes up. This can only happen once.
          </p>
          <button type="button" className="btn btn-primary" onClick={() => purchaseAction('receive')}>Receive (add to stock)</button>{' '}
          <button type="button" className="btn btn-secondary" onClick={() => purchaseAction('cancel')}>Cancel purchase</button>
        </div>
      )}

      {isEditing && (INLINES[slug] || []).map((inl) => (
        <InlineTable key={inl.slug} {...inl} parentId={id} />
      ))}
      {!isEditing && INLINES[slug] && (
        <p style={{ opacity: 0.7, marginTop: 16 }}>
          Save first — then you can add {INLINES[slug].map((i) => i.title.toLowerCase()).join(', ')} here.
        </p>
      )}
    </div>
  );
};

export default DataForm;
