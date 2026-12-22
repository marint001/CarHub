import React from 'react';
import { BrowserRouter, Routes, Route } from 'react-router-dom';
import { AuthProvider } from './context/AuthContext';
import { CartProvider } from './context/CartContext';
import Navbar from './components/Navbar';
import CartSidebar from './components/CartSidebar';
import Footer from './components/Footer';
import HomePage from './pages/HomePage';
import NewCars from './components/NewCars';
import UsedCars from './components/UsedCars';
import CarDetailPage from './components/CarDetailPage';
import CheckoutPage from './components/CheckoutPage';
import CarComparePage from './components/CarComparePage';
import AccessoriesPage from './components/AccessoriesPage';
import Features from './components/Features';
import Contact from './components/Contact';
import DataState from './components/DataState';
import { useLoad, getNewCars, getUsedCars } from './services/catalog';
import SettingsPage from './components/SettingsPage';
import MyPurchasesPage from './components/MyPurchasesPage';
import MyVehiclesPage from './components/MyVehiclesPage';
import OrderDetailPage from './components/OrderDetailPage';
import StockCarPage from './components/StockCarPage';

// These pages load their cars from the backend.
const NewCarsWrapper = () => {
  const { data, loading, error } = useLoad('new', getNewCars);
  return <DataState loading={loading} error={error}><NewCars cars={data || []} /></DataState>;
};

const UsedCarsWrapper = () => {
  const { data, loading, error } = useLoad('used', getUsedCars);
  return <DataState loading={loading} error={error}><UsedCars cars={data || []} /></DataState>;
};

const CompareWrapper = () => {
  const { data, loading, error } = useLoad('new', getNewCars);
  return <DataState loading={loading} error={error}><CarComparePage cars={data || []} /></DataState>;
};

function AppRouter() {
  return (
    <AuthProvider>
      <CartProvider>
        <BrowserRouter>
          <div className="App">
            <Navbar />
            <CartSidebar />
            <Routes>
              <Route path="/" element={<HomePage />} />
              <Route path="/CarHUB" element={<HomePage />} />
              <Route path="/new-cars" element={<NewCarsWrapper />} />
              <Route path="/used-cars" element={<UsedCarsWrapper />} />
              <Route path="/car/:id" element={<CarDetailPage />} />
              <Route path="/used-car/:id" element={<CarDetailPage used />} />
              <Route path="/stock/:unitId" element={<StockCarPage />} />
              <Route path="/checkout/*" element={<CheckoutPage />} />
              <Route path="/compare" element={<CompareWrapper />} />
              <Route path="/accessories" element={<AccessoriesPage />} />
              <Route path="/features" element={<Features />} />
              <Route path="/contact" element={<Contact />} />
              <Route path="/settings" element={<SettingsPage />} />
              <Route path="/purchases" element={<MyPurchasesPage />} />
              <Route path="/purchases/:id" element={<OrderDetailPage />} />
              <Route path="/my-vehicles" element={<MyVehiclesPage />} />
            </Routes>
            <Footer />
          </div>
        </BrowserRouter>
      </CartProvider>
    </AuthProvider>
  );
}

export default AppRouter;