import React, { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { motion } from 'framer-motion';
import { useCart } from '../context/CartContext';
import { useAuth } from '../context/AuthContext';
import { errorMessage } from '../services/api';
import { money } from '../services/catalog';
import { checkReferral, placeOrder, getOrder } from '../services/orders';
import PayDeposit from './PayDeposit';

// Checkout has three steps:
//   'form'    -> choose pickup or delivery, type a referral code, place the order
//   'pay'     -> the order exists; pay the deposit now (or later from My Purchases)
//   'done'    -> deposit paid
// Every price shown comes from the backend.
const CheckoutPage = () => {
  const navigate = useNavigate();
  const { cartItems, cartTotalText, hasProblems, refreshCart } = useCart();
  const { isAuthenticated, user } = useAuth();

  const [step, setStep] = useState('form');
  const [delivery, setDelivery] = useState(false);
  const [address, setAddress] = useState(user?.address || '');
  const [phone, setPhone] = useState(user?.phone || '');
  const [code, setCode] = useState('');
  const [codeInfo, setCodeInfo] = useState(null); // { ok, text }
  const [errors, setErrors] = useState({});
  const [orderError, setOrderError] = useState('');
  const [loading, setLoading] = useState(false);
  const [order, setOrder] = useState(null); // full order detail from the backend

  // When the customer leaves the code box, ask the backend what discount it gives.
  const handleCodeBlur = async () => {
    const value = code.trim();
    if (!value) { setCodeInfo(null); return; }
    try {
      const r = await checkReferral(value);
      setCodeInfo({
        ok: true,
        text: r.own_code
          ? `This is your own code: ${Number(r.discount_percent)}% off the cars.`
          : `Code accepted: ${Number(r.discount_percent)}% off the cars.`,
      });
    } catch (err) {
      setCodeInfo({ ok: false, text: errorMessage(err, 'This code is not valid.') });
    }
  };

  const validate = () => {
    const e = {};
    if (delivery && !address.trim()) e.address = 'Address is required for delivery';
    if (delivery && !phone.trim()) e.phone = 'Phone number is required for delivery';
    setErrors(e);
    return Object.keys(e).length === 0;
  };

  const handlePlaceOrder = async () => {
    if (!isAuthenticated) {
      window.dispatchEvent(new Event('carhub:login'));
      return;
    }
    if (!validate()) return;
    if (codeInfo && !codeInfo.ok) {
      setOrderError('Fix or remove the referral code first.');
      return;
    }

    setLoading(true);
    setOrderError('');
    try {
      const body = {};
      if (code.trim()) body.referral_code = code.trim();
      if (delivery) {
        body.delivery = true;
        body.delivery_address = address.trim();
        body.delivery_phone = phone.trim();
      }
      const placed = await placeOrder(body);
      await refreshCart(); // the backend has emptied the cart
      // load the full order so we can show pay_by, the discount and the delivery note
      setOrder(await getOrder(placed.order_id));
      setStep('pay');
    } catch (err) {
      setOrderError(errorMessage(err, 'Could not place the order'));
    } finally {
      setLoading(false);
    }
  };

  // ---------- step 3: deposit paid ----------
  if (step === 'done' && order) {
    return (
      <div className="checkout-page">
        <div className="checkout-container">
          <div className="order-success">
            <motion.div initial={{ scale: 0 }} animate={{ scale: 1 }} transition={{ type: 'spring', stiffness: 300 }} className="success-icon">✓</motion.div>
            <h1>Deposit paid!</h1>
            <p>Your order is reserved. The rest is paid in store when you receive your order.</p>
            <div className="order-number"><span>Order Number:</span><strong>#{order.id}</strong></div>
            <div className="order-actions">
              <button className="continue-shopping" onClick={() => navigate('/')}>Continue Shopping →</button>
              <button className="view-orders" onClick={() => navigate(`/purchases/${order.id}`)}>View my order</button>
            </div>
          </div>
        </div>
      </div>
    );
  }

  // ---------- step 2: order placed, pay the deposit ----------
  if (step === 'pay' && order) {
    return (
      <div className="checkout-page">
        <div className="checkout-container">
          <div className="checkout-header"><h1>Order #{order.id} placed</h1></div>
          <div className="checkout-single-page">
            <div className="checkout-form-single">
              <PayDeposit
                orderId={order.id}
                amount={order.deposit_amount}
                payBy={order.pay_by}
                onPaid={() => setStep('done')}
              />
              <p style={{ fontSize: 13, color: '#888' }}>
                Not now? You can pay the deposit later from{' '}
                <button type="button" className="link-button" style={{ background: 'none', border: 'none', color: '#e63946', cursor: 'pointer', padding: 0 }} onClick={() => navigate(`/purchases/${order.id}`)}>
                  My Purchases
                </button>.
              </p>
            </div>
            <div className="order-summary-single">
              <h2>Order Summary</h2>
              <div className="summary-totals">
                {Number(order.discount_amount) > 0 && (
                  <div className="summary-row"><span>Referral discount ({Number(order.discount_percent)}%)</span><span>-{money(order.discount_amount)}</span></div>
                )}
                <div className="summary-row total"><span>Total</span><span>{money(order.total_price)}</span></div>
                <div className="summary-row"><span>Deposit ({Number(order.deposit_percent)}%)</span><span>{money(order.deposit_amount)}</span></div>
              </div>
              {order.delivery ? (
                <p style={{ fontSize: 13, color: '#aaa' }}>
                  🚚 Delivery to {order.delivery.address}.<br />
                  {order.delivery.fee_note || `Delivery fee: ${money(order.delivery.fee)}`}
                </p>
              ) : (
                <p style={{ fontSize: 13, color: '#aaa' }}>📍 Pickup at our showroom.</p>
              )}
            </div>
          </div>
        </div>
      </div>
    );
  }

  // ---------- empty cart ----------
  if (cartItems.length === 0) {
    return (
      <div className="checkout-page">
        <div className="checkout-container">
          <div className="empty-cart-checkout">
            <span>🛒</span>
            <h2>Your cart is empty</h2>
            <p>Add some vehicles or accessories to proceed with checkout</p>
            <button className="continue-shopping" onClick={() => navigate('/')}>Continue Shopping →</button>
          </div>
        </div>
      </div>
    );
  }

  // ---------- step 1: the form ----------
  return (
    <div className="checkout-page">
      <div className="checkout-container">
        <div className="checkout-header">
          <button className="back-to-cart" onClick={() => navigate(-1)}>← Back</button>
          <h1>Checkout</h1>
        </div>

        <div className="checkout-single-page">
          <div className="checkout-form-single">
            {/* Delivery */}
            <div className="form-section">
              <h2>🚚 Pickup or delivery</h2>
              <div className="delivery-options">
                <label className={`delivery-option ${!delivery ? 'selected' : ''}`}>
                  <input type="radio" name="delivery" checked={!delivery} onChange={() => setDelivery(false)} />
                  <div className="delivery-info">
                    <strong>📍 Pickup</strong>
                    <span>Collect your order at our showroom</span>
                    <span className="delivery-price">Free</span>
                  </div>
                </label>
                <label className={`delivery-option ${delivery ? 'selected' : ''}`}>
                  <input type="radio" name="delivery" checked={delivery} onChange={() => setDelivery(true)} />
                  <div className="delivery-info">
                    <strong>🚚 Delivery</strong>
                    <span>We bring it to your address</span>
                    <span className="delivery-price">Fee confirmed by our staff</span>
                  </div>
                </label>
              </div>

              {delivery && (
                <>
                  <div className="form-group">
                    <label>Delivery address *</label>
                    <input type="text" value={address} onChange={(e) => { setAddress(e.target.value); setErrors({ ...errors, address: '' }); }} className={errors.address ? 'error' : ''} />
                    {errors.address && <span className="error-message">{errors.address}</span>}
                  </div>
                  <div className="form-group">
                    <label>Phone *</label>
                    <input type="tel" value={phone} onChange={(e) => { setPhone(e.target.value); setErrors({ ...errors, phone: '' }); }} className={errors.phone ? 'error' : ''} />
                    {errors.phone && <span className="error-message">{errors.phone}</span>}
                  </div>
                  <p style={{ fontSize: 12, color: '#888' }}>
                    The delivery fee is confirmed by our staff and paid together with the final payment.
                  </p>
                </>
              )}
            </div>

            {/* Referral code */}
            <div className="form-section">
              <h2>🎁 Referral code</h2>
              <div className="form-group">
                <label>Have a code? (optional)</label>
                <input
                  type="text"
                  value={code}
                  placeholder="e.g. K7Q2M9XA"
                  onChange={(e) => { setCode(e.target.value.toUpperCase()); setCodeInfo(null); }}
                  onBlur={handleCodeBlur}
                />
                {codeInfo && (
                  <span style={{ fontSize: 13, color: codeInfo.ok ? '#2e7d32' : '#e63946' }}>{codeInfo.text}</span>
                )}
              </div>
              <p style={{ fontSize: 12, color: '#888' }}>The discount applies to cars only, not to accessories or delivery.</p>
            </div>

            {/* How payment works */}
            <div className="form-section">
              <h2>💳 Payment</h2>
              <p style={{ fontSize: 14 }}>
                After you place the order you pay a <strong>deposit</strong> online (QR code or card) to reserve it.
                You have 7 days to pay it. The rest is paid in store when you receive your order.
              </p>
            </div>
          </div>

          {/* Summary */}
          <div className="order-summary-single">
            <h2>Order Summary</h2>
            <div className="summary-items">
              {cartItems.map((item) => (
                <div key={item.id} className="summary-item">
                  {item.icon ? <div className="summary-icon">{item.icon}</div> : <img src={item.image} alt={item.name} />}
                  <div className="summary-item-details">
                    <h4>{item.name}</h4>
                    <div className="summary-item-price">Qty: {item.quantity} × {money(item.unitPrice)}</div>
                    {item.warning && <div style={{ color: '#e63946', fontSize: 12 }}>⚠ {item.warning}</div>}
                  </div>
                  <div className="summary-item-total">{money(item.subtotal)}</div>
                </div>
              ))}
            </div>

            <div className="summary-totals">
              <div className="summary-row total"><span>Total before discount</span><span>{cartTotalText}</span></div>
              <p style={{ fontSize: 12, color: '#888' }}>The final total, discount and deposit are shown after you place the order.</p>
            </div>

            {orderError && <div style={{ color: '#e63946', margin: '10px 0', fontSize: 14 }}>{orderError}</div>}
            {hasProblems && <div style={{ color: '#e63946', margin: '10px 0', fontSize: 13 }}>Fix the items marked ⚠ in your cart first.</div>}
            {!isAuthenticated && <div style={{ color: '#888', margin: '10px 0', fontSize: 13 }}>Please sign in to place your order.</div>}
            <button className="place-order-btn-single" onClick={handlePlaceOrder} disabled={loading || hasProblems}>
              {loading ? '⏳ Placing order...' : 'Place Order'}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};

export default CheckoutPage;
