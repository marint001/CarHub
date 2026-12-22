import React, { useState } from 'react';
import { errorMessage } from '../services/api';
import { payDeposit } from '../services/orders';
import { money } from '../services/catalog';

// Pay the deposit of one order. The payment provider is a demo: the backend
// always accepts it, unless the order can no longer be paid (for example an
// accessory ran out or a used car was taken by someone else). The card fields
// are only for show and are never sent.
const PayDeposit = ({ orderId, amount, payBy, onPaid }) => {
  const [method, setMethod] = useState('qr_code');
  const [card, setCard] = useState({ number: '', expiry: '', cvv: '', name: '' });
  const [paying, setPaying] = useState(false);
  const [error, setError] = useState('');

  const pay = async () => {
    setPaying(true);
    setError('');
    try {
      const data = await payDeposit(orderId, method);
      if (onPaid) onPaid(data);
    } catch (err) {
      setError(errorMessage(err, 'The deposit could not be paid'));
    } finally {
      setPaying(false);
    }
  };

  const setField = (e) => setCard({ ...card, [e.target.name]: e.target.value });

  return (
    <div className="form-section">
      <h2>💳 Pay the deposit: {money(amount)}</h2>
      {payBy && (
        <p style={{ fontSize: 13, color: '#888' }}>
          Pay by {new Date(payBy).toLocaleString('en-GB')}, otherwise the order expires.
        </p>
      )}
      <div className="payment-options">
        <label className={`payment-option ${method === 'qr_code' ? 'selected' : ''}`}>
          <input type="radio" name="method" value="qr_code" checked={method === 'qr_code'} onChange={() => setMethod('qr_code')} />
          <div className="payment-info">
            <span className="payment-icon">📱</span>
            <div><strong>QR code</strong><span>Scan with your banking app</span></div>
          </div>
        </label>
        <label className={`payment-option ${method === 'card' ? 'selected' : ''}`}>
          <input type="radio" name="method" value="card" checked={method === 'card'} onChange={() => setMethod('card')} />
          <div className="payment-info">
            <span className="payment-icon">💳</span>
            <div><strong>Credit / Debit card</strong><span>Visa, Mastercard</span></div>
          </div>
        </label>
      </div>

      {method === 'qr_code' && (
        <div style={{ textAlign: 'center', margin: '12px 0' }}>
          <div style={{ display: 'inline-block', width: 140, height: 140, border: '2px dashed #999', borderRadius: 8, lineHeight: '140px', color: '#999' }}>
            QR (demo)
          </div>
          <p style={{ fontSize: 12, color: '#888' }}>Demo payment: press the button below to confirm.</p>
        </div>
      )}

      {method === 'card' && (
        <div className="card-details">
          <div className="form-group">
            <label>Card Number</label>
            <input type="text" name="number" placeholder="1234 5678 9012 3456" value={card.number} onChange={setField} />
          </div>
          <div className="form-row">
            <div className="form-group">
              <label>Expiry Date</label>
              <input type="text" name="expiry" placeholder="MM/YY" value={card.expiry} onChange={setField} />
            </div>
            <div className="form-group">
              <label>CVV</label>
              <input type="text" name="cvv" placeholder="123" value={card.cvv} onChange={setField} />
            </div>
          </div>
          <div className="form-group">
            <label>Cardholder Name</label>
            <input type="text" name="name" value={card.name} onChange={setField} />
          </div>
          <p style={{ fontSize: 12, color: '#888' }}>Demo payment: card details are not sent anywhere.</p>
        </div>
      )}

      {error && <div style={{ color: '#e63946', margin: '10px 0', fontSize: 14 }}>{error}</div>}
      <button className="place-order-btn-single" onClick={pay} disabled={paying}>
        {paying ? '⏳ Paying...' : `Pay ${money(amount)}`}
      </button>
    </div>
  );
};

export default PayDeposit;
