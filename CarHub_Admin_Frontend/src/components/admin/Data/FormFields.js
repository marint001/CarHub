import React, { useState, useEffect } from 'react';
import { createPortal } from 'react-dom';
import { FaPlus, FaTimes, FaSave } from 'react-icons/fa';
import { toast } from 'react-toastify';
import { getMeta, getOptions, saveRow } from '../services/crud';
import { singular, PAGE_HELP } from './labels';

// A dropdown that points to another table (for example "Engine"), with a "+ New" button
// that opens a small pop-up to create the missing row without leaving the page.
//   target   = slug of the table the dropdown lists (e.g. 'engines')
//   options  = [{id, label}]   setOptions(newList, newRow) is called after a row is created
export const FkSelect = ({ target, value, onChange, options = [], setOptions, required, className, prefill, allowAdd = true, disabled }) => {
  const [adding, setAdding] = useState(false);
  return (
    <div className="fk-select">
      <select value={value ?? ''} onChange={(e) => onChange(e.target.value)} className={className} disabled={disabled}>
        <option value="">{required ? 'Select...' : '---'}</option>
        {options.map((o) => <option key={o.id} value={o.id}>{o.label}</option>)}
      </select>
      {allowAdd && target && !disabled && (
        <button type="button" className="btn-quick-add" onClick={() => setAdding(true)} title={`Create a new ${singular(target)}`}>
          <FaPlus /> New
        </button>
      )}
      {adding && (
        <QuickAddModal
          slug={target}
          prefill={prefill}
          onClose={() => setAdding(false)}
          onCreated={(row) => {
            if (setOptions) setOptions([...options, { id: row.id, label: row._label }], row);
            onChange(String(row.id));
            setAdding(false);
          }}
        />
      )}
    </div>
  );
};

// One form input drawn from a field definition (meta.fields entry of the generic API).
//   options = {targetSlug: [{id,label}]}   setOptions(targetSlug, list)
export const FieldInput = ({ f, value, onChange, options = {}, setOptions, existing = {}, error, prefill }) => {
  const v = value ?? '';
  const cls = error ? 'error' : '';
  switch (f.type) {
    case 'boolean':
      return <label className="checkbox-line"><input type="checkbox" checked={!!value} onChange={(e) => onChange(e.target.checked)} /> Yes</label>;
    case 'select':
      return (
        <select value={v} onChange={(e) => onChange(e.target.value)} className={cls}>
          {!f.required && <option value="">---</option>}
          {f.choices.map((c) => <option key={c.value} value={c.value}>{c.label}</option>)}
        </select>
      );
    case 'fk':
      return (
        <FkSelect
          target={f.target} value={v} onChange={onChange} required={f.required} className={cls}
          options={options[f.target] || []} prefill={prefill}
          setOptions={setOptions ? (list) => setOptions(f.target, list) : undefined}
        />
      );
    case 'date':
      return <input type="date" value={v} onChange={(e) => onChange(e.target.value)} className={cls} />;
    case 'textarea':
      return <textarea rows="4" value={v} onChange={(e) => onChange(e.target.value)} className={cls} />;
    case 'integer':
      return <input type="number" step="1" value={v} onChange={(e) => onChange(e.target.value)} className={cls} />;
    case 'decimal':
      return <input type="number" step="0.01" value={v} onChange={(e) => onChange(e.target.value)} className={cls} />;
    case 'image':
      return (
        <div>
          {existing[f.name] && <img src={existing[f.name]} alt="" style={{ height: 60, display: 'block', marginBottom: 8 }} />}
          <input type="file" accept="image/*" onChange={(e) => onChange(e.target.files[0] || '')} />
        </div>
      );
    default:
      if (f.name === 'hex_code') {
        // Color code: show a color picker next to the text box
        return (
          <div className="fk-select">
            <input type="color" value={/^#[0-9a-fA-F]{6}$/.test(v) ? v : '#000000'} onChange={(e) => onChange(e.target.value.toUpperCase())} style={{ width: 48, padding: 2 }} />
            <input type="text" value={v} maxLength={7} placeholder="#000000" onChange={(e) => onChange(e.target.value)} className={cls} />
          </div>
        );
      }
      return <input type="text" value={v} maxLength={f.max_length || undefined} onChange={(e) => onChange(e.target.value)} className={cls} />;
  }
};

const errorsFrom = (err) => {
  const d = err.response?.data;
  if (d && typeof d === 'object') return Object.fromEntries(Object.entries(d).map(([k, v]) => [k, [].concat(v).join(' ')]));
  return { non_field_errors: err.response ? `Save failed (server error ${err.response.status})` : 'Save failed: no answer from the server. Try again.' };
};

// How many pop-ups are open (a pop-up can open another one, e.g. a wheel package needs a
// wheel design). Escape closes only the top one.
let openModals = 0;

// Pop-up that creates one row of any generic table and hands it back with onCreated(row).
// prefill = {field: value} (e.g. {brand: 3} when adding a car name for a chosen brand).
export const QuickAddModal = ({ slug, prefill = {}, onClose, onCreated }) => {
  const [meta, setMeta] = useState(null);
  const [values, setValues] = useState({});
  const [options, setOptionsState] = useState({});
  const [errors, setErrors] = useState({});
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    (async () => {
      try {
        const m = await getMeta(slug);
        const targets = [...new Set(m.fields.filter((f) => f.type === 'fk' && f.target && !f.read_only).map((f) => f.target))];
        const opts = {};
        await Promise.all(targets.map(async (t) => { opts[t] = await getOptions(t); }));
        const init = {};
        m.fields.forEach((f) => {
          init[f.name] = f.type === 'boolean' ? !!f.default : '';
          if (prefill[f.name] !== undefined && prefill[f.name] !== '') init[f.name] = String(prefill[f.name]);
        });
        setOptionsState(opts);
        setValues(init);
        setMeta(m);
      } catch (e) {
        toast.error('Could not open the form');
        onClose();
      }
    })();
    openModals += 1;
    const level = openModals;
    const onKey = (e) => { if (e.key === 'Escape' && level === openModals) onClose(); };
    window.addEventListener('keydown', onKey);
    return () => { openModals -= 1; window.removeEventListener('keydown', onKey); };
  }, [slug]); // eslint-disable-line react-hooks/exhaustive-deps

  const submit = async (e) => {
    e.preventDefault();
    e.stopPropagation(); // do not also submit the page's own form behind the pop-up
    setSaving(true);
    try {
      const row = await saveRow(slug, null, values, meta.fields);
      toast.success(`New ${singular(slug)} created`);
      onCreated(row);
    } catch (err) {
      setErrors(errorsFrom(err));
    } finally {
      setSaving(false);
    }
  };

  const nonField = errors.non_field_errors || errors.detail;

  return createPortal(
    <div className="qa-overlay" onMouseDown={(e) => { if (e.target === e.currentTarget) onClose(); }}>
      <form className="qa-modal" onSubmit={submit}>
        <div className="qa-header">
          <h3>New {singular(slug)}</h3>
          <button type="button" className="qa-close" onClick={onClose} title="Close"><FaTimes /></button>
        </div>
        {PAGE_HELP[slug] && <p className="page-help">{PAGE_HELP[slug]}</p>}
        {!meta ? <p style={{ opacity: 0.7 }}>Loading...</p> : (
          <>
            {nonField && <div className="error-message" style={{ marginBottom: 12 }}>{[].concat(nonField).join(' ')}</div>}
            {meta.fields.filter((f) => !f.read_only).map((f) => (
              <div className="form-group" key={f.name} style={{ marginBottom: 14 }}>
                <label>{f.label}{f.required && <span className="required"> *</span>}</label>
                <FieldInput
                  f={f} value={values[f.name]} error={errors[f.name]} options={options}
                  setOptions={(t, list) => setOptionsState((o) => ({ ...o, [t]: list }))}
                  onChange={(v) => { setValues((s) => ({ ...s, [f.name]: v })); setErrors((er) => ({ ...er, [f.name]: '' })); }}
                />
                {f.help && <small>{f.help}</small>}
                {errors[f.name] && <span className="error-message">{errors[f.name]}</span>}
              </div>
            ))}
          </>
        )}
        <div className="form-actions" style={{ marginTop: 8 }}>
          <button type="button" className="btn btn-secondary" onClick={onClose}>Cancel</button>
          <button type="submit" className="btn btn-primary" disabled={saving || !meta}>
            <FaSave /> {saving ? 'Saving...' : 'Create'}
          </button>
        </div>
      </form>
    </div>,
    document.body,
  );
};
