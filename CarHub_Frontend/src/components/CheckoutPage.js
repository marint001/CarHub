import React, { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { motion } from 'framer-motion';
import { useCart } from '../context/CartContext';
import { useAuth } from '../context/AuthContext';
import api, { errorMessage } from '../services/api';

const CheckoutPage = () => {
  const navigate = useNavigate();
  const { cartItems, serverItems, serverTotal, refreshCart } = useCart();
  const { isAuthenticated } = useAuth();
  const [orderError, setOrderError] = useState('');
  const [orderResult, setOrderResult] = useState(null);
  const [orderPlaced, setOrderPlaced] = useState(false);
  const [orderNumber, setOrderNumber] = useState('');
  const [loading, setLoading] = useState(false);

  // Form Data
  const [formData, setFormData] = useState({
    firstName: '',
    lastName: '',
    email: '',
    phone: '',
    address: '',
    city: '',
    state: '',
    zipCode: '',
    country: 'Cambodia',
    deliveryMethod: 'delivery',
    paymentMethod: 'cod',
    cardNumber: '',
    cardExpiry: '',
    cardCvv: '',
    cardName: ''
  });

  const [errors, setErrors] = useState({});

  // the order total is what the backend calculates from the new cars in the cart
  const subtotal = serverTotal;
  const tax = 0;
  const deliveryFee = 0;
  const total = subtotal;

  const handleChange = (e) => {
    setFormData({ ...formData, [e.target.name]: e.target.value });
    if (errors[e.target.name]) {
      setErrors({ ...errors, [e.target.name]: '' });
    }
  };

  const validateForm = () => {
    const newErrors = {};
    if (!formData.firstName) newErrors.firstName = 'First name is required';
    if (!formData.lastName) newErrors.lastName = 'Last name is required';
    if (!formData.email) newErrors.email = 'Email is required';
    else if (!/\S+@\S+\.\S+/.test(formData.email)) newErrors.email = 'Email is invalid';
    if (!formData.phone) newErrors.phone = 'Phone number is required';
    if (!formData.address) newErrors.address = 'Address is required';
    if (!formData.city) newErrors.city = 'City is required';
    if (!formData.zipCode) newErrors.zipCode = 'Zip code is required';
    
    if (formData.paymentMethod === 'card') {
      if (!formData.cardNumber) newErrors.cardNumber = 'Card number is required';
      if (!formData.cardExpiry) newErrors.cardExpiry = 'Expiry date is required';
      if (!formData.cardCvv) newErrors.cardCvv = 'CVV is required';
      if (!formData.cardName) newErrors.cardName = 'Cardholder name is required';
    }
    
    setErrors(newErrors);
    return Object.keys(newErrors).length === 0;
  };

  const handlePlaceOrder = async () => {
    if (!validateForm()) return;
    if (!isAuthenticated) {
      window.dispatchEvent(new Event('carhub:login'));
      return;
    }
    if (serverItems.length === 0) {
      setOrderError('Only new cars can be ordered online. Your cart has no new cars.');
      return;
    }

    setLoading(true);
    setOrderError('');
    try {
      const { data } = await api.post('/api/cars/orders/place/');
      const orderData = {
        id: String(data.order_id),
        date: new Date().toISOString().split('T')[0],
        time: new Date().toLocaleTimeString(),
        status: data.status || 'pending',
        total: Number(data.total_price),
        deposit: Number(data.deposit_amount),
        paymentMethod: formData.paymentMethod,
        deliveryMethod: formData.deliveryMethod,
        items: serverItems.map(item => ({
          id: item.id,
          name: item.name,
          type: 'car',
          brand: item.brand,
          price: getItemPrice(item),
          quantity: item.quantity,
          image: item.image
        })),
        shippingAddress: {
          firstName: formData.firstName,
          lastName: formData.lastName,
          address: formData.address,
          city: formData.city,
          state: formData.state,
          zipCode: formData.zipCode,
          country: formData.country
        }
      };
      // the backend has no "my orders" endpoint yet, so keep a copy for the My Purchases page
      const existingOrders = JSON.parse(localStorage.getItem('orderHistory') || '[]');
      existingOrders.unshift(orderData);
      localStorage.setItem('orderHistory', JSON.stringify(existingOrders));

      setOrderNumber('#' + data.order_id);
      setOrderResult(data);
      setOrderPlaced(true);
      await refreshCart(); // backend emptied the real cart
    } catch (err) {
      setOrderError(errorMessage(err, 'Could not place the order'));
    } finally {
      setLoading(false);
    }
  };

  const getItemPrice = (item) => {
    if (item.isCustomized && item.finalPrice) return item.finalPrice;
    if (typeof item.price === 'string') return parseFloat(item.price.replace(/[^0-9.-]+/g, '')) || 0;
    return item.price || 0;
  };

  if (cartItems.length === 0 && !orderPlaced) {
    return (
      <div className="checkout-page">
        <div className="checkout-container">
          <div className="empty-cart-checkout">
            <span>🛒</span>
            <h2>Your cart is empty</h2>
            <p>Add some vehicles or accessories to proceed with checkout</p>
            <button className="continue-shopping" onClick={() => navigate('/CarHUB')}>
              Continue Shopping →
            </button>
          </div>
        </div>
      </div>
    );
  }

  if (orderPlaced) {
    return (
      <div className="checkout-page">
        <div className="checkout-container">
          <div className="order-success">
            <motion.div
              initial={{ scale: 0 }}
              animate={{ scale: 1 }}
              transition={{ type: 'spring', stiffness: 300 }}
              className="success-icon"
            >
              ✓
            </motion.div>
            <h1>Order Placed Successfully!</h1>
            <p>Thank you for your purchase. Your order has been confirmed.</p>
            <div className="order-number">
              <span>Order Number:</span>
              <strong>{orderNumber}</strong>
            </div>
            {orderResult && (
              <div className="order-details-summary">
                <h3>Your order</h3>
                <p>Total: <strong>${Number(orderResult.total_price).toLocaleString()}</strong></p>
                <p>Deposit to pay ({orderResult.deposit_percent}%): <strong>${Number(orderResult.deposit_amount).toLocaleString()}</strong></p>
                <p>Status: <strong>{orderResult.status}</strong>. Online payment is not available yet; we will contact you about the deposit.</p>
              </div>
            )}
            <div className="order-details-summary">
              <h3>Order Summary</h3>
              <p>We've sent a confirmation email to <strong>{formData.email}</strong></p>
              <p>Your items will be shipped to:</p>
              <p className="shipping-address">
                {formData.firstName} {formData.lastName}<br />
                {formData.address}<br />
                {formData.city}, {formData.state} {formData.zipCode}<br />
                {formData.country}
              </p>
            </div>
            <div className="order-actions">
              <button className="continue-shopping" onClick={() => navigate('/CarHUB')}>
                Continue Shopping →
              </button>
              <button className="view-orders" onClick={() => navigate('/purchases')}>
                View My Orders
              </button>
            </div>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="checkout-page">
      <div className="checkout-container">
        <div className="checkout-header">
          <button className="back-to-cart" onClick={() => navigate('/CarHUB')}>
            ← Back to Cart
          </button>
          <h1>Checkout</h1>
          <div className="checkout-progress">
            <div className="progress-step active">
              <span>1</span>
              <label>Shipping</label>
            </div>
            <div className="progress-line"></div>
            <div className="progress-step active">
              <span>2</span>
              <label>Payment</label>
            </div>
            <div className="progress-line"></div>
            <div className="progress-step active">
              <span>3</span>
              <label>Confirm</label>
            </div>
          </div>
        </div>

        <div className="checkout-single-page">
          {/* Left Column - Forms */}
          <div className="checkout-form-single">
            {/* Shipping Section */}
            <div className="form-section">
              <h2>📍 Shipping Information</h2>
              <div className="form-row">
                <div className="form-group">
                  <label>First Name *</label>
                  <input type="text" name="firstName" value={formData.firstName} onChange={handleChange} className={errors.firstName ? 'error' : ''} />
                  {errors.firstName && <span className="error-message">{errors.firstName}</span>}
                </div>
                <div className="form-group">
                  <label>Last Name *</label>
                  <input type="text" name="lastName" value={formData.lastName} onChange={handleChange} className={errors.lastName ? 'error' : ''} />
                  {errors.lastName && <span className="error-message">{errors.lastName}</span>}
                </div>
              </div>
              <div className="form-row">
                <div className="form-group">
                  <label>Email *</label>
                  <input type="email" name="email" value={formData.email} onChange={handleChange} className={errors.email ? 'error' : ''} />
                  {errors.email && <span className="error-message">{errors.email}</span>}
                </div>
                <div className="form-group">
                  <label>Phone *</label>
                  <input type="tel" name="phone" value={formData.phone} onChange={handleChange} className={errors.phone ? 'error' : ''} />
                  {errors.phone && <span className="error-message">{errors.phone}</span>}
                </div>
              </div>
              <div className="form-group">
                <label>Street Address *</label>
                <input type="text" name="address" value={formData.address} onChange={handleChange} className={errors.address ? 'error' : ''} />
                {errors.address && <span className="error-message">{errors.address}</span>}
              </div>
              <div className="form-row">
                <div className="form-group">
                  <label>City *</label>
                  <input type="text" name="city" value={formData.city} onChange={handleChange} className={errors.city ? 'error' : ''} />
                  {errors.city && <span className="error-message">{errors.city}</span>}
                </div>
                <div className="form-group">
                  <label>State/Province</label>
                  <input type="text" name="state" value={formData.state} onChange={handleChange} />
                </div>
                <div className="form-group">
                  <label>Postal Code *</label>
                  <input type="text" name="zipCode" value={formData.zipCode} onChange={handleChange} className={errors.zipCode ? 'error' : ''} />
                  {errors.zipCode && <span className="error-message">{errors.zipCode}</span>}
                </div>
              </div>
              <div className="form-group">
                <label>Country</label>
                <select name="country" value={formData.country} onChange={handleChange}>
                  <option value="Cambodia">Cambodia</option>
                  <option value="USA">United States</option>
                  <option value="UK">United Kingdom</option>
                  <option value="Canada">Canada</option>
                  <option value="Australia">Australia</option>
                  <option value="Singapore">Singapore</option>
                  <option value="Malaysia">Malaysia</option>
                  <option value="Thailand">Thailand</option>
                </select>
              </div>
            </div>

            {/* Delivery Section */}
            <div className="form-section">
              <h2>🚚 Delivery Method</h2>
              <div className="delivery-options">
                <label className={`delivery-option ${formData.deliveryMethod === 'delivery' ? 'selected' : ''}`}>
                  <input type="radio" name="deliveryMethod" value="delivery" checked={formData.deliveryMethod === 'delivery'} onChange={handleChange} />
                  <div className="delivery-info">
                    <strong>🚚 Home Delivery</strong>
                    <span>Delivered in 3-5 business days</span>
                    <span className="delivery-price">$50.00</span>
                  </div>
                </label>
                <label className={`delivery-option ${formData.deliveryMethod === 'pickup' ? 'selected' : ''}`}>
                  <input type="radio" name="deliveryMethod" value="pickup" checked={formData.deliveryMethod === 'pickup'} onChange={handleChange} />
                  <div className="delivery-info">
                    <strong>📍 Local Pickup</strong>
                    <span>Pick up from our showroom</span>
                    <span className="delivery-price">Free</span>
                  </div>
                </label>
              </div>
            </div>

            {/* Payment Section */}
            <div className="form-section">
              <h2>💳 Payment Method</h2>
              <div className="payment-options">
                <label className={`payment-option ${formData.paymentMethod === 'card' ? 'selected' : ''}`}>
                  <input type="radio" name="paymentMethod" value="card" checked={formData.paymentMethod === 'card'} onChange={handleChange} />
                  <div className="payment-info">
                    <span className="payment-icon">💳</span>
                    <div>
                      <strong>Credit / Debit Card</strong>
                      <span>Pay with Visa, Mastercard, Amex</span>
                    </div>
                  </div>
                </label>
                <label className={`payment-option ${formData.paymentMethod === 'paypal' ? 'selected' : ''}`}>
                  <input type="radio" name="paymentMethod" value="paypal" checked={formData.paymentMethod === 'paypal'} onChange={handleChange} />
                  <div className="payment-info">
                    <span className="payment-icon">📱</span>
                    <div>
                      <strong>PayPal</strong>
                      <span>Pay with your PayPal account</span>
                    </div>
                  </div>
                </label>
                <label className={`payment-option ${formData.paymentMethod === 'cod' ? 'selected' : ''}`}>
                  <input type="radio" name="paymentMethod" value="cod" checked={formData.paymentMethod === 'cod'} onChange={handleChange} />
                  <div className="payment-info">
                    <span className="payment-icon">💵</span>
                    <div>
                      <strong>Cash on Delivery</strong>
                      <span>Pay when you receive</span>
                    </div>
                  </div>
                </label>
              </div>

              {formData.paymentMethod === 'card' && (
                <div className="card-details">
                  <div className="form-group">
                    <label>Card Number *</label>
                    <input type="text" name="cardNumber" placeholder="1234 5678 9012 3456" value={formData.cardNumber} onChange={handleChange} className={errors.cardNumber ? 'error' : ''} />
                    {errors.cardNumber && <span className="error-message">{errors.cardNumber}</span>}
                  </div>
                  <div className="form-row">
                    <div className="form-group">
                      <label>Expiry Date *</label>
                      <input type="text" name="cardExpiry" placeholder="MM/YY" value={formData.cardExpiry} onChange={handleChange} className={errors.cardExpiry ? 'error' : ''} />
                      {errors.cardExpiry && <span className="error-message">{errors.cardExpiry}</span>}
                    </div>
                    <div className="form-group">
                      <label>CVV *</label>
                      <input type="text" name="cardCvv" placeholder="123" value={formData.cardCvv} onChange={handleChange} className={errors.cardCvv ? 'error' : ''} />
                      {errors.cardCvv && <span className="error-message">{errors.cardCvv}</span>}
                    </div>
                  </div>
                  <div className="form-group">
                    <label>Cardholder Name *</label>
                    <input type="text" name="cardName" placeholder="John Doe" value={formData.cardName} onChange={handleChange} className={errors.cardName ? 'error' : ''} />
                    {errors.cardName && <span className="error-message">{errors.cardName}</span>}
                  </div>
                </div>
              )}
            </div>
          </div>

          {/* Right Column - Order Summary */}
          <div className="order-summary-single">
            <h2>Order Summary</h2>
            <div className="summary-items">
              {serverItems.map((item) => (
                <div key={item.id} className="summary-item">
                  {item.icon ? (
                    <div className="summary-icon">{item.icon}</div>
                  ) : (
                    <img src={item.image} alt={item.name} />
                  )}
                  <div className="summary-item-details">
                    <h4>{item.name}</h4>
                    <p>{item.brand}</p>
                    <div className="summary-item-price">
                      Qty: {item.quantity} × ${getItemPrice(item).toLocaleString()}
                    </div>
                  </div>
                  <div className="summary-item-total">
                    ${(getItemPrice(item) * item.quantity).toLocaleString()}
                  </div>
                </div>
              ))}
            </div>

            <div className="summary-totals">
              <div className="summary-row"><span>Subtotal</span><span>${subtotal.toLocaleString()}</span></div>
              {deliveryFee > 0 && <div className="summary-row"><span>Delivery Fee</span><span>${deliveryFee.toLocaleString()}</span></div>}
              <div className="summary-row total"><span>Total</span><span>${total.toLocaleString()}</span></div>
            </div>

            {orderError && <div style={{ color: '#e63946', margin: '10px 0', fontSize: 14 }}>{orderError}</div>}
            {!isAuthenticated && <div style={{ color: '#888', margin: '10px 0', fontSize: 13 }}>Please sign in to place your order.</div>}
            <button 
              className="place-order-btn-single" 
              onClick={handlePlaceOrder}
              disabled={loading}
            >
              {loading ? '⏳ Processing...' : `Place Order - $${total.toLocaleString()}`}
            </button>

            <div className="payment-security">
              <span>🔒 Secure Payment</span>
              <span>✓ 100% Money Back Guarantee</span>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};

export default CheckoutPage;
