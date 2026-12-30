import api from './api';

const base = '/api/accounts/staff/users/';

export const listUsers = async (params) => (await api.get(base, { params: { page_size: 20, ...params } })).data;
export const getUser = async (id) => (await api.get(`${base}${id}/`)).data;
export const saveUser = async (id, body) => (await (id ? api.patch(`${base}${id}/`, body) : api.post(base, body))).data;
export const resetPassword = async (id, newPassword) =>
  (await api.post(`${base}${id}/reset-password/`, { new_password: newPassword })).data;

// my own profile and password (every role)
export const getMyProfile = async () => (await api.get('/api/accounts/staff/me/')).data;
export const saveMyProfile = async (body) => (await api.patch('/api/accounts/staff/me/', body)).data;
export const changeMyPassword = async (current, next) =>
  (await api.post('/api/accounts/change-password/', { current_password: current, new_password: next })).data;
