import React from 'react';
import { BrowserRouter as Router, Routes, Route, Navigate } from 'react-router-dom';
import { ToastContainer } from 'react-toastify';
import 'react-toastify/dist/ReactToastify.css';
import './styles/admin.css';

// Components
import AdminLogin from './components/admin/Login/AdminLogin';
import Layout from './components/admin/Layout/Layout';
import Dashboard from './components/admin/Dashboard/Dashboard';
import CarList from './components/admin/Cars/CarList';
import CarForm from './components/admin/Cars/CarForm';
import CarDetail from './components/admin/Cars/CarDetail'; // Import CarDetail
import NewCarWizard from './components/admin/Cars/NewCarWizard';
import PurchaseList from './components/admin/Purchases/PurchaseList';
import PurchaseNew from './components/admin/Purchases/PurchaseNew';
import PurchaseDetail from './components/admin/Purchases/PurchaseDetail';
import SupplierList from './components/admin/Suppliers/SupplierList';
import SupplierDetail from './components/admin/Suppliers/SupplierDetail';
import OrderList from './components/admin/Orders/OrderList';
import OrderDetail from './components/admin/Orders/OrderDetail';
import OrderNew from './components/admin/Orders/OrderNew';
import DataList from './components/admin/Data/DataList';
import DataForm from './components/admin/Data/DataForm';
import UnitList from './components/admin/Units/UnitList';
import UnitForm from './components/admin/Units/UnitForm';
import LeadList from './components/admin/Leads/LeadList';
import LeadDetails from './components/admin/Leads/LeadDetails';
import Reports from './components/admin/Reports/Reports';
import CommissionList from './components/admin/Commissions/CommissionList';
import ServiceJobs from './components/admin/Service/ServiceJobs';
import ServiceJobDetail from './components/admin/Service/ServiceJobDetail';
import CustomerCars from './components/admin/Service/CustomerCars';
import WarrantyClaims from './components/admin/Service/WarrantyClaims';
import NotificationsPage from './components/admin/Notifications/NotificationsPage';
import AdminSettings from './components/admin/Settings/AdminSettings';
import UserList from './components/admin/Users/UserList';
import UserForm from './components/admin/Users/UserForm';
import RoleList from './components/admin/Roles/RoleList';
import RoleForm from './components/admin/Roles/RoleForm';
import FooterEditor from './components/admin/Website/FooterEditor';
import ProtectedRoute from './components/common/ProtectedRoute';

// Context
import { AuthProvider } from './context/AuthContext';
import { useTheme } from './theme';

function App() {
  const [theme] = useTheme();
  return (
    <AuthProvider>
      <Router>
        <div className="admin-app">
          <Routes>
            <Route path="/admin/login" element={<AdminLogin />} />
            
            <Route path="/admin" element={
              <ProtectedRoute>
                <Layout />
              </ProtectedRoute>
            }>
              <Route index element={<Navigate to="/admin/dashboard" />} />
              <Route path="dashboard" element={<Dashboard />} />
              <Route path="cars" element={<CarList />} />
              <Route path="cars/new" element={<CarForm />} />
              <Route path="cars/edit/:id" element={<CarForm />} />
              <Route path="cars/:id" element={<CarDetail />} /> {/* Add this route */}
              <Route path="new-cars/:id" element={<NewCarWizard />} />
              <Route path="purchases" element={<PurchaseList />} />
              <Route path="purchases/new" element={<PurchaseNew />} />
              <Route path="purchases/:id" element={<PurchaseDetail />} />
              <Route path="suppliers" element={<SupplierList />} />
              <Route path="suppliers/:id" element={<SupplierDetail />} />
              <Route path="orders" element={<OrderList />} />
              <Route path="orders/new" element={<OrderNew />} />
              <Route path="orders/:id" element={<OrderDetail />} />
              <Route path="units" element={<UnitList />} />
              <Route path="units/new" element={<UnitForm />} />
              <Route path="units/:id" element={<UnitForm />} />
              <Route path="data/:slug" element={<DataList />} />
              <Route path="data/:slug/new" element={<DataForm />} />
              <Route path="data/:slug/:id" element={<DataForm />} />
              <Route path="leads" element={<LeadList />} />
              <Route path="leads/:id" element={<LeadDetails />} />
              <Route path="reports" element={<Reports />} />
              <Route path="commissions" element={<CommissionList />} />
              <Route path="service" element={<ServiceJobs />} />
              <Route path="service/:id" element={<ServiceJobDetail />} />
              <Route path="customer-cars" element={<CustomerCars />} />
              <Route path="warranty" element={<WarrantyClaims />} />
              <Route path="notifications" element={<NotificationsPage />} />
              <Route path="settings" element={<AdminSettings />} />
              <Route path="users" element={<UserList />} />
              <Route path="users/new" element={<UserForm />} />
              <Route path="users/:id" element={<UserForm />} />
              <Route path="roles" element={<RoleList />} />
              <Route path="roles/new" element={<RoleForm />} />
              <Route path="roles/:id" element={<RoleForm />} />
              <Route path="website/footer" element={<FooterEditor />} />
            </Route>
            
            <Route path="*" element={<Navigate to="/admin" />} />
          </Routes>
          <ToastContainer position="top-right" autoClose={3000} theme={theme.mode} />
        </div>
      </Router>
    </AuthProvider>
  );
}

export default App;