import React, { useState, useEffect } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import { motion, AnimatePresence } from 'framer-motion';
import { useCart } from '../context/CartContext';
import DataState from './DataState';
import FitsThisCar from './FitsThisCar';
import { getStockCar } from '../services/catalog';

// One in-stock car (route /stock/:unitId). It is a real car on the lot, so its options
// and features are shown but cannot be changed. "Buy this car" puts that exact car in the cart;
// paying the deposit reserves it. To build one with other options, the customer uses /car/:id.
const StockCarPage = () => {
  const { unitId } = useParams();
  const navigate = useNavigate();
  const { addToCart } = useCart();
  // Stock changes all the time, so load it fresh every time the page opens (no cache).
  const [state, setState] = useState({ car: null, loading: true, error: false });
  useEffect(() => {
    let alive = true;
    window.scrollTo(0, 0);
    setState({ car: null, loading: true, error: false });
    getStockCar(unitId)
      .then((car) => alive && setState({ car, loading: false, error: false }))
      .catch(() => alive && setState({ car: null, loading: false, error: true }));
    return () => { alive = false; };
  }, [unitId]);
  const { car, loading, error } = state;
  const [adding, setAdding] = useState(false);
  const [toast, setToast] = useState('');

  if (loading) return <DataState loading />;
  if (error || !car) {
    return (
      <div className="car-detail-page">
        <div className="detail-back"><button className="back-btn" onClick={() => navigate(-1)}>← Back</button></div>
        <div style={{ padding: '4rem 2rem', textAlign: 'center' }}>
          <h2>This car is no longer in stock</h2>
          <p style={{ color: '#888' }}>It may have just been sold. You can still order one built for you.</p>
          <button className="add-to-cart-btn-detail" onClick={() => navigate('/new-cars')}>See new cars →</button>
        </div>
      </div>
    );
  }

  const buy = async () => {
    setAdding(true);
    const ok = await addToCart(car);
    setAdding(false);
    if (ok) {
      setToast(`${car.name} has been added`);
      setTimeout(() => setToast(''), 3000);
    }
  };

  // features grouped by category: { Safety: ['ABS', ...], ... }
  const groups = car.features.reduce((acc, f) => {
    (acc[f.category] = acc[f.category] || []).push(f.name);
    return acc;
  }, {});

  return (
    <div className="car-detail-page">
      <AnimatePresence>
        {toast && (
          <motion.div className="detail-success-toast" initial={{ opacity: 0, x: 100 }} animate={{ opacity: 1, x: 0 }} exit={{ opacity: 0, x: 100 }}>
            <span>✓</span>
            <div><strong>Added to Cart!</strong><p>{toast}</p></div>
          </motion.div>
        )}
      </AnimatePresence>

      <div className="detail-back">
        <button className="back-btn" onClick={() => navigate(-1)}>← Back</button>
      </div>

      <div className="detail-hero">
        <div className="detail-hero-content">
          <div className="hero-badge">{car.brand}</div>
          <h1>{car.name} {car.year}</h1>
          <div className="hero-price">{car.price}</div>
          <div className="hero-badges">
            <span className="badge-certified">✓ In stock: {car.count} available</span>
          </div>
        </div>
      </div>

      <div className="detail-main">
        <div className="detail-gallery">
          <div className="main-image">
            <img src={car.image} alt={car.name} />
            {car.colorHex && <div className="color-overlay" style={{ backgroundColor: car.colorHex, opacity: 0.2 }}></div>}
          </div>
        </div>

        <div className="detail-info">
          <div className="stock-locked-note">
            🔒 This is a car on our lot. It comes exactly as listed below and the options cannot be changed.
          </div>

          <div className="order-subtitle">Options</div>
          <div className="order-specs">
            {car.options.map(([label, value]) => (
              <div key={label}><span>{label}</span><strong>{value}</strong></div>
            ))}
            {car.drive && <div><span>Drive</span><strong>{car.drive}</strong></div>}
            {car.seats && <div><span>Seats</span><strong>{car.seats}</strong></div>}
          </div>

          {Object.keys(groups).length > 0 && (
            <>
              <div className="order-subtitle">Features</div>
              <div className="order-specs">
                {Object.entries(groups).map(([category, names]) => (
                  <div key={category}><span>{category}</span><strong>{names.join(', ')}</strong></div>
                ))}
              </div>
            </>
          )}

          <div className="action-buttons" style={{ marginTop: '1.5rem' }}>
            <button className="add-to-cart-btn-detail" onClick={buy} disabled={adding}>
              {adding ? 'Adding…' : `🛒 Buy this car - ${car.price}`}
            </button>
          </div>
          <p style={{ fontSize: 13, color: '#888' }}>
            You pay a deposit online to reserve it; the rest is paid in store.{' '}
            Want different options?{' '}
            <button className="link-inline" onClick={() => navigate(`/car/${car.carModelId}`)}>Build your own {car.model}</button>
          </p>

          {car.description && (
            <div className="overview-content" style={{ marginTop: '1rem' }}>
              <h3>About this vehicle</h3>
              <p>{car.description}</p>
            </div>
          )}
        </div>
      </div>

      <FitsThisCar carId={car.carModelId} used={false} />
    </div>
  );
};

export default StockCarPage;
