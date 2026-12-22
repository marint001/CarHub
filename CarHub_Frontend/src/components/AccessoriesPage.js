import React, { useState } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { useCart } from '../context/CartContext';
import { useLoad, getAccessories, money } from '../services/catalog';

const AccessoriesPage = () => {
  const [searchTerm, setSearchTerm] = useState('');
  const [filterCategory, setFilterCategory] = useState('all');
  const [filterPriceRange, setFilterPriceRange] = useState('all');
  const [filterBrand, setFilterBrand] = useState('all');
  const [viewMode, setViewMode] = useState('grid');
  const [addedToast, setAddedToast] = useState(null);
  const [inStockOnly, setInStockOnly] = useState(false);
  const { addToCart } = useCart();

  const { data: loadedAccessories } = useLoad('accessories', getAccessories);
  const accessories = loadedAccessories || [];

  const categories = [
    { id: 'all', name: 'All Products', icon: '📦', count: accessories.length },
    { id: 'interior', name: 'Interior', icon: '🛋️', count: accessories.filter(a => a.category === 'interior').length },
    { id: 'exterior', name: 'Exterior', icon: '🚗', count: accessories.filter(a => a.category === 'exterior').length },
    { id: 'electronics', name: 'Electronics', icon: '📱', count: accessories.filter(a => a.category === 'electronics').length },
    { id: 'performance', name: 'Performance', icon: '⚡', count: accessories.filter(a => a.category === 'performance').length },
    { id: 'safety', name: 'Safety', icon: '🛡️', count: accessories.filter(a => a.category === 'safety').length },
    { id: 'cleaning', name: 'Cleaning', icon: '🧹', count: accessories.filter(a => a.category === 'cleaning').length }
  ];

  const visibleCategories = categories.filter(c => c.id === 'all' || c.count > 0);
  const brands = ['all', ...new Set(accessories.map(a => a.brand))];
  
  const priceRanges = [
    { id: 'all', label: 'All Prices', min: 0, max: Infinity },
    { id: 'under50', label: 'Under $50', min: 0, max: 50 },
    { id: '50to100', label: '$50 - $100', min: 50, max: 100 },
    { id: '100to200', label: '$100 - $200', min: 100, max: 200 },
    { id: 'over200', label: 'Over $200', min: 200, max: Infinity }
  ];

  const filteredAccessories = accessories.filter(item => {
    const matchesSearch = item.name.toLowerCase().includes(searchTerm.toLowerCase()) ||
                         item.brand.toLowerCase().includes(searchTerm.toLowerCase());
    const matchesCategory = filterCategory === 'all' || item.category === filterCategory;
    const matchesBrand = filterBrand === 'all' || item.brand === filterBrand;
    
    let matchesPrice = true;
    if (filterPriceRange !== 'all') {
      const range = priceRanges.find(r => r.id === filterPriceRange);
      if (range) {
        matchesPrice = item.price >= range.min && item.price <= range.max;
      }
    }
    const matchesStock = !inStockOnly || item.inStock;
    return matchesSearch && matchesCategory && matchesBrand && matchesPrice && matchesStock;
  });

  // Sends the accessory to the backend cart (asks to log in first if needed).
  const handleAddToCart = async (item) => {
    const ok = await addToCart(item);
    if (ok) {
      setAddedToast(item.name);
      setTimeout(() => setAddedToast(null), 2000);
    }
  };

  // Small lines shown under the name: warranty, stock, installation.
  const infoLine = (item) => [
    item.warrantyMonths ? `🛡️ ${item.warrantyMonths}-month warranty` : 'No warranty',
    item.inStock ? `✓ ${item.stock} in stock` : '✗ Out of stock',
    item.needsInstall ? `🔧 Installation${Number(item.installFee) > 0 ? ` ${money(item.installFee)}` : ''}` : null,
  ].filter(Boolean).join(' · ');

  // Calculate price range stats
  const priceStats = {
    min: accessories.length ? Math.min(...accessories.map(a => a.price)) : 0,
    max: accessories.length ? Math.max(...accessories.map(a => a.price)) : 0,
    avg: accessories.length ? Math.round(accessories.reduce((sum, a) => sum + a.price, 0) / accessories.length) : 0
  };

  return (
    <div className="accessories-page">
      {/* Toast Notification */}
      <AnimatePresence>
        {addedToast && (
          <motion.div 
            className="accessory-toast"
            initial={{ opacity: 0, y: -50 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -50 }}
          >
            <span>✓</span>
            <div>
              <strong>Added to Cart!</strong>
              <p>{addedToast} has been added to your cart</p>
            </div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Hero Section */}
      <div className="accessories-hero">
        <div className="accessories-hero-overlay"></div>
        <div className="accessories-hero-content">
          <motion.div
            initial={{ opacity: 0, y: 30 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.6 }}
          >
            <span className="hero-badge">Premium Car Accessories</span>
            <h1>Upgrade Your <span>Ride</span></h1>
            <p>Discover premium accessories to enhance your driving experience. From interior comfort to performance upgrades.</p>
            <div className="hero-stats">
              <div className="stat"><span className="stat-number">{accessories.length}+</span><span className="stat-label">Products</span></div>
              <div className="stat"><span className="stat-number">100%</span><span className="stat-label">Authentic</span></div>
              <div className="stat"><span className="stat-number">{accessories.filter((a) => a.inStock).length}</span><span className="stat-label">In stock</span></div>
            </div>
          </motion.div>
        </div>
      </div>

      {/* Layout with Sidebar */}
      <div className="content-layout">
        {/* Sidebar Filters */}
        <aside className="content-sidebar">
          <div className="sidebar-filters accessories-sidebar">
            <div className="filter-section">
              <h3>Filters</h3>
              
              {/* Category Filter */}
              <div className="filter-group">
                <label>Categories</label>
                <div className="category-list">
                  {visibleCategories.map(cat => (
                    <div 
                      key={cat.id}
                      className={`category-item ${filterCategory === cat.id ? 'active' : ''}`}
                      onClick={() => setFilterCategory(cat.id)}
                    >
                      <span className="category-icon">{cat.icon}</span>
                      <span className="category-name">{cat.name}</span>
                      <span className="category-count">{cat.count}</span>
                    </div>
                  ))}
                </div>
              </div>

              {/* Brand Filter */}
              <div className="filter-group">
                <label>Brands</label>
                <select value={filterBrand} onChange={(e) => setFilterBrand(e.target.value)}>
                  {brands.map(brand => (
                    <option key={brand} value={brand}>
                      {brand === 'all' ? 'All Brands' : brand}
                    </option>
                  ))}
                </select>
              </div>

              {/* Stock Filter */}
              <div className="filter-group">
                <label>
                  <input type="checkbox" checked={inStockOnly} onChange={(e) => setInStockOnly(e.target.checked)} /> In stock only
                </label>
              </div>

              {/* Price Range Filter */}
              <div className="filter-group">
                <label>Price Range</label>
                <div className="price-ranges">
                  {priceRanges.map(range => (
                    <div 
                      key={range.id}
                      className={`price-chip ${filterPriceRange === range.id ? 'active' : ''}`}
                      onClick={() => setFilterPriceRange(range.id)}
                    >
                      {range.label}
                    </div>
                  ))}
                </div>
              </div>

              {/* Price Stats */}
              <div className="price-stats">
                <div className="price-stat">
                  <span>💰 Avg Price</span>
                  <strong>${priceStats.avg}</strong>
                </div>
                <div className="price-stat">
                  <span>📊 Price Range</span>
                  <strong>${priceStats.min} - ${priceStats.max}</strong>
                </div>
              </div>

              {/* View Toggle */}
              <div className="filter-group">
                <label>View</label>
                <div className="view-toggle-sidebar">
                  <button 
                    className={`view-btn ${viewMode === 'grid' ? 'active' : ''}`} 
                    onClick={() => setViewMode('grid')}
                  >
                    ⊞ Grid
                  </button>
                  <button 
                    className={`view-btn ${viewMode === 'list' ? 'active' : ''}`} 
                    onClick={() => setViewMode('list')}
                  >
                    ≡ List
                  </button>
                </div>
              </div>

              {/* Reset Filters */}
              <button 
                className="reset-filters-btn"
                onClick={() => {
                  setFilterCategory('all');
                  setFilterBrand('all');
                  setFilterPriceRange('all');
                  setSearchTerm('');
                  setInStockOnly(false);
                }}
              >
                Reset All Filters
              </button>
            </div>
          </div>
        </aside>

        {/* Main Content */}
        <main className="content-main">
          {/* Search Bar */}
          <div className="search-bar-container">
            <div className="search-wrapper">
              <span className="search-icon">🔍</span>
              <input 
                type="text" 
                placeholder="Search accessories by name or brand..."
                value={searchTerm}
                onChange={(e) => setSearchTerm(e.target.value)}
              />
            </div>
          </div>

          {/* Results Info */}
          <div className="results-info">
            Found <strong>{filteredAccessories.length}</strong> products
            {searchTerm && <span className="search-term"> for "{searchTerm}"</span>}
          </div>

          {/* Grid View */}
          {viewMode === 'grid' && (
            <div className="accessories-grid">
              {filteredAccessories.map((item, index) => (
                <motion.div
                  key={item.id}
                  className="accessory-card"
                  initial={{ opacity: 0, y: 30 }}
                  animate={{ opacity: 1, y: 0 }}
                  transition={{ delay: index * 0.03 }}
                  whileHover={{ y: -5 }}
                >
                  {item.code && <div className="card-category">{item.code}</div>}
                  <div className="card-icon-large">{item.image ? <img src={item.image} alt={item.name} loading="lazy" style={{ maxWidth: '100%', maxHeight: 140, objectFit: 'contain' }} /> : item.icon}</div>
                  <div className="card-content">
                    <h3>{item.name}</h3>
                    <p className="brand">{item.brand}</p>
                    <p style={{ fontSize: 12, color: '#777', margin: '4px 0' }}>{infoLine(item)}</p>
                    {item.fits.length > 0 && <p style={{ fontSize: 12, color: '#777', margin: '4px 0' }}>Fits: {item.fits.join(', ')}</p>}
                    <p className="description">{item.description}</p>
                    <div className="price-section">
                      <div className="price">{money(item.price)}</div>
                      <button className="add-to-cart" onClick={() => handleAddToCart(item)} disabled={!item.inStock}>
                        {item.inStock ? 'Add to Cart' : 'Out of stock'}
                      </button>
                    </div>
                  </div>
                </motion.div>
              ))}
            </div>
          )}

          {/* List View */}
          {viewMode === 'list' && (
            <div className="accessories-list">
              {filteredAccessories.map((item) => (
                <motion.div
                  key={item.id}
                  className="accessory-list-item"
                  initial={{ opacity: 0, x: -20 }}
                  animate={{ opacity: 1, x: 0 }}
                  whileHover={{ x: 5 }}
                >
                  <div className="list-icon">{item.image ? <img src={item.image} alt={item.name} loading="lazy" style={{ width: 48, height: 48, objectFit: 'cover' }} /> : item.icon}</div>
                  <div className="list-info">
                    <div className="list-header">
                      <h4>{item.name}</h4>
                    </div>
                    <p className="list-brand">{item.brand}</p>
                    <p style={{ fontSize: 12, color: '#777', margin: '4px 0' }}>{infoLine(item)}</p>
                    <p className="list-description">{item.description}</p>
                  </div>
                  <div className="list-price">
                    <div className="price">{money(item.price)}</div>
                    <button className="add-btn" onClick={() => handleAddToCart(item)} disabled={!item.inStock}>
                      {item.inStock ? 'Add to Cart' : 'Out of stock'}
                    </button>
                  </div>
                </motion.div>
              ))}
            </div>
          )}

          {filteredAccessories.length === 0 && (
            <div className="no-results">
              <span>🔍</span>
              <h3>No accessories found</h3>
              <p>Try adjusting your search or filter criteria</p>
            </div>
          )}
        </main>
      </div>
    </div>
  );
};

export default AccessoriesPage;