import api from './api';

const base = '/api/cars/staff/crud';

export const getResources = async () => (await api.get(`${base}/`)).data;
export const getMeta = async (slug) => (await api.get(`${base}/${slug}/meta/`)).data;

export const listRows = async (slug, params = {}) =>
  (await api.get(`${base}/${slug}/`, { params })).data;

export const getRow = async (slug, id) => (await api.get(`${base}/${slug}/${id}/`)).data;

export const deleteRow = (slug, id) => api.delete(`${base}/${slug}/${id}/`);

// Options for a foreign-key dropdown: [{id, label}]
export const getOptions = async (slug) => {
  const data = (await api.get(`${base}/${slug}/`, { params: { page_size: 1000 } })).data;
  return data.results.map((r) => ({ id: r.id, label: r._label }));
};

// values: {field: value}; fields: meta.fields. Sent as FormData so images work.
export const saveRow = async (slug, id, values, fields) => {
  const fd = new FormData();
  fields.forEach((f) => {
    if (f.read_only) return;
    const v = values[f.name];
    if (f.type === 'image') {
      if (v instanceof File) fd.append(f.name, v);
      return;
    }
    if (f.type === 'boolean') {
      fd.append(f.name, v ? 'true' : 'false');
      return;
    }
    if (v === '' || v === null || v === undefined) {
      if (id && f.type === 'fk' && f.allow_null) fd.append(f.name, '');
      else if (f.type === 'text' || f.type === 'textarea') fd.append(f.name, '');
      return;
    }
    fd.append(f.name, v);
  });
  const url = id ? `${base}/${slug}/${id}/` : `${base}/${slug}/`;
  return (await (id ? api.patch(url, fd) : api.post(url, fd))).data;
};
