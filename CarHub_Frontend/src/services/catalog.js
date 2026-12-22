import { useEffect, useState } from 'react';
import api from './api';

// ---- helpers -------------------------------------------------------------

export const money = (value) => {
  const n = Number(value);
  if (!isFinite(n)) return 'Contact for price';
  return '$' + n.toLocaleString('en-US', { maximumFractionDigits: 0 });
};

// Backend gives { count, next, previous, results }. Fetch every page.
const fetchAll = async (path) => {
  let url = `${path}${path.includes('?') ? '&' : '?'}page_size=50`;
  const out = [];
  for (let i = 0; i < 20 && url; i++) {
    const { data } = await api.get(url);
    out.push(...(data.results || []));
    url = data.next ? data.next.replace(api.defaults.baseURL, '') : null;
  }
  return out;
};

// ---- map backend fields to the shape the existing components use ---------

// IDs are prefixed so a new car and a used car can never clash in the cart.
export const mapNewCar = (c) => {
  const priceNum = Number(c.vip_price && c.is_vip_visible ? c.vip_price : (typeof c.display_price === 'object' ? c.display_price?.price : c.display_price));
  return {
    id: c.id,
    cartId: `new-${c.id}`,
    kind: 'new',
    name: `${c.brand} ${c.model}`,
    brand: c.brand,
    model: c.model,
    year: c.year,
    price: money(priceNum),
    priceNumber: priceNum,
    image: c.image || '/logo512.png',
    category: c.drive || 'New',
    horsepower: c.drive || '',
    acceleration: c.seating_capacity ? `${c.seating_capacity} seats` : '',
    seats: c.seating_capacity || null,
    fuelTank: c.fuel_tank || null,
    description: c.description || '',
    era: 'new',
  };
};

export const mapUsedCar = (c) => {
  const imgs = c.images || [];
  const main = imgs.find((i) => i.is_primary) || imgs[0];
  const priceNum = Number(c.is_vip_visible && c.vip_price ? c.vip_price : c.price);
  return {
    id: c.id,
    cartId: `used-${c.id}`,
    kind: 'used',
    name: `${c.brand} ${c.model}`,
    brand: c.brand,
    model: c.model,
    year: c.year,
    price: money(priceNum),
    priceNumber: priceNum,
    image: main?.image || '/logo512.png',
    images: imgs.map((i) => i.image),
    category: c.fuel_type || 'Used',
    horsepower: c.transmission || '',
    acceleration: c.condition || '',
    mileage: c.mileage != null ? `${Number(c.mileage).toLocaleString()} km` : null,
    condition: c.condition,
    description: c.description || '',
    era: 'used',
  };
};

export const mapNewCarDetail = (c) => {
  const imgs = c.images || [];
  const main = imgs.find((i) => i.is_primary) || imgs[0];
  const priceNum = Number(c.is_vip_visible && c.vip_price ? c.vip_price : c.price);
  return {
    id: c.id,
    cartId: `new-${c.id}`,
    kind: 'new',
    name: `${c.brand} ${c.model}`,
    brand: c.brand,
    model: c.model,
    year: c.year,
    price: money(priceNum),
    priceNumber: priceNum,
    image: main?.image || '/logo512.png',
    images: imgs.map((i) => i.image),
    category: c.drive || 'New',
    engine: c.engines?.[0]?.name || undefined,
    options: {
      colors: c.colors || [],
      wheels: c.wheels || [],
      engines: c.engines || [],
      transmissions: c.transmissions || [],
      brakes: c.brakes || [],
      exhausts: c.exhausts || [],
      features: c.features || [],
    },
    specs: c.specs || null,
    fuelTank: c.fuel_tank,
    seats: c.seating_capacity,
    horsepower: c.drive || '',
    acceleration: c.seating_capacity ? `${c.seating_capacity} seats` : '',
    description: c.description || '',
    era: 'new',
  };
};

export const mapAccessory = (a) => {
  const imgs = a.images || [];
  const main = imgs.find((i) => i.is_primary) || imgs[0];
  const priceNum = Number(a.is_vip_visible && a.vip_price ? a.vip_price : a.price);
  return {
    id: a.id,
    cartId: `acc-${a.id}`,
    name: a.name,
    brand: a.compatibilities?.[0]?.brand || 'Universal',
    category: 'all',
    price: priceNum,
    image: main?.image || null,
    icon: '🧰',
    rating: 0,
    reviews: 0,
    description: a.description || '',
  };
};

// ---- fetch functions -----------------------------------------------------

export const getNewCars = async () => (await fetchAll('/api/cars/')).map(mapNewCar);
export const getUsedCars = async () => (await fetchAll('/api/cars/used-cars/')).map(mapUsedCar);
export const getAccessories = async () => (await fetchAll('/api/cars/accessories/')).map(mapAccessory);
// Exact price for a chosen set of options (the backend does the maths).
export const calculatePrice = async (carId, selection) =>
  (await api.post('/api/cars/configurator/', { car_model_id: carId, ...selection })).data;

export const getNewCar = async (id) => mapNewCarDetail((await api.get(`/api/cars/cars/${id}/`)).data);
export const getUsedCar = async (id) => mapUsedCar((await api.get(`/api/cars/used-cars/${id}/`)).data);

// ---- tiny hook: load once, expose { data, loading, error } ---------------

// Remember results while the page stays open so going back is instant.
const cache = {};

export const useLoad = (key, loader) => {
  const [state, setState] = useState({
    data: cache[key] || null,
    loading: !cache[key],
    error: null,
  });
  useEffect(() => {
    if (cache[key]) return;
    let alive = true;
    loader()
      .then((data) => {
        cache[key] = data;
        if (alive) setState({ data, loading: false, error: null });
      })
      .catch((err) => {
        if (alive) setState({ data: null, loading: false, error: err.message === 'Network Error' ? 'Cannot reach the server. Is the backend running on port 8000?' : 'Could not load data.' });
      });
    return () => { alive = false; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key]);
  return state;
};

export const clearCatalogCache = () => Object.keys(cache).forEach((k) => delete cache[k]);
