import React from 'react';
import { motion } from 'framer-motion';
import {
  SiAcura, SiAudi, SiBmw, SiFerrari, SiHonda, SiHyundai, SiInfiniti, SiJaguar,
  SiLamborghini, SiMazda, SiMitsubishi, SiNissan, SiPorsche, SiSubaru, SiTesla, SiToyota
} from 'react-icons/si';
import { TbBrandMercedes } from 'react-icons/tb';

// The logos come from react-icons, so they are part of the site and cannot become dead links.
// A brand without an icon (Lexus) shows its name instead.

const BrandShowcase = () => {
  const brands = [
    // European Brands
    { name: "Porsche", Logo: SiPorsche, color: "#B12B28", description: "German luxury sports cars", origin: "Germany" },
    { name: "Ferrari", Logo: SiFerrari, color: "#D40000", description: "Italian luxury sports cars", origin: "Italy" },
    { name: "Lamborghini", Logo: SiLamborghini, color: "#B6A272", description: "Italian supercars", origin: "Italy" },
    { name: "BMW", Logo: SiBmw, color: "#0066B1", description: "German premium vehicles", origin: "Germany" },
    { name: "Mercedes-Benz", Logo: TbBrandMercedes, color: "#111111", description: "German luxury automobiles", origin: "Germany" },
    { name: "Audi", Logo: SiAudi, color: "#BB0A30", description: "German luxury cars", origin: "Germany" },
    { name: "Jaguar", Logo: SiJaguar, color: "#111111", description: "British luxury vehicles", origin: "UK" },
    
    // American Brands
    { name: "Tesla", Logo: SiTesla, color: "#CC0000", description: "Electric vehicles pioneer", origin: "USA" },
    
    // Japanese Brands
    { name: "Toyota", Logo: SiToyota, color: "#EB0A1E", description: "Japanese reliability leader", origin: "Japan" },
    { name: "Honda", Logo: SiHonda, color: "#E40521", description: "Innovative Japanese engineering", origin: "Japan" },
    { name: "Nissan", Logo: SiNissan, color: "#C3002F", description: "Japanese performance and innovation", origin: "Japan" },
    { name: "Mazda", Logo: SiMazda, color: "#101010", description: "Japanese driving dynamics", origin: "Japan" },
    { name: "Lexus", description: "Japanese luxury vehicles", origin: "Japan" },
    { name: "Subaru", Logo: SiSubaru, color: "#013C74", description: "AWD Japanese performance", origin: "Japan" },
    { name: "Mitsubishi", Logo: SiMitsubishi, color: "#E60012", description: "Japanese rally heritage", origin: "Japan" },
    { name: "Acura", Logo: SiAcura, color: "#111111", description: "Japanese luxury performance", origin: "Japan" },
    { name: "Infiniti", Logo: SiInfiniti, color: "#111111", description: "Japanese luxury cars", origin: "Japan" },
    
    // Korean Brands
    { name: "Hyundai", Logo: SiHyundai, color: "#002C5E", description: "Korean innovation leader", origin: "Korea" }
  ];

  return (
    <section className="brand-showcase">
      <div className="section-header">
        <h2>Our <span>Partner Brands</span></h2>
        <p>Authorized dealers of the world's finest automotive brands from Europe, America, Japan, and Korea</p>
      </div>
      <div className="brands-grid">
        {brands.map((brand, index) => (
          <motion.div
            key={brand.name}
            className="brand-card"
            initial={{ opacity: 0, y: 30 }}
            whileInView={{ opacity: 1, y: 0 }}
            transition={{ delay: index * 0.03 }}
            viewport={{ once: true }}
            whileHover={{ y: -5 }}
          >
            <div className="brand-logo-wrapper">
              {brand.Logo
                ? <brand.Logo size={48} color={brand.color} role="img" aria-label={`${brand.name} logo`} />
                : <span style={{ color: '#111', fontSize: 13, fontWeight: 700, letterSpacing: 1 }}>{brand.name.toUpperCase()}</span>}
            </div>
            <h3>{brand.name}</h3>
            <p>{brand.description}</p>
            <div className="brand-origin">{brand.origin}</div>
            <div className="brand-badge">✓ Official Dealer</div>
          </motion.div>
        ))}
      </div>
    </section>
  );
};

export default BrandShowcase;