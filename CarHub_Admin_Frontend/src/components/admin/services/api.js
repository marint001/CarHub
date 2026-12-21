import axios from 'axios';

const API_URL = process.env.REACT_APP_API_URL || 'http://localhost:8000';

const client = axios.create({ baseURL: API_URL });

// Attach the access token to every request.
client.interceptors.request.use((config) => {
  const token = localStorage.getItem('adminToken');
  if (token) config.headers.Authorization = `Bearer ${token}`;
  return config;
});

// On 401, try the refresh token once, then retry; otherwise log out.
client.interceptors.response.use(
  (res) => res,
  async (error) => {
    const original = error.config;
    const refresh = localStorage.getItem('adminRefresh');
    const isTokenCall = original?.url?.includes('/api/token/');

    if (error.response?.status === 401 && !original._retry && refresh && !isTokenCall) {
      original._retry = true;
      try {
        const { data } = await axios.post(`${API_URL}/api/token/refresh/`, { refresh });
        localStorage.setItem('adminToken', data.access);
        original.headers.Authorization = `Bearer ${data.access}`;
        return client(original);
      } catch (e) {
        // fall through to logout
      }
    }
    if (error.response?.status === 401 && !isTokenCall) {
      localStorage.removeItem('adminToken');
      localStorage.removeItem('adminRefresh');
      localStorage.removeItem('adminUser');
      window.location.href = '/admin/login';
    }
    return Promise.reject(error);
  }
);

export default client;
