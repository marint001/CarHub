import api from './api';

const PLACEHOLDER = 'https://placehold.co/100x100?text=No+Image';

const cap = (s) => (s ? s.charAt(0).toUpperCase() + s.slice(1) : '');
const FUEL_LABEL = {
  petrol: 'Petrol', diesel: 'Diesel', hybrid: 'Hybrid',
  plug_in_hybrid: 'Plug-in Hybrid', electric: 'Electric',
};

// Backend record -> the shape the existing UI components expect.
export const fromApi = (c) => {
  const imgs = (c.images || []).map((i) => i.image);
  return {
    id: c.id,
    code: c.code,
    make: c.brand,
    model: c.model,
    year: c.year,
    price: Number(c.price),
    cost: Number(c.cost),
    vipPrice: c.vip_price ? Number(c.vip_price) : '',
    mileage: c.mileage,
    status: cap(c.status),
    fuelType: FUEL_LABEL[c.fuel_type] || c.fuel_type,
    transmission: c.transmission_name,
    color: c.exterior_color_name,
    condition: c.condition,
    vin: c.vin,
    description: c.description,
    createdAt: c.created_at,
    images: imgs.length ? imgs : [PLACEHOLDER],
    imageObjects: c.images || [],
    raw: c,
  };
};

export const listUsedCars = async () => {
  const { data } = await api.get('/api/cars/staff/used-cars/', { params: { page_size: 50 } });
  return data.results.map(fromApi);
};

export const getUsedCar = async (id) => {
  const { data } = await api.get(`/api/cars/staff/used-cars/${id}/`);
  return fromApi(data);
};

export const deleteUsedCar = (id) => api.delete(`/api/cars/staff/used-cars/${id}/`);

export const getOptions = async () => (await api.get('/api/cars/staff/used-car-options/')).data;

// payload: plain object; files: array of File. Sent as FormData (images need it).
export const saveUsedCar = async (id, payload, files = []) => {
  const fd = new FormData();
  Object.entries(payload).forEach(([k, v]) => {
    if (v !== '' && v !== null && v !== undefined) fd.append(k, v);
  });
  files.forEach((f) => fd.append('uploaded_images', f));
  const url = id ? `/api/cars/staff/used-cars/${id}/` : '/api/cars/staff/used-cars/';
  const { data } = await (id ? api.patch(url, fd) : api.post(url, fd));
  return fromApi(data);
};

export const deleteUsedCarImage = (carId, imageId) =>
  api.delete(`/api/cars/staff/used-cars/${carId}/images/${imageId}/`);
