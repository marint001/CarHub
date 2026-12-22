import React, { useState, useEffect } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import { motion, AnimatePresence } from 'framer-motion';
import { useCart } from '../context/CartContext';
import DataState from './DataState';
import FitsThisCar from './FitsThisCar';
import InStockForModel from './InStockForModel';
import { useLoad, getNewCar, getUsedCar, calculatePrice, money } from '../services/catalog';

// Cheapest option first = what the backend picks when nothing is chosen.
const cheapest = (list) => (list && list.length ? [...list].sort((a, b) => Number(a.price) - Number(b.price))[0] : null);

const priceLabel = (p) => (Number(p) === 0 ? '✓' : `+$${Number(p).toLocaleString()}`);

const CarDetailPage = ({ used = false }) => {
  const { id } = useParams();
  const navigate = useNavigate();
  const { data: car, loading, error } = useLoad(`${used ? 'used' : 'new'}-detail-${id}`, () => (used ? getUsedCar(id) : getNewCar(id)));

  const [activeTab, setActiveTab] = useState('overview');
  const [selectedImage, setSelectedImage] = useState(0);
  const [showFinanceCalculator, setShowFinanceCalculator] = useState(false);
  const [toast, setToast] = useState('');
  const [loanAmount, setLoanAmount] = useState(50000);
  const [downPayment, setDownPayment] = useState(10000);
  const [loanTerm, setLoanTerm] = useState(60);
  const [interestRate, setInterestRate] = useState(5.9);
  const { addToCart } = useCart();

  // chosen option ids, e.g. { color_id: 3, wheel_package_id: 7 }
  const [selection, setSelection] = useState({});
  // chosen feature ids, one per configurable group: { groupIndex: featureId }
  const [featureChoice, setFeatureChoice] = useState({});
  const [livePrice, setLivePrice] = useState(null);
  const [priceError, setPriceError] = useState('');
  const [adding, setAdding] = useState(false);

  useEffect(() => {
    window.scrollTo(0, 0);
  }, [id]);

  // Pick the default (cheapest) option of every group when a new car loads.
  useEffect(() => {
    if (!car || !car.options) return;
    const o = car.options;
    const sel = {};
    const pick = (key, list) => { const c = cheapest(list); if (c) sel[key] = c.id; };
    pick('engine_id', o.engines);
    pick('transmission_id', o.transmissions);
    pick('brake_id', o.brakes);
    pick('exhaust_id', o.exhausts);
    pick('wheel_package_id', o.wheels);
    pick('color_id', o.colors);
    setSelection(sel);
    const fc = {};
    (o.features || []).forEach((g, gi) => {
      if (g.is_configurable) {
        const c = cheapest(g.options);
        if (c) fc[gi] = c.id;
      }
    });
    setFeatureChoice(fc);
  }, [car]);

  const featureIds = Object.values(featureChoice);

  // Ask the backend for the exact price whenever the choices change.
  useEffect(() => {
    if (!car || used || !car.options) return;
    let alive = true;
    calculatePrice(car.id, { ...selection, ...(featureIds.length ? { feature_ids: featureIds } : {}) })
      .then((r) => { if (alive) { setLivePrice(Number(r.total_price)); setPriceError(''); } })
      .catch(() => { if (alive) setPriceError('Could not calculate the price'); });
    return () => { alive = false; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [car, used, JSON.stringify(selection), JSON.stringify(featureChoice)]);

  if (loading || error) return <DataState loading={loading} error={error} />;

  if (!car) {
    return (
      <div className="detail-error">
        <h2>Car not found</h2>
        <button onClick={() => navigate(-1)}>Go Back</button>
      </div>
    );
  }

  const o = car.options;
  const basePrice = car.priceNumber;
  const totalPrice = !used && livePrice != null ? livePrice : basePrice;
  const images = car.images && car.images.length ? car.images : [car.image];
  const selectedColor = o?.colors?.find((c) => c.id === selection.color_id);
  const selectedEngine = o?.engines?.find((e) => e.id === selection.engine_id);

  const setOpt = (key, value) => setSelection((s) => ({ ...s, [key]: value }));

  const handleAddToCart = async () => {
    setAdding(true);
    const ok = await addToCart(car, used ? {} : { ...selection, ...(featureIds.length ? { feature_ids: featureIds } : {}) });
    setAdding(false);
    if (ok) {
      setToast(`${car.name} has been added`);
      setTimeout(() => setToast(''), 3000);
    }
  };

  const calculateMonthlyPayment = () => {
    const principal = loanAmount - downPayment;
    const monthlyRate = interestRate / 100 / 12;
    const payments = loanTerm;
    if (monthlyRate === 0) return principal / payments;
    return principal * (monthlyRate * Math.pow(1 + monthlyRate, payments)) / (Math.pow(1 + monthlyRate, payments) - 1);
  };

  // One row of chips for a simple option group.
  const Group = ({ label, list, selKey, render }) =>
    list && list.length > 0 ? (
      <div className="customize-col">
        <label>{label}</label>
        <div className="customize-options">
          {list.map((opt) => (
            <div key={opt.id} className={`customize-chip ${selection[selKey] === opt.id ? 'selected' : ''}`} onClick={() => setOpt(selKey, opt.id)}>
              {render(opt)}
              <span className="chip-price">{priceLabel(opt.price)}</span>
            </div>
          ))}
        </div>
      </div>
    ) : null;

  const wheelName = (w) => `${w.wheel_size}" ${w.wheel_design}`;

  return (
    <div className="car-detail-page">
      <AnimatePresence>
        {toast && (
          <motion.div className="detail-success-toast" initial={{ opacity: 0, x: 100 }} animate={{ opacity: 1, x: 0 }} exit={{ opacity: 0, x: 100 }}>
            <span>✓</span>
            <div><strong>Added to Cart!</strong><p>{toast}</p></div>
          </motion.div>
        )}
      </AnimatePresence>

      <div className="detail-back">
        <button className="back-btn" onClick={() => navigate(-1)}>← Back to Vehicles</button>
      </div>

      <div className="detail-hero">
        <div className="detail-hero-content">
          <div className="hero-badge">{car.brand}</div>
          <h1>{car.name}</h1>
          <div className="hero-price">${Number(totalPrice).toLocaleString()}</div>
          {used && (<div className="hero-badges"><span className="badge-certified">✓ Pre-owned</span>{car.condition && <span className="badge-warranty">{car.condition}</span>}</div>)}
        </div>
      </div>

      <div className="detail-main">
        <div className="detail-gallery">
          <div className="main-image">
            <img src={images[selectedImage] || images[0]} alt={car.name} />
            {selectedColor && (<div className="color-overlay" style={{ backgroundColor: selectedColor.hex_code, opacity: 0.2 }}></div>)}
          </div>
          <div className="thumbnail-list">
            {images.map((img, index) => (<div key={index} className={`thumbnail ${selectedImage === index ? 'active' : ''}`} onClick={() => setSelectedImage(index)}><img src={img} alt={`View ${index + 1}`} loading="lazy" /></div>))}
          </div>
        </div>

        <div className="detail-info">
          <div className="quick-specs">
            <div className="quick-spec"><span className="spec-icon">📅</span><div><div className="spec-value">{car.year}</div><div className="spec-label">Year</div></div></div>
            <div className="spec-divider"></div>
            {used ? (
              <>
                <div className="quick-spec"><span className="spec-icon">🛣️</span><div><div className="spec-value">{car.mileage || 'N/A'}</div><div className="spec-label">Mileage</div></div></div>
                <div className="spec-divider"></div>
                <div className="quick-spec"><span className="spec-icon">⚙️</span><div><div className="spec-value">{car.transmission || 'N/A'}</div><div className="spec-label">Transmission</div></div></div>
              </>
            ) : (
              <>
                <div className="quick-spec"><span className="spec-icon">⚡</span><div><div className="spec-value">{selectedEngine?.horsepower ? `${selectedEngine.horsepower} hp` : car.horsepower || 'N/A'}</div><div className="spec-label">Horsepower</div></div></div>
                <div className="spec-divider"></div>
                <div className="quick-spec"><span className="spec-icon">🚙</span><div><div className="spec-value">{car.drive || 'N/A'}</div><div className="spec-label">Drive</div></div></div>
                <div className="spec-divider"></div>
                <div className="quick-spec"><span className="spec-icon">💺</span><div><div className="spec-value">{car.seats || 'N/A'}</div><div className="spec-label">Seats</div></div></div>
              </>
            )}
          </div>

          <div className="action-buttons">
            <button className="add-to-cart-btn-detail" onClick={handleAddToCart} disabled={adding}>🛒 Add to Cart - ${Number(totalPrice).toLocaleString()}</button>
            <button className="finance-btn-detail" onClick={() => { setLoanAmount(Math.min(300000, Math.max(10000, Math.round(totalPrice / 1000) * 1000))); setShowFinanceCalculator(true); }}>💰 Finance</button>
          </div>
          {priceError && <p style={{ fontSize: 12, color: '#e63946' }}>{priceError}</p>}

          <div className="detail-tabs">
            <button className={`tab ${activeTab === 'overview' ? 'active' : ''}`} onClick={() => setActiveTab('overview')}>Overview</button>
            <button className={`tab ${activeTab === 'specs' ? 'active' : ''}`} onClick={() => setActiveTab('specs')}>Specifications</button>
            {!used && <button className={`tab ${activeTab === 'features' ? 'active' : ''}`} onClick={() => setActiveTab('features')}>Features</button>}
          </div>

          <div className="tab-content">
            {activeTab === 'overview' && (<div className="overview-content"><h3>About this Vehicle</h3><p>{car.description || 'No description yet.'}</p></div>)}
            {activeTab === 'specs' && (
              <div className="specs-content">
                <p>Brand: {car.brand}</p>
                <p>Model: {car.model}</p>
                <p>Year: {car.year}</p>
                {used ? (
                  <>
                    <p>Mileage: {car.mileage || 'N/A'}</p>
                    <p>Transmission: {car.transmission || 'N/A'}</p>
                    <p>Fuel: {car.category}</p>
                    <p>Condition: {car.condition || 'N/A'}</p>
                  </>
                ) : (
                  <>
                    <p>Drive: {car.drive || 'N/A'}</p>
                    {car.horsepower && <p>Horsepower: {car.horsepower}</p>}
                    <p>Seats: {car.seats || 'N/A'}</p>
                    {car.fuelTank ? <p>Fuel tank: {car.fuelTank} L</p> : null}
                    {car.specs && <p>Exterior (L×W×H): {car.specs.exterior_length} × {car.specs.exterior_width} × {car.specs.exterior_height}</p>}
                    {car.specs && <p>Interior (L×W×H): {car.specs.interior_length} × {car.specs.interior_width} × {car.specs.interior_height}</p>}
                  </>
                )}
              </div>
            )}
            {activeTab === 'features' && (
              <div className="features-content">
                {(o?.features || []).length === 0 && <p>No feature list yet.</p>}
                {(o?.features || []).map((g) => (
                  <div key={g.category}>
                    <strong>{g.category}</strong>
                    {g.options.map((f) => (<p key={f.id}>✓ {f.name}</p>))}
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      </div>

      {!used && <InStockForModel carModelId={car.id} />}

      {!used && o && (
        <div className="customize-panel-compact">
          <h3>🎨 Customize Your {car.name}</h3>

          <div className="customize-row">
            <Group label="Exterior Color" list={o.colors} selKey="color_id" render={(c) => (<><div className="color-chip" style={{ backgroundColor: c.hex_code }}></div><span>{c.name}</span></>)} />
            <Group label="Wheels" list={o.wheels} selKey="wheel_package_id" render={(w) => (<><span>{wheelName(w)}</span><span className="chip-style">{w.tyre}</span></>)} />
          </div>

          <div className="customize-row">
            <Group label="Engine" list={o.engines} selKey="engine_id" render={(e) => (<><span>{e.name}</span>{e.horsepower ? <span className="chip-style">{e.horsepower} hp{e.fuel_type ? ` · ${e.fuel_type}` : ''}</span> : null}</>)} />
            <Group label="Transmission" list={o.transmissions} selKey="transmission_id" render={(t) => <span>{t.name}</span>} />
          </div>

          <div className="customize-row">
            <Group label="Brakes" list={o.brakes} selKey="brake_id" render={(b) => <span>{b.name}</span>} />
            <Group label="Exhaust" list={o.exhausts} selKey="exhaust_id" render={(x) => <span>{x.name}</span>} />
          </div>

          {(o.features || []).map((g, gi) => g.is_configurable && (
            <div className="customize-row" key={g.category}>
              <div className="customize-col">
                <label>{g.category}</label>
                <div className="customize-options">
                  {g.options.map((f) => (
                    <div key={f.id} className={`customize-chip ${featureChoice[gi] === f.id ? 'selected' : ''}`} onClick={() => setFeatureChoice((fc) => ({ ...fc, [gi]: f.id }))}>
                      <span>{f.name}</span>
                      <span className="chip-price">{priceLabel(f.price)}</span>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          ))}

          <div className="customize-summary">
            <div className="customize-total">
              <span>Total Price:</span>
              <strong>{money(totalPrice)}</strong>
            </div>
            <button className="customize-add-btn" onClick={handleAddToCart} disabled={adding}>Add to Cart</button>
          </div>
        </div>
      )}

      <FitsThisCar carId={car.id} used={used} />

      {showFinanceCalculator && (
        <div className="finance-modal" onClick={() => setShowFinanceCalculator(false)}>
          <div className="finance-modal-content" onClick={(e) => e.stopPropagation()}>
            <div className="finance-modal-header"><h3>Finance Calculator</h3><button className="close-modal" onClick={() => setShowFinanceCalculator(false)}>×</button></div>
            <div className="finance-modal-body">
              <div className="calculator-inputs">
                <div className="input-group"><label>Vehicle Price</label><input type="range" min="10000" max="300000" step="1000" value={loanAmount} onChange={(e) => setLoanAmount(Number(e.target.value))} /><span>${loanAmount.toLocaleString()}</span></div>
                <div className="input-group"><label>Down Payment</label><input type="range" min="0" max={loanAmount * 0.5} step="1000" value={downPayment} onChange={(e) => setDownPayment(Number(e.target.value))} /><span>${downPayment.toLocaleString()}</span></div>
                <div className="input-group"><label>Loan Term</label><select value={loanTerm} onChange={(e) => setLoanTerm(Number(e.target.value))}><option value={36}>36 months</option><option value={48}>48 months</option><option value={60}>60 months</option></select></div>
                <div className="input-group"><label>Interest Rate</label><input type="range" min="0" max="15" step="0.1" value={interestRate} onChange={(e) => setInterestRate(Number(e.target.value))} /><span>{interestRate}%</span></div>
              </div>
              <div className="calculator-result"><div className="result-item"><span>Monthly Payment</span><strong>${calculateMonthlyPayment().toFixed(2)}</strong></div></div>
              <p style={{ fontSize: 12, color: '#888' }}>This is an estimate only. Ask our staff about financing.</p>
              <button className="apply-finance" onClick={() => navigate('/contact')}>Contact us about financing →</button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

export default CarDetailPage;
