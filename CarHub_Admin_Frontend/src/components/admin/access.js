// Which role can open which page. The backend enforces the same rules (accounts/roles.py);
// this file only hides what would answer "not allowed".
export const ROLES = {
  admin: { label: 'Admin', help: 'Everything, including users, shop settings and reports' },
  sales: { label: 'Sales', help: 'Orders, customers, deliveries, service and warranty' },
  stock: { label: 'Stock', help: 'Cars, car parts, accessories, purchases and suppliers' },
};

export const roleLabel = (role) => ROLES[role]?.label || (role === 'none' ? 'Staff without a role' : 'Customer');

// First match wins. Settings opens for everyone, but shows the shop settings to Admin only.
// A page that is not listed (users, reports) is for Admin only.
const RULES = [
  [['/admin/dashboard', '/admin/notifications', '/admin/settings'], ['sales', 'stock']],
  [['/admin/orders', '/admin/commissions', '/admin/leads', '/admin/service', '/admin/customer-cars', '/admin/warranty',
    '/admin/data/deliveries', '/admin/data/order-accessories', '/admin/data/referral-codes', '/admin/data/service-types'], ['sales']],
  [['/admin/cars', '/admin/new-cars', '/admin/units', '/admin/purchases', '/admin/suppliers', '/admin/data'], ['stock']],
];

export const canOpen = (role, pathname) => {
  if (role === 'admin') return true;
  const rule = RULES.find(([paths]) => paths.some((p) => pathname === p || pathname.startsWith(`${p}/`)));
  return !!rule && rule[1].includes(role);
};
