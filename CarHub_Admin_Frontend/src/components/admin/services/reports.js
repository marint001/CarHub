import api from './api';

// name: sales | best-sellers | stock | money | purchases. Empty filter values are left out.
export const getReport = async (name, params = {}) => {
  const clean = Object.fromEntries(Object.entries(params).filter(([, v]) => v !== '' && v != null));
  return (await api.get(`/api/cars/staff/reports/${name}/`, { params: clean })).data;
};

// The same report with the same filters as an Excel file (made by the backend, cars/report_excel.py).
export const downloadExcel = async (name, params = {}) => {
  const clean = Object.fromEntries(Object.entries(params).filter(([, v]) => v !== '' && v != null));
  const tz = Intl.DateTimeFormat().resolvedOptions().timeZone;
  const { data } = await api.get(`/api/cars/staff/reports/${name}/`, { params: { ...clean, tz, export: 'xlsx' }, responseType: 'blob' });
  const url = URL.createObjectURL(data);
  const a = document.createElement('a');
  a.href = url;
  a.download = `carhub-${name}${clean.from ? `-${clean.from}` : ''}${clean.to ? `-to-${clean.to}` : ''}.xlsx`;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
};

export const getReportOptions = async () => (await api.get('/api/cars/staff/reports/options/')).data;
