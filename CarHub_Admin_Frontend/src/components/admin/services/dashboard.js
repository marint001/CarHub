import api from './api';

export const getDashboardStats = async () => (await api.get('/api/cars/staff/dashboard/')).data;
