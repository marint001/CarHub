import React, { useState, useEffect } from 'react';
import { useNavigate, useLocation } from 'react-router-dom';
import { motion, AnimatePresence } from 'framer-motion';

const CarComparePage = ({ cars, onViewDetails }) => {
  const navigate = useNavigate();
  const location = useLocation();
  const [selectedCars, setSelectedCars] = useState([]);
  const [showCarSelector, setShowCarSelector] = useState(false);
  const [searchTerm, setSearchTerm] = useState('');
  const [filterBrand, setFilterBrand] = useState('all');

  // Load selected cars from URL on mount
  useEffect(() => {
    const params = new URLSearchParams(location.search);
    const carIds = params.get('ids');
    if (carIds) {
      const ids = carIds.split(',').map(id => parseInt(id));
      const savedCars = cars.filter(car => ids.includes(car.id));
      setSelectedCars(savedCars);
    }
  }, [location.search, cars]);

  // Save selected cars to URL whenever they change
  const updateUrlWithSelectedCars = (newSelectedCars) => {
    if (newSelectedCars.length > 0) {
      const ids = newSelectedCars.map(car => car.id).join(',');
      navigate(`/compare?ids=${ids}`, { replace: true });
    } else {
      navigate('/compare', { replace: true });
    }
  };

  const brands = ['all', ...new Set(cars.map(car => car.brand))];

  const availableCars = cars.filter(car => 
    !selectedCars.find(selected => selected.id === car.id) &&
    (searchTerm === '' || car.name.toLowerCase().includes(searchTerm.toLowerCase()) || 
     car.brand.toLowerCase().includes(searchTerm.toLowerCase())) &&
    (filterBrand === 'all' || car.brand === filterBrand)
  );

  const addCarToCompare = (car) => {
    if (selectedCars.length < 4) {
      const newSelectedCars = [...selectedCars, car];
      setSelectedCars(newSelectedCars);
      updateUrlWithSelectedCars(newSelectedCars);
      setShowCarSelector(false);
      setSearchTerm('');
    }
  };

  const removeCar = (carId) => {
    const newSelectedCars = selectedCars.filter(car => car.id !== carId);
    setSelectedCars(newSelectedCars);
    updateUrlWithSelectedCars(newSelectedCars);
  };

  const clearAll = () => {
    setSelectedCars([]);
    updateUrlWithSelectedCars([]);
  };

  const handleViewDetails = (car) => {
    navigate(`/car/${car.id}`);
  };

  const getBestInCategory = (spec, carsList) => {
    if (carsList.length === 0) return null;
    if (spec === 'price') {
      const prices = carsList.map(c => parseFloat(c.price.replace(/[^0-9.-]+/g, '')));
      return Math.min(...prices);
    }
    if (spec === 'hpMax') {
      const hp = carsList.map(c => c.hpMax || 0);
      return Math.max(...hp);
    }
    if (spec === 'acceleration') {
      const times = carsList.map(c => parseFloat(c.acceleration));
      return Math.min(...times);
    }
    if (spec === 'topSpeed') {
      const speeds = carsList.map(c => parseInt(c.topSpeed));
      return Math.max(...speeds);
    }
    return null;
  };

  const comparisonSpecs = [
    { key: 'price', label: 'Price', icon: '💰', unit: '' },
    { key: 'year', label: 'Year', icon: '📅', unit: '' },
    { key: 'hpMax', label: 'Horsepower (strongest engine)', icon: '⚡', unit: 'hp' },
    { key: 'drive', label: 'Drive', icon: '🚙', unit: '' },
    { key: 'seats', label: 'Seats', icon: '💺', unit: '' },
    { key: 'fuelTank', label: 'Fuel tank', icon: '⛽', unit: 'L' }
  ];

  return (
    <div className="compare-page">
      <div className="compare-container">
        {/* Header */}
        <div className="compare-header">
          <div className="hero-content">
            <h1>Compare <span>Vehicles</span></h1>
            <p>Make an informed decision with our side-by-side comparison tool</p>
          </div>
          <div className="hero-stats">
            <div className="stat">
              <span className="stat-number">{cars.length}+</span>
              <span className="stat-label">Vehicles</span>
            </div>
            <div className="stat">
              <span className="stat-number">{brands.length - 1}</span>
              <span className="stat-label">Brands</span>
            </div>
          </div>
        </div>

        {/* Action Bar */}
        <div className="compare-action-bar">
          <div className="action-left">
            <button 
              className="add-car-btn" 
              onClick={() => setShowCarSelector(true)}
              disabled={selectedCars.length >= 4}
            >
              <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                <line x1="12" y1="5" x2="12" y2="19"/>
                <line x1="5" y1="12" x2="19" y2="12"/>
              </svg>
              Add Vehicle ({selectedCars.length}/4)
            </button>
            {selectedCars.length > 1 && (
              <button className="clear-all-btn" onClick={clearAll}>
                <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                  <polyline points="3 6 5 6 21 6"/>
                  <path d="M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6m3 0V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2"/>
                </svg>
                Clear All
              </button>
            )}
          </div>
          <div className="action-right">
            <div className="compare-tip">
              <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                <circle cx="12" cy="12" r="10"/>
                <path d="M12 16v-4M12 8h.01"/>
              </svg>
              Compare up to 4 vehicles (URL saves your selection)
            </div>
          </div>
        </div>

        {/* Car Selector Modal */}
        <AnimatePresence>
          {showCarSelector && (
            <motion.div 
              className="car-selector-modal"
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              onClick={() => setShowCarSelector(false)}
            >
              <motion.div 
                className="car-selector-content"
                initial={{ scale: 0.9, y: 50 }}
                animate={{ scale: 1, y: 0 }}
                exit={{ scale: 0.9, y: 50 }}
                onClick={(e) => e.stopPropagation()}
              >
                <div className="selector-header">
                  <h3>Select Vehicle to Compare</h3>
                  <button className="close-selector" onClick={() => setShowCarSelector(false)}>×</button>
                </div>
                
                <div className="selector-filters">
                  <div className="search-box">
                    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                      <circle cx="10" cy="10" r="7"/>
                      <line x1="21" y1="21" x2="15" y2="15"/>
                    </svg>
                    <input 
                      type="text" 
                      placeholder="Search by name or brand..."
                      value={searchTerm}
                      onChange={(e) => setSearchTerm(e.target.value)}
                    />
                  </div>
                  <select value={filterBrand} onChange={(e) => setFilterBrand(e.target.value)}>
                    {brands.map(brand => (
                      <option key={brand} value={brand}>
                        {brand === 'all' ? 'All Brands' : brand}
                      </option>
                    ))}
                  </select>
                </div>

                <div className="selector-list">
                  {availableCars.length === 0 ? (
                    <div className="no-cars-message">
                      <p>No vehicles available to add</p>
                    </div>
                  ) : (
                    availableCars.map(car => (
                      <div key={car.id} className="selector-item" onClick={() => addCarToCompare(car)}>
                        <img src={car.image} alt={car.name} loading="lazy" decoding="async" />
                        <div className="selector-item-info">
                          <h4>{car.name}</h4>
                          <p>{car.brand} • {car.year}</p>
                          <div className="price-tag">{car.price}</div>
                        </div>
                        <button className="add-btn">Add</button>
                      </div>
                    ))
                  )}
                </div>
              </motion.div>
            </motion.div>
          )}
        </AnimatePresence>

        {/* Comparison Content */}
        {selectedCars.length === 0 ? (
          <div className="empty-compare">
            <div className="empty-icon">📊</div>
            <h2>No vehicles selected</h2>
            <p>Click "Add Vehicle" to start comparing cars side by side</p>
            <p className="persist-note">💡 Your selection will be saved in the URL - you can bookmark and share it!</p>
          </div>
        ) : (
          <>
            {/* Vehicle Cards */}
            <div className="compare-grid">
              {selectedCars.map((car, index) => (
                <div key={car.id} className="compare-card-wrapper">
                  <div className="compare-car-card">
                    <button className="remove-car" onClick={() => removeCar(car.id)}>×</button>
                    <div className="car-rank">{index + 1}</div>
                    <div className="car-image-wrapper">
                      <img src={car.image} alt={car.name} loading="lazy" decoding="async" />
                    </div>
                    <h3>{car.name}</h3>
                    <p className="car-brand">{car.brand}</p>
                    <div className="car-price">{car.price}</div>
                    <button 
                      className="view-details-btn"
                      onClick={() => handleViewDetails(car)}
                    >
                      View Details →
                    </button>
                  </div>

                  {/* Specifications Card */}
                  <div className="specs-card">
                    <div className="specs-card-header">
                      <h4>Technical Specifications</h4>
                    </div>
                    <div className="specs-list">
                      {comparisonSpecs.map((spec) => {
                        const value = car[spec.key] || 'N/A';
                        return (
                          <div key={spec.key} className="spec-item">
                            <div className="spec-item-label">
                              <span className="spec-icon">{spec.icon}</span>
                              {spec.label}
                            </div>
                            <div className="spec-item-value">
                                              {value}
                              {spec.unit && value !== 'N/A' && <span className="spec-unit"> {spec.unit}</span>}
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  </div>
                </div>
              ))}
              
              {/* Add More Slot */}
              {selectedCars.length < 4 && (
                <div className="add-more-wrapper" onClick={() => setShowCarSelector(true)}>
                  <div className="add-more-card">
                    <div className="add-more-content">
                      <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                        <line x1="12" y1="5" x2="12" y2="19"/>
                        <line x1="5" y1="12" x2="19" y2="12"/>
                      </svg>
                      <span>Add Vehicle</span>
                      <small>{4 - selectedCars.length} slots available</small>
                    </div>
                  </div>
                </div>
              )}
            </div>

            {/* Winner Analysis */}
            {selectedCars.length >= 2 && (
              <div className="winner-analysis">
                <div className="winner-header">
                  <h2>🏆 Winner Analysis</h2>
                  <p>See which vehicle excels in each category</p>
                </div>
                <div className="winner-grid">
                  {[
                    { icon: '💰', title: 'Lowest Price', best: [...selectedCars].sort((x, y) => x.priceNumber - y.priceNumber)[0], stat: (c) => c.price },
                    { icon: '📅', title: 'Newest Model', best: [...selectedCars].sort((x, y) => y.year - x.year)[0], stat: (c) => c.year },
                    { icon: '💺', title: 'Most Seats', best: [...selectedCars].sort((x, y) => (y.seats || 0) - (x.seats || 0))[0], stat: (c) => `${c.seats || 'N/A'} seats` },
                    { icon: '⛽', title: 'Biggest Fuel Tank', best: [...selectedCars].sort((x, y) => (y.fuelTank || 0) - (x.fuelTank || 0))[0], stat: (c) => (c.fuelTank ? `${c.fuelTank} L` : 'N/A') }
                  ].map((w) => (
                    <div className="winner-card" key={w.title}>
                      <div className="winner-icon">{w.icon}</div>
                      <h4>{w.title}</h4>
                      <div className="winner-detail">
                        <div className="winner-name">{w.best.name}</div>
                        <div className="winner-stat">{w.stat(w.best)}</div>
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </>
        )}
      </div>
    </div>
  );
};

export default CarComparePage;