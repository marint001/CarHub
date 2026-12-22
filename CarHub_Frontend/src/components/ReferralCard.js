import React, { useEffect, useState } from 'react';
import { errorMessage } from '../services/api';
import { money, shortDate } from '../services/catalog';
import { getReferral } from '../services/orders';

// The customer's own referral code. Friends who type it at checkout get a discount
// on their cars and the customer earns a commission once that order is completed.
// The customer can also use their own code for a (bigger) discount.
// All percentages come from the backend settings; nothing is hard-coded here.
const ReferralCard = () => {
  const [info, setInfo] = useState(null);
  const [error, setError] = useState('');
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    getReferral().then(setInfo).catch((err) => setError(errorMessage(err, 'Could not load your referral code')));
  }, []);

  const copy = async () => {
    try {
      await navigator.clipboard.writeText(info.code);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch (e) {
      window.prompt('Copy your code:', info.code);
    }
  };

  if (error) return <p style={{ color: '#e63946' }}>{error}</p>;
  if (!info) return <p>Loading…</p>;

  const row = { display: 'flex', justifyContent: 'space-between', padding: '4px 0' };

  return (
    <div className="settings-section">
      <h3>🎁 Your referral code</h3>
      <div style={{ display: 'flex', alignItems: 'center', gap: 12, margin: '12px 0' }}>
        <code style={{ fontSize: 26, letterSpacing: 3, padding: '8px 16px', border: '2px dashed #e63946', borderRadius: 8 }}>{info.code}</code>
        <button className="save-btn" onClick={copy}>{copied ? '✓ Copied' : 'Copy code'}</button>
      </div>
      <ul style={{ fontSize: 14, lineHeight: 1.7 }}>
        <li>A friend who uses your code gets <strong>{Number(info.friend_discount_percent)}%</strong> off the cars in their order.</li>
        <li>You earn <strong>{Number(info.commission_percent)}%</strong> of their cars' price when their order is completed.</li>
        <li>Using your own code gives you <strong>{Number(info.own_code_discount_percent)}%</strong> off your cars.</li>
        <li>Accessories and delivery are not discounted. Commission is paid in cash at the shop.</li>
      </ul>

      <h4>Your earnings</h4>
      <div style={row}><span>Waiting to be paid</span><strong>{money(info.earned_unpaid)}</strong></div>
      <div style={row}><span>Already paid to you</span><span>{money(info.earned_paid)}</span></div>
      {info.commissions.length > 0 && (
        <div style={{ marginTop: 8, fontSize: 13 }}>
          {info.commissions.map((c) => (
            <div key={`${c.order_id}-${c.created_at}`} style={row}>
              <span>Order #{c.order_id} · {shortDate(c.created_at)}</span>
              <span>{money(c.amount)} · {c.status === 'paid' ? `paid ${shortDate(c.paid_at)}` : 'unpaid'}</span>
            </div>
          ))}
        </div>
      )}
    </div>
  );
};

export default ReferralCard;
