import React, { useEffect, useState, useCallback } from 'react';
import { useNavigate } from 'react-router-dom';
import { motion } from 'framer-motion';
import { useAuth } from '../context/AuthContext';
import { errorMessage } from '../services/api';
import { money, shortDate } from '../services/catalog';
import { getOrders, statusLabel, STATUS_COLORS, DELIVERY_LABELS } from '../services/orders';

// Tabs on top of the list. The value is sent to the backend as ?status=
const TABS = [
  { value: '', label: 'All orders' },
  { value: 'pending_deposit', label: 'Waiting for deposit' },
  { value: 'reserved', label: 'Reserved' },
  { value: 'ready_for_pickup', label: 'Ready for pickup' },
  { value: 'completed', label: 'Completed' },
  { value: 'cancelled_by_customer', label: 'Cancelled by you' },
  { value: 'cancelled_by_shop', label: 'Cancelled by the shop' },
  { value: 'expired', label: 'Expired' },
];

export const StatusBadge = ({ status }) => (
  <span className="order-status" style={{ background: STATUS_COLORS[status] || '#888', color: '#fff', padding: '4px 10px', borderRadius: 12, fontSize: 13 }}>
    {statusLabel(status)}
  </span>
);

const MyPurchasesPage = () => {
  const navigate = useNavigate();
  const { isAuthenticated, loading: authLoading } = useAuth();
  const [status, setStatus] = useState('');
  const [orders, setOrders] = useState([]);
  const [count, setCount] = useState(0);
  const [page, setPage] = useState(1);
  const [hasMore, setHasMore] = useState(false);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  // Load one page of orders. page 1 replaces the list, later pages are added to it.
  const load = useCallback(async (pageNo, statusValue) => {
    setLoading(true);
    setError('');
    try {
      const data = await getOrders(pageNo, statusValue);
      setOrders((prev) => (pageNo === 1 ? data.results : [...prev, ...data.results]));
      setCount(data.count);
      setHasMore(!!data.next);
      setPage(pageNo);
    } catch (err) {
      setError(errorMessage(err, 'Could not load your orders'));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    if (isAuthenticated) load(1, status);
  }, [isAuthenticated, status, load]);

  if (!authLoading && !isAuthenticated) {
    return (
      <div className="purchases-page">
        <div className="purchases-container">
          <div className="no-orders">
            <span>🔒</span>
            <h3>Please sign in to see your orders</h3>
            <button className="shop-now-btn" onClick={() => window.dispatchEvent(new Event('carhub:login'))}>Sign in</button>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="purchases-page">
      <div className="purchases-container">
        <div className="purchases-header">
          <button className="back-btn" onClick={() => navigate(-1)}>← Back</button>
          <h1>My Purchases</h1>
          <div className="header-stats">
            <div className="header-stat">
              <span className="stat-number">{count}</span>
              <span className="stat-label">Orders</span>
            </div>
          </div>
        </div>

        <div className="purchases-filters">
          {TABS.map((t) => (
            <button key={t.value} className={`filter-btn ${status === t.value ? 'active' : ''}`} onClick={() => setStatus(t.value)}>
              {t.label}
            </button>
          ))}
        </div>

        {error && <div style={{ color: '#e63946', margin: '12px 0' }}>{error}</div>}

        <div className="orders-list">
          {!loading && orders.length === 0 && !error ? (
            <div className="no-orders">
              <span>📦</span>
              <h3>No orders found</h3>
              <p>{status ? 'No orders with this status.' : "You haven't placed any orders yet."}</p>
              <button className="shop-now-btn" onClick={() => navigate('/new-cars')}>Start Shopping →</button>
            </div>
          ) : (
            orders.map((order) => {
              // every car in the order (new and used); older backend versions only sent first_car
              const cars = order.cars || (order.first_car ? [{ kind: 'new', car: order.first_car.car, thumbnail: order.first_car.thumbnail, price: order.first_car.price }] : []);
              return (
                <motion.div
                  key={order.id}
                  className="order-card"
                  initial={{ opacity: 0, y: 20 }}
                  animate={{ opacity: 1, y: 0 }}
                  whileHover={{ y: -2 }}
                  onClick={() => navigate(`/purchases/${order.id}`)}
                  style={{ cursor: 'pointer' }}
                >
                  <div className="order-header">
                    <div className="order-info">
                      <span className="order-number">#{order.id}</span>
                      <span className="order-date">{shortDate(order.created_at)}</span>
                    </div>
                    <StatusBadge status={order.status} />
                  </div>

                  <div className="order-items">
                    {cars.map((c, i) => (
                      <div key={i} className="order-item">
                        {c.thumbnail ? <img src={c.thumbnail} alt={c.car} className="item-image" /> : <div className="item-icon">🚗</div>}
                        <div className="item-details">
                          <h4>{c.car}</h4>
                          <div className="item-meta">
                            <span>{c.kind === 'used' ? 'Used car' : 'New car'}</span>
                            {c.price && <span>{money(c.price)}</span>}
                          </div>
                        </div>
                      </div>
                    ))}
                    {order.accessory_count > 0 && (
                      <div className="order-item">
                        <div className="item-icon">🧰</div>
                        <div className="item-details">
                          <h4>{order.accessory_count} accessor{order.accessory_count > 1 ? 'ies' : 'y'}</h4>
                        </div>
                      </div>
                    )}
                  </div>

                  <div className="order-details">
                    <div className="detail-row"><span>Total:</span><strong>{money(order.total_price)}</strong></div>
                    <div className="detail-row"><span>Deposit:</span><span>{money(order.deposit_amount)}</span></div>
                    <div className="detail-row">
                      <span>Delivery:</span>
                      <span>{order.delivery_status ? DELIVERY_LABELS[order.delivery_status] || order.delivery_status : '📍 Pickup'}</span>
                    </div>
                  </div>

                  <div className="order-actions">
                    <button className="order-btn track-btn">
                      {order.status === 'pending_deposit' ? 'Pay deposit →' : 'View details →'}
                    </button>
                  </div>
                </motion.div>
              );
            })
          )}
        </div>

        {loading && <p style={{ textAlign: 'center', color: '#888' }}>Loading…</p>}
        {hasMore && !loading && (
          <div style={{ textAlign: 'center', margin: 20 }}>
            <button className="shop-now-btn" onClick={() => load(page + 1, status)}>Load more</button>
          </div>
        )}
      </div>
    </div>
  );
};

export default MyPurchasesPage;
