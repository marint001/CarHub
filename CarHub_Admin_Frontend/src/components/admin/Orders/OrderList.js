import React, { useState, useEffect } from 'react';
import { Link } from 'react-router-dom';
import { FaEye, FaShoppingCart, FaPlus } from 'react-icons/fa';
import { toast } from 'react-toastify';
import LoadingSpinner from '../../common/LoadingSpinner';
import { listOrders, getOrderStatuses, statusStyle, statusLabel, money } from '../services/orders';

const DELIVERY_LABEL = {
  pickup: 'Pickup in store', requested: 'Requested', scheduled: 'Scheduled',
  out_for_delivery: 'Out for delivery', delivered: 'Delivered', cancelled: 'Cancelled',
};

const OrderList = () => {
  const [orders, setOrders] = useState([]);
  const [statuses, setStatuses] = useState([]);
  const [status, setStatus] = useState('');
  const [search, setSearch] = useState('');
  const [delivery, setDelivery] = useState('');
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    getOrderStatuses().then(setStatuses).catch(() => {});
  }, []);

  useEffect(() => {
    setLoading(true);
    listOrders({ status, search, delivery })
      .then(setOrders)
      .catch(() => toast.error('Failed to load orders'))
      .finally(() => setLoading(false));
  }, [status, search, delivery]);

  return (
    <div className="animate-fade-in">
      <div className="page-header">
        <div>
          <h1 className="page-title">Orders</h1>
          <p className="page-subtitle">Customer orders and deposits</p>
        </div>
        <div className="header-actions">
          <Link to="/admin/orders/new" className="btn btn-primary"><FaPlus /> New order (in store)</Link>
        </div>
      </div>

      <div className="filter-bar">
        <div className="filter-search">
          <input
            type="text"
            placeholder="Search by order # or customer..."
            value={search}
            onChange={(e) => setSearch(e.target.value)}
          />
        </div>
        <div className="filter-select-wrapper">
          <select value={status} onChange={(e) => setStatus(e.target.value)}>
            <option value="">All statuses</option>
            {statuses.map((s) => <option key={s.value} value={s.value}>{s.label}</option>)}
          </select>
        </div>
        <div className="filter-select-wrapper">
          <select value={delivery} onChange={(e) => setDelivery(e.target.value)}>
            <option value="">Delivery: all</option>
            {Object.entries(DELIVERY_LABEL).map(([v, l]) => <option key={v} value={v}>{l}</option>)}
          </select>
        </div>
      </div>

      {loading ? <LoadingSpinner /> : (
        <div className="table-container">
          <table>
            <thead>
              <tr>
                <th>Order</th><th>Customer</th><th>Cars</th><th>Total</th>
                <th>Paid</th><th>Status</th><th>Delivery</th><th>Date</th><th>Actions</th>
              </tr>
            </thead>
            <tbody>
              {orders.length ? orders.map((o) => {
                const st = statusStyle(o.status);
                return (
                  <tr key={o.id}>
                    <td>#{o.id}</td>
                    <td>{o.customer_name}</td>
                    <td>{o.item_count}</td>
                    <td className="car-price">{money(o.total_price)}</td>
                    <td>{money(o.paid)}</td>
                    <td>
                      <span className="badge" style={{ background: st.bg, color: st.text }}>
                        {statusLabel(o.status)}
                      </span>
                    </td>
                    <td>{DELIVERY_LABEL[o.delivery ? o.delivery.status : 'pickup']}</td>
                    <td>{new Date(o.created_at).toLocaleDateString()}</td>
                    <td>
                      <div className="action-btns">
                        <Link to={`/admin/orders/${o.id}`} className="action-btn view" title="View order">
                          <FaEye />
                        </Link>
                      </div>
                    </td>
                  </tr>
                );
              }) : (
                <tr>
                  <td colSpan="9" className="empty-state">
                    <FaShoppingCart className="empty-icon" />
                    <div className="empty-title">No orders found</div>
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
};

export default OrderList;
