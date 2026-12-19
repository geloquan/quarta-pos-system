import {Head, Link, usePage} from '@inertiajs/react';
import {CartesianGrid, Legend, Line, LineChart, ResponsiveContainer, Tooltip, XAxis, YAxis} from 'recharts';

import type {AuthProps} from '../../types/auth';
import AppLayout from '../../layouts/AppLayout';
import Management from './Management';

const glass =
  'border border-white/70 bg-white/60 backdrop-blur-xl backdrop-saturate-150 ' +
  'shadow-[inset_0_1px_0_rgba(255,255,255,0.85),0_8px_32px_rgba(27,55,40,0.06)] ' +
  '[@media(prefers-reduced-transparency:reduce)]:bg-white ' +
  '[@media(prefers-reduced-transparency:reduce)]:backdrop-blur-none';

const hourlySales = [
  {hour: '9 AM', pos1: 2200, pos2: 1400, pos3: 600},
  {hour: '10 AM', pos1: 3600, pos2: 2200, pos3: 1050},
  {hour: '11 AM', pos1: 4900, pos2: 3050, pos3: 1170},
  {hour: '12 PM', pos1: 7200, pos2: 4650, pos3: 2950},
  {hour: '1 PM', pos1: 6250, pos2: 4050, pos3: 2340},
  {hour: '2 PM', pos1: 5000, pos2: 3250, pos3: 1930},
  {hour: '3 PM', pos1: 4200, pos2: 2650, pos3: 1490},
  {hour: '4 PM', pos1: 5550, pos2: 3500, pos3: 2130},
  {hour: '5 PM', pos1: 7900, pos2: 4900, pos3: 3090},
  {hour: '6 PM', pos1: 6650, pos2: 4200, pos3: 2390},
];

const formatPeso = (value: number) =>
  `₱${value.toLocaleString('en-PH', {minimumFractionDigits: 2, maximumFractionDigits: 2})}`;

const recentSales = [
  {number: 'SI-2026-00481', customer: 'Walk-in customer', time: '6:42 PM', total: '₱2,480.00', status: 'Paid'},
  {number: 'SI-2026-00480', customer: 'Mabini Coffee Co.', time: '6:18 PM', total: '₱1,875.50', status: 'Paid'},
  {number: 'SI-2026-00479', customer: 'R. Santos', time: '5:56 PM', total: '₱640.00', status: 'Paid'},
  {number: 'SI-2026-00478', customer: 'Walk-in customer', time: '5:41 PM', total: '₱3,210.00', status: 'Paid'},
];

const inventoryAlerts = [
  {name: 'Arabica Coffee Beans 1kg', stock: '4 left', level: 'Critical'},
  {name: 'Reusable Paper Cup 12oz', stock: '12 left', level: 'Low'},
  {name: 'Vanilla Syrup 750ml', stock: '16 left', level: 'Low'},
];

export default function BackOffice({auth}: AuthProps) {
  const {url} = usePage();
  const selectedTab = new URL(url, 'http://localhost').searchParams.get('tab');
  const activeTab =
    selectedTab === 'customers' || selectedTab === 'invoices' || selectedTab === 'orders'
      ? selectedTab
      : 'overview';
  const user = auth?.user;

  return (
    <>
      <Head title="Back Office"/>
      <AppLayout currentPath="/bo" user={user}>
        <div className="relative isolate">
          <div aria-hidden className="pointer-events-none absolute inset-x-0 top-0 -z-10 h-[420px]">
            <div className="absolute left-0 top-0 size-96 rounded-full bg-[#cfe3c4]/60 blur-3xl"/>
            <div className="absolute right-0 top-10 size-80 rounded-full bg-[#bcd9d0]/50 blur-3xl"/>
          </div>

          <div className="flex flex-col justify-between gap-5 sm:flex-row sm:items-end">
            <div>
              <p className="text-sm font-medium text-[#6c8b73]">BACK OFFICE / TUESDAY, 15 DECEMBER 2026</p>
              <h1 className="mt-2 text-3xl font-semibold tracking-[-0.04em] text-[#172a24] sm:text-4xl">
                Good day{user?.name ? `, ${user.name.split(' ')[0]}` : ''}.
              </h1>
              <p className="mt-2 text-sm text-[#73827b]">Here is how Quarta is doing at the Makati branch today.</p>
            </div>
            <div className={`flex items-center gap-2 self-start rounded-full px-3 py-2 text-xs font-medium text-[#4f6157] sm:self-auto ${glass}`}>
              <span className="size-2 rounded-full bg-[#8cb65e]"/>
              Store open · Shift 2 of 2
            </div>
          </div>

          <nav aria-label="Back office management" className={`mt-8 flex gap-1 overflow-x-auto rounded-2xl p-1.5 ${glass}`}>
            {[
              {tab: 'overview', label: 'Overview'},
              {tab: 'customers', label: 'Customers'},
              {tab: 'invoices', label: 'Invoices'},
              {tab: 'orders', label: 'Customer Orders'},
            ].map(({tab, label}) => (
              <Link
                key={tab}
                aria-current={activeTab === tab ? 'page' : undefined}
                className={`min-h-11 whitespace-nowrap rounded-xl px-4 py-2.5 text-sm transition-colors motion-reduce:transition-none focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#123b32] ${
                  activeTab === tab
                    ? 'bg-white font-semibold text-[#123b32] shadow-sm'
                    : 'font-medium text-[#55675c] hover:bg-white/50 hover:text-[#123b32]'
                }`}
                href={tab === 'overview' ? '/bo' : `/bo?tab=${tab}`}
              >
                {label}
              </Link>
            ))}
          </nav>

          {activeTab !== 'overview' ? (
            <Management tab={activeTab} role={user?.role}/>
          ) : (
            <>
              <section className="mt-7 grid gap-4 sm:grid-cols-2 xl:grid-cols-4" aria-label="Today's sales summary">
                {[
                  {label: 'Gross sales', value: '₱98,425.50', detail: '+18.6% vs last Tuesday', initials: '₱', tone: 'bg-[#e6f2d9] text-[#5d843a]'},
                  {label: 'Transactions', value: '147', detail: '+12 transactions today', initials: '#', tone: 'bg-[#e5f0ed] text-[#3d7462]'},
                  {label: 'Average basket', value: '₱669.56', detail: '+₱42.80 vs last Tuesday', initials: 'AB', tone: 'bg-[#f5ecd5] text-[#9b7530]'},
                  {label: 'Items sold', value: '382', detail: '2.6 items per transaction', initials: 'IT', tone: 'bg-[#eee8f4] text-[#765d8e]'},
                ].map((stat) => (
                  <article key={stat.label} className={`rounded-2xl p-5 ${glass}`}>
                    <div className="flex items-start justify-between">
                      <p className="text-sm font-medium text-[#718078]">{stat.label}</p>
                      <span className={`grid size-9 place-items-center rounded-xl text-xs font-bold ${stat.tone}`}>{stat.initials}</span>
                    </div>
                    <p className="mt-4 text-2xl font-semibold tracking-tight text-[#172a24]">{stat.value}</p>
                    <p className="mt-2 text-xs font-medium text-[#648144]">{stat.detail}</p>
                  </article>
                ))}
              </section>

              <section className="mt-5 grid gap-5 xl:grid-cols-[1.45fr_1fr]">
                <article className="rounded-2xl border border-white/80 bg-white/90 p-6 shadow-[inset_0_1px_0_rgba(255,255,255,0.85),0_8px_32px_rgba(27,55,40,0.06)]">
                  <div className="flex items-start justify-between">
                    <div>
                      <h2 className="font-semibold text-[#263a30]">Sales today</h2>
                      <p className="mt-1 text-xs text-[#8a968e]">Hourly gross sales by register · refreshed 6:45 PM</p>
                    </div>
                    <span className="rounded-full bg-[#f1f5ef] px-2.5 py-1 text-[10px] font-semibold uppercase tracking-wider text-[#68806c]">PHP</span>
                  </div>
                  <div className="mt-4 h-44 w-full" role="img" aria-label="Hourly sales for POS 1, POS 2, and POS 3">
                    <ResponsiveContainer width="100%" height="100%">
                      <LineChart data={hourlySales} margin={{top: 8, right: 8, left: 0, bottom: 0}}>
                        <CartesianGrid stroke="#edf1ed" strokeDasharray="3 3" vertical={false}/>
                        <XAxis dataKey="hour" axisLine={false} tickLine={false} tick={{fill: '#8a968e', fontSize: 10}}/>
                        <YAxis
                          axisLine={false}
                          tickLine={false}
                          tick={{fill: '#8a968e', fontSize: 10}}
                          tickFormatter={(value: number) => `₱${value / 1000}k`}
                          width={42}
                        />
                        <Tooltip
                          contentStyle={{border: '1px solid #dfe9df', borderRadius: 12, boxShadow: '0 8px 24px rgba(27,55,40,0.1)', fontSize: 12}}
                          formatter={(value, name) => [formatPeso(Number(value ?? 0)), String(name).toUpperCase()]}
                          labelStyle={{color: '#52655a', fontWeight: 600}}
                        />
                        <Legend wrapperStyle={{fontSize: 11, paddingTop: 8}}/>
                        <Line type="monotone" dataKey="pos1" name="POS 1" stroke="#6f9d60" strokeWidth={3} dot={{r: 3, strokeWidth: 2, fill: '#fff'}} activeDot={{r: 5}}/>
                        <Line type="monotone" dataKey="pos2" name="POS 2" stroke="#4c8b91" strokeWidth={3} dot={{r: 3, strokeWidth: 2, fill: '#fff'}} activeDot={{r: 5}}/>
                        <Line type="monotone" dataKey="pos3" name="POS 3" stroke="#c18a46" strokeWidth={3} dot={{r: 3, strokeWidth: 2, fill: '#fff'}} activeDot={{r: 5}}/>
                      </LineChart>
                    </ResponsiveContainer>
                  </div>
                  <div className="mt-1 flex items-center justify-between border-t border-[#edf1ed] pt-3">
                    <span className="text-xs text-[#8a968e]">Combined register sales</span>
                    <span className="text-sm font-semibold text-[#263a30]">₱98,425.50</span>
                  </div>
                </article>

                <article className={`rounded-2xl p-6 ${glass}`}>
                  <div className="flex items-start justify-between">
                    <div>
                      <h2 className="font-semibold text-[#263a30]">Shift overview</h2>
                      <p className="mt-1 text-xs text-[#8a968e]">Afternoon shift · 1:00 PM–9:00 PM</p>
                    </div>
                    <span className="rounded-full bg-[#e6f2d9] px-2.5 py-1 text-[10px] font-semibold uppercase tracking-wider text-[#5d843a]">On track</span>
                  </div>
                  <div className="mt-5 grid grid-cols-2 gap-4">
                    <div><p className="text-xs text-[#829087]">Shift sales</p><p className="mt-1 text-xl font-semibold text-[#20372b]">₱61,280.00</p></div>
                    <div><p className="text-xs text-[#829087]">Transactions</p><p className="mt-1 text-xl font-semibold text-[#20372b]">91</p></div>
                  </div>
                  <div className="mt-5">
                    <div className="flex justify-between text-[11px] text-[#718078]"><span>Daily target</span><span>78%</span></div>
                    <div className="mt-2 h-2 overflow-hidden rounded-full bg-[#e5ece3]"><div className="h-full w-[78%] rounded-full bg-[#7ba967]"/></div>
                  </div>
                  <p className="mt-4 text-xs text-[#5f7164]">Next cash count at 9:00 PM · Cashier: Miguel Santos</p>
                </article>
              </section>

              <section className="mt-5 grid gap-5 xl:grid-cols-[1.45fr_1fr]">
                <article className="overflow-hidden rounded-2xl border border-white/80 bg-white/90 shadow-[inset_0_1px_0_rgba(255,255,255,0.85),0_8px_32px_rgba(27,55,40,0.06)]">
                  <div className="flex items-center justify-between border-b border-[#edf1ed] px-6 py-4">
                    <div><h2 className="font-semibold text-[#263a30]">Recent invoices</h2><p className="mt-1 text-xs text-[#8a968e]">Latest completed transactions</p></div>
                    <Link href="/bo?tab=invoices" className="text-xs font-semibold text-[#4e795d] hover:text-[#123b32]">View all</Link>
                  </div>
                  <div className="divide-y divide-[#edf1ed]">
                    {recentSales.map((sale) => (
                      <div key={sale.number} className="grid grid-cols-[1.3fr_1fr_auto] items-center gap-3 px-6 py-3">
                        <div><p className="text-sm font-medium text-[#35483d]">{sale.number}</p><p className="mt-0.5 text-[11px] text-[#8a968e]">{sale.customer}</p></div>
                        <p className="text-xs text-[#849188]">{sale.time}</p>
                        <div className="text-right"><p className="text-sm font-semibold text-[#263a30]">{sale.total}</p><p className="mt-0.5 text-[10px] font-semibold uppercase tracking-wider text-[#6d9650]">{sale.status}</p></div>
                      </div>
                    ))}
                  </div>
                </article>

                <article className={`rounded-2xl p-6 ${glass}`}>
                  <div className="flex items-start justify-between">
                    <div><h2 className="font-semibold text-[#263a30]">Inventory alerts</h2><p className="mt-1 text-xs text-[#8a968e]">Items that need attention</p></div>
                    <span className="grid size-8 place-items-center rounded-xl bg-[#fae9d9] text-xs font-bold text-[#b66e39]">3</span>
                  </div>
                  <div className="mt-4 space-y-3">
                    {inventoryAlerts.map((item) => (
                      <div key={item.name} className="flex items-center gap-3">
                        <span className={`size-2 rounded-full ${item.level === 'Critical' ? 'bg-[#d86d54]' : 'bg-[#d5a243]'}`}/>
                        <p className="min-w-0 flex-1 truncate text-sm text-[#4f6256]">{item.name}</p>
                        <span className="text-xs font-semibold text-[#8a6a3c]">{item.stock}</span>
                      </div>
                    ))}
                  </div>
                  <button type="button" className="mt-5 w-full rounded-xl border border-[#cbdcc7] px-3 py-2.5 text-xs font-semibold text-[#4e795d] transition hover:bg-white">Review inventory</button>
                </article>
              </section>
            </>
          )}
        </div>
      </AppLayout>
    </>
  );
}
