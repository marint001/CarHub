import React, { useState, useEffect, useRef } from 'react';
import { useNavigate, useParams, useSearchParams, Link } from 'react-router-dom';
import { toast } from 'react-toastify';
import {
  FaArrowLeft, FaArrowRight, FaSave, FaCheckCircle, FaExclamationTriangle, FaInfoCircle, FaEdit, FaPlus,
} from 'react-icons/fa';
import LoadingSpinner from '../../common/LoadingSpinner';
import { getMeta, getRow, getOptions, listRows, saveRow } from '../services/crud';
import { FkSelect } from '../Data/FormFields';
import InlineTable from '../Data/InlineTable';

// "Add a new car": one page, six steps.
//   Step 1 creates the car model (brand, name, year, price).
//   Steps 2-5 fill the tables that hang under it (engines, colors, features, photos ...).
//   Step 6 checks what is missing.
// URL: /admin/new-cars/new  or  /admin/new-cars/<id>?step=3

const STEPS = [
  { title: 'Basics', sub: 'Name, year, price' },
  { title: 'Engine & drive', sub: 'Engines, gearboxes, brakes' },
  { title: 'Colors & wheels', sub: 'Paint and wheel choices' },
  { title: 'Features', sub: 'Equipment and extras' },
  { title: 'Photos & size', sub: 'Pictures, dimensions' },
  { title: 'Check & finish', sub: 'What is missing' },
];

const EXTRA = 'Extra $ = added to the base price when the customer picks it (0 = included). The cheapest one is picked by default.';
const MISSING = 'Not in the list? Click New next to the dropdown to create it.';

// Tables shown on steps 2-5 (index = step number - 1)
const STEP_TABLES = {
  1: [
    { slug: 'model-engines', title: 'Engines', required: true, hint: `Which engines can the customer choose for this car? ${EXTRA} ${MISSING}` },
    { slug: 'model-transmissions', title: 'Transmissions (gearbox)', required: true, hint: `${EXTRA} ${MISSING}` },
    { slug: 'model-brakes', title: 'Brakes', hint: `Optional: leave empty if there is nothing to choose. ${EXTRA}` },
    { slug: 'model-exhausts', title: 'Exhausts', hint: `Optional: leave empty if there is nothing to choose. ${EXTRA}` },
  ],
  2: [
    { slug: 'model-colors', title: 'Paint colors', required: true, hint: `Paint colors offered for this car. ${EXTRA} ${MISSING}` },
    { slug: 'model-wheel-packages', title: 'Wheel packages', required: true, hint: `A wheel package = rim design + rim size + tyre + tyre size + color. ${EXTRA} ${MISSING} The pop-up can create the design, size and tyre too.` },
  ],
  3: [
    { slug: 'model-features', title: 'Features', hint: 'Pick features from the list (they are grouped, e.g. "Seats - Leather"). Features in a standard group with extra $ 0 come with every car automatically. In a group the customer chooses from, they pick one. To create a new group, use Features → Feature groups in the menu.' },
  ],
  4: [
    { slug: 'model-images', title: 'Photos', required: true, hint: 'Upload a photo, then click the save icon on its row. Tick "Is primary" on the main photo (shown on the car card). Order: 0 is shown first.' },
    { slug: 'model-specs', title: 'Size (specifications)', single: true, hint: 'Optional: inside and outside length, width and height.' },
  ],
};

const CHECKS = [
  { slug: 'model-engines', label: 'Engines', step: 2, required: true, warn: 'Customers cannot choose an engine.' },
  { slug: 'model-transmissions', label: 'Transmissions', step: 2, required: true, warn: 'Customers cannot choose a gearbox.' },
  { slug: 'model-brakes', label: 'Brakes', step: 2 },
  { slug: 'model-exhausts', label: 'Exhausts', step: 2 },
  { slug: 'model-colors', label: 'Paint colors', step: 3, required: true, warn: 'Customers cannot choose a color.' },
  { slug: 'model-wheel-packages', label: 'Wheel packages', step: 3, required: true, warn: 'Customers cannot choose wheels.' },
  { slug: 'model-features', label: 'Features', step: 4 },
  { slug: 'model-images', label: 'Photos', step: 5, required: true, warn: 'The website will show this car without a picture.' },
  { slug: 'model-specs', label: 'Size (specifications)', step: 5 },
];

// ---------- Step 1: basics ----------
const BasicsStep = ({ row, onSaved }) => {
  const [meta, setMeta] = useState(null);
  const [brands, setBrands] = useState([]);
  const [cars, setCars] = useState([]); // car names: {id, brand, name, _label}
  const [brand, setBrand] = useState('');
  const [values, setValues] = useState({
    car: '', year: new Date().getFullYear(), price: '', vip_price: '', cost: '',
    drive: '', fuel_tank: '', seating_capacity: '', description: '',
  });
  const [errors, setErrors] = useState({});
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    (async () => {
      try {
        const [m, b, c] = await Promise.all([
          getMeta('car-models'), getOptions('brands'), listRows('cars', { page_size: 1000, ordering: 'name' }),
        ]);
        setBrands(b);
        setCars(c.results);
        if (row) {
          const v = {};
          Object.keys(values).forEach((k) => { v[k] = row[k] ?? ''; });
          setValues(v);
          const car = c.results.find((x) => x.id === row.car);
          if (car) setBrand(String(car.brand));
        }
        setMeta(m);
      } catch (e) {
        toast.error('Failed to load the form');
      }
    })();
  }, [row]); // eslint-disable-line react-hooks/exhaustive-deps

  const set = (name, v) => {
    setValues((s) => ({ ...s, [name]: v }));
    setErrors((e) => ({ ...e, [name]: '' }));
  };

  const submit = async (e) => {
    e.preventDefault();
    const errs = {};
    if (!values.car) errs.car = 'Choose the brand and the car name';
    if (!values.year) errs.year = 'Year is required';
    if (values.price === '') errs.price = 'Price is required';
    if (Object.keys(errs).length) { setErrors(errs); return; }
    setSaving(true);
    try {
      const saved = await saveRow('car-models', row?.id, values, meta.fields);
      toast.success(row ? 'Saved' : 'Car created. Now add its options.');
      onSaved(saved);
    } catch (err) {
      const d = err.response?.data;
      if (d && typeof d === 'object') setErrors(Object.fromEntries(Object.entries(d).map(([k, v]) => [k, [].concat(v).join(' ')])));
      toast.error('Save failed - check the form');
    } finally {
      setSaving(false);
    }
  };

  if (!meta) return <LoadingSpinner />;
  const carOptions = cars.filter((c) => String(c.brand) === String(brand)).map((c) => ({ id: c.id, label: c.name }));
  const err = (n) => errors[n] && <span className="error-message">{errors[n]}</span>;
  const nonField = errors.non_field_errors || errors.detail;

  return (
    <form onSubmit={submit}>
      <div className="form-section">
        <h3 className="form-section-title">Which car is it?</h3>
        {nonField && <div className="error-message" style={{ marginBottom: 12 }}>{[].concat(nonField).join(' ')}</div>}
        <div className="form-row">
          <div className="form-group">
            <label>Brand <span className="required">*</span></label>
            <FkSelect
              target="brands" value={brand} required options={brands}
              setOptions={(list) => setBrands(list)}
              onChange={(v) => { setBrand(v); set('car', ''); }}
            />
            <small>The maker, for example Toyota.</small>
          </div>
          <div className="form-group">
            <label>Car name <span className="required">*</span></label>
            <FkSelect
              target="cars" value={values.car} required options={carOptions} disabled={!brand}
              prefill={{ brand }}
              setOptions={(list, newRow) => {
                if (!newRow) return;
                setCars((cs) => [...cs, newRow]);
                setBrand(String(newRow.brand));
              }}
              onChange={(v) => set('car', v)}
            />
            <small>{brand ? 'For example Camry. Same name for every year.' : 'Choose the brand first.'}</small>
            {err('car')}
          </div>
        </div>
        <div className="form-row">
          <div className="form-group">
            <label>Model year <span className="required">*</span></label>
            <input type="number" value={values.year} onChange={(e) => set('year', e.target.value)} className={errors.year ? 'error' : ''} />
            {err('year')}
          </div>
          <div className="form-group">
            <label>Drive</label>
            <input type="text" value={values.drive} placeholder="AWD, FWD or RWD" onChange={(e) => set('drive', e.target.value)} />
            {err('drive')}
          </div>
        </div>
      </div>

      <div className="form-section">
        <h3 className="form-section-title">Price</h3>
        <div className="form-row">
          <div className="form-group">
            <label>Base price ($) <span className="required">*</span></label>
            <input type="number" step="0.01" value={values.price} onChange={(e) => set('price', e.target.value)} className={errors.price ? 'error' : ''} />
            <small>Price with the cheapest options. Option prices are added on top.</small>
            {err('price')}
          </div>
          <div className="form-group">
            <label>VIP price ($)</label>
            <input type="number" step="0.01" value={values.vip_price} onChange={(e) => set('vip_price', e.target.value)} />
            <small>Optional. VIP customers see this base price instead.</small>
            {err('vip_price')}
          </div>
          <div className="form-group">
            <label>Cost ($)</label>
            <input type="number" step="0.01" value={values.cost} onChange={(e) => set('cost', e.target.value)} />
            <small>Optional. What the shop pays. Only used in reports, never shown to customers.</small>
            {err('cost')}
          </div>
        </div>
      </div>

      <div className="form-section">
        <h3 className="form-section-title">Details</h3>
        <div className="form-row">
          <div className="form-group">
            <label>Fuel tank (litres)</label>
            <input type="number" value={values.fuel_tank} onChange={(e) => set('fuel_tank', e.target.value)} />
            {err('fuel_tank')}
          </div>
          <div className="form-group">
            <label>Seats</label>
            <input type="number" value={values.seating_capacity} onChange={(e) => set('seating_capacity', e.target.value)} />
            {err('seating_capacity')}
          </div>
        </div>
        <div className="form-group">
          <label>Description</label>
          <textarea rows="4" value={values.description} placeholder="Shown on the car page of the website" onChange={(e) => set('description', e.target.value)} />
        </div>
      </div>

      <div className="wizard-nav">
        <span />
        <button type="submit" className="btn btn-primary" disabled={saving}>
          {saving ? 'Saving...' : row ? <><FaSave /> Save and continue <FaArrowRight /></> : <>Create car and continue <FaArrowRight /></>}
        </button>
      </div>
    </form>
  );
};

// ---------- Step 6: check ----------
const CheckStep = ({ row, goTo }) => {
  const [counts, setCounts] = useState(null);
  const [hasPrimary, setHasPrimary] = useState(true);

  useEffect(() => {
    (async () => {
      const c = {};
      await Promise.all(CHECKS.map(async (k) => {
        const d = await listRows(k.slug, { car_model: row.id, page_size: k.slug === 'model-images' ? 100 : 1 });
        c[k.slug] = d.count;
        if (k.slug === 'model-images') setHasPrimary(d.results.length === 0 || d.results.some((i) => i.is_primary));
      }));
      setCounts(c);
    })().catch(() => toast.error('Could not check the car'));
  }, [row.id]);

  if (!counts) return <LoadingSpinner />;
  const missing = CHECKS.filter((k) => k.required && !counts[k.slug]);

  return (
    <div>
      <div className="form-section">
        <h3 className="form-section-title">{row._label}</h3>
        <p style={{ opacity: 0.8, marginTop: 0 }}>
          Code {row.code} · base price ${row.price}{row.vip_price ? ` · VIP $${row.vip_price}` : ''}
        </p>
        {missing.length === 0 ? (
          <div className="wizard-ok"><FaCheckCircle /> Everything customers need is there. Everything is saved.</div>
        ) : (
          <div className="wizard-warn"><FaExclamationTriangle /> {missing.length} important part(s) missing. Everything you entered is saved; you can come back later.</div>
        )}
        <table className="check-table">
          <tbody>
            {CHECKS.map((k) => {
              const n = counts[k.slug];
              const bad = k.required && !n;
              return (
                <tr key={k.slug}>
                  <td className={bad ? 'check-bad' : n ? 'check-good' : 'check-neutral'}>
                    {bad ? <FaExclamationTriangle /> : n ? <FaCheckCircle /> : <FaInfoCircle />}
                  </td>
                  <td>{k.label}</td>
                  <td>{n ? `${n} added` : k.required ? 'none' : 'none (optional)'}</td>
                  <td className="check-msg">
                    {bad && k.warn}
                    {k.slug === 'model-images' && n > 0 && !hasPrimary && 'No photo is marked "Is primary".'}
                  </td>
                  <td><button type="button" className="btn-link" onClick={() => goTo(k.step)}><FaEdit /> Edit</button></td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>

      <div className="form-section">
        <h3 className="form-section-title">What next?</h3>
        <div className="wizard-next-links">
          <Link to="/admin/purchases/new" className="btn btn-secondary"><FaPlus /> Buy cars of this model (add to stock)</Link>
          <Link to="/admin/new-cars/new" className="btn btn-secondary"><FaPlus /> Add another new car</Link>
          <Link to="/admin/data/car-models" className="btn btn-primary"><FaCheckCircle /> Done</Link>
        </div>
        <p className="page-help" style={{ marginTop: 12 }}>
          A car model is the "recipe" customers configure. Real cars on the lot come in through Buying stock → New purchase
          and then appear under New cars → Cars in stock.
        </p>
      </div>
    </div>
  );
};

// ---------- Page ----------
const NewCarWizard = () => {
  const { id: rawId } = useParams();
  const id = rawId && rawId !== 'new' ? rawId : null;
  const [searchParams, setSearchParams] = useSearchParams();
  const navigate = useNavigate();
  const [row, setRow] = useState(null);
  const [loading, setLoading] = useState(!!id);
  const tableRefs = useRef({});

  const step = id ? Math.min(Math.max(parseInt(searchParams.get('step') || '1', 10) || 1, 1), STEPS.length) : 1;

  useEffect(() => {
    if (!id) { setRow(null); setLoading(false); return; }
    setLoading(true);
    getRow('car-models', id)
      .then(setRow)
      .catch(() => toast.error('Could not load this car'))
      .finally(() => setLoading(false));
  }, [id]);

  // Save unsaved rows of the current step before leaving it. Returns false if a row failed.
  const saveCurrent = async () => {
    const tables = STEP_TABLES[step - 1] || [];
    let ok = true;
    for (const t of tables) {
      const r = tableRefs.current[t.slug];
      // eslint-disable-next-line no-await-in-loop
      if (r && r.dirtyCount() > 0 && !(await r.saveAll())) ok = false;
    }
    if (!ok) toast.error('Some rows could not be saved. Fix the red messages first.');
    return ok;
  };

  const goTo = async (n) => {
    if (!id || n === step) return;
    if (!(await saveCurrent())) return;
    setSearchParams({ step: String(n) });
    window.scrollTo(0, 0);
  };

  const onBasicsSaved = (saved) => {
    setRow(saved);
    if (!id) navigate(`/admin/new-cars/${saved.id}?step=2`, { replace: true });
    else setSearchParams({ step: '2' });
    window.scrollTo(0, 0);
  };

  if (loading) return <LoadingSpinner />;
  const tables = STEP_TABLES[step - 1];

  return (
    <div className="form-page animate-fade-in">
      <div className="form-page-header">
        <div className="header-left">
          <button onClick={() => navigate('/admin/data/car-models')} className="btn-back"><FaArrowLeft /> All new cars</button>
          <div>
            <h1 className="page-title">{row ? row._label : 'Add a new car'}</h1>
            <p className="page-subtitle">
              {row ? 'Click a step to change that part.' : 'Start with the basics. The other steps open after you create the car.'}
            </p>
          </div>
        </div>
      </div>

      <ol className="wizard-steps">
        {STEPS.map((s, i) => {
          const n = i + 1;
          const locked = !id && n > 1;
          return (
            <li key={s.title}>
              <button
                type="button" disabled={locked} onClick={() => goTo(n)}
                className={`wizard-step ${n === step ? 'current' : ''} ${id && n < step ? 'done' : ''}`}
                title={locked ? 'Create the car first' : s.title}
              >
                <span className="wizard-num">{n}</span>
                <span className="wizard-text"><strong>{s.title}</strong><small>{s.sub}</small></span>
              </button>
            </li>
          );
        })}
      </ol>

      {step === 1 && <BasicsStep row={row} onSaved={onBasicsSaved} />}

      {tables && row && (
        <>
          {tables.map((t) => (
            <InlineTable
              key={`${t.slug}-${row.id}`}
              ref={(el) => { tableRefs.current[t.slug] = el; }}
              slug={t.slug} parentField="car_model" parentId={row.id}
              title={t.title} hint={t.hint} single={t.single}
              addLabel={t.single ? 'Add size' : `Add ${t.title.toLowerCase().replace(/ \(.*\)/, '').replace(/s$/, '')}`}
            />
          ))}
          <div className="wizard-nav">
            <button type="button" className="btn btn-secondary" onClick={() => goTo(step - 1)}><FaArrowLeft /> Back</button>
            <button type="button" className="btn btn-primary" onClick={() => goTo(step + 1)}>Save and continue <FaArrowRight /></button>
          </div>
        </>
      )}

      {step === STEPS.length && row && (
        <>
          <CheckStep row={row} goTo={goTo} />
          <div className="wizard-nav">
            <button type="button" className="btn btn-secondary" onClick={() => goTo(step - 1)}><FaArrowLeft /> Back</button>
            <span />
          </div>
        </>
      )}
    </div>
  );
};

export default NewCarWizard;
