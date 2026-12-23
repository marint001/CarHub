import React, { useState, useEffect, useCallback } from 'react';
import { Link, useParams, useSearchParams } from 'react-router-dom';
import { FaPlus, FaEdit, FaTrash, FaDatabase } from 'react-icons/fa';
import { toast } from 'react-toastify';
import LoadingSpinner from '../../common/LoadingSpinner';
import ConfirmDialog from '../../common/ConfirmDialog';
import { getMeta, listRows, deleteRow } from '../services/crud';
import { PAGE_HELP, singular } from './labels';

export const renderCell = (row, name, fieldsByName) => {
  const f = fieldsByName[name];
  const v = row[name];
  if (!f) return String(v ?? '');
  if (f.type === 'fk') return row[`${name}_label`] ?? '—';
  if (f.type === 'boolean') return v ? '✓' : '—';
  if (f.type === 'image') return v ? <img src={v} alt="" style={{ height: 32, borderRadius: 4 }} /> : '—';
  if (f.type === 'select') return f.choices.find((c) => c.value === v)?.label ?? v;
  if (f.type === 'datetime') return v ? new Date(v).toLocaleString() : '—';
  return v === null || v === undefined || v === '' ? '—' : String(v);
};

const DataList = () => {
  const { slug } = useParams();
  const [searchParams, setSearchParams] = useSearchParams();
  const [meta, setMeta] = useState(null);
  const [data, setData] = useState({ results: [], count: 0 });
  const [search, setSearch] = useState('');
  const [page, setPage] = useState(1);
  const [loading, setLoading] = useState(true);
  const [del, setDel] = useState({ open: false, id: null });

  const filters = Object.fromEntries(searchParams.entries());
  const filterKey = searchParams.toString();

  useEffect(() => {
    setMeta(null); setSearch(''); setPage(1);
    getMeta(slug).then(setMeta).catch(() => toast.error('Failed to load page'));
  }, [slug]);

  const load = useCallback(() => {
    setLoading(true);
    listRows(slug, { page, search, ...Object.fromEntries(new URLSearchParams(filterKey)) })
      .then(setData)
      .catch(() => toast.error('Failed to load data'))
      .finally(() => setLoading(false));
  }, [slug, page, search, filterKey]);

  useEffect(() => { if (meta) load(); }, [meta, load]);

  const confirmDelete = async () => {
    try {
      await deleteRow(slug, del.id);
      toast.success('Deleted');
      load();
    } catch (err) {
      toast.error(err.response?.data?.detail || 'Could not delete');
    }
    setDel({ open: false, id: null });
  };

  if (!meta) return <LoadingSpinner />;
  const fieldsByName = Object.fromEntries(meta.fields.map((f) => [f.name, f]));
  const pages = Math.max(1, Math.ceil(data.count / 20));
  const qs = filterKey ? `?${filterKey}` : '';

  return (
    <div className="animate-fade-in">
      <div className="page-header">
        <div>
          <h1 className="page-title">{meta.label}</h1>
          <p className="page-subtitle">
            {data.count} record(s)
            {Object.keys(filters).length > 0 && (
              <> · filtered <button className="btn-filter-clear" onClick={() => setSearchParams({})}>clear filter</button></>
            )}
          </p>
        </div>
        <Link to={`/admin/data/${slug}/new${qs}`} className="btn btn-primary"><FaPlus /> Add {singular(slug) === 'item' ? '' : singular(slug)}</Link>
      </div>
      {PAGE_HELP[slug] && <p className="page-help">{PAGE_HELP[slug]}</p>}

      <div className="filter-bar">
        <div className="filter-search">
          <input
            type="text" placeholder="Search..." value={search}
            onChange={(e) => { setSearch(e.target.value); setPage(1); }}
          />
        </div>
      </div>

      {loading ? <LoadingSpinner /> : (
        <div className="table-container">
          <table>
            <thead>
              <tr>
                {meta.columns.map((c) => <th key={c}>{fieldsByName[c]?.label || c}</th>)}
                <th>Actions</th>
              </tr>
            </thead>
            <tbody>
              {data.results.length ? data.results.map((row) => (
                <tr key={row.id}>
                  {meta.columns.map((c) => <td key={c}>{renderCell(row, c, fieldsByName)}</td>)}
                  <td>
                    <div className="action-btns">
                      <Link to={`/admin/data/${slug}/${row.id}`} className="action-btn edit" title="Edit"><FaEdit /></Link>
                      <button className="action-btn delete" title="Delete" onClick={() => setDel({ open: true, id: row.id })}><FaTrash /></button>
                    </div>
                  </td>
                </tr>
              )) : (
                <tr>
                  <td colSpan={meta.columns.length + 1} className="empty-state">
                    <FaDatabase className="empty-icon" />
                    <div className="empty-title">Nothing here yet</div>
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      )}

      {pages > 1 && (
        <div style={{ display: 'flex', gap: 12, justifyContent: 'center', margin: '16px 0', alignItems: 'center' }}>
          <button className="btn btn-secondary" disabled={page <= 1} onClick={() => setPage(page - 1)}>Previous</button>
          <span>Page {page} of {pages}</span>
          <button className="btn btn-secondary" disabled={page >= pages} onClick={() => setPage(page + 1)}>Next</button>
        </div>
      )}

      <ConfirmDialog
        open={del.open}
        onClose={() => setDel({ open: false, id: null })}
        onConfirm={confirmDelete}
        title="Delete record"
        message="Delete this record? Related child records may be deleted with it. This cannot be undone."
      />
    </div>
  );
};

export default DataList;
