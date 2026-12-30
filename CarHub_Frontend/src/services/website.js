import api from './api';

// Testimonials and footer, edited by staff in the admin dashboard (section "Website").
// The home page asks twice at the same moment (testimonials + footer): both share one request.
let request = null;
export const getWebsite = () => {
  if (!request) {
    request = api.get('/api/website/').then((r) => r.data).catch((e) => { request = null; throw e; });
  }
  return request;
};
