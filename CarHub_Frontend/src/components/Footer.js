import React, { useState } from 'react';
import { Link } from 'react-router-dom';
import { useLoad } from '../services/catalog';
import { getWebsite } from '../services/website';

// Texts and links are edited in the admin dashboard (Website -> Footer).
const FooterLink = ({ label, url }) => {
  if (url.startsWith('/')) return <Link to={url} onClick={() => window.scrollTo(0, 0)}>{label}</Link>;
  const newTab = /^https?:/i.test(url) ? { target: '_blank', rel: 'noopener noreferrer' } : {}; // not for tel: and mailto:
  return <a href={url} {...newTab}>{label}</a>;
};

const Footer = () => {
  const footer = useLoad('website', getWebsite).data?.footer;
  const [newsletterEmail, setNewsletterEmail] = useState('');
  const [submitted, setSubmitted] = useState(false);

  const handleNewsletter = (e) => {
    e.preventDefault();
    if (newsletterEmail) { setSubmitted(true); setTimeout(() => setSubmitted(false), 3000); setNewsletterEmail(''); }
  };

  const scrollToTop = () => window.scrollTo({ top: 0, behavior: 'smooth' });

  return (
    <footer className="footer">
      <div className="footer-content">
        <div className="footer-section"><div className="footer-logo"><span>🚗</span><span>CAR HUB</span></div>{footer?.about && <p>{footer.about}</p>}</div>
        {(footer?.columns || []).filter((c) => c.links.length).map((c, i) => (
          <div className="footer-section" key={i}><h4>{c.title}</h4>{c.links.map((l, j) => <FooterLink key={j} {...l} />)}</div>
        ))}
        <div className="footer-section"><h4>Newsletter</h4><p>Subscribe for exclusive offers</p><form className="newsletter" onSubmit={handleNewsletter}><input type="email" placeholder="Your email" value={newsletterEmail} onChange={(e) => setNewsletterEmail(e.target.value)} required /><button type="submit">{submitted ? '✓' : 'Subscribe'}</button></form></div>
      </div>
      <div className="footer-bottom"><p>&copy; {new Date().getFullYear()} CAR HUB. {footer?.bottom}</p></div>
      <button className="scroll-to-top" onClick={scrollToTop}>↑</button>
    </footer>
  );
};

export default Footer;