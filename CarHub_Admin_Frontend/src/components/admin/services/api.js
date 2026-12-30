import axios from 'axios';
import { toast } from 'react-toastify';

const API_URL = process.env.REACT_APP_API_URL || 'http://localhost:8000';

const client = axios.create({ baseURL: API_URL });

const logOut = () => {
  localStorage.removeItem('adminToken');
  localStorage.removeItem('adminRefresh');
  localStorage.removeItem('adminUser');
  window.location.href = '/admin/login';
};

// Get a new access token. Requests that need one at the same moment share one call.
let renewing = null;
const renewToken = () => {
  if (!renewing) {
    renewing = axios.post(`${API_URL}/api/token/refresh/`, { refresh: localStorage.getItem('adminRefresh') })
      .then(({ data }) => { localStorage.setItem('adminToken', data.access); return data.access; })
      .finally(() => { renewing = null; });
  }
  return renewing;
};

// true when the access token (valid for 60 minutes) has less than a minute left
const isExpiring = (token) => {
  try {
    const payload = JSON.parse(atob(token.split('.')[1].replace(/-/g, '+').replace(/_/g, '/')));
    return payload.exp * 1000 - Date.now() < 60000;
  } catch (e) {
    return false;
  }
};

// Attach the access token to every request. An old token is renewed BEFORE sending: a photo upload with an
// expired token gets a 502 from the web server instead of our 401, so the retry below never runs for it.
client.interceptors.request.use(async (config) => {
  let token = localStorage.getItem('adminToken');
  if (token && localStorage.getItem('adminRefresh') && !config.url?.includes('/api/token/') && isExpiring(token)) {
    try {
      token = await renewToken();
    } catch (e) {
      if (e.response?.status === 401) { logOut(); throw e; } // logged in too long ago
      // no connection: send with the old token, the normal error handling follows
    }
  }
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
        original.headers.Authorization = `Bearer ${await renewToken()}`;
        return client(original);
      } catch (e) {
        // fall through to logout
      }
    }
    if (error.response?.status === 401 && !isTokenCall) {
      logOut();
    }
    if (error.response?.status === 403 && original?.method !== 'get') {
      // many pages only say "Save failed"; this says why
      toast.error(error.response.data?.detail || 'Your role does not allow this.', { toastId: 'not-allowed' });
    }
    return Promise.reject(error);
  }
);

export default client;
