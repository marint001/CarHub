import React, { createContext, useContext, useState, useEffect, useMemo, useCallback, useRef } from 'react';
import api, { errorMessage } from '../services/api';
import { useAuth } from './AuthContext';
import { money } from '../services/catalog';

const CartContext = createContext();

export const useCart = () => useContext(CartContext);

// The whole cart lives in the backend (GET /api/cars/cart/). It has three lists:
//   items       = new cars (with their chosen options)
//   used_cars   = used cars (always quantity 1)
//   accessories = accessories (quantity can change, limited by stock)
// Each row is turned into one shape so the sidebar and checkout can show them the same way.
// Prices are strings from the backend; we never add them up here, the total comes from the API.

const mapNewCarLine = (it) => {
  const c = it.configuration || {};
  const details = [c.engine, c.transmission, c.brake, c.exhaust, c.color, c.wheel].filter(Boolean);
  (c.features || []).forEach((f) => {
    if (!f.removed) details.push(f.category ? `${f.category}: ${f.name}` : f.name);
  });
  const removed = (c.features || []).some((f) => f.removed);
  // in-stock line: stock_left = identical cars still on sale
  const stockShort = it.from_stock && it.stock_left < it.quantity;
  if (it.from_stock) details.unshift('✓ In stock, options fixed');
  return {
    id: `new-${it.id}`,
    lineId: it.id,
    kind: 'new',
    name: it.car,
    image: it.image || '/logo512.png',
    unitPrice: it.unit_price,
    subtotal: it.subtotal,
    quantity: it.quantity,
    canChangeQuantity: true,
    maxQuantity: it.from_stock ? it.stock_left : undefined,
    fromStock: !!it.from_stock,
    details,
    warning: removed
      ? 'One of the chosen options is no longer offered. Remove this car and add it again.'
      : stockShort
        ? (it.stock_left ? `Only ${it.stock_left} left in stock. Lower the quantity.` : 'This car was just sold. Remove it from your cart.')
        : '',
  };
};

const mapUsedCarLine = (it) => ({
  id: `used-${it.id}`,
  lineId: it.id,
  kind: 'used',
  name: it.car,
  image: it.thumbnail || '/logo512.png',
  unitPrice: it.price,
  subtotal: it.price,
  quantity: 1,
  canChangeQuantity: false,
  details: ['Used car', it.mileage != null ? `${Number(it.mileage).toLocaleString()} km` : null].filter(Boolean),
  warning: it.available ? '' : 'This car was just sold to someone else. Remove it from your cart.',
});

const mapAccessoryLine = (it) => ({
  id: `acc-${it.id}`,
  lineId: it.id,
  kind: 'accessory',
  name: it.name,
  image: it.thumbnail || null,
  icon: it.thumbnail ? null : '🧰',
  unitPrice: it.unit_price,
  subtotal: it.subtotal,
  quantity: it.quantity,
  maxQuantity: it.stock_quantity,
  canChangeQuantity: true,
  details: ['Accessory'],
  warning: it.quantity > it.stock_quantity ? `Only ${it.stock_quantity} left in stock. Lower the quantity.` : '',
});

const EMPTY = { lines: [], total: 0 };

export const CartProvider = ({ children }) => {
  const { isAuthenticated } = useAuth();
  const [cart, setCart] = useState(EMPTY);
  const [isCartOpen, setIsCartOpen] = useState(false);
  const [cartError, setCartError] = useState('');
  const closeTimer = useRef(null);

  // Load the cart from the backend and turn it into one list.
  const refreshCart = useCallback(async () => {
    if (!localStorage.getItem('carHubToken')) {
      setCart(EMPTY);
      return;
    }
    try {
      const { data } = await api.get('/api/cars/cart/');
      setCart({
        lines: [
          ...(data.items || []).map(mapNewCarLine),
          ...(data.used_cars || []).map(mapUsedCarLine),
          ...(data.accessories || []).map(mapAccessoryLine),
        ],
        total: data.cart_total || 0,
      });
    } catch (e) {
      setCart(EMPTY);
    }
  }, []);

  // Reload the cart whenever the user logs in or out.
  useEffect(() => {
    if (isAuthenticated) refreshCart();
    else setCart(EMPTY);
  }, [isAuthenticated, refreshCart]);

  // An old version kept used cars/accessories in the browser; that data is no longer used.
  useEffect(() => { localStorage.removeItem('cart'); }, []);

  const cartItems = cart.lines;
  const cartCount = useMemo(() => cartItems.reduce((n, i) => n + i.quantity, 0), [cartItems]);
  const hasProblems = useMemo(() => cartItems.some((i) => i.warning), [cartItems]);

  const openBriefly = () => {
    setIsCartOpen(true);
    clearTimeout(closeTimer.current);
    closeTimer.current = setTimeout(() => setIsCartOpen(false), 3000);
  };

  // Navbar listens for this and opens the login window.
  const askLogin = () => window.dispatchEvent(new Event('carhub:login'));

  // Run one cart request, then reload the cart. Shows the backend's error message if it fails.
  const run = async (request, fallback) => {
    setCartError('');
    try {
      await request();
      await refreshCart();
      return true;
    } catch (err) {
      setCartError(errorMessage(err, fallback));
      setIsCartOpen(true);
      await refreshCart();
      return false;
    }
  };

  // item.kind: 'new' | 'used' | 'accessory'. `options` = chosen option ids for a new car.
  const addToCart = async (item, options = {}) => {
    if (!localStorage.getItem('carHubToken')) {
      askLogin();
      return false;
    }
    let request;
    if (item.kind === 'new') {
      request = () => api.post('/api/cars/cart/add/', { car_model_id: item.id, quantity: 1, ...options });
    } else if (item.kind === 'stock') {
      // an exact car on the lot; its options are fixed by the backend
      request = () => api.post('/api/cars/cart/stock/add/', { unit_id: item.id, quantity: options.quantity || 1 });
    } else if (item.kind === 'used') {
      request = () => api.post('/api/cars/cart/used-cars/add/', { used_car_id: item.id });
    } else if (item.kind === 'accessory') {
      request = () => api.post('/api/cars/cart/accessories/add/', { accessory_id: item.id, quantity: options.quantity || 1 });
    } else {
      setCartError('This item cannot be added to the cart.');
      return false;
    }
    const ok = await run(request, 'Could not add to cart');
    if (ok) openBriefly();
    return ok;
  };

  const lineUrl = (line) => {
    if (line.kind === 'new') return `/api/cars/cart/item/${line.lineId}`;
    if (line.kind === 'used') return `/api/cars/cart/used-cars/${line.lineId}`;
    return `/api/cars/cart/accessories/${line.lineId}`;
  };

  const removeFromCart = async (id) => {
    const line = cartItems.find((i) => i.id === id);
    if (!line) return false;
    return run(() => api.delete(`${lineUrl(line)}/remove/`), 'Could not remove the item');
  };

  const updateQuantity = async (id, quantity) => {
    const line = cartItems.find((i) => i.id === id);
    if (!line || !line.canChangeQuantity) return false;
    if (quantity <= 0) return removeFromCart(id);
    return run(() => api.patch(`${lineUrl(line)}/update/`, { quantity }), 'Could not change the quantity');
  };

  // The backend clears all three lists at once.
  const clearCart = async () => {
    if (cartItems.length) await run(() => api.delete('/api/cars/cart/clear/'), 'Could not clear the cart');
  };

  const toggleCart = () => setIsCartOpen((o) => !o);

  return (
    <CartContext.Provider value={{
      cartItems,
      cartCount,
      cartTotal: cart.total,
      cartTotalText: money(cart.total),
      hasProblems,
      cartError,
      isCartOpen,
      addToCart,
      removeFromCart,
      updateQuantity,
      clearCart,
      refreshCart,
      toggleCart,
    }}>
      {children}
    </CartContext.Provider>
  );
};

export default CartContext;
