import React, { useState, useEffect, useCallback, useRef, forwardRef, useImperativeHandle } from 'react';
import { FaPlus, FaSave, FaTrash } from 'react-icons/fa';
import { toast } from 'react-toastify';
import { getMeta, listRows, getOptions, saveRow, deleteRow } from '../services/crud';
import { FkSelect } from './FormFields';

// Editable table of child rows that belong to one parent record.
// e.g. the engines of one car model: slug="model-engines", parentField="car_model", parentId=3
// The parent page can call ref.current.saveAll() (returns true when every row is saved).
const InlineTable = forwardRef(({ title, slug, parentField, parentId, single = false, hint, addLabel, onChange }, ref) => {
  const [meta, setMeta] = useState(null);
  const [options, setOptions] = useState({});
  const [rows, setRows] = useState([]); // {key, id|null, values, dirty, error, existing}
  const rowsRef = useRef(rows);
  rowsRef.current = rows;

  const toValues = (row, fields) => {
    const v = {};
    fields.forEach((f) => {
      if (f.type === 'image') return;
      if (row) v[f.name] = row[f.name] ?? (f.type === 'boolean' ? false : '');
      else if (f.type === 'boolean') v[f.name] = false;
      else if (f.name === 'price') v[f.name] = '0'; // 0 = included in the car's base price
      else v[f.name] = '';
    });
    v[parentField] = parentId;
    return v;
  };

  const load = useCallback(async () => {
    try {
      const m = await getMeta(slug);
      setMeta(m);
      const targets = [...new Set(m.fields.filter((f) => f.type === 'fk' && f.target && f.name !== parentField).map((f) => f.target))];
      const opts = {};
      await Promise.all(targets.map(async (t) => { opts[t] = await getOptions(t); }));
      setOptions(opts);
      const data = await listRows(slug, { [parentField]: parentId, page_size: 1000, ordering: 'id' });
      setRows(data.results.map((r) => ({ key: `r${r.id}`, id: r.id, values: toValues(r, m.fields), existing: r, dirty: false, error: null })));
    } catch (e) {
      toast.error(`Failed to load ${title}`);
    }
  }, [slug, parentField, parentId]); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => { load(); }, [load]);

  const savedCount = rows.filter((r) => r.id).length;
  useEffect(() => { if (onChange) onChange(savedCount); }, [savedCount]); // eslint-disable-line react-hooks/exhaustive-deps

  const save = async (row, quiet = false) => {
    try {
      const saved = await saveRow(slug, row.id, row.values, meta.fields);
      setRows((rs) => rs.map((r) => (r.key === row.key
        ? { key: `r${saved.id}`, id: saved.id, values: toValues(saved, meta.fields), existing: saved, dirty: false, error: null }
        : r)));
      if (!quiet) toast.success('Saved');
      return true;
    } catch (err) {
      const d = err.response?.data;
      const label = (k) => meta.fields.find((f) => f.name === k)?.label || k;
      const msg = d && typeof d === 'object'
        ? Object.entries(d).map(([k, v]) => `${k === 'non_field_errors' || k === 'detail' ? '' : label(k) + ': '}${[].concat(v).join(' ')}`).join(' | ')
        : (err.response ? `Save failed (server error ${err.response.status})` : 'Save failed: no answer from the server. Try again.');
      setRows((rs) => rs.map((r) => (r.key === row.key ? { ...r, error: msg } : r)));
      return false;
    }
  };

  const saveAll = async () => {
    const dirty = rowsRef.current.filter((r) => r.dirty);
    let ok = true;
    for (const r of dirty) {
      // eslint-disable-next-line no-await-in-loop
      if (!(await save(r, true))) ok = false;
    }
    if (dirty.length && ok) toast.success(`${title}: saved`);
    return ok;
  };

  useImperativeHandle(ref, () => ({
    saveAll,
    dirtyCount: () => rowsRef.current.filter((r) => r.dirty).length,
  }));

  if (!meta) return <div className="form-section inline-block"><h3 className="form-section-title">{title}</h3><p style={{ opacity: 0.6 }}>Loading...</p></div>;
  const fields = meta.fields.filter((f) => !f.read_only && f.name !== parentField);
  const dirtyCount = rows.filter((r) => r.dirty).length;

  const update = (key, name, value) =>
    setRows((rs) => rs.map((r) => (r.key === key ? { ...r, values: { ...r.values, [name]: value }, dirty: true, error: null } : r)));

  const addRow = () =>
    setRows((rs) => [...rs, { key: `n${Date.now()}`, id: null, values: toValues(null, meta.fields), existing: {}, dirty: true, error: null }]);

  const remove = async (row) => {
    if (row.id) {
      if (!window.confirm('Remove this row?')) return;
      try { await deleteRow(slug, row.id); } catch (err) {
        toast.error(err.response?.data?.detail || 'Could not delete');
        return;
      }
    }
    setRows((rs) => rs.filter((r) => r.key !== row.key));
  };

  const cell = (row, f) => {
    const v = row.values[f.name] ?? '';
    const cls = row.error && row.error.includes(f.label) ? 'error' : '';
    if (f.type === 'boolean') return <input type="checkbox" checked={!!row.values[f.name]} onChange={(e) => update(row.key, f.name, e.target.checked)} />;
    if (f.type === 'select') return (
      <select value={v} className={cls} onChange={(e) => update(row.key, f.name, e.target.value)}>
        {!f.required && <option value="">---</option>}
        {f.choices.map((c) => <option key={c.value} value={c.value}>{c.label}</option>)}
      </select>
    );
    if (f.type === 'fk') return (
      <FkSelect
        target={f.target} value={v} required={f.required} className={cls}
        options={options[f.target] || []}
        setOptions={(list) => setOptions((o) => ({ ...o, [f.target]: list }))}
        onChange={(val) => update(row.key, f.name, val)}
      />
    );
    if (f.type === 'image') return (
      <div>
        {row.existing[f.name] && <img src={row.existing[f.name]} alt="" style={{ height: 36, display: 'block', marginBottom: 4 }} />}
        <input type="file" accept="image/*" onChange={(e) => update(row.key, f.name, e.target.files[0] || '')} />
      </div>
    );
    const type = f.type === 'integer' || f.type === 'decimal' ? 'number' : 'text';
    return <input type={type} step={f.type === 'decimal' ? '0.01' : undefined} value={v} className={cls}
      onChange={(e) => update(row.key, f.name, e.target.value)} />;
  };

  return (
    <div className="form-section inline-block">
      <div className="inline-head">
        <h3 className="form-section-title">{title} <span className="inline-count">{savedCount}</span></h3>
        {dirtyCount > 0 && (
          <div className="inline-unsaved">
            {dirtyCount} not saved yet
            <button type="button" className="btn btn-primary" onClick={saveAll}><FaSave /> Save all</button>
          </div>
        )}
      </div>
      {hint && <p className="page-help">{hint}</p>}
      <table className="inline-table">
        <thead>
          <tr>
            {fields.map((f) => <th key={f.name}>{f.label}{f.name === 'price' && ' (extra $)'}</th>)}
            <th></th>
          </tr>
        </thead>
        <tbody>
          {rows.map((row) => (
            <React.Fragment key={row.key}>
              <tr className={row.dirty ? 'row-dirty' : ''}>
                {fields.map((f) => <td key={f.name}>{cell(row, f)}</td>)}
                <td style={{ whiteSpace: 'nowrap' }}>
                  {row.dirty && (
                    <button type="button" className="btn btn-primary" onClick={() => save(row)} title="Save this row"><FaSave /></button>
                  )}{' '}
                  <button type="button" className="action-btn delete" onClick={() => remove(row)} title="Remove this row"><FaTrash /></button>
                </td>
              </tr>
              {row.error && <tr><td colSpan={fields.length + 1} className="row-error">{row.error}</td></tr>}
            </React.Fragment>
          ))}
          {rows.length === 0 && (
            <tr><td colSpan={fields.length + 1} style={{ opacity: 0.6 }}>None yet.</td></tr>
          )}
        </tbody>
      </table>
      {!(single && rows.length >= 1) && (
        <button type="button" className="btn btn-secondary" style={{ marginTop: 10 }} onClick={addRow}>
          <FaPlus /> {addLabel || `Add ${title.toLowerCase()}`}
        </button>
      )}
    </div>
  );
});

export default InlineTable;
