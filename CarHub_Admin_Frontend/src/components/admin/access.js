// Which page belongs to which area of the Roles page. The backend enforces the same areas (accounts/roles.py);
// this file only hides what would answer "not allowed". user.access = {orders: 'edit', used_cars: 'view'}.
import { useAuth } from '../../context/AuthContext';

export const roleLabel = (user) => user?.role_name || (user?.role === 'none' ? 'Staff without a role' : user?.role === '' ? 'Customer' : 'Unknown role');

// The longest matching path wins. A page that is not listed is for Admin only (users, roles).
// '*' = every role. 'new' pages only make sense for somebody who may edit.
const AREA_OF_PAGE = {
  '/admin/dashboard': '*', '/admin/notifications': '*', '/admin/settings': '*',
  '/admin/orders': 'orders', '/admin/leads': 'orders', '/admin/data/deliveries': 'orders',
  '/admin/data/order-accessories': 'orders', '/admin/data/referral-codes': 'orders',
  '/admin/commissions': 'commissions',
  '/admin/service': 'service', '/admin/customer-cars': 'service', '/admin/warranty': 'service', '/admin/data/service-types': 'service',
  '/admin/new-cars': 'new_cars', '/admin/units': 'new_cars', '/admin/data/car-models': 'new_cars',
  '/admin/cars': 'used_cars',
  '/admin/data': 'parts',
  '/admin/data/accessories': 'accessories',
  '/admin/purchases': 'purchases', '/admin/suppliers': 'purchases', '/admin/data/purchases': 'purchases', '/admin/data/suppliers': 'purchases',
  '/admin/reports': 'reports',
  '/admin/website': 'website', '/admin/data/testimonials': 'website',
};
const PATHS = Object.keys(AREA_OF_PAGE).sort((a, b) => b.length - a.length);

const areaOf = (pathname) => AREA_OF_PAGE[PATHS.find((p) => pathname === p || pathname.startsWith(`${p}/`))];

export const canEdit = (user, area) => user?.role === 'admin' || user?.access?.[area] === 'edit';

export const canOpen = (user, pathname) => {
  if (user?.role === 'admin') return true;
  const area = areaOf(pathname);
  if (!area) return false;
  if (area === '*') return true;
  return pathname.endsWith('/new') ? canEdit(user, area) : !!user?.access?.[area];
};

// true = this page may be read but not changed. Reports have nothing to change.
export const isViewOnly = (user, pathname) => {
  const area = areaOf(pathname);
  return !!area && area !== '*' && area !== 'reports' && !canEdit(user, area);
};

export const useCanEdit = (area) => canEdit(useAuth().user, area);
