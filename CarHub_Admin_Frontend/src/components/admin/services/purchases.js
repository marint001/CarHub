import api from './api';

// Buying stock from suppliers (backend: cars/purchase_views.py)
const base = '/api/cars/staff/purchases';

export const listPurchases = async (params = {}) => (await api.get(`${base}/`, { params })).data;
export const getPurchase = async (id) => (await api.get(`${base}/${id}/`)).data;
export const createPurchase = async (body) => (await api.post(`${base}/new/`, body)).data;
export const receivePurchase = (id) => api.post(`${base}/${id}/receive/`);
export const cancelPurchase = (id) => api.post(`${base}/${id}/cancel/`);
export const addSupplierPayment = async (id, body) => (await api.post(`${base}/${id}/payments/`, body)).data;
export const deleteSupplierPayment = async (paymentId) => (await api.delete(`/api/cars/staff/supplier-payments/${paymentId}/`)).data;
export const getPurchaseOptions = async () => (await api.get('/api/cars/staff/purchase-options/')).data;
export const getModelOptions = async (carModelId) =>
  (await api.get('/api/cars/staff/unit-options/', { params: { car_model: carModelId } })).data;

// Money as whole cents, so 0.1 + 0.2 adds up exactly. '' or bad input = 0.
export const toCents = (v) => {
  const n = parseFloat(v);
  return Number.isFinite(n) ? Math.round(n * 100) : 0;
};
export const centsToStr = (c) => (c / 100).toFixed(2);
export const money = (v) => {
  const n = typeof v === 'number' ? v : parseFloat(v || 0);
  return `$${n.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
};

export const STATUS_LABEL = { ordered: 'Ordered (not here yet)', received: 'Received', cancelled: 'Cancelled' };
export const STATUS_BADGE = { ordered: 'badge-reserved', received: 'badge-available', cancelled: 'badge-sold' };
export const PAYMENT_LABEL = {
  unpaid: 'Unpaid', partly_paid: 'Part paid', paid: 'Paid', refund_due: 'Supplier owes refund', none: '—',
};
export const PAYMENT_BADGE = {
  unpaid: 'badge-sold', partly_paid: 'badge-reserved', paid: 'badge-available', refund_due: 'badge-new', none: '',
};

// Suppliers (account page: totals, purchases, payments)
export const listSuppliers = async (params = {}) => (await api.get('/api/cars/staff/suppliers/', { params })).data;
export const getSupplier = async (id) => (await api.get(`/api/cars/staff/suppliers/${id}/`)).data;
export const paySupplier = async (id, body) => (await api.post(`/api/cars/staff/suppliers/${id}/pay/`, body)).data;

// Photos of a used car created by a purchase (sent after the purchase is saved)
export const uploadUsedCarPhotos = async (usedCarId, files) => {
  const fd = new FormData();
  files.forEach((f) => fd.append('uploaded_images', f));
  return (await api.patch(`/api/cars/staff/used-cars/${usedCarId}/`, fd)).data;
};
