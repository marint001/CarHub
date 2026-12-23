import api from './api';

export const listOrders = async (params = {}) =>
  (await api.get('/api/cars/staff/orders/', { params: { page_size: 50, ...params } })).data.results;

export const getOrder = async (id) => (await api.get(`/api/cars/staff/orders/${id}/`)).data;

export const getOrderStatuses = async () => (await api.get('/api/cars/staff/orders/statuses/')).data;

export const updateOrderStatus = async (id, status) =>
  (await api.patch(`/api/cars/staff/orders/${id}/`, { status })).data;

const STATUS_STYLE = {
  pending_deposit: { bg: 'rgba(136,136,136,0.15)', text: '#aaaaaa' },
  reserved: { bg: 'rgba(255,167,38,0.15)', text: '#FFA726' },
  ready_for_pickup: { bg: 'rgba(66,165,245,0.15)', text: '#42A5F5' },
  completed: { bg: 'rgba(76,175,80,0.15)', text: '#4CAF50' },
  cancelled_by_customer: { bg: 'rgba(239,83,80,0.15)', text: '#EF5350' },
  cancelled_by_shop: { bg: 'rgba(239,83,80,0.15)', text: '#EF5350' },
  expired: { bg: 'rgba(136,136,136,0.15)', text: '#777777' },
};
export const statusStyle = (s) => STATUS_STYLE[s] || STATUS_STYLE.pending_deposit;
export const statusLabel = (s) => (s == null || s === '' ? '—' : String(s)).replace(/_/g, ' ').replace(/^\w/, (c) => c.toUpperCase());
export const money = (v) => `$${Number(v).toLocaleString(undefined, { minimumFractionDigits: 2 })}`;
