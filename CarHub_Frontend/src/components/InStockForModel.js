import React, { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { getStockCars } from '../services/catalog';

// On the "build your own" page: the cars of this model already on our lot.
// Each one opens its own page, where it is bought as it is.
const InStockForModel = ({ carModelId }) => {
  const navigate = useNavigate();
  const [cars, setCars] = useState([]);

  useEffect(() => {
    let alive = true;
    getStockCars(carModelId).then((list) => alive && setCars(list)).catch(() => {});
    return () => { alive = false; };
  }, [carModelId]);

  if (!cars.length) return null;

  return (
    <div className="customize-panel-compact">
      <h3>✓ Available now from stock</h3>
      <p style={{ color: '#888', fontSize: 13, marginTop: 0 }}>
        Ready on our lot with these exact options. Or build your own below and we order it for you.
      </p>
      {cars.map((c) => (
        <div key={c.id} className="stock-row" onClick={() => navigate(`/stock/${c.id}`)}>
          {c.colorHex && <span className="stock-swatch" style={{ background: c.colorHex }} />}
          <span className="stock-row-text">{c.summary || c.name}</span>
          <span className="stock-row-count">{c.count} available</span>
          <strong>{c.price}</strong>
          <span className="stock-row-go">View →</span>
        </div>
      ))}
    </div>
  );
};

export default InStockForModel;
