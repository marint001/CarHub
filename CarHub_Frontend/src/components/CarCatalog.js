import React, { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { motion } from 'framer-motion';
import SidebarFilters from './SidebarFilters';

const CarCatalog = ({ cars }) => {
  const navigate = useNavigate();
  const [filter, setFilter] = useState('all');
  const [searchTerm, setSearchTerm] = useState('');
  const [viewMode, setViewMode] = useState('grid');

  const categories = ['all', ...new Set(cars.map(car => car.category))];
  const brands = ['all', ...new Set(cars.map(car => car.brand))];

  const filteredCars = cars.filter(car => {
    const matchesCategory = filter === 'all' || car.category === filter;
    const matchesSearch = car.name.toLowerCase().includes(searchTerm.toLowerCase()) ||
                         car.brand.toLowerCase().includes(searchTerm.toLowerCase());
    return matchesCategory && matchesSearch;
  });

  // Three groups:
  //  - in stock: the exact cars on our lot (identical ones grouped), bought as they are
  //  - made to order: every new model, built with the options the customer picks
  //    (a model with stock is here too, for customers who want other options)
  //  - used cars
  const groups = [
    {
      key: 'stock',
      title: 'New cars in stock',
      note: 'Real cars on our lot, ready now. They come exactly as listed.',
      cars: filteredCars.filter((c) => c.kind === 'stock'),
      badge: (c) => `✓ ${c.count} available`,
      badgeColor: '#2ecc71',
      sub: (c) => c.summary,
      link: '/new-cars',
    },
    {
      key: 'order',
      title: 'New cars made to order',
      note: 'Choose your options; we order it from the factory for you.',
      cars: filteredCars.filter((c) => c.kind === 'new'),
      badge: () => '🏭 Made to order',
      badgeColor: '#00b4d8',
      sub: (c) => c.horsepower,
      link: '/new-cars',
    },
    {
      key: 'used',
      title: 'Used cars',
      note: 'Checked pre-owned cars, one of each.',
      cars: filteredCars.filter((c) => c.kind === 'used'),
      badge: (c) => (c.mileage ? `Used · ${c.mileage}` : 'Used'),
      badgeColor: '#FFD700',
      sub: (c) => [c.transmission, c.fuelType].filter(Boolean).join(' · '),
      link: '/used-cars',
    },
  ].filter((g) => g.cars.length > 0);

  const handleViewDetails = (car) => {
    if (car.kind === 'stock') navigate(`/stock/${car.id}`);
    else navigate(car.kind === 'used' ? `/used-car/${car.id}` : `/car/${car.id}`);
  };

  return (
    <section className="collection-section">
      <div className="collection-header">
        <h2>Our <span>Collection</span></h2>
        <p>Explore our handpicked selection of exceptional vehicles</p>
      </div>

      {/* Layout with Sidebar */}
      <div className="content-layout">
        {/* Sidebar */}
        <aside className="content-sidebar">
          <SidebarFilters
            filterBrand={filter}
            setFilterBrand={setFilter}
            filterCategory={filter}
            setFilterCategory={setFilter}
            viewMode={viewMode}
            setViewMode={setViewMode}
            brands={brands}
            categories={categories}
          />
        </aside>

        {/* Main Content */}
        <main className="content-main">
          {/* Search Bar */}
          <div className="search-bar-container">
            <div className="search-wrapper">
              <span className="search-icon">🔍</span>
              <input 
                type="text" 
                placeholder="Search by brand or model..."
                value={searchTerm}
                onChange={(e) => setSearchTerm(e.target.value)}
              />
            </div>
          </div>

          {/* Results Count */}
          <div className="results-info">
            Found <strong>{filteredCars.length}</strong> vehicles
            {searchTerm && <span className="search-term"> for "{searchTerm}"</span>}
          </div>

          {groups.map((g) => (
            <div key={g.key} className="catalog-group">
              <div className="catalog-group-header">
                <div>
                  <h3>{g.title} <span>({g.cars.length})</span></h3>
                  <p>{g.note}</p>
                </div>
                <button className="catalog-group-link" onClick={() => navigate(g.link)}>See all →</button>
              </div>

              {viewMode === 'grid' ? (
                <div className="collection-grid">
                  {g.cars.map((car) => (
                    <motion.div
                      key={`${car.kind}-${car.id}`}
                      className="collection-card"
                      whileHover={{ y: -5 }}
                      onClick={() => handleViewDetails(car)}
                    >
                      <div className="card-image">
                        <img src={car.image} alt={car.name} loading="lazy" decoding="async" />
                      </div>
                      <div className="card-content">
                        <span className="catalog-badge" style={{ color: g.badgeColor, borderColor: g.badgeColor }}>{g.badge(car)}</span>
                        <h3>{car.name}</h3>
                        <p>{car.brand} • {car.year}</p>
                        {g.sub(car) && <p className="catalog-sub">{g.sub(car)}</p>}
                        <div className="price">{g.key === 'order' ? `From ${car.price}` : car.price}</div>
                      </div>
                    </motion.div>
                  ))}
                </div>
              ) : (
                <div className="collection-list">
                  {g.cars.map((car) => (
                    <motion.div
                      key={`${car.kind}-${car.id}`}
                      className="collection-list-item"
                      initial={{ opacity: 0, x: -20 }}
                      animate={{ opacity: 1, x: 0 }}
                      whileHover={{ x: 8 }}
                      onClick={() => handleViewDetails(car)}
                    >
                      <img src={car.image} alt={car.name} loading="lazy" decoding="async" />
                      <div className="list-info">
                        <h4>{car.name}</h4>
                        <p>{car.brand} • {car.year}</p>
                        <div className="list-specs">
                          <span style={{ color: g.badgeColor }}>{g.badge(car)}</span>
                        </div>
                      </div>
                      <div className="list-price">
                        <div className="price">{car.price}</div>
                      </div>
                    </motion.div>
                  ))}
                </div>
              )}
            </div>
          ))}

          {filteredCars.length === 0 && (
            <div className="no-results">
              <span>🔍</span>
              <h3>No vehicles found</h3>
              <p>Try adjusting your search or filter criteria</p>
            </div>
          )}
        </main>
      </div>
    </section>
  );
};

export default CarCatalog;