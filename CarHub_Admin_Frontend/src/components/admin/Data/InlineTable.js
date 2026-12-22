import React, { useState, useEffect, useCallback } from 'react';
import { FaPlus, FaSave, FaTrash } from 'react-icons/fa';
import { toast } from 'react-toastify';
import { getMeta, listRows, getOptions, saveRow, deleteRow } from '../services/crud';

// Editable table of child rows that belong to one parent record.
// e.g. the engines of one car model: slug="model-engines", parentField="car_model", parentId=3
const InlineTable = ({ title, slug, parentField, parentId, single = false }) => {
  const [meta, setMeta] = useState(null);
  const [options, setOptions] = useState({});
  const [rows, setRows] = useState([]); // {key, id|null, values, dirty, error, existing}

  const toValues = (row, fields) => {
    const v = {};
    fields.forEach((f) => {
      if (f.type === 'image') return;
      v[f.name] = row ? (row[f.name] ?? (f.type === 'boolean' ? false : '')) : (f.type === 'boolean' ? false : '');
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

  if (!meta) return null;
  const fields = meta.fields.filter((f) => !f.read_only && f.name !== parentField);

  const update = (key, name, value) =>
    setRows((rs) => rs.map((r) => (r.key === key ? { ...r, values: { ...r.values, [name]: value }, dirty: true, error: null } : r)));

  const addRow = () =>
    setRows((rs) => [...rs, { key: `n${Date.now()}`, id: null, values: toValues(null, meta.fields), existing: {}, dirty: true, error: null }]);

  const save = async (row) => {
    try {
      const saved = await saveRow(slug, row.id, row.values, meta.fields);
      setRows((rs) => rs.map((r) => (r.key === row.key
        ? { key: `r${saved.id}`, id: saved.id, values: toValues(saved, meta.fields), existing: saved, dirty: false, error: null }
        : r)));
      toast.success('Saved');
    } catch (err) {
      const d = err.response?.data;
      const msg = d && typeof d === 'object'
        ? Object.entries(d).map(([k, v]) => `${k === 'non_field_errors' ? '' : k + ': '}${[].concat(v).join(' ')}`).join(' | ')
        : 'Save failed';
      setRows((rs) => rs.map((r) => (r.key === row.key ? { ...r, error: msg } : r)));
    }
  };

  const remove = async (row) => {
    if (row.id) {
      if (!window.confirm('Delete this row?')) return;
      try { await deleteRow(slug, row.id); } catch (err) {
        toast.error(err.response?.data?.detail || 'Could not delete');
        return;
      }
    }
    setRows((rs) => rs.filter((r) => r.key !== row.key));
  };

  const cell = (row, f) => {
    const v = row.values[f.name] ?? '';
    const cls = row.error && row.error.includes(f.name) ? 'error' : '';
    if (f.type === 'boolean') return <input type="checkbox" checked={!!row.values[f.name]} onChange={(e) => update(row.key, f.name, e.target.checked)} />;
    if (f.type === 'select') return (
      <select value={v} className={cls} onChange={(e) => update(row.key, f.name, e.target.value)}>
        {!f.required && <option value="">---</option>}
        {f.choices.map((c) => <option key={c.value} value={c.value}>{c.label}</option>)}
      </select>
    );
    if (f.type === 'fk') return (
      <select value={v} className={cls} onChange={(e) => update(row.key, f.name, e.target.value)}>
        <option value="">{f.required ? 'Select...' : '---'}</option>
        {(options[f.target] || []).map((o) => <option key={o.id} value={o.id}>{o.label}</option>)}
      </select>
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
      <h3 className="form-section-title">{title}</h3>
      <table className="inline-table">
        <thead>
          <tr>
            {fields.map((f) => <th key={f.name}>{f.label}</th>)}
            <th></th>
          </tr>
        </thead>
        <tbody>
          {rows.map((row) => (
            <React.Fragment key={row.key}>
              <tr>
                {fields.map((f) => <td key={f.name}>{cell(row, f)}</td>)}
                <td style={{ whiteSpace: 'nowrap' }}>
                  {row.dirty && (
                    <button type="button" className="btn btn-primary" onClick={() => save(row)} title="Save row"><FaSave /></button>
                  )}{' '}
                  <button type="button" className="action-btn delete" onClick={() => remove(row)} title="Delete row"><FaTrash /></button>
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
          <FaPlus /> Add {title.toLowerCase()}
        </button>
      )}
    </div>
  );
};

export default InlineTable;
