import React, { Fragment, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { FaChartLine, FaFileExcel, FaFilePdf, FaSearch } from 'react-icons/fa';
import { toast } from 'react-toastify';
import LoadingSpinner from '../../common/LoadingSpinner';
import { downloadExcel, getReport, getReportOptions } from '../services/reports';
import { statusLabel } from '../services/orders';
import './Reports.css';

// Each report is calculated by the backend (cars/reports.py) from orders, payments, purchases and stock.
const TABS = [
  { key: 'sales', label: 'Sales & profit', filters: ['from', 'to', 'brand', 'customer', 'type'] },
  { key: 'best-sellers', label: 'Best sellers', filters: ['from', 'to', 'customer'] },
  { key: 'stock', label: 'Stock', filters: ['brand', 'low_stock'] },
  { key: 'money', label: 'Deposits & balances', filters: ['from', 'to'] },
  { key: 'purchases', label: 'Purchases', filters: ['from', 'to', 'supplier', 'status'] },
  { key: 'service', label: 'Service', filters: ['from', 'to'] },
  { key: 'warranty', label: 'Warranty', filters: ['from', 'to'] },
];

const TYPE_LABEL = {
  new_car: 'New car', used_car: 'Used car', accessory: 'Accessory', delivery: 'Delivery',
  discount: 'Discount', commission: 'Commission', other: 'Other',
};
const COST_NOTE = {
  unit: 'cost of this car', car_model: 'model cost (car has none)', used_car: 'used car cost',
  at_sale: 'cost when sold', current: 'current cost (none saved at sale)', none: '',
};

const isoDate = (d) => {
  const local = new Date(d.getTime() - d.getTimezoneOffset() * 60000);
  return local.toISOString().slice(0, 10);
};
const today = new Date();
const DEFAULT_FILTERS = {
  from: isoDate(new Date(today.getFullYear(), today.getMonth(), 1)), to: isoDate(today),
  brand: '', customer: '', type: '', low_stock: '5', supplier: '', status: '',
};

const fmt = (v) => (v == null ? '—' : `$${Number(v).toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`);
const day = (v) => (v ? new Date(v).toLocaleDateString() : '—');
const pct = (v) => (v == null ? '—' : `${v}%`);
const profitClass = (v) => (v == null ? 'text-muted' : Number(v) < 0 ? 'text-loss' : 'text-profit');

const Card = ({ label, value, note }) => (
  <div className="report-card">
    <div className="report-info">
      <span className="report-label">{label}</span>
      <span className="report-value">{value}</span>
      {note && <span className="report-note">{note}</span>}
    </div>
  </div>
);

const Table = ({ head, children, empty, cols }) => (
  <div className="table-container">
    <table>
      <thead><tr>{head.map((h) => <th key={h}>{h}</th>)}</tr></thead>
      <tbody>
        {React.Children.count(children) ? children : (
          <tr><td colSpan={cols || head.length} className="empty-state">{empty || 'Nothing to show'}</td></tr>
        )}
      </tbody>
    </table>
  </div>
);

const OrderLink = ({ id }) => <Link to={`/admin/orders/${id}`}>#{id}</Link>;

// ---------- one component per report ----------

const SalesReport = ({ data }) => {
  const [open, setOpen] = useState(null);
  const [showAll, setShowAll] = useState(false);
  const s = data.summary;
  return (
    <>
      <div className="reports-summary">
        <Card label="Revenue" value={fmt(s.revenue)} note={`${s.orders} completed orders, ${s.lines} lines`} />
        <Card label="Cost" value={fmt(s.cost)} />
        <Card label="Profit" value={fmt(s.profit)} note={`Margin ${pct(s.margin)}`} />
        <Card label="Lines without cost" value={s.lines_missing_cost}
              note={s.lines_missing_cost ? `${fmt(s.revenue_missing_cost)} of revenue not in profit` : 'All costs known'} />
      </div>
      <p className="report-note no-print">
        Click a new car to see its price breakdown, or{' '}
        <label><input type="checkbox" checked={showAll} onChange={(e) => setShowAll(e.target.checked)} /> show all breakdowns</label>
        {' '}(also in the PDF). A sale counts when the order is paid in full; the date is the last payment.
      </p>
      <Table head={['Date', 'Order', 'Customer', 'Type', 'Item', 'Brand', 'Qty', 'Price', 'Cost', 'Profit', 'Margin']}
             empty="No completed sales for these filters">
        {data.rows.map((r, i) => (
          <Fragment key={i}>
            <tr className={r.breakdown ? 'report-row-clickable' : ''} onClick={() => r.breakdown && setOpen(open === i ? null : i)}>
              <td>{day(r.date)}</td>
              <td><OrderLink id={r.order_id} /></td>
              <td>{r.customer}</td>
              <td>{TYPE_LABEL[r.type]}</td>
              <td>{r.item}{r.reference && <div className="text-muted">{r.reference}</div>}</td>
              <td>{r.brand || '—'}</td>
              <td>{r.quantity}</td>
              <td>{fmt(r.revenue)}{r.quantity > 1 && <div className="text-muted">{fmt(r.unit_price)} each</div>}</td>
              <td title={COST_NOTE[r.cost_source] || 'Cost unknown: enter it on the car unit or accessory'}>
                {r.cost == null ? <span className="text-loss">unknown</span> : fmt(r.cost)}
              </td>
              <td className={profitClass(r.profit)}>{fmt(r.profit)}</td>
              <td>{pct(r.margin)}</td>
            </tr>
            {r.type === 'new_car' && (open === i || showAll) && (
              <tr className="report-breakdown">
                <td colSpan="11">
                  {r.breakdown ? (
                    <table><tbody>
                      {r.breakdown.map((p) => (
                        <tr key={p.part}><td>{p.part}</td><td>{p.name || ''}</td><td>{fmt(p.price)}</td></tr>
                      ))}
                    </tbody></table>
                  ) : 'Breakdown not recorded (order placed before it was saved).'}
                </td>
              </tr>
            )}
          </Fragment>
        ))}
      </Table>
    </>
  );
};

const BestSellersReport = ({ data }) => {
  const section = (title, rows) => (
    <>
      <h3 className="report-section-title">{title}</h3>
      <Table head={['#', 'Item', 'Brand', 'Sold', 'Orders', 'Revenue']} empty="No sales in this period">
        {rows.map((r, i) => (
          <tr key={r.item}><td>{i + 1}</td><td>{r.item}</td><td>{r.brand || '—'}</td>
            <td>{r.quantity}</td><td>{r.orders}</td><td>{fmt(r.revenue)}</td></tr>
        ))}
      </Table>
    </>
  );
  return (
    <>
      {section('New cars (by model)', data.new_cars)}
      {section('Used cars (by brand and model)', data.used_cars)}
      {section('Accessories', data.accessories)}
    </>
  );
};

const StockReport = ({ data }) => {
  const s = data.summary;
  return (
    <>
      <div className="reports-summary">
        <Card label="New cars available" value={s.new_available} note={`${s.new_reserved} reserved, ${s.new_on_order} on order`} />
        <Card label="New car stock value" value={fmt(s.new_stock_value)} note="Cost of available cars" />
        <Card label="Used cars available" value={s.used_available} note={`Value ${fmt(s.used_stock_value)}`} />
        <Card label="Accessories" value={s.accessory_units} note={`${s.accessories_low} low (≤ ${data.low_stock_level}), value ${fmt(s.accessory_stock_value)}`} />
      </div>

      <h3 className="report-section-title">New cars</h3>
      <Table head={['Model', 'Brand', 'Available', 'Reserved', 'On order', 'Stock value', 'Price']}>
        {data.new_cars.map((r) => (
          <tr key={r.car_model_id}><td>{r.item}</td><td>{r.brand}</td><td>{r.available}</td><td>{r.reserved}</td>
            <td>{r.on_order}</td>
            <td>{fmt(r.stock_value)}{r.units_missing_cost > 0 && <div className="text-loss">{r.units_missing_cost} without cost</div>}</td>
            <td>{fmt(r.price)}</td></tr>
        ))}
      </Table>

      <h3 className="report-section-title">Used cars</h3>
      <Table head={['Code', 'Car', 'Mileage', 'Condition', 'Status', 'Cost', 'Price', 'Days in stock']}>
        {data.used_cars.map((r) => (
          <tr key={r.id}><td>{r.code}</td><td>{r.item}<div className="text-muted">{r.vin}</div></td>
            <td>{Number(r.mileage).toLocaleString()} km</td><td>{statusLabel(r.condition)}</td><td>{statusLabel(r.status)}</td>
            <td>{fmt(r.cost)}</td><td>{fmt(r.price)}</td><td>{r.days_in_stock}</td></tr>
        ))}
      </Table>

      <h3 className="report-section-title">Accessories</h3>
      <Table head={['Code', 'Name', 'Brand', 'In stock', 'Cost', 'Stock value', 'Price', '']}>
        {data.accessories.map((r) => (
          <tr key={r.id}><td>{r.code}</td><td>{r.name}</td><td>{r.brand || '—'}</td><td>{r.quantity}</td>
            <td>{fmt(r.cost)}</td><td>{fmt(r.stock_value)}</td><td>{fmt(r.price)}</td>
            <td>{r.low && <span className="badge" style={{ background: 'rgba(239,83,80,0.15)', color: '#EF5350' }}>Low stock</span>}</td></tr>
        ))}
      </Table>
    </>
  );
};

const MoneyReport = ({ data }) => {
  const s = data.summary;
  const p = data.payments;
  const orderTable = (title, rows, note, extra) => (
    <>
      <h3 className="report-section-title">{title}</h3>
      {note && <p className="report-note">{note}</p>}
      <Table head={['Order', 'Customer', 'Status', 'Placed', 'Total', 'Delivery', 'Paid', extra ? extra.label : 'Balance due']}>
        {rows.map((r) => (
          <tr key={r.order_id}><td><OrderLink id={r.order_id} /></td><td>{r.customer}</td><td>{statusLabel(r.status)}</td>
            <td>{day(r.created_at)}</td><td>{fmt(r.total)}</td><td>{fmt(r.delivery_fee)}</td><td>{fmt(r.paid)}</td>
            <td>{extra ? extra.render(r) : fmt(r.balance_due)}</td></tr>
        ))}
      </Table>
    </>
  );
  return (
    <>
      <div className="reports-summary">
        <Card label="Received in period" value={fmt(s.received)} note={`Refunded ${fmt(s.refunded)}, net ${fmt(s.net)}`} />
        <Card label="Still to collect" value={fmt(s.to_collect)} note="Open orders, balance due today" />
        <Card label="Refunds owed" value={fmt(s.refunds_owed)} note="Cancelled orders, not yet given back" />
        <Card label="Deposits kept" value={fmt(s.deposits_kept)} note={`Awaiting deposits ${fmt(s.awaiting_deposits)}`} />
        <Card label="Paid to suppliers" value={fmt(s.paid_to_suppliers)} note={`Net after suppliers ${fmt(s.net_after_suppliers)}`} />
        <Card label="Owed to suppliers" value={fmt(s.owed_to_suppliers)} note="Purchases not fully paid, today" />
      </div>

      <h3 className="report-section-title">Payments in this period</h3>
      <Table head={['Kind', 'Count', 'Cash', 'QR', 'Card', 'Total']}>
        {['deposit', 'stage', 'final', 'refund'].map((k) => (
          <tr key={k}><td>{statusLabel(k)}</td><td>{p[k].count}</td><td>{fmt(p[k].cash)}</td>
            <td>{fmt(p[k].qr_code)}</td><td>{fmt(p[k].card)}</td><td>{fmt(p[k].total)}</td></tr>
        ))}
      </Table>

      <h3 className="report-section-title">Paid to suppliers in this period</h3>
      <Table head={['Payments', 'Cash', 'Bank transfer', 'Card', 'Refunds from suppliers', 'Total out']}>
        <tr><td>{data.supplier_payments.count}</td><td>{fmt(data.supplier_payments.cash)}</td>
          <td>{fmt(data.supplier_payments.bank_transfer)}</td><td>{fmt(data.supplier_payments.card)}</td>
          <td>{fmt(data.supplier_payments.refunds)}</td><td>{fmt(s.paid_to_suppliers)}</td></tr>
      </Table>

      <h3 className="report-section-title">Owed to suppliers</h3>
      <p className="report-note">Purchases (bought on credit or part paid) with money still to pay. Not limited by the dates.</p>
      <Table head={['Purchase', 'Supplier', 'Status', 'Date', 'Total', 'Paid', 'Still owed']}>
        {data.owed_to_suppliers.map((r) => (
          <tr key={r.purchase_id}><td><Link to={`/admin/purchases/${r.purchase_id}`}>#{r.purchase_id}</Link></td><td>{r.supplier}</td>
            <td>{statusLabel(r.status)}</td><td>{day(r.created_at)}</td><td>{fmt(r.total)}</td><td>{fmt(r.paid)}</td><td>{fmt(r.balance_due)}</td></tr>
        ))}
      </Table>

      {orderTable('Still to collect', data.to_collect, 'Deposit paid, not finished yet. Not limited by the dates.')}
      {orderTable('Refunds owed', data.refunds_owed, 'Cancelled orders with money still to give back (shop cancel: everything; customer cancel: anything above the deposit). Not limited by the dates.',
        { label: 'Refund due', render: (r) => fmt(r.refund_due) })}
      {orderTable('Deposits kept', data.deposits_kept, 'Cancelled by the customer after paying the deposit: the shop keeps it. Dated by the cancel.',
        { label: 'Kept', render: (r) => fmt(r.kept) })}
      {orderTable('Awaiting deposit', data.awaiting_deposit, 'Placed, deposit not paid yet. Not limited by the dates.',
        { label: 'Deposit / pay by', render: (r) => <>{fmt(r.deposit_amount)}<div className="text-muted">{day(r.pay_by)}</div></> })}
    </>
  );
};

const PurchasesReport = ({ data }) => {
  const s = data.summary;
  return (
    <>
      <div className="reports-summary">
        <Card label="Purchases" value={s.purchases} note={`${s.lines} lines`} />
        <Card label="Received" value={fmt(s.received_total)} />
        <Card label="Still on order" value={fmt(s.ordered_total)} />
        <Card label="Total" value={fmt(s.total)} />
      </div>
      <Table head={['Ordered', 'Purchase', 'Supplier', 'Type', 'Item', 'Qty', 'Unit cost', 'Line total', 'Status', 'Expected', 'Received']}
             empty="No purchases for these filters">
        {data.rows.map((r, i) => (
          <tr key={i}><td>{day(r.ordered_at)}</td><td>#{r.purchase_id}</td><td>{r.supplier}</td><td>{TYPE_LABEL[r.type]}</td>
            <td>{r.item}{r.options.length > 0 && <div className="text-muted">{r.options.join(', ')}</div>}</td>
            <td>{r.quantity}</td><td>{fmt(r.unit_cost)}</td><td>{fmt(r.line_total)}</td><td>{statusLabel(r.status)}</td>
            <td>{day(r.expected_date)}</td><td>{day(r.received_date)}</td></tr>
        ))}
      </Table>
    </>
  );
};

const ServiceReport = ({ data }) => {
  const s = data.summary;
  return (
    <>
      <div className="reports-summary">
        <Card label="Jobs collected" value={s.jobs} note={`${s.open_jobs} open right now`} />
        <Card label="Revenue" value={fmt(s.revenue)} note={`Parts cost ${fmt(s.parts_cost)}`} />
        <Card label="Profit" value={fmt(s.profit)} note="Revenue minus parts at cost" />
        <Card label="Free services given" value={s.free_services} note={`Worth ${fmt(s.free_value)}`} />
      </div>
      <Table head={['Collected', 'Job', 'Customer', 'Car', 'Mileage', 'Mechanic', 'Services', 'Free', 'Revenue', 'Parts cost', 'Profit']}
             empty="No collected jobs in this period">
        {data.rows.map((r) => (
          <tr key={r.job_id}><td>{day(r.date)}</td><td><Link to={`/admin/service/${r.job_id}`}>#{r.job_id}</Link></td>
            <td>{r.customer}</td><td>{r.car}{r.plate && <div className="text-muted">{r.plate}</div>}</td>
            <td>{r.mileage != null ? `${Number(r.mileage).toLocaleString()} km` : '—'}</td><td>{r.mechanic || '—'}</td>
            <td>{r.services || '—'}</td><td>{r.free_services ? `${r.free_services} (${fmt(r.free_value)})` : '—'}</td>
            <td>{fmt(r.revenue)}</td><td>{fmt(r.parts_cost)}</td><td className={profitClass(r.profit)}>{fmt(r.profit)}</td></tr>
        ))}
      </Table>
    </>
  );
};

const WarrantyReport = ({ data }) => {
  const s = data.summary;
  return (
    <>
      <div className="reports-summary">
        <Card label="Claims" value={s.claims} note={`${s.open} open, ${s.approved} approved, ${s.rejected} rejected`} />
        <Card label="Repairs paid by the shop" value={fmt(s.cost_shop)} />
        <Card label="Repairs paid by suppliers" value={fmt(s.cost_supplier)} />
        <Card label="Cars under warranty" value={s.active_warranties} note={`${data.ending_soon.length} ending within 60 days`} />
      </div>
      <Table head={['Date', 'Claim', 'Customer', 'Car', 'Problem', 'Status', 'Paid by', 'Repair job', 'Cost']} empty="No claims in this period">
        {data.rows.map((r) => (
          <tr key={r.claim_id}><td>{day(r.date)}</td><td>#{r.claim_id}</td><td>{r.customer}</td>
            <td>{r.car}<div className="text-muted">{r.vin}</div></td><td>{r.problem}</td><td>{statusLabel(r.status)}</td>
            <td>{r.covered_by === 'supplier' ? r.supplier : r.covered_by === 'shop' ? 'Shop' : '—'}</td>
            <td>{r.job_id ? <Link to={`/admin/service/${r.job_id}`}>#{r.job_id} ({statusLabel(r.job_status)})</Link> : '—'}</td>
            <td>{fmt(r.repair_cost)}</td></tr>
        ))}
      </Table>
      <h3 className="report-section-title">Warranties ending within 60 days (today)</h3>
      <Table head={['Car', 'Customer', 'VIN', 'Warranty until']}>
        {data.ending_soon.map((r) => (
          <tr key={r.car_id}><td>{r.car}</td><td>{r.customer}</td><td>{r.vin || '—'}</td><td>{day(r.warranty_until)}</td></tr>
        ))}
      </Table>
    </>
  );
};

const VIEWS = {
  sales: SalesReport, 'best-sellers': BestSellersReport, stock: StockReport, money: MoneyReport, purchases: PurchasesReport,
  service: ServiceReport, warranty: WarrantyReport,
};

// ---------- page ----------

const Reports = () => {
  const [tab, setTab] = useState('sales');
  const [draft, setDraft] = useState(DEFAULT_FILTERS);    // what is typed in the filter bar
  const [applied, setApplied] = useState(DEFAULT_FILTERS); // what the report was loaded with
  const [options, setOptions] = useState({ brands: [], suppliers: [], purchase_statuses: [] });
  // The loaded report remembers which tab it belongs to, so a tab is never drawn with another tab's data.
  const [result, setResult] = useState({ tab: null, data: null });
  const [loading, setLoading] = useState(true);
  const [exporting, setExporting] = useState(false);

  const current = TABS.find((t) => t.key === tab);
  const data = result.tab === tab ? result.data : null;

  useEffect(() => {
    getReportOptions().then(setOptions).catch(() => {});
  }, []);

  useEffect(() => {
    let stale = false; // ignore an old answer that arrives after the user switched tab again
    setLoading(true);
    const params = Object.fromEntries(current.filters.map((f) => [f, applied[f]]));
    getReport(tab, params)
      .then((d) => { if (!stale) setResult({ tab, data: d }); })
      .catch((e) => {
        if (stale) return;
        setResult({ tab, data: null });
        toast.error(e.response?.data?.error || e.response?.data?.detail || `Failed to load the report (${e.response?.status || e.message})`);
      })
      .finally(() => { if (!stale) setLoading(false); });
    return () => { stale = true; };
  }, [tab, applied, current]);

  // same tab and same applied filters as the table on the screen
  const exportExcel = async () => {
    setExporting(true);
    try {
      await downloadExcel(tab, Object.fromEntries(current.filters.map((f) => [f, applied[f]])));
    } catch (e) {
      toast.error(`Could not make the Excel file (${e.response?.status || e.message})`);
    } finally {
      setExporting(false);
    }
  };

  const set = (key) => (e) => setDraft({ ...draft, [key]: e.target.value });
  const has = (f) => current.filters.includes(f);
  const View = VIEWS[tab];

  const filterText = current.filters
    .filter((f) => applied[f])
    .map((f) => {
      if (f === 'brand') return `Brand: ${options.brands.find((b) => String(b.id) === applied.brand)?.name || applied.brand}`;
      if (f === 'supplier') return `Supplier: ${options.suppliers.find((s) => String(s.id) === applied.supplier)?.name || applied.supplier}`;
      return `${f.replace('_', ' ')}: ${applied[f]}`;
    }).join(' · ');

  return (
    <div className="reports-page animate-fade-in">
      <div className="page-header no-print">
        <div>
          <h1 className="page-title">Reports</h1>
          <p className="page-subtitle">Sales, stock, money and purchases, calculated from your orders and stock</p>
        </div>
        <div className="header-actions">
          <button className="btn btn-primary" onClick={exportExcel} disabled={!data || exporting}
                  title="Downloads this report with the filters below">
            <FaFileExcel /> {exporting ? 'Making file...' : 'Export Excel'}
          </button>
          <button className="btn btn-secondary" onClick={() => window.print()} disabled={!data}
                  title="Opens the print dialog: choose 'Save as PDF'">
            <FaFilePdf /> Export PDF
          </button>
        </div>
      </div>

      <div className="print-only">
        <h1 className="page-title">CarHub report: {current.label}</h1>
        <p>{filterText || 'No filters'} · printed {new Date().toLocaleString()}</p>
      </div>

      <div className="report-tabs no-print">
        {TABS.map((t) => (
          <button key={t.key} className={`btn btn-secondary ${tab === t.key ? 'active' : ''}`} onClick={() => setTab(t.key)}>
            {t.label}
          </button>
        ))}
      </div>

      <form className="filter-bar report-filters no-print" onSubmit={(e) => { e.preventDefault(); setApplied(draft); }}>
        {has('from') && <label>From<input type="date" value={draft.from} onChange={set('from')} /></label>}
        {has('to') && <label>To<input type="date" value={draft.to} onChange={set('to')} /></label>}
        {has('brand') && (
          <label>Brand
            <select value={draft.brand} onChange={set('brand')}>
              <option value="">All brands</option>
              {options.brands.map((b) => <option key={b.id} value={b.id}>{b.name}</option>)}
            </select>
          </label>
        )}
        {has('customer') && <label>Customer<input type="text" placeholder="Name, username or email" value={draft.customer} onChange={set('customer')} /></label>}
        {has('type') && (
          <label>Type
            <select value={draft.type} onChange={set('type')}>
              <option value="">Everything</option>
              {['new_car', 'used_car', 'accessory', 'delivery', 'discount', 'commission'].map((t) => <option key={t} value={t}>{TYPE_LABEL[t]}</option>)}
            </select>
          </label>
        )}
        {has('low_stock') && <label>Low stock at or below<input type="number" min="0" value={draft.low_stock} onChange={set('low_stock')} /></label>}
        {has('supplier') && (
          <label>Supplier
            <select value={draft.supplier} onChange={set('supplier')}>
              <option value="">All suppliers</option>
              {options.suppliers.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}
            </select>
          </label>
        )}
        {has('status') && (
          <label>Status
            <select value={draft.status} onChange={set('status')}>
              <option value="">Ordered + received</option>
              {options.purchase_statuses.map((s) => <option key={s.value} value={s.value}>{s.label}</option>)}
            </select>
          </label>
        )}
        <label>&nbsp;
          <span style={{ display: 'flex', gap: 8 }}>
            <button type="submit" className="btn btn-primary"><FaSearch /> Apply</button>
            <button type="button" className="btn btn-secondary" onClick={() => { setDraft(DEFAULT_FILTERS); setApplied(DEFAULT_FILTERS); }}>Reset</button>
          </span>
        </label>
      </form>

      {loading ? <LoadingSpinner /> : data ? <View data={data} /> : (
        <div className="empty-state"><FaChartLine className="empty-icon" /><div className="empty-title">No data</div></div>
      )}
    </div>
  );
};

export default Reports;
