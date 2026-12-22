import axios from 'axios';

// Set REACT_APP_API_URL in .env (restart `npm start` after changing it).
export const API_URL = process.env.REACT_APP_API_URL || 'http://localhost:8000';

const api = axios.create({ baseURL: API_URL });

// Send the login token with every request (if the user is logged in).
api.interceptors.request.use((config) => {
  const token = localStorage.getItem('carHubToken');
  if (token) config.headers.Authorization = `Bearer ${token}`;
  return config;
});

// If the token expired (401), get a new one with the refresh token and retry once.
api.interceptors.response.use(
  (res) => res,
  async (error) => {
    const original = error.config;
    const refresh = localStorage.getItem('carHubRefresh');
    const isTokenCall = original?.url?.includes('/api/token/');

    if (error.response?.status === 401 && !original._retry && refresh && !isTokenCall) {
      original._retry = true;
      try {
        const { data } = await axios.post(`${API_URL}/api/token/refresh/`, { refresh });
        localStorage.setItem('carHubToken', data.access);
        original.headers.Authorization = `Bearer ${data.access}`;
        return api(original);
      } catch (e) {
        localStorage.removeItem('carHubToken');
        localStorage.removeItem('carHubRefresh');
        localStorage.removeItem('carHubUser');
      }
    }
    return Promise.reject(error);
  }
);

// Turn a backend error into a short readable message.
export const errorMessage = (err, fallback = 'Something went wrong') => {
  const d = err?.response?.data;
  if (!d) return err?.message === 'Network Error' ? 'Cannot reach the server. Is the backend running?' : fallback;
  if (typeof d === 'string') return fallback;
  if (d.detail) return d.detail;
  if (d.error) return d.error;
  const first = Object.entries(d)[0];
  if (first) return `${first[0]}: ${Array.isArray(first[1]) ? first[1][0] : first[1]}`;
  return fallback;
};

export default api;
