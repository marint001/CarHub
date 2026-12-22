import api from './api';

// Everything the customer can do with their orders, in one place.
// All amounts come back from the backend as strings; show them with money(), never add them up here.

export const STATUS_LABELS = {
  pending_deposit: 'Waiting for deposit',
  reserved: 'Reserved',
  ready_for_pickup: 'Ready for pickup',
  completed: 'Completed',
  cancelled_by_customer: 'Cancelled by you',
  cancelled_by_shop: 'Cancelled by the shop',
  expired: 'Expired (deposit not paid in time)',
};

export const STATUS_COLORS = {
  pending_deposit: '#f4a261',
  reserved: '#2a9d8f',
  ready_for_pickup: '#457b9d',
  completed: '#2e7d32',
  cancelled_by_customer: '#888',
  cancelled_by_shop: '#e63946',
  expired: '#888',
};

export const statusLabel = (s) => STATUS_LABELS[s] || s;

// The order can still be cancelled in these states (same list as the backend).
export const CANCELLABLE = ['pending_deposit', 'reserved', 'ready_for_pickup'];

export const DELIVERY_LABELS = {
  requested: 'Delivery requested',
  scheduled: 'Delivery scheduled',
  out_for_delivery: 'Out for delivery',
  delivered: 'Delivered',
  cancelled: 'Delivery cancelled',
};

export const PAYMENT_LABELS = {
  deposit: 'Deposit',
  stage: 'Part payment',
  final: 'Final payment',
  refund: 'Refund',
};

export const METHOD_LABELS = { qr_code: 'QR code', card: 'Card', cash: 'Cash' };

// GET referral/check/?code= -> { valid, code, own_code, discount_percent } (400 with error if wrong)
export const checkReferral = async (code) =>
  (await api.get('/api/cars/referral/check/', { params: { code } })).data;

// body: { referral_code?, delivery?, delivery_address?, delivery_phone? }
export const placeOrder = async (body) => (await api.post('/api/cars/orders/place/', body)).data;

// method: 'qr_code' | 'card' (fake provider, always succeeds unless the order cannot be paid)
export const payDeposit = async (orderId, method) =>
  (await api.post(`/api/cars/orders/${orderId}/pay-deposit/`, { method })).data;

// Paginated: { count, next, previous, results }
export const getOrders = async (page = 1, status = '') =>
  (await api.get('/api/cars/orders/', { params: { page, ...(status ? { status } : {}) } })).data;

export const getOrder = async (id) => (await api.get(`/api/cars/orders/${id}/`)).data;

// What happens if I cancel: { can_cancel, message, paid, kept, refund }
export const cancelPreview = async (id) => (await api.get(`/api/cars/orders/${id}/cancel/`)).data;

export const cancelOrder = async (id, reason) =>
  (await api.post(`/api/cars/orders/${id}/cancel/`, { reason })).data;

export const getReferral = async () => (await api.get('/api/cars/referral/')).data;
