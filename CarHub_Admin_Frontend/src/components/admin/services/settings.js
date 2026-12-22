import api from './api';

export const getShopSettings = async () => (await api.get('/api/cars/staff/settings/')).data;

export const saveShopSettings = async (deposit_percent) =>
  (await api.patch('/api/cars/staff/settings/', { deposit_percent })).data;
