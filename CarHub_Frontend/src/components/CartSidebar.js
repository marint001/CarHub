import React from 'react';
import { useNavigate } from 'react-router-dom';
import { motion, AnimatePresence } from 'framer-motion';
import { useCart } from '../context/CartContext';
import { money } from '../services/catalog';

const CartSidebar = () => {
  const navigate = useNavigate();
  const {
    cartItems,
    cartCount,
    cartTotalText,
    hasProblems,
    isCartOpen,
    toggleCart,
    removeFromCart,
    updateQuantity,
    clearCart,
    cartError,
  } = useCart();

  const sidebarVariants = {
    hidden: { x: '100%' },
    visible: {
      x: 0,
      transition: { type: 'spring', stiffness: 300, damping: 30 }
    },
    exit: {
      x: '100%',
      transition: { type: 'spring', stiffness: 300, damping: 30 }
    }
  };

  const handleCheckout = () => {
    toggleCart();
    navigate('/checkout');
  };

  return (
    <AnimatePresence>
      {isCartOpen && (
        <>
          <motion.div 
            className="cart-backdrop"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            onClick={toggleCart}
          />
          
          <motion.div 
            className="cart-sidebar"
            variants={sidebarVariants}
            initial="hidden"
            animate="visible"
            exit="exit"
          >
            <div className="cart-header">
              <h2>🛒 Your Cart ({cartCount})</h2>
              <button className="cart-close" onClick={toggleCart}>×</button>
            </div>

            {cartError && <div style={{ background: '#fdecea', color: '#b71c1c', padding: '8px 14px', fontSize: 13 }}>{cartError}</div>}
            <div className="cart-items">
              {cartItems.length === 0 ? (
                <div className="cart-empty">
                  <span>🛒</span>
                  <h3>Your cart is empty</h3>
                  <p>Add some vehicles to get started</p>
                </div>
              ) : (
                cartItems.map((item) => (
                  <div key={item.id} className="cart-item">
                    {item.icon ? (
                      <div className="cart-item-icon">{item.icon}</div>
                    ) : (
                      <img src={item.image} alt={item.name} loading="lazy" decoding="async" />
                    )}
                    <div className="cart-item-details">
                      <h4>{item.name}</h4>
                      {item.details && item.details.length > 0 && (
                        <div className="cart-item-customization">
                          {item.details.map((d) => (<div key={d} className="custom-detail">• {d}</div>))}
                        </div>
                      )}
                      {item.warning && <p style={{ color: '#b71c1c', fontSize: 12, margin: '4px 0' }}>⚠ {item.warning}</p>}
                      <p className="cart-item-price">{money(item.subtotal)}</p>
                    </div>
                    <div className="cart-item-actions">
                      {item.canChangeQuantity ? (
                        <div className="quantity-control">
                          <button onClick={() => updateQuantity(item.id, item.quantity - 1)}>-</button>
                          <span>{item.quantity}</span>
                          <button
                            onClick={() => updateQuantity(item.id, item.quantity + 1)}
                            disabled={item.maxQuantity != null && item.quantity >= item.maxQuantity}
                          >+</button>
                        </div>
                      ) : (
                        <div className="quantity-control"><span>1</span></div>
                      )}
                      <button className="remove-btn" onClick={() => removeFromCart(item.id)}>🗑️</button>
                    </div>
                  </div>
                ))
              )}
            </div>

            {cartItems.length > 0 && (
              <div className="cart-footer">
                {hasProblems && (
                  <p style={{ fontSize: 12, color: '#b71c1c', margin: '0 0 8px' }}>
                    Fix the items marked ⚠ before you check out.
                  </p>
                )}
                <div className="cart-summary">
                  <div className="summary-row total">
                    <span>Total:</span>
                    <span>{cartTotalText}</span>
                  </div>
                  <p style={{ fontSize: 12, color: '#888', margin: '6px 0 0' }}>
                    You pay a deposit online. The rest is paid in store when you receive your order.
                  </p>
                </div>
                <div className="cart-actions">
                  <button className="clear-cart" onClick={clearCart}>Clear Cart</button>
                  <button className="checkout-btn" onClick={handleCheckout} disabled={hasProblems}>
                    Proceed to Checkout →
                  </button>
                </div>
              </div>
            )}
          </motion.div>
        </>
      )}
    </AnimatePresence>
  );
};

export default CartSidebar;