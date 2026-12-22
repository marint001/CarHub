import React from 'react';
import { motion } from 'framer-motion';
import { useNavigate } from 'react-router-dom';

// What every CarHub customer really gets (matches the shop's rules in the backend).
// Exact percentages and numbers are set by staff, so they are not written here.
const SpecialOffers = () => {
  const navigate = useNavigate();
  const offers = [
    {
      title: "Refer a Friend",
      discount: "Discount for both",
      description: "Share your code: your friend saves on their car and you earn a commission",
      icon: "🎁",
      color: "#FF6B35",
      note: "Find your code in Settings",
      link: "/settings",
      button: "Get my code",
      bgGradient: "linear-gradient(135deg, #FF6B35, #F7931E)"
    },
    {
      title: "New Car Warranty",
      discount: "3 Years",
      description: "Every new car comes with a 3-year warranty",
      icon: "🛡️",
      color: "#FFD700",
      note: "On all new cars",
      link: "/new-cars",
      button: "See new cars",
      bgGradient: "linear-gradient(135deg, #FFD700, #FFA500)"
    },
    {
      title: "Free Services",
      discount: "Included",
      description: "Free regular and big services for 2 years after you buy, new or used",
      icon: "🔧",
      color: "#2ECC71",
      note: "Book them in My Vehicles",
      link: "/my-vehicles",
      button: "My vehicles",
      bgGradient: "linear-gradient(135deg, #2ECC71, #27AE60)"
    },
    {
      title: "Small Deposit",
      discount: "Reserve online",
      description: "Pay a small deposit online, the rest in store when you get the car",
      icon: "💳",
      color: "#00E5FF",
      note: "QR code or card",
      link: "/used-cars",
      button: "See used cars",
      bgGradient: "linear-gradient(135deg, #00E5FF, #00B4D8)"
    }
  ];

  return (
    <section className="special-offers-enhanced">
      <div className="offers-header">
        <motion.div
          initial={{ opacity: 0, y: 30 }}
          whileInView={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.6 }}
          viewport={{ once: true }}
        >
          <span className="offers-badge">Why buy with us</span>
          <h2>Special <span>Offers</span></h2>
          <p>What every CarHub customer gets</p>
        </motion.div>
      </div>

      <div className="offers-grid-enhanced">
        {offers.map((offer, index) => (
          <motion.div
            key={index}
            className="offer-card-enhanced"
            initial={{ opacity: 0, y: 30 }}
            whileInView={{ opacity: 1, y: 0 }}
            transition={{ delay: index * 0.1, duration: 0.5 }}
            viewport={{ once: true }}
            whileHover={{ y: -10 }}
          >
            <div className="offer-glow" style={{ background: offer.bgGradient }}></div>
            <div className="offer-icon-wrapper" style={{ background: offer.bgGradient }}>
              <span className="offer-icon">{offer.icon}</span>
            </div>
            <h3>{offer.title}</h3>
            <div className="offer-discount-enhanced" style={{ color: offer.color }}>
              {offer.discount}
            </div>
            <p>{offer.description}</p>
            <div className="offer-valid-enhanced">
              <span className="valid-icon">✓</span>
              {offer.note}
            </div>
            <button className="offer-btn-enhanced" style={{ borderColor: offer.color, color: offer.color }} onClick={() => navigate(offer.link)}>
              {offer.button} <span>→</span>
            </button>
            <div className="offer-shine"></div>
          </motion.div>
        ))}
      </div>

      {/* Call to action */}
      <motion.div
        className="offers-countdown"
        initial={{ opacity: 0, y: 30 }}
        whileInView={{ opacity: 1, y: 0 }}
        transition={{ delay: 0.4, duration: 0.6 }}
        viewport={{ once: true }}
      >
        <div className="countdown-content">
          <span className="countdown-icon">🚗</span>
          <div className="countdown-text">
            <h4>Find your next car today</h4>
          </div>
          <button className="countdown-btn" onClick={() => navigate('/new-cars')}>Shop Now →</button>
        </div>
      </motion.div>
    </section>
  );
};

export default SpecialOffers;