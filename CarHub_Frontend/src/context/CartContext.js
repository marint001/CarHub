import React, { createContext, useContext, useState, useEffect, useMemo, useCallback, useRef } from 'react';
import api, { errorMessage } from '../services/api';
import { useAuth } from './AuthContext';
import { money } from '../services/catalog';

const CartContext = createContext();

export const useCart = () => useContext(CartContext);

// The backend cart only supports NEW cars. Used cars and accessories have no
// backend cart yet, so they stay in the browser (localStorage) and are
// marked `local: true`.

const priceOf = (item) => {
  if (item.isCustomized && item.finalPrice) return item.finalPrice;
  if (typeof item.price === 'string') return parseFloat(item.price.replace(/[^0-9.-]+/g, '')) || 0;
  return item.price || 0;
};

// Turn a backend cart row into the shape the sidebar / checkout already use.
const mapServerItem = (it) => {
  const c = it.configuration || {};
  const details = [c.engine, c.transmission, c.color, c.wheel].filter(Boolean);
  return {
    id: `srv-${it.id}`,
    serverId: it.id,
    kind: 'new',
    name: it.car,
    brand: '',
    image: it.image || '/logo512.png',
    price: money(it.unit_price),
    quantity: it.quantity,
    details,
  };
};

export const CartProvider = ({ children }) => {
  const { isAuthenticated } = useAuth();
  const [serverItems, setServerItems] = useState([]);
  const [localItems, setLocalItems] = useState(() => {
    try {
      // old saved carts had items without `local`; keep only used/accessory ones
      return (JSON.parse(localStorage.getItem('cart') || '[]')).filter((i) => i.local);
    } catch (e) {
      return [];
    }
  });
  const [isCartOpen, setIsCartOpen] = useState(false);
  const [cartError, setCartError] = useState('');
  const closeTimer = useRef(null);

  useEffect(() => {
    localStorage.setItem('cart', JSON.stringify(localItems));
  }, [localItems]);

  const refreshCart = useCallback(async () => {
    if (!localStorage.getItem('carHubToken')) {
      setServerItems([]);
      return;
    }
    try {
      const { data } = await api.get('/api/cars/cart/');
      setServerItems((data.items || []).map(mapServerItem));
    } catch (e) {
      setServerItems([]);
    }
  }, []);

  // Reload the real cart whenever the user logs in or out.
  useEffect(() => {
    if (isAuthenticated) refreshCart();
    else setServerItems([]);
  }, [isAuthenticated, refreshCart]);

  const cartItems = useMemo(() => [...serverItems, ...localItems], [serverItems, localItems]);
  const cartCount = useMemo(() => cartItems.reduce((n, i) => n + i.quantity, 0), [cartItems]);
  const cartTotal = useMemo(() => cartItems.reduce((n, i) => n + priceOf(i) * i.quantity, 0), [cartItems]);
  // only these are sent to the backend when the order is placed
  const serverTotal = useMemo(() => serverItems.reduce((n, i) => n + priceOf(i) * i.quantity, 0), [serverItems]);

  const openBriefly = () => {
    setIsCartOpen(true);
    clearTimeout(closeTimer.current);
    closeTimer.current = setTimeout(() => setIsCartOpen(false), 3000);
  };

  const askLogin = () => window.dispatchEvent(new Event('carhub:login'));

  // item.kind === 'new'  -> real cart. `options` = chosen option ids (optional).
  // anything else        -> local cart.
  const addToCart = async (item, options = {}) => {
    setCartError('');
    if (item.kind === 'new') {
      if (!localStorage.getItem('carHubToken')) {
        askLogin();
        return false;
      }
      try {
        await api.post('/api/cars/cart/add/', { car_model_id: item.id, quantity: 1, ...options });
        await refreshCart();
        openBriefly();
        return true;
      } catch (err) {
        setCartError(errorMessage(err, 'Could not add to cart'));
        setIsCartOpen(true);
        return false;
      }
    }

    const local = { ...item, local: true, id: item.cartId || item.id };
    setLocalItems((prev) => {
      const existing = prev.find((i) => i.id === local.id);
      if (existing) return prev.map((i) => (i.id === local.id ? { ...i, quantity: i.quantity + 1 } : i));
      return [...prev, { ...local, quantity: 1 }];
    });
    openBriefly();
    return true;
  };

  const removeFromCart = async (id) => {
    const srv = serverItems.find((i) => i.id === id);
    if (srv) {
      try {
        await api.delete(`/api/cars/cart/item/${srv.serverId}/remove/`);
      } catch (err) {
        setCartError(errorMessage(err));
      }
      await refreshCart();
    } else {
      setLocalItems((prev) => prev.filter((i) => i.id !== id));
    }
  };

  const updateQuantity = async (id, quantity) => {
    if (quantity <= 0) return removeFromCart(id);
    const srv = serverItems.find((i) => i.id === id);
    if (srv) {
      try {
        await api.patch(`/api/cars/cart/item/${srv.serverId}/update/`, { quantity });
      } catch (err) {
        setCartError(errorMessage(err));
      }
      await refreshCart();
    } else {
      setLocalItems((prev) => prev.map((i) => (i.id === id ? { ...i, quantity } : i)));
    }
  };

  const clearCart = async () => {
    if (serverItems.length) {
      try {
        await api.delete('/api/cars/cart/clear/');
      } catch (e) { /* ignore */ }
    }
    setServerItems([]);
    setLocalItems([]);
  };

  const toggleCart = () => setIsCartOpen((o) => !o);

  return (
    <CartContext.Provider value={{
      cartItems,
      cartCount,
      cartTotal,
      serverItems,
      serverTotal,
      localItems,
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
