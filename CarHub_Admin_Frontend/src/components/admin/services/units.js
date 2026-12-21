import api from './api';

export const listUnits = async (params = {}) =>
  (await api.get('/api/cars/staff/units/', { params: { page_size: 50, ...params } })).data.results;
export const getUnit = async (id) => (await api.get(`/api/cars/staff/units/${id}/`)).data;
export const createUnit = async (body) => (await api.post('/api/cars/staff/units/', body)).data;
export const updateUnit = async (id, body) => (await api.patch(`/api/cars/staff/units/${id}/`, body)).data;
export const deleteUnit = (id) => api.delete(`/api/cars/staff/units/${id}/`);
export const getUnitChoices = async () => (await api.get('/api/cars/staff/unit-choices/')).data;
export const getUnitOptions = async (carModel) =>
  (await api.get('/api/cars/staff/unit-options/', { params: { car_model: carModel } })).data;

// order items / payments
export const getSuggestions = async (itemId) =>
  (await api.get(`/api/cars/staff/order-items/${itemId}/suggestions/`)).data;
export const assignUnit = async (itemId, unit) =>
  (await api.patch(`/api/cars/staff/order-items/${itemId}/unit/`, { unit })).data;
export const addPayment = async (orderId, body) =>
  (await api.post(`/api/cars/staff/orders/${orderId}/payments/`, body)).data;
export const deletePayment = (id) => api.delete(`/api/cars/staff/payments/${id}/`);
