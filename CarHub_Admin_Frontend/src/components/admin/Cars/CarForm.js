import React, { useState, useEffect } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { toast } from 'react-toastify';
import { 
  FaSave, 
  FaTimes, 
  FaUpload, 
  FaCar, 
  FaArrowLeft,
  FaImage,
  FaTrash,
  FaInfoCircle
} from 'react-icons/fa';
import { getOptions, getUsedCar, saveUsedCar, deleteUsedCarImage } from '../services/usedCars';

const CarForm = () => {
  const { id } = useParams();
  const navigate = useNavigate();
  const isEditing = !!id;

  const [formData, setFormData] = useState({
    car: '',
    year: new Date().getFullYear(),
    price: '',
    cost: '',
    vip_price: '',
    mileage: '',
    condition: 'good',
    fuel_type: 'petrol',
    transmission: '',
    exterior_color: '',
    vin: '',
    status: 'available',
    description: '',
  });
  const [options, setOptions] = useState({ cars: [], transmissions: [], colors: [], fuel_types: [], conditions: [], statuses: [] });
  const [existingImages, setExistingImages] = useState([]); // images already on the server
  const [newFiles, setNewFiles] = useState([]);              // files picked in this session
  const [newPreviews, setNewPreviews] = useState([]);

  const [loading, setLoading] = useState(false);
  const [errors, setErrors] = useState({});

  useEffect(() => {
    getOptions().then((o) => {
      setOptions(o);
      if (!isEditing) {
        setFormData((f) => ({
          ...f,
          transmission: o.transmissions[0]?.id ?? '',
          exterior_color: o.colors[0]?.id ?? '',
        }));
      }
    }).catch(() => toast.error('Failed to load form options'));

    if (isEditing) {
      getUsedCar(id).then((c) => {
        const r = c.raw;
        setFormData({
          car: r.car, year: r.year, price: r.price, cost: r.cost,
          vip_price: r.vip_price ?? '', mileage: r.mileage, condition: r.condition,
          fuel_type: r.fuel_type, transmission: r.transmission,
          exterior_color: r.exterior_color, vin: r.vin, status: r.status,
          description: r.description || '',
        });
        setExistingImages(r.images);
      }).catch(() => toast.error('Failed to load car'));
    }
  }, [id]);

  const handleChange = (e) => {
    const { name, value } = e.target;
    setFormData({ ...formData, [name]: value });
    // Clear error for this field
    if (errors[name]) {
      setErrors({ ...errors, [name]: '' });
    }
  };

  const handleImageUpload = (e) => {
    const files = Array.from(e.target.files);
    if (files.length > 0) {
      setNewFiles([...newFiles, ...files]);
      setNewPreviews([...newPreviews, ...files.map((f) => URL.createObjectURL(f))]);
    }
  };

  const removeNew = (index) => {
    setNewFiles(newFiles.filter((_, i) => i !== index));
    setNewPreviews(newPreviews.filter((_, i) => i !== index));
  };

  const removeExisting = async (imageId) => {
    try {
      await deleteUsedCarImage(id, imageId);
      setExistingImages(existingImages.filter((i) => i.id !== imageId));
    } catch (err) {
      toast.error('Could not delete image');
    }
  };

  const validateForm = () => {
    const newErrors = {};
    if (!formData.car) newErrors.car = 'Car is required';
    if (!formData.year) newErrors.year = 'Year is required';
    if (!formData.price || formData.price <= 0) newErrors.price = 'Valid price is required';
    if (formData.cost === '' || formData.cost < 0) newErrors.cost = 'Cost is required';
    if (formData.mileage === '' || formData.mileage < 0) newErrors.mileage = 'Mileage is required';
    if (!/^[A-HJ-NPR-Z0-9]{17}$/.test(formData.vin)) newErrors.vin = '17 characters, uppercase, no I/O/Q';
    setErrors(newErrors);
    return Object.keys(newErrors).length === 0;
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (!validateForm()) {
      toast.error('Please fix the errors in the form');
      return;
    }
    setLoading(true);
    try {
      await saveUsedCar(isEditing ? id : null, formData, newFiles);
      toast.success(isEditing ? 'Car updated successfully! 🚗' : 'Car added successfully! 🚗');
      navigate('/admin/cars');
    } catch (err) {
      const data = err.response?.data;
      if (data && typeof data === 'object') {
        setErrors(Object.fromEntries(Object.entries(data).map(([k, v]) => [k, [].concat(v).join(' ')])));
      }
      toast.error('Save failed - check the form');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="form-page animate-fade-in">
      {/* Header */}
      <div className="form-page-header">
        <div className="header-left">
          <button 
            onClick={() => navigate('/admin/cars')}
            className="btn-back"
          >
            <FaArrowLeft /> Back
          </button>
          <div>
            <h1 className="page-title">
              {isEditing ? 'Edit Car' : 'Add New Car'}
            </h1>
            <p className="page-subtitle">
              {isEditing 
                ? 'Update the vehicle details' 
                : 'Add a new vehicle to your inventory'
              }
            </p>
          </div>
        </div>
        <div className="header-right">
          <span className="form-status">
            <FaInfoCircle />
            {isEditing ? 'Editing' : 'New'} Car
          </span>
        </div>
      </div>

      {/* Form */}
      <form onSubmit={handleSubmit} className="form-container">
        <div className="form-grid">
          {/* Left Column - Main Fields */}
          <div className="form-main">
            <div className="form-section">
              <h3 className="form-section-title">Vehicle Information</h3>
              
              <div className="form-row">
                <div className="form-group">
                  <label>
                    Car (make &amp; model) <span className="required">*</span>
                  </label>
                  <select name="car" value={formData.car} onChange={handleChange} className={errors.car ? 'error' : ''}>
                    <option value="">Select...</option>
                    {options.cars.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
                  </select>
                  {errors.car && <span className="error-message">{errors.car}</span>}
                </div>

                <div className="form-group">
                  <label>VIN <span className="required">*</span></label>
                  <input
                    type="text" name="vin" value={formData.vin}
                    onChange={(e) => handleChange({ target: { name: 'vin', value: e.target.value.toUpperCase() } })}
                    maxLength="17" placeholder="17 characters"
                    className={errors.vin ? 'error' : ''}
                  />
                  {errors.vin && <span className="error-message">{errors.vin}</span>}
                </div>
              </div>

              <div className="form-row">
                <div className="form-group">
                  <label>
                    Year <span className="required">*</span>
                  </label>
                  <input
                    type="number"
                    name="year"
                    value={formData.year}
                    onChange={handleChange}
                    min="1990"
                    max={new Date().getFullYear() + 1}
                    className={errors.year ? 'error' : ''}
                  />
                  {errors.year && <span className="error-message">{errors.year}</span>}
                </div>

                <div className="form-group">
                  <label>
                    Price ($) <span className="required">*</span>
                  </label>
                  <input
                    type="number"
                    name="price"
                    value={formData.price}
                    onChange={handleChange}
                    placeholder="e.g., 32500"
                    min="0"
                    step="100"
                    className={errors.price ? 'error' : ''}
                  />
                  {errors.price && <span className="error-message">{errors.price}</span>}
                </div>
              </div>

              <div className="form-row">
                <div className="form-group">
                  <label>Cost ($) <span className="required">*</span></label>
                  <input type="number" name="cost" value={formData.cost} onChange={handleChange} min="0" className={errors.cost ? 'error' : ''} />
                  {errors.cost && <span className="error-message">{errors.cost}</span>}
                </div>
                <div className="form-group">
                  <label>VIP Price ($)</label>
                  <input type="number" name="vip_price" value={formData.vip_price} onChange={handleChange} min="0" />
                  {errors.vip_price && <span className="error-message">{errors.vip_price}</span>}
                </div>
              </div>

              <div className="form-row">
                <div className="form-group">
                  <label>Mileage (mi)</label>
                  <input
                    type="number"
                    name="mileage"
                    value={formData.mileage}
                    onChange={handleChange}
                    placeholder="e.g., 15000"
                    min="0"
                    className={errors.mileage ? 'error' : ''}
                  />
                  {errors.mileage && <span className="error-message">{errors.mileage}</span>}
                </div>

                <div className="form-group">
                  <label>Fuel Type</label>
                  <select name="fuel_type" value={formData.fuel_type} onChange={handleChange}>
                    {options.fuel_types.map((f) => <option key={f.value} value={f.value}>{f.label}</option>)}
                  </select>
                </div>
              </div>

              <div className="form-row">
                <div className="form-group">
                  <label>Transmission</label>
                  <select name="transmission" value={formData.transmission} onChange={handleChange}>
                    {options.transmissions.map((t) => <option key={t.id} value={t.id}>{t.name}</option>)}
                  </select>
                </div>

                <div className="form-group">
                  <label>Status</label>
                  <select name="status" value={formData.status} onChange={handleChange}>
                    {options.statuses.map((x) => <option key={x.value} value={x.value}>{x.label}</option>)}
                  </select>
                </div>
              </div>
            </div>

            <div className="form-section">
              <div className="form-row">
                <div className="form-group">
                  <label>Condition</label>
                  <select name="condition" value={formData.condition} onChange={handleChange}>
                    {options.conditions.map((x) => <option key={x.value} value={x.value}>{x.label}</option>)}
                  </select>
                </div>
                <div className="form-group">
                  <label>Exterior Color</label>
                  <select name="exterior_color" value={formData.exterior_color} onChange={handleChange}>
                    {options.colors.map((x) => <option key={x.id} value={x.id}>{x.name}</option>)}
                  </select>
                </div>
              </div>
            </div>

            {/* Description */}
            <div className="form-section">
              <h3 className="form-section-title">Description</h3>
              <div className="form-group">
                <label>Car Description</label>
                <textarea
                  name="description"
                  value={formData.description}
                  onChange={handleChange}
                  placeholder="Enter car description, features, condition, and other details..."
                  rows="4"
                />
                <div className="char-count">
                  {formData.description.length} characters
                </div>
              </div>
            </div>
          </div>

          {/* Right Column - Image Upload */}
          <div className="form-sidebar">
            <div className="form-section">
              <h3 className="form-section-title">
                <FaImage /> Images
              </h3>
              
              <div className="upload-area">
                <FaUpload className="upload-icon" />
                <div className="upload-text">Click to upload images</div>
                <div className="upload-subtext">or drag and drop</div>
                <div className="upload-formats">PNG, JPG, WEBP (Max 5MB)</div>
                <input
                  type="file"
                  multiple
                  accept="image/*"
                  onChange={handleImageUpload}
                  className="upload-input"
                />
              </div>

              {(existingImages.length > 0 || newPreviews.length > 0) && (
                <div className="upload-preview">
                  {existingImages.map((img) => (
                    <div key={`e${img.id}`} className="preview-item">
                      <img src={img.image} alt="Car" />
                      <button type="button" onClick={() => removeExisting(img.id)} className="preview-remove">
                        <FaTrash />
                      </button>
                    </div>
                  ))}
                  {newPreviews.map((img, index) => (
                    <div key={`n${index}`} className="preview-item">
                      <img src={img} alt={`New ${index + 1}`} />
                      <button type="button" onClick={() => removeNew(index)} className="preview-remove">
                        <FaTrash />
                      </button>
                    </div>
                  ))}
                </div>
              )}

              <div className="upload-info">
                <span>{existingImages.length + newPreviews.length} image(s)</span>
                <span className="upload-max">Max 10 images</span>
              </div>
            </div>

            {/* Quick Tips */}
            <div className="form-tips">
              <h4>💡 Quick Tips</h4>
              <ul>
                <li>Use clear, well-lit photos</li>
                <li>Include exterior and interior shots</li>
                <li>Highlight special features</li>
                <li>Be accurate with mileage</li>
                <li>Set competitive pricing</li>
              </ul>
            </div>
          </div>
        </div>

        {/* Form Actions */}
        <div className="form-actions">
          <button
            type="button"
            onClick={() => navigate('/admin/cars')}
            className="btn btn-secondary"
          >
            <FaTimes /> Cancel
          </button>
          <button
            type="submit"
            disabled={loading}
            className="btn btn-primary"
          >
            <FaSave />
            {loading ? (
              <>
                <span className="spinner-border-sm"></span>
                {isEditing ? 'Updating...' : 'Creating...'}
              </>
            ) : (
              isEditing ? 'Update Car' : 'Create Car'
            )}
          </button>
        </div>
      </form>
    </div>
  );
};

export default CarForm;