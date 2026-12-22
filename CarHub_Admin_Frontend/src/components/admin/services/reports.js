import api from './api';

// name: sales | best-sellers | stock | money | purchases. Empty filter values are left out.
export const getReport = async (name, params = {}) => {
  const clean = Object.fromEntries(Object.entries(params).filter(([, v]) => v !== '' && v != null));
  return (await api.get(`/api/cars/staff/reports/${name}/`, { params: clean })).data;
};

export const getReportOptions = async () => (await api.get('/api/cars/staff/reports/options/')).data;
