import React, { useState, useEffect } from 'react';
import { useNavigate, useParams, Link } from 'react-router-dom';
import { toast } from 'react-toastify';
import { FaSave, FaTimes, FaUpload, FaArrowLeft, FaImage, FaTrash } from 'react-icons/fa';
import { getOptions, getUsedCar, saveUsedCar, deleteUsedCarImage } from '../services/usedCars';
import { FkSelect } from '../Data/FormFields';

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
    if (!formData.car) newErrors.car = 'Choose the car name';
    if (!formData.transmission) newErrors.transmission = 'Choose the transmission';
    if (!formData.exterior_color) newErrors.exterior_color = 'Choose the color';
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
      toast.success(isEditing ? 'Used car saved' : 'Used car added');
      navigate('/admin/cars');
    } catch (err) {
      const data = err.response?.data;
      if (data && typeof data === 'object') {
        setErrors(Object.fromEntries(Object.entries(data).map(([k, v]) => [k, [].concat(v).join(' ')])));
      }
      toast.error(data?.detail || (err.response?.status === 400 ? 'Save failed - check the form'
        : `Save failed (${err.response ? `server error ${err.response.status}` : 'no answer from the server'})`));
    } finally {
      setLoading(false);
    }
  };

  const field = (name) => errors[name] && <span className="error-message">{errors[name]}</span>;
  // FkSelect wants {id, label}; the used-car options come as {id, name}
  const asOptions = (list) => list.map((x) => ({ id: x.id, label: x.name }));
  const addOption = (key) => (list, row) => {
    if (row) setOptions((o) => ({ ...o, [key]: [...o[key], { id: row.id, name: row._label }] }));
  };
  const setField = (name) => (value) => handleChange({ target: { name, value } });

  return (
    <div className="form-page animate-fade-in">
      <div className="form-page-header">
        <div className="header-left">
          <button type="button" onClick={() => navigate('/admin/cars')} className="btn-back">
            <FaArrowLeft /> All used cars
          </button>
          <div>
            <h1 className="page-title">{isEditing ? 'Edit used car' : 'Add a used car'}</h1>
            <p className="page-subtitle">
              One real car with its own VIN. Fields with <span className="required">*</span> are required.
            </p>
          </div>
        </div>
      </div>

      {!isEditing && (
        <p className="page-help">
          Bought this car from a supplier or at an auction? Use <Link to="/admin/purchases/new">Buying stock → New purchase</Link> instead:
          it creates the used car and also records the supplier, what you paid and what you still owe.
        </p>
      )}

      <form onSubmit={handleSubmit} className="form-container">
        <div className="form-grid">
          <div className="form-main">
            <div className="form-section">
              <h3 className="form-section-title"><span className="step-badge">1</span> Which car is it?</h3>
              <div className="form-row">
                <div className="form-group">
                  <label>Car name <span className="required">*</span></label>
                  <FkSelect
                    target="cars" value={formData.car} required className={errors.car ? 'error' : ''}
                    options={asOptions(options.cars)} setOptions={addOption('cars')} onChange={setField('car')}
                  />
                  <small>Brand and name, for example Toyota Camry. Not in the list? Click New.</small>
                  {field('car')}
                </div>
                <div className="form-group">
                  <label>Year <span className="required">*</span></label>
                  <input
                    type="number" name="year" value={formData.year} onChange={handleChange}
                    min="1990" max={new Date().getFullYear() + 1} className={errors.year ? 'error' : ''}
                  />
                  {field('year')}
                </div>
              </div>
              <div className="form-row">
                <div className="form-group">
                  <label>VIN <span className="required">*</span></label>
                  <input
                    type="text" name="vin" value={formData.vin}
                    onChange={(e) => setField('vin')(e.target.value.toUpperCase())}
                    maxLength="17" placeholder="17 characters" className={errors.vin ? 'error' : ''}
                  />
                  <small>{formData.vin.length}/17 characters. Letters I, O and Q are not used in a VIN.</small>
                  {field('vin')}
                </div>
                <div className="form-group">
                  <label>Exterior color <span className="required">*</span></label>
                  <FkSelect
                    target="colors" value={formData.exterior_color} required
                    options={asOptions(options.colors)} setOptions={addOption('colors')} onChange={setField('exterior_color')}
                  />
                  {field('exterior_color')}
                </div>
              </div>
            </div>

            <div className="form-section">
              <h3 className="form-section-title"><span className="step-badge">2</span> Condition</h3>
              <div className="form-row">
                <div className="form-group">
                  <label>Mileage <span className="required">*</span></label>
                  <input
                    type="number" name="mileage" value={formData.mileage} onChange={handleChange}
                    placeholder="As shown on the dashboard, e.g. 15000" min="0" className={errors.mileage ? 'error' : ''}
                  />
                  {field('mileage')}
                </div>
                <div className="form-group">
                  <label>Condition</label>
                  <select name="condition" value={formData.condition} onChange={handleChange}>
                    {options.conditions.map((x) => <option key={x.value} value={x.value}>{x.label}</option>)}
                  </select>
                </div>
              </div>
              <div className="form-row">
                <div className="form-group">
                  <label>Fuel type</label>
                  <select name="fuel_type" value={formData.fuel_type} onChange={handleChange}>
                    {options.fuel_types.map((f) => <option key={f.value} value={f.value}>{f.label}</option>)}
                  </select>
                </div>
                <div className="form-group">
                  <label>Transmission <span className="required">*</span></label>
                  <FkSelect
                    target="transmissions" value={formData.transmission} required
                    options={asOptions(options.transmissions)} setOptions={addOption('transmissions')} onChange={setField('transmission')}
                  />
                  {field('transmission')}
                </div>
              </div>
            </div>

            <div className="form-section">
              <h3 className="form-section-title"><span className="step-badge">3</span> Price</h3>
              <div className="form-row">
                <div className="form-group">
                  <label>Selling price ($) <span className="required">*</span></label>
                  <input
                    type="number" name="price" value={formData.price} onChange={handleChange}
                    placeholder="e.g. 32500" min="0" step="0.01" className={errors.price ? 'error' : ''}
                  />
                  <small>Price customers see on the website.</small>
                  {field('price')}
                </div>
                <div className="form-group">
                  <label>VIP price ($)</label>
                  <input type="number" name="vip_price" value={formData.vip_price} onChange={handleChange} min="0" step="0.01" />
                  <small>Optional. VIP customers see this price instead.</small>
                  {field('vip_price')}
                </div>
                <div className="form-group">
                  <label>Cost ($) <span className="required">*</span></label>
                  <input type="number" name="cost" value={formData.cost} onChange={handleChange} min="0" step="0.01" className={errors.cost ? 'error' : ''} />
                  <small>What the shop paid. Only for reports, never shown to customers.</small>
                  {field('cost')}
                </div>
              </div>
            </div>

            <div className="form-section">
              <h3 className="form-section-title"><span className="step-badge">4</span> On the website</h3>
              <div className="form-row">
                <div className="form-group">
                  <label>Status</label>
                  <select name="status" value={formData.status} onChange={handleChange}>
                    {options.statuses.map((x) => <option key={x.value} value={x.value}>{x.label}</option>)}
                  </select>
                  <small>
                    Available = shown on the website and can be bought. Incoming = bought but not here yet (hidden).
                    Reserved and Sold are normally set by orders.
                  </small>
                </div>
              </div>
              <div className="form-group">
                <label>Description</label>
                <textarea
                  name="description" value={formData.description} onChange={handleChange} rows="4"
                  placeholder="History, service record, extras, scratches... Shown on the car page."
                />
                <div className="char-count">{formData.description.length} characters</div>
              </div>
            </div>
          </div>

          <div className="form-sidebar">
            <div className="form-section">
              <h3 className="form-section-title"><FaImage /> Photos</h3>
              <div className="upload-area">
                <FaUpload className="upload-icon" />
                <div className="upload-text">Click to choose photos</div>
                <div className="upload-subtext">or drag and drop them here</div>
                <div className="upload-formats">PNG, JPG, WEBP</div>
                <input type="file" multiple accept="image/*" onChange={handleImageUpload} className="upload-input" />
              </div>

              {(existingImages.length > 0 || newPreviews.length > 0) && (
                <div className="upload-preview">
                  {existingImages.map((img) => (
                    <div key={`e${img.id}`} className="preview-item">
                      <img src={img.image} alt="Car" />
                      <button type="button" onClick={() => removeExisting(img.id)} className="preview-remove" title="Delete photo">
                        <FaTrash />
                      </button>
                    </div>
                  ))}
                  {newPreviews.map((img, index) => (
                    <div key={`n${index}`} className="preview-item">
                      <img src={img} alt={`New ${index + 1}`} />
                      <button type="button" onClick={() => removeNew(index)} className="preview-remove" title="Remove photo">
                        <FaTrash />
                      </button>
                    </div>
                  ))}
                </div>
              )}

              <div className="upload-info">
                <span>{existingImages.length + newPreviews.length} photo(s)</span>
                <span className="upload-max">The first photo is the main one</span>
              </div>
              {newPreviews.length > 0 && (
                <p className="page-help" style={{ marginTop: 8 }}>New photos are uploaded when you click Save.</p>
              )}
            </div>
          </div>
        </div>

        <div className="form-actions">
          <button type="button" onClick={() => navigate('/admin/cars')} className="btn btn-secondary">
            <FaTimes /> Cancel
          </button>
          <button type="submit" disabled={loading} className="btn btn-primary">
            <FaSave /> {loading ? 'Saving...' : isEditing ? 'Save changes' : 'Save used car'}
          </button>
        </div>
      </form>
    </div>
  );
};

export default CarForm;
