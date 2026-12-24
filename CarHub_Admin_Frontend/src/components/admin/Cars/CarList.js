import React, { useState, useEffect } from 'react';
import { Link } from 'react-router-dom';
import { FaPlus, FaEdit, FaTrash, FaEye, FaSearch, FaFilter, FaCar } from 'react-icons/fa';
import { toast } from 'react-toastify';
import CarFilters from './CarFilters';
import CarTableRow from './CarTableRow';
import ConfirmDialog from '../../common/ConfirmDialog';
import LoadingSpinner from '../../common/LoadingSpinner';
import { listUsedCars, deleteUsedCar } from '../services/usedCars';

const CarList = () => {
  const [cars, setCars] = useState([]);
  const [loading, setLoading] = useState(true);
  const [filters, setFilters] = useState({ status: '', make: '', search: '' });
  const [deleteDialog, setDeleteDialog] = useState({ open: false, carId: null });

  useEffect(() => {
    listUsedCars()
      .then(setCars)
      .catch(() => toast.error('Failed to load cars'))
      .finally(() => setLoading(false));
  }, []);

  const handleDelete = (id) => {
    setDeleteDialog({ open: true, carId: id });
  };

  const confirmDelete = async () => {
    try {
      await deleteUsedCar(deleteDialog.carId);
      setCars(cars.filter(car => car.id !== deleteDialog.carId));
      toast.success('Car deleted successfully! 🗑️');
    } catch (err) {
      toast.error('Could not delete (it may be linked to an order)');
    }
    setDeleteDialog({ open: false, carId: null });
  };

  const filteredCars = cars.filter(car => {
    // Search filter
    if (filters.search) {
      const searchTerm = filters.search.toLowerCase();
      const carString = `${car.make} ${car.model} ${car.year}`.toLowerCase();
      if (!carString.includes(searchTerm)) return false;
    }
    // Status filter
    if (filters.status && car.status !== filters.status) return false;
    // Make filter
    if (filters.make && car.make !== filters.make) return false;
    return true;
  });

  if (loading) return <LoadingSpinner />;

  return (
    <div className="animate-fade-in">
      {/* Header */}
      <div className="page-header">
        <div>
          <h1 className="page-title">Used cars</h1>
          <p className="page-subtitle">Every used car, on sale or sold. New ones come in through a purchase.</p>
        </div>
        <div className="header-actions wizard-next-links">
          <Link to="/admin/cars/new" className="btn btn-secondary" title="Only for a car not bought from a supplier">Add by hand</Link>
          <Link to="/admin/purchases/new" className="btn btn-primary"><FaPlus /> New purchase</Link>
        </div>
      </div>

      {/* Filters */}
      <CarFilters filters={filters} setFilters={setFilters} />
      
      {/* Stats Summary */}
      <div className="stats-summary">
        <div className="stat-item">
          <span className="stat-label">Total</span>
          <span className="stat-value">{filteredCars.length}</span>
        </div>
        <div className="stat-item">
          <span className="stat-label">Available</span>
          <span className="stat-value" style={{ color: '#4CAF50' }}>
            {filteredCars.filter(c => c.status === 'Available').length}
          </span>
        </div>
        <div className="stat-item">
          <span className="stat-label">Reserved</span>
          <span className="stat-value" style={{ color: '#FFA726' }}>
            {filteredCars.filter(c => c.status === 'Reserved').length}
          </span>
        </div>
        <div className="stat-item">
          <span className="stat-label">Sold</span>
          <span className="stat-value" style={{ color: '#EF5350' }}>
            {filteredCars.filter(c => c.status === 'Sold').length}
          </span>
        </div>
      </div>

      {/* Table */}
      <div className="table-container">
        <table>
          <thead>
            <tr>
              <th>Car</th>
              <th>Details</th>
              <th>Price</th>
              <th>Status</th>
              <th>Actions</th>
            </tr>
          </thead>
          <tbody>
            {filteredCars.length > 0 ? (
              filteredCars.map((car) => (
                <CarTableRow 
                  key={car.id} 
                  car={car} 
                  onDelete={handleDelete}
                />
              ))
            ) : (
              <tr>
                <td colSpan="5" className="empty-state">
                  <FaCar className="empty-icon" />
                  <div className="empty-title">No cars found</div>
                  <div className="empty-subtitle">Try adjusting your filters or add a new car</div>
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>

      {/* Confirm Dialog */}
      <ConfirmDialog
        open={deleteDialog.open}
        onClose={() => setDeleteDialog({ open: false, carId: null })}
        onConfirm={confirmDelete}
        title="Delete Car"
        message="Are you sure you want to delete this car? This action cannot be undone."
      />
    </div>
  );
};

export default CarList;