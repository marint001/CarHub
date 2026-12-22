import React from 'react';
import { useCart } from '../context/CartContext';
import { useLoad, getAccessoriesFor, money } from '../services/catalog';

// "Accessories that fit this car" on the car detail page.
// The backend matches them by car family and year (AccessoryCompatibility).
const FitsThisCar = ({ carId, used }) => {
  const { addToCart } = useCart();
  const { data } = useLoad(`fits-${used ? 'used' : 'new'}-${carId}`, () => getAccessoriesFor(carId, used));
  const list = (data || []).slice(0, 6);
  if (!list.length) return null;

  return (
    <div className="customize-panel-compact">
      <h3>🧰 Accessories that fit this car</h3>
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(200px, 1fr))', gap: 12 }}>
        {list.map((a) => (
          <div key={a.id} style={{ border: '1px solid #333', borderRadius: 8, padding: 12 }}>
            {a.image && <img src={a.image} alt={a.name} loading="lazy" style={{ width: '100%', height: 100, objectFit: 'contain' }} />}
            <strong style={{ display: 'block' }}>{a.name}</strong>
            <span style={{ fontSize: 12, color: '#777' }}>{a.brand}{a.warrantyMonths ? ` · ${a.warrantyMonths}-month warranty` : ''}</span>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginTop: 8 }}>
              <span>{money(a.price)}</span>
              <button className="customize-add-btn" style={{ padding: '4px 10px' }} onClick={() => addToCart(a)}>Add</button>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
};

export default FitsThisCar;
