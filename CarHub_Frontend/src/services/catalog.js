import { useEffect, useState } from 'react';
import api from './api';

// ---- helpers -------------------------------------------------------------

export const money = (value) => {
  const n = Number(value);
  if (!isFinite(n)) return 'Contact for price';
  // whole amounts without cents ($51,507), others always with two digits ($5,150.70)
  const cents = Math.round(n * 100) % 100 !== 0;
  return '$' + n.toLocaleString('en-US', { minimumFractionDigits: cents ? 2 : 0, maximumFractionDigits: 2 });
};

// "2026-12-22T10:00:00Z" -> "22 Dec 2026"
export const shortDate = (value) => {
  if (!value) return '';
  const d = new Date(value);
  if (isNaN(d)) return String(value);
  return d.toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' });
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

// "250 hp" or "150–250 hp" from the weakest/strongest engine; '' when unknown
export const hpRange = (min, max) => {
  if (min == null && max == null) return '';
  if (min == null || max == null || min === max) return `${max ?? min} hp`;
  return `${min}–${max} hp`;
};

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
    drive: c.drive || '',
    // cards show this with ⚡; falls back to the drive type when no engine is set yet
    horsepower: hpRange(c.horsepower_min, c.horsepower_max) || c.drive || '',
    hpMin: c.horsepower_min,
    hpMax: c.horsepower_max,
    acceleration: c.seating_capacity ? `${c.seating_capacity} seats` : '',
    seats: c.seating_capacity || null,
    fuelTank: c.fuel_tank || null,
    description: c.description || '',
    // how many of this model are on sale right now; 0 = built to order
    inStock: c.in_stock_count || 0,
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
    transmission: c.transmission || '',
    fuelType: c.fuel_type || '',
    // used cars have no engine/horsepower in the backend; cards show the transmission here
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
    drive: c.drive || '',
    horsepower: hpRange(
      c.engines?.length ? Math.min(...c.engines.map((e) => e.horsepower)) : null,
      c.engines?.length ? Math.max(...c.engines.map((e) => e.horsepower)) : null,
    ),
    acceleration: c.seating_capacity ? `${c.seating_capacity} seats` : '',
    description: c.description || '',
    era: 'new',
  };
};

export const mapAccessory = (a) => {
  const imgs = a.images || [];
  const main = imgs.find((i) => i.is_primary) || imgs[0];
  const priceNum = Number(a.is_vip_visible && a.vip_price ? a.vip_price : a.price);
  const fits = [...new Set((a.compatibilities || []).map((c) => [c.brand, c.model, c.year].filter(Boolean).join(' ')))];
  return {
    id: a.id,
    kind: 'accessory',
    name: a.name,
    code: a.code,
    // brand = who makes it (car maker or accessory brand)
    brand: a.brand || 'CarHub',
    category: 'all',
    price: priceNum,
    image: main?.image || null,
    icon: '🧰',
    description: a.description || '',
    warrantyMonths: a.warranty_months || 0,
    inStock: !!a.in_stock,
    stock: a.stock_quantity ?? 0,
    needsInstall: !!a.requires_installation,
    installFee: a.installation_fee,
    fits,
  };
};

// One group of identical in-stock cars (GET /api/cars/stock/). id = the group's oldest car (unit_id).
// Its options are fixed: the customer buys it as it is.
export const mapStockCar = (g) => {
  const options = [
    g.engine && ['Engine', g.engine.name + (g.engine.horsepower ? ` (${g.engine.horsepower} hp)` : '')],
    g.transmission && ['Transmission', g.transmission.name],
    g.brake && ['Brakes', g.brake.name],
    g.exhaust && ['Exhaust', g.exhaust.name],
    g.color && ['Colour', g.color.name],
    g.wheel && ['Wheels', g.wheel.name],
  ].filter(Boolean);
  return {
    id: g.unit_id,
    kind: 'stock',
    carModelId: g.car_model_id,
    category: g.drive || 'New',      // same category as the model, so the home filters work
    name: `${g.brand} ${g.model}`,
    brand: g.brand,
    model: g.model,
    year: g.year,
    price: money(g.price),
    priceNumber: Number(g.price),
    image: g.image || '/logo512.png',
    description: g.description || '',
    drive: g.drive || '',
    seats: g.seating_capacity || null,
    count: g.count,
    horsepower: g.engine?.horsepower ? `${g.engine.horsepower} hp` : '',
    colorHex: g.color?.hex_code || null,
    options,                                   // [[label, value], ...]
    features: g.features || [],                // [{id, category, name}]
    // short line for cards: "V6 · Automatic · Red"
    summary: [g.engine?.name, g.transmission?.name, g.color?.name].filter(Boolean).join(' · '),
  };
};

// ---- fetch functions -----------------------------------------------------

export const getNewCars = async () => (await fetchAll('/api/cars/')).map(mapNewCar);
export const getUsedCars = async () => (await fetchAll('/api/cars/used-cars/')).map(mapUsedCar);
export const getAccessories = async () => (await fetchAll('/api/cars/accessories/')).map(mapAccessory);
// Accessories that fit one car: `?car_model=<id>` for a new car, `?used_car=<id>` for a used one.
export const getAccessoriesFor = async (carId, used) =>
  (await fetchAll(`/api/cars/accessories/?${used ? 'used_car' : 'car_model'}=${carId}&in_stock=true`)).map(mapAccessory);
// Exact price for a chosen set of options (the backend does the maths).
export const calculatePrice = async (carId, selection) =>
  (await api.post('/api/cars/configurator/', { car_model_id: carId, ...selection })).data;

export const getStockCars = async (carModelId) =>
  (await api.get('/api/cars/stock/', { params: carModelId ? { car_model: carModelId } : {} })).data.map(mapStockCar);
export const getStockCar = async (unitId) => mapStockCar((await api.get(`/api/cars/stock/${unitId}/`)).data);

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
