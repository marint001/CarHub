import api from './api';

export const getShopSettings = async () => (await api.get('/api/cars/staff/settings/')).data;

// saveShopSettings('10') saves the deposit %; saveShopSettings({ referral_discount_percent: '2' }) saves any fields
export const saveShopSettings = async (values) =>
  (await api.patch('/api/cars/staff/settings/', typeof values === 'object' ? values : { deposit_percent: values })).data;
