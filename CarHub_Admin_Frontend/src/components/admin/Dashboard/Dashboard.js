import React, { useState, useEffect } from 'react';
import { FaCar, FaUsers, FaDollarSign, FaShoppingCart } from 'react-icons/fa';
import { toast } from 'react-toastify';
import StatsCard from './StatsCard';
import ChartWidget from './ChartWidget';
import LoadingSpinner from '../../common/LoadingSpinner';
import { getDashboardStats } from '../services/dashboard';

const Dashboard = () => {
  const [stats, setStats] = useState(null);
  const [chartData, setChartData] = useState(null);

  useEffect(() => {
    getDashboardStats()
      .then((d) => { setStats(d); setChartData(d.chart); })
      .catch(() => toast.error('Failed to load dashboard'));
  }, []);

  if (!stats || !chartData) return <LoadingSpinner />;

  const statCards = [
    { title: 'Used Cars Available', value: stats.used_cars_available, icon: <FaCar />, change: `${stats.used_cars_total} used cars in total`, delay: 0 },
    { title: 'Orders', value: stats.orders_total, icon: <FaShoppingCart />, change: `${stats.orders_reserved} reserved`, delay: 100 },
    { title: 'Completed Sales', value: stats.orders_completed, icon: <FaUsers />, change: `${stats.orders_cancelled} cancelled`, delay: 200 },
    { title: 'Revenue', value: `$${Number(stats.revenue).toLocaleString()}`, icon: <FaDollarSign />, change: 'Payments received minus refunds', delay: 300 }
  ];

  const footerStats = [
    { label: 'Awaiting Deposit', value: stats.orders_pending_deposit, change: 'Orders', positive: null },
    { label: 'Reserved Orders', value: stats.orders_reserved, change: 'Deposit paid', positive: null },
    { label: 'Units In Stock', value: stats.units_available, change: 'New cars', positive: null },
    { label: 'Units On Order', value: stats.units_on_order, change: 'Waiting for delivery', positive: null }
  ];

  return (
    <div className="dashboard-page">
      {/* Page Title with animation */}
      <div className="dashboard-title animate-slide-down">
        <h1 className="page-title">Dashboard</h1>
        <p className="page-subtitle">Welcome back, here's what's happening with your showroom</p>
      </div>
      
      {/* Stats Grid with staggered animation */}
      <div className="stats-grid">
        {statCards.map((stat, index) => (
          <div 
            key={index}
            className="animate-fade-up"
            style={{ animationDelay: `${stat.delay}ms` }}
          >
            <StatsCard {...stat} />
          </div>
        ))}
      </div>

      {/* Chart with slide up animation */}
      <div className="dashboard-chart-full animate-slide-up">
        <div className="card">
          <div className="chart-header-section">
            <h3 className="card-title">
              <span className="card-icon">📊</span> Monthly Sales (last 12 months)
            </h3>
            <div className="chart-legend">
              <span className="legend-item">
                <span className="legend-dot sales-dot"></span>
                Sales
              </span>
              <span className="legend-item">
                <span className="legend-dot revenue-dot"></span>
                Revenue
              </span>
            </div>
          </div>
          <ChartWidget data={chartData} />
        </div>
      </div>

      {/* Quick Stats Footer */}
      <div className="dashboard-footer animate-fade-in" style={{ animationDelay: '400ms' }}>
        {footerStats.map((stat, index) => (
          <div key={index} className="footer-stat">
            <span className="footer-label">{stat.label}</span>
            <span className="footer-value">{stat.value}</span>
            <span className={`footer-change ${stat.positive === true ? 'positive' : stat.positive === false ? 'negative' : ''}`}>
              {stat.change}
            </span>
          </div>
        ))}
      </div>
    </div>
  );
};

export default Dashboard;