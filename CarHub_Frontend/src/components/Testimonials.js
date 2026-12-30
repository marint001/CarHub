import React, { useState } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { useLoad } from '../services/catalog';
import { getWebsite } from '../services/website';

// Written by staff in the admin dashboard (Website -> Testimonials). Nothing to show = no section.
const Testimonials = () => {
  const { data } = useLoad('website', getWebsite);
  const [currentIndex, setCurrentIndex] = useState(0);
  const testimonials = data?.testimonials || [];
  if (!testimonials.length) return null;

  const t = testimonials[currentIndex];
  const step = (n) => setCurrentIndex((currentIndex + n + testimonials.length) % testimonials.length);
  const several = testimonials.length > 1;

  return (
    <section className="testimonials-section">
      <div className="section-header">
        <h2>What Our <span>Customers Say</span></h2>
        <p>Real experiences from real car enthusiasts</p>
      </div>

      <div className="testimonials-container">
        {several && <button className="testimonial-nav prev" onClick={() => step(-1)} aria-label="Previous">←</button>}

        <AnimatePresence mode="wait">
          <motion.div
            key={t.id}
            className="testimonial-card"
            initial={{ opacity: 0, x: 50 }}
            animate={{ opacity: 1, x: 0 }}
            exit={{ opacity: 0, x: -50 }}
            transition={{ duration: 0.3 }}
          >
            <div className="testimonial-image">
              {t.image
                ? <img src={t.image} alt={t.name} loading="lazy" />
                : <div className="testimonial-letter" aria-hidden="true">{[...t.name][0].toUpperCase()}</div>}
              <div className="quote-icon">"</div>
            </div>
            <div className="testimonial-content">
              <div className="rating" aria-label={`${t.rating} out of 5 stars`}>{'★'.repeat(t.rating)}{'☆'.repeat(5 - t.rating)}</div>
              <p className="testimonial-text">"{t.text}"</p>
              <h4>{t.name}</h4>
              {t.detail && <p className="testimonial-role">{t.detail}</p>}
              {t.date && <p className="testimonial-date">{new Date(`${t.date}T00:00`).toLocaleDateString('en', { month: 'long', year: 'numeric' })}</p>}
            </div>
          </motion.div>
        </AnimatePresence>

        {several && <button className="testimonial-nav next" onClick={() => step(1)} aria-label="Next">→</button>}
      </div>

      {several && (
        <div className="testimonial-dots">
          {testimonials.map((item, index) => (
            <button key={item.id} className={`dot ${currentIndex === index ? 'active' : ''}`}
                    aria-label={`Testimonial ${index + 1}`} onClick={() => setCurrentIndex(index)} />
          ))}
        </div>
      )}
    </section>
  );
};

export default Testimonials;
