import React from 'react';
import HeroSlider from '../components/HeroSlider';
import SpecialOffers from '../components/SpecialOffers';
import CarCatalog from '../components/CarCatalog';
import WhyChooseUs from '../components/WhyChooseUs';
import Testimonials from '../components/Testimonials';
import BrandShowcase from '../components/BrandShowcase';
import NewsletterSignup from '../components/NewsletterSignup';
import { useLoad, getNewCars, getUsedCars, getStockCars } from '../services/catalog';

// new car models (kind 'new'), used cars ('used') and the exact cars on the lot ('stock')
const loadAll = async () => {
  const [n, u, st] = await Promise.all([getNewCars(), getUsedCars(), getStockCars()]);
  return [...st, ...n, ...u];
};

const HomePage = () => {
  const { data, loading, error } = useLoad('home', loadAll);
  return (
    <>
      <HeroSlider />
      <SpecialOffers />
      {loading && <div style={{ padding: 60, textAlign: 'center', color: '#888' }}>Loading cars…</div>}
      {error && <div style={{ padding: 60, textAlign: 'center', color: '#e63946' }}>{error}</div>}
      {data && <CarCatalog cars={data} />}
      <WhyChooseUs />
      <Testimonials />
      <BrandShowcase />
      <NewsletterSignup />
    </>
  );
};

export default HomePage;
