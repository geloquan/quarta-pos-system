import { Head, Link } from '@inertiajs/react';
import { type FormEvent, type ReactNode, useCallback, useEffect, useMemo, useRef, useState } from 'react';

import { api, ApiError } from '../../api/client';
import type { PaginatedResponse } from '../../types/api';
import {
    ariaKeyShortcuts,
    HotkeyScopeProvider,
    KeyLabel,
    KeyTag,
    type KeyTone,
    useHotkeys,
} from './Hotkeys';

type ItemKind = 'product' | 'service' | 'package';
type Category = 'All items' | 'Products' | 'Services' | 'Packages';
type ToastTone = 'success' | 'error' | 'info';
type PaymentMethod = 'Cash' | 'Card' | 'E-wallet';

interface CatalogItem {
    id: number;
    name: string;
    price: number | string;
    kind: ItemKind;
    services?: Array<{ name: string }>;
}

interface CartLine extends CatalogItem {
    quantity: number;
    staff?: string;
    staffId?: number;
    orderItemId: number;
}

interface CatalogResponse {
    products?: CatalogItem[];
    services?: CatalogItem[];
    packages?: CatalogItem[];
    data?: CatalogItem[];
}

interface Customer {
    id?: number;
    name: string;
}

interface ApiCustomer {
    id: number;
    nickname: string;
}

interface OrderItem {
    id: number;
    payable_type: string;
    payable_id: number;
    quantity: number;
    service_provider?: number | null;
}

interface CustomerOrder {
    id: number;
    customer_id?: number | null;
    is_held: boolean;
    completed_at?: string | null;
    created_at: string;
    items?: OrderItem[];
    customer?: ApiCustomer | null;
}

interface ApiInvoice {
    id: number;
    serial_number: string;
    customer_order_id?: number | null;
    created_at: string;
    status: 'completed' | 'voided' | 'returned';
    z_reading_id?: number | null;
    gross_amount: number | string;
    vatable_sales: number | string;
    vat_amount: number | string;
    vat_exempt_sales: number | string;
    zero_rated_sales: number | string;
    total_discount_amount: number | string;
    net_amount_payable: number | string;
}

interface ReprintReceipt {
    invoice: ApiInvoice;
    order_items: OrderItem[];
    invoice_items: Array<{ unit_price: number | string }>;
    customer_name?: string | null;
    payment_method?: string | null;
    payment_amount?: number | null;
}

type InvoicePreview = Pick<ReprintReceipt, 'order_items' | 'customer_name'>;

interface Staff {
    id: number;
    name: string;
}

interface StaffCommission {
    id: number;
    invoice_item_id?: number | null;
    staff_id?: number | null;
    commission_basis_amount?: number | string | null;
    commission_amount?: number | string | null;
    payout_id?: number | null;
    status?: 'pending' | 'approved' | 'paid' | 'reversed' | null;
    created_at: string;
}

interface CommissionPayout {
    id: number;
    payout_reference?: string | null;
    staff_id?: number | null;
    period_start?: string | null;
    period_end?: string | null;
    total_commission_amount?: number | string | null;
    disbursement_method?: 'cash' | 'gcash' | 'bank_transfer' | null;
    issued_at?: string | null;
    created_at?: string | null;
}

interface CommissionStaffSummary {
    pendingCount: number;
    pendingTotal: number;
    payoutCount: number;
}

interface Adjustment {
    direction: 'discount' | 'surcharge';
    amount: number;
    reason: string;
}

interface Payment {
    method: PaymentMethod;
    total: number;
    tendered: number;
    adjustment?: Adjustment;
}

/** A sale that was put on hold so it can be reopened later. */
interface HeldOrder extends CustomerOrder {
    lines: CartLine[];
}

/** A completed sale, kept so today's sales can be printed. */
interface SaleRecord {
    id: number;
    serial_number: string;
    customer_order_id?: number | null;
    created_at: string;
    status: 'completed' | 'voided' | 'returned';
    z_reading_id?: number | null;
    total: number;
    adjustment: boolean;
}

interface PrintSettings {
    printer_width: number;
    business_tin: string | null;
    business_name: string | null;
    business_address: string | null;
    business_phone: string | null;
    pos_supplier_name: string | null;
    pos_supplier_email: string | null;
    pos_supplier_address: string | null;
    pos_supplier_phone: string | null;
    pos_license_number: string | null;
}

interface ToastState {
    id: number;
    tone: ToastTone;
    title: string;
    message?: string;
    open: boolean;
}

const billableCategoryLabels: Record<string, string> = {
    product: 'Products',
    service: 'Services',
    package: 'Packages',
    service_package: 'Packages',
};

function billableCounts(items?: OrderItem[]) {
    const counts = new Map<string, number>();
    for (const item of items ?? []) {
        const label = billableCategoryLabels[item.payable_type] ?? 'Other';
        counts.set(label, (counts.get(label) ?? 0) + item.quantity);
    }

    return [...counts.entries()].map(([label, count]) => ({ label, count }));
}

function serviceStaffNames(items: OrderItem[] | undefined, staffs: Staff[]) {
    const names = new Set<string>();
    for (const item of items ?? []) {
        if (item.payable_type !== 'service' || item.service_provider == null) continue;
        names.add(
            staffs.find((staff) => staff.id === item.service_provider)?.name ?? `Staff #${item.service_provider}`,
        );
    }

    return [...names];
}

function billableDescriptions(items: OrderItem[] | undefined, catalog: CatalogItem[]) {
    return (items ?? []).map((item) => {
        const kind: ItemKind =
            item.payable_type === 'product' ? 'product' : item.payable_type === 'service' ? 'service' : 'package';
        const entry = catalog.find((candidate) => candidate.id === item.payable_id && candidate.kind === kind);
        const name = entry?.name ?? `${kind[0].toUpperCase()}${kind.slice(1)} #${item.payable_id}`;
        const packageServices =
            kind === 'package' && entry?.services?.length
                ? ` (Services: ${entry.services.map((service) => service.name).join(', ')})`
                : '';
        return `${item.quantity} × ${name}${packageServices}`;
    });
}

const categories: Category[] = ['All items', 'Products', 'Services', 'Packages'];
const categoryKinds: Partial<Record<Category, ItemKind>> = {
    Products: 'product',
    Services: 'service',
    Packages: 'package',
};
/** Letter hotkeys for the catalog tabs. They are ignored while typing in a field. */
const categoryKeys: Record<Category, string> = {
    'All items': 'A',
    Products: 'P',
    Services: 'S',
    Packages: 'K',
};
const paymentMethods: PaymentMethod[] = ['Cash', 'Card', 'E-wallet'];
const paymentKeys: Record<PaymentMethod, string> = { Cash: 'F1', Card: 'F2', 'E-wallet': 'F3' };

/** Fixed row metrics so the number of rows that fit can be measured exactly. */
const ROW_HEIGHT = 52; // px
const ROW_GAP = 6; // px, matches space-y-1.5
const MIN_PAGE_SIZE = 3;

/** Basket rows: fixed height so the number that fit can be measured. */
const CART_ROW_HEIGHT = 64; // px, matches h-16
const CART_ROW_GAP = 0; // px, rows are separated by a dashed rule (border-b), not a gap
const MAX_PAGE_SIZE = 10; // hotkeys 1–9 and 0

/** Height of one row of action tiles. */
const ACTION_ROW_HEIGHT = '4.75rem';

const focusRing = 'focus-visible:outline-4 focus-visible:outline-offset-2 focus-visible:outline-[#8bab69]';

/**
 * Glass recipes. Chrome only: never put dense, scannable content directly on translucency.
 * Resting surfaces skip backdrop-filter (the page behind them is a static gradient, so blur is a no-op).
 * `glass` / `glass-dark` are hooks for the solid fallbacks in app.css.
 */
const glassPanel =
    'glass border border-white/70 bg-white/75 shadow-[inset_0_1px_0_rgba(255,255,255,0.95),inset_0_0_0_1px_rgba(255,255,255,0.35),0_12px_40px_-16px_rgba(23,59,50,0.35)]';
const glassDark =
    'glass-dark border border-white/15 bg-[#10241b]/90 shadow-[inset_0_1px_0_rgba(255,255,255,0.14),0_12px_40px_-16px_rgba(0,0,0,0.6)]';

const kindPillStyles: Record<ItemKind, string> = {
    product: 'bg-[#e3eefb] text-[#1d4a7a]',
    service: 'bg-[#e1f3dc] text-[#2a5a27]',
    package: 'bg-[#f1e6fa] text-[#5a2a7c]',
};

function Pill({ children, className = '', title }: { children: ReactNode; className?: string; title?: string }) {
    return (
        <span
            title={title}
            className={`inline-flex h-5 shrink-0 items-center whitespace-nowrap rounded-full px-2 text-[11px] font-bold leading-none ${className}`}
        >
            {children}
        </span>
    );
}

function KindPill({ kind }: { kind: ItemKind }) {
    return <Pill className={`capitalize ${kindPillStyles[kind]}`}>{kind}</Pill>;
}

function IdPill({ id }: { id: number | string }) {
    return (
        <Pill className="bg-[#edf0ed] tabular-nums text-[#526258]" title={`Item ID ${id}`}>
            ID {id}
        </Pill>
    );
}



function priceOf(item: CatalogItem) {
    const price = typeof item.price === 'number' ? item.price : Number(item.price);
    return Number.isFinite(price) ? price : 0;
}

function formatPrice(amount: number) {
    return new Intl.NumberFormat('en-PH', {
        style: 'currency',
        currency: 'PHP',
        maximumFractionDigits: 2,
    }).format(amount);
}

function itemList(response: CatalogResponse, kind: ItemKind): CatalogItem[] {
    const items = response.data ?? [];

    return items.map((item) => ({ ...item, kind }));
}

function isToday(iso: string) {
    return new Date(iso).toDateString() === new Date().toDateString();
}

function isYesterday(iso: string) {
    const yesterday = new Date();
    yesterday.setDate(yesterday.getDate() - 1);
    return new Date(iso).toDateString() === yesterday.toDateString();
}

function cartLinesFor(order: CustomerOrder, catalog: CatalogItem[], staffs: Staff[]): CartLine[] {
    return (order.items ?? []).map((item) => {
        const kind: ItemKind =
            item.payable_type === 'product' ? 'product' : item.payable_type === 'service' ? 'service' : 'package';
        const entry = catalog.find((candidate) => candidate.id === item.payable_id && candidate.kind === kind);
        const staff = item.service_provider
            ? staffs.find((candidate) => candidate.id === item.service_provider)
            : undefined;

        return {
            ...(entry ?? { id: item.payable_id, name: `Unavailable ${kind} #${item.payable_id}`, price: 0, kind }),
            quantity: item.quantity,
            orderItemId: item.id,
            staffId: item.service_provider ?? undefined,
            staff: staff?.name ?? (item.service_provider ? `Staff #${item.service_provider}` : undefined),
        };
    });
}

function toHeldOrder(order: CustomerOrder, catalog: CatalogItem[], staffs: Staff[]): HeldOrder {
    return { ...order, lines: cartLinesFor(order, catalog, staffs) };
}

function toSaleRecord(invoice: ApiInvoice): SaleRecord {
    return {
        id: invoice.id,
        serial_number: invoice.serial_number,
        customer_order_id: invoice.customer_order_id,
        created_at: invoice.created_at,
        status: invoice.status,
        z_reading_id: invoice.z_reading_id,
        total: Number(invoice.net_amount_payable),
        adjustment: Number(invoice.total_discount_amount) > 0,
    };
}

async function loadAllPages<T>(path: string, signal?: AbortSignal): Promise<T[]> {
    const first = await api.get<PaginatedResponse<T>>(`${path}?per_page=100&page=1`, signal);
    const pages = await Promise.all(
        Array.from({ length: Math.max(0, first.last_page - 1) }, (_, index) =>
            api.get<PaginatedResponse<T>>(`${path}?per_page=100&page=${index + 2}`, signal),
        ),
    );
    return [first, ...pages].flatMap((page) => page.data);
}

async function loadInvoices(signal?: AbortSignal): Promise<SaleRecord[]> {
    const invoices: SaleRecord[] = [];
    let page = 1;
    let lastPage = 1;

    do {
        const response = await api.get<PaginatedResponse<ApiInvoice>>(`/invoices?per_page=100&page=${page}`, signal);
        lastPage = response.last_page;
        invoices.push(...response.data.map(toSaleRecord));
        page += 1;
    } while (page <= lastPage);

    return invoices.sort((a, b) => new Date(b.created_at).getTime() - new Date(a.created_at).getTime() || b.id - a.id);
}

async function loadCommissions(
    staffId: number,
    status?: StaffCommission['status'],
    payoutId?: number,
): Promise<StaffCommission[]> {
    const params = new URLSearchParams({
        staff_id: String(staffId),
        per_page: '100',
        page: '1',
    });
    if (status) params.set('status', status);
    if (payoutId !== undefined) params.set('payout_id', String(payoutId));

    const first = await api.get<PaginatedResponse<StaffCommission>>(`/commissions?${params.toString()}`);
    const pages = await Promise.all(
        Array.from({ length: Math.max(0, first.last_page - 1) }, (_, index) =>
            api.get<PaginatedResponse<StaffCommission>>(
                `/commissions?${new URLSearchParams({ ...Object.fromEntries(params), page: String(index + 2) }).toString()}`,
            ),
        ),
    );
    return [first, ...pages].flatMap((page) => page.data);
}

/* -------------------------------------------------------------------------- */
/* Kiosk guard: stops the browser from acting on its own shortcuts.           */
/* -------------------------------------------------------------------------- */

const BLOCKED_CTRL_KEYS = new Set([
    'p',
    's',
    'o',
    'u',
    'f',
    'g',
    'h',
    'j',
    'd',
    'e',
    'k',
    'l',
    'r',
    'b',
    'n',
    't',
    'w',
    '+',
    '-',
    '=',
    '0',
]);

function useKioskGuard() {
    useEffect(() => {
        function onKeyDown(event: KeyboardEvent) {
            const key = event.key.toLowerCase();
            const mod = event.ctrlKey || event.metaKey;

            const block =
                // Every function key, including F11 (fullscreen), F12 (devtools), F5 (reload), F1 (help), F3 (find), F6, F7 (caret browsing), F10
                /^f([1-9]|1[0-2])$/.test(key) ||
                // Back / forward / home
                (event.altKey && ['arrowleft', 'arrowright', 'home'].includes(key)) ||
                // Ctrl/Cmd shortcuts (print, save, find, zoom, reload, view-source, history, downloads, ...)
                // Ctrl+A/C/V/X/Z/Y are left alone so text fields keep working.
                (mod && BLOCKED_CTRL_KEYS.has(key)) ||
                // Dev tools and hard reload
                (mod && event.shiftKey && ['i', 'j', 'c', 'r', 'delete'].includes(key)) ||
                // Menu key / Shift+F10 context menu
                key === 'contextmenu' ||
                (event.shiftKey && key === 'f10');

            if (block) event.preventDefault();
        }

        const stop = (event: Event) => event.preventDefault();
        const onWheel = (event: WheelEvent) => {
            if (event.ctrlKey) event.preventDefault(); // Ctrl+scroll / pinch zoom
        };

        window.addEventListener('keydown', onKeyDown, { capture: true });
        window.addEventListener('contextmenu', stop); // right-click menu
        window.addEventListener('dragstart', stop);
        window.addEventListener('wheel', onWheel, { passive: false });

        return () => {
            window.removeEventListener('keydown', onKeyDown, { capture: true });
            window.removeEventListener('contextmenu', stop);
            window.removeEventListener('dragstart', stop);
            window.removeEventListener('wheel', onWheel);
        };
    }, []);
}

/* -------------------------------------------------------------------------- */
/* Daily sales report, printed through a hidden frame so the page is untouched */

/* -------------------------------------------------------------------------- */

function escapeHtml(value: string) {
    const map: Record<string, string> = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' };
    return value.replace(/[&<>"']/g, (character) => map[character]);
}

function buildDailyReport(
    sales: SaleRecord[],
    day: Date,
    settings: PrintSettings,
    details: Record<number, InvoicePreview | null>,
    staffs: Staff[],
    catalog: CatalogItem[],
) {
    const dateText = new Intl.DateTimeFormat('en-PH', { dateStyle: 'full' }).format(day);
    const timeFormat = new Intl.DateTimeFormat('en-PH', { timeStyle: 'short' });
    const grandTotal = sales.reduce((sum, sale) => sum + sale.total, 0);
    const businessDetails = [
        settings.business_address,
        settings.business_phone,
        settings.business_tin ? `TIN: ${settings.business_tin}` : null,
    ].filter((detail): detail is string => Boolean(detail));
    const supplierDetails = [
        settings.pos_supplier_name,
        settings.pos_supplier_address,
        settings.pos_supplier_phone,
        settings.pos_supplier_email,
        settings.pos_license_number ? `License No.: ${settings.pos_license_number}` : null,
    ].filter((detail): detail is string => Boolean(detail));

    const rows = sales
        .map((sale) => {
            const status = sale.status === 'completed' ? '' : ` · ${sale.status.toUpperCase()}`;
            const preview = details[sale.id];
            const counts = billableCounts(preview?.order_items)
                .map(({ label, count }) => `${label}: ${count}`)
                .join(' · ');
            const serviceStaff = serviceStaffNames(preview?.order_items, staffs).join(', ');
            const billables = billableDescriptions(preview?.order_items, catalog);
            return `<article class="sale">
        <div class="sale-heading"><span>${timeFormat.format(new Date(sale.created_at))}</span><strong class="num">${formatPrice(sale.total)}</strong></div>
        <p class="customer">Invoice No. ${escapeHtml(sale.serial_number)}${status}<br>
        Customer: ${escapeHtml(preview?.customer_name ?? 'Walk-in')}<br>
        ${escapeHtml(counts || 'No billable items')}<br>
        ${billables.length ? `Billables: ${billables.map(escapeHtml).join('<br>')}` : 'Billables: None'}${serviceStaff ? `<br>Service staff: ${escapeHtml(serviceStaff)}` : ''}</p>
      </article>`;
        })
        .join('');

    return `<!doctype html>
<html lang="en"><head><meta charset="utf-8"><title>Sales for ${escapeHtml(dateText)}</title>
<style>
  @page { size: ${settings.printer_width}mm auto; margin: 2mm; }
  * { box-sizing: border-box; }
  body { width: ${Math.max(settings.printer_width - 4, 1)}mm; margin: 0 auto; color: #000; font: 3.2mm/1.35 Arial, Helvetica, sans-serif; }
  .business, .supplier { text-align: center; }
  .business { margin-bottom: 3mm; }
  .business-name { font-size: 4.2mm; font-weight: bold; }
  .business-details, .supplier-details { margin: 1mm 0; }
  h1 { font-size: 4.2mm; line-height: 1.2; margin: 0; }
  p { margin: 1mm 0 2mm; color: #000; }
  .printed { margin-bottom: 3mm; }
  .sale { border-bottom: 0.3mm dashed #000; padding: 2mm 0; break-inside: avoid; }
  .sale-heading, li { display: flex; justify-content: space-between; gap: 1.5mm; }
  .sale-heading { align-items: baseline; }
  .sale-heading strong { font-size: 3.6mm; }
  .customer { font-weight: bold; }
  ul { list-style: none; margin: 1mm 0; padding: 0; }
  li { align-items: baseline; padding: 0.5mm 0; }
  li > span:first-child { min-width: 0; overflow-wrap: anywhere; }
  .num { text-align: right; font-variant-numeric: tabular-nums; white-space: nowrap; }
  .note { color: #000; font-size: 2.8mm; font-style: italic; }
  .total { display: flex; justify-content: space-between; border-top: 0.5mm solid #000; margin-top: 2mm; padding-top: 2mm; font-size: 3.8mm; font-weight: bold; }
  .supplier { border-top: 0.3mm dashed #000; margin-top: 4mm; padding-top: 2mm; }
  h2 { font-size: 3.5mm; margin: 4mm 0 1mm; }
</style></head><body>
  <header class="business">
    ${settings.business_name ? `<div class="business-name">${escapeHtml(settings.business_name)}</div>` : ''}
    ${businessDetails.map((detail) => `<p class="business-details">${escapeHtml(detail)}</p>`).join('')}
  </header>
  <h1>Daily sales summary</h1>
  <p class="printed">${escapeHtml(dateText)}<br>Printed ${timeFormat.format(new Date())}</p>
  <section>${rows}</section>
  <div class="total"><span>${sales.length} ${sales.length === 1 ? 'sale' : 'sales'}</span><span class="num">${formatPrice(
      grandTotal,
  )}</span></div>
  <footer class="supplier">
    ${supplierDetails.map((detail) => `<p class="supplier-details">${escapeHtml(detail)}</p>`).join('')}
  </footer>
</body></html>`;
}

function buildReceipt(
    invoice: ApiInvoice,
    lines: CartLine[],
    customer: Customer | undefined,
    payment: Payment,
    settings: PrintSettings,
) {
    const businessDetails = [
        settings.business_address,
        settings.business_phone,
        settings.business_tin ? `TIN: ${settings.business_tin}` : null,
    ].filter((detail): detail is string => Boolean(detail));
    const supplierDetails = [
        settings.pos_supplier_name,
        settings.pos_supplier_address,
        settings.pos_supplier_phone,
        settings.pos_supplier_email,
        settings.pos_license_number ? `License No.: ${settings.pos_license_number}` : null,
    ].filter((detail): detail is string => Boolean(detail));
    const gross = Number(invoice.gross_amount);
    const discount = Number(invoice.total_discount_amount);
    const total = Number(invoice.net_amount_payable);
    const fallbackGross = lines.reduce((sum, line) => sum + priceOf(line) * line.quantity, 0);
    const actualCost = Number.isFinite(gross) ? gross : fallbackGross;
    const discountAmount = Number.isFinite(discount) ? discount : 0;
    const finalCost = Number.isFinite(total) ? total : Math.max(0, actualCost - discountAmount);
    const change = payment.method === 'Cash' ? Math.max(0, payment.tendered - finalCost) : 0;
    const categoryFor = (kind: ItemKind) =>
        kind === 'product' ? 'Products' : kind === 'service' ? 'Services' : 'Packages';
    const rows = lines
        .map((line) => {
            const lineTotal = priceOf(line) * line.quantity;
            const tags = [
                line.kind.toUpperCase(),
                `CATEGORY: ${categoryFor(line.kind)}`,
                line.staff ? `STAFF: ${line.staff}` : null,
            ]
                .filter((tag): tag is string => Boolean(tag))
                .join(' · ');
            return `<li class="item">
        <div class="item-name"><strong>${escapeHtml(line.name)}</strong><span class="tags">${escapeHtml(tags)}</span></div>
        <span class="num">${line.quantity} × ${formatPrice(priceOf(line))}<br><strong>${formatPrice(lineTotal)}</strong></span>
      </li>`;
        })
        .join('');
    const vat = Number(invoice.vat_amount);
    const vatAmount = Number.isFinite(vat) ? vat : 0;
    const dateText = new Intl.DateTimeFormat('en-PH', { dateStyle: 'medium', timeStyle: 'short' }).format(
        new Date(invoice.created_at),
    );

    return `<!doctype html>
<html lang="en"><head><meta charset="utf-8"><title>Receipt ${escapeHtml(invoice.serial_number)}</title>
<style>
  @page { size: ${settings.printer_width}mm auto; margin: 2mm; }
  * { box-sizing: border-box; }
  body { width: ${Math.max(settings.printer_width - 4, 1)}mm; margin: 0 auto; color: #000; font: 3.2mm/1.35 Arial, Helvetica, sans-serif; }
  .business, .supplier { text-align: center; }
  .business { margin-bottom: 3mm; }
  .business-name { font-size: 4.5mm; font-weight: bold; }
  .business-details, .supplier-details { margin: 1mm 0; }
  h1 { font-size: 4.2mm; line-height: 1.2; margin: 0; }
  h2 { border-bottom: 0.3mm solid #000; font-size: 3.5mm; margin: 4mm 0 1mm; padding-bottom: 1mm; }
  p { margin: 1mm 0 2mm; }
  .meta { margin-bottom: 3mm; }
  .customer { font-weight: bold; }
  ul { list-style: none; margin: 1mm 0; padding: 0; }
  li { align-items: baseline; display: flex; gap: 1.5mm; justify-content: space-between; padding: 1mm 0; }
  .item { border-bottom: 0.2mm dashed #888; break-inside: avoid; }
  .item-name { min-width: 0; }
  .item-name strong { display: block; overflow-wrap: anywhere; }
  .tags { display: block; font-size: 2.6mm; text-transform: uppercase; }
  .num { text-align: right; font-variant-numeric: tabular-nums; white-space: nowrap; }
  .row { display: flex; justify-content: space-between; gap: 1.5mm; padding: 0.7mm 0; }
  .discount { color: #000; }
  .final-cost { border-top: 0.3mm solid #000; font-weight: bold; margin-top: 1mm; padding-top: 1mm; }
  .total { border-top: 0.5mm solid #000; display: flex; font-size: 4mm; font-weight: bold; justify-content: space-between; margin-top: 2mm; padding-top: 2mm; }
  .supplier { border-top: 0.3mm dashed #000; margin-top: 4mm; padding-top: 2mm; }
</style></head><body>
  <header class="business">
    ${settings.business_name ? `<div class="business-name">${escapeHtml(settings.business_name)}</div>` : ''}
    ${businessDetails.map((detail) => `<p class="business-details">${escapeHtml(detail)}</p>`).join('')}
  </header>
  <h1>Sales invoice</h1>
  <p class="meta">Invoice No. ${escapeHtml(invoice.serial_number)}<br>${escapeHtml(dateText)}<br><span class="customer">Customer: ${escapeHtml(customer?.name ?? 'Walk-in')}</span></p>

  <section>
    <h2>Actual cost of billable items</h2>
    <ul>${rows || '<li>No billable items</li>'}</ul>
    <div class="row"><span>Actual cost</span><span class="num">${formatPrice(actualCost)}</span></div>
  </section>

  <section>
    <h2>Discount breakdown</h2>
    ${
        discountAmount > 0
            ? `<div class="row discount"><span>Discount</span><span class="num">−${formatPrice(discountAmount)}</span></div>`
            : '<p>No discount applied.</p>'
    }
    <div class="row final-cost"><span>Final cost</span><span class="num">${formatPrice(finalCost)}</span></div>
  </section>

  <section>
    <h2>Final summary</h2>
    <div class="row"><span>VATable sales</span><span class="num">${formatPrice(Number(invoice.vatable_sales) || 0)}</span></div>
    <div class="row"><span>VAT</span><span class="num">${formatPrice(vatAmount)}</span></div>
    <div class="row"><span>Payment</span><span class="num">${escapeHtml(payment.method)}</span></div>
    <div class="total"><span>Total</span><span class="num">${formatPrice(finalCost)}</span></div>
    ${payment.method === 'Cash' ? `<div class="row"><span>Cash received</span><span class="num">${formatPrice(payment.tendered)}</span></div><div class="row"><span>Change</span><span class="num">${formatPrice(change)}</span></div>` : ''}
  </section>
  <footer class="supplier">
    ${supplierDetails.map((detail) => `<p class="supplier-details">${escapeHtml(detail)}</p>`).join('')}
  </footer>
</body></html>`;
}

function buildCommissionPayoutReport(
    payout: CommissionPayout,
    staff: Staff,
    commissions: StaffCommission[],
    settings: PrintSettings,
) {
    const businessDetails = [
        settings.business_address,
        settings.business_phone,
        settings.business_tin ? `TIN: ${settings.business_tin}` : null,
    ].filter((detail): detail is string => Boolean(detail));
    const supplierDetails = [
        settings.pos_supplier_name,
        settings.pos_supplier_address,
        settings.pos_supplier_phone,
        settings.pos_supplier_email,
        settings.pos_license_number ? `License No.: ${settings.pos_license_number}` : null,
    ].filter((detail): detail is string => Boolean(detail));
    const issuedAt = payout.issued_at ? new Date(payout.issued_at) : new Date();
    const rows = commissions
        .map((commission) => {
            const basis = Number(commission.commission_basis_amount) || 0;
            const amount = Number(commission.commission_amount) || 0;
            const label =
                amount < 0 ? 'Deduction · voided invoice' : `Item #${commission.invoice_item_id ?? commission.id}`;
            return `<li><span>${escapeHtml(label)}<br><small>Basis ${formatPrice(basis)}</small></span><strong class="num">${formatPrice(amount)}</strong></li>`;
        })
        .join('');

    return `<!doctype html>
<html lang="en"><head><meta charset="utf-8"><title>Commission payout ${escapeHtml(payout.payout_reference ?? String(payout.id))}</title>
<style>
  @page { size: ${settings.printer_width}mm auto; margin: 2mm; }
  * { box-sizing: border-box; }
  body { width: ${Math.max(settings.printer_width - 4, 1)}mm; margin: 0 auto; color: #000; font: 3.2mm/1.35 Arial, Helvetica, sans-serif; }
  .business, .supplier { text-align: center; }
  .business { margin-bottom: 3mm; }
  .business-name { font-size: 4.2mm; font-weight: bold; }
  .business-details, .supplier-details { margin: 1mm 0; }
  h1 { font-size: 4.2mm; line-height: 1.2; margin: 0; }
  p { margin: 1mm 0 2mm; }
  ul { list-style: none; margin: 2mm 0; padding: 0; }
  li { align-items: baseline; border-bottom: 0.2mm dashed #888; display: flex; justify-content: space-between; gap: 1.5mm; padding: 1.5mm 0; }
  li span { min-width: 0; overflow-wrap: anywhere; }
  li small { font-size: 2.7mm; }
  .num { text-align: right; font-variant-numeric: tabular-nums; white-space: nowrap; }
  .total { border-top: 0.5mm solid #000; display: flex; justify-content: space-between; margin-top: 2mm; padding-top: 2mm; font-size: 3.8mm; font-weight: bold; }
  .supplier { border-top: 0.3mm dashed #000; margin-top: 4mm; padding-top: 2mm; }
</style></head><body>
  <header class="business">
    ${settings.business_name ? `<div class="business-name">${escapeHtml(settings.business_name)}</div>` : ''}
    ${businessDetails.map((detail) => `<p class="business-details">${escapeHtml(detail)}</p>`).join('')}
  </header>
  <h1>Commission payout</h1>
  <p>Reference: <strong>${escapeHtml(payout.payout_reference ?? String(payout.id))}</strong><br>
  Staff: <strong>${escapeHtml(staff.name)}</strong><br>
  Generated: ${escapeHtml(new Intl.DateTimeFormat('en-PH', { dateStyle: 'medium', timeStyle: 'short' }).format(issuedAt))}<br>
  Method: ${escapeHtml(payout.disbursement_method ?? 'cash')}</p>
  <ul>${rows || '<li>No commission rows</li>'}</ul>
  <div class="total"><span>Total (${commissions.length} ${commissions.length === 1 ? 'row' : 'rows'})</span><span class="num">${formatPrice(Number(payout.total_commission_amount) || 0)}</span></div>
  <footer class="supplier">
    ${supplierDetails.map((detail) => `<p class="supplier-details">${escapeHtml(detail)}</p>`).join('')}
  </footer>
</body></html>`;
}

function printHtml(html: string) {
    const frame = document.createElement('iframe');
    frame.setAttribute('aria-hidden', 'true');
    Object.assign(frame.style, { position: 'fixed', right: '0', bottom: '0', width: '0', height: '0', border: '0' });

    const cleanup = () => frame.remove();
    frame.onload = () => {
        const win = frame.contentWindow;
        if (!win) return cleanup();
        win.onafterprint = cleanup;
        win.focus();
        win.print();
    };
    frame.srcdoc = html;
    document.body.appendChild(frame);
    window.setTimeout(cleanup, 120_000); // safety net if the print dialog never reports back
}

/* -------------------------------------------------------------------------- */
/* Toast: a full-width panel that eases down from the top and back out.       */
/* -------------------------------------------------------------------------- */

const toastStyles: Record<ToastTone, { panel: string; badge: string; icon: string }> = {
    success: { panel: 'bg-[#173b32]/95 backdrop-blur-xl text-white', badge: 'bg-[#d6f36a] text-[#173b32]', icon: '✓' },
    error: { panel: 'bg-[#8f2a1f]/95 backdrop-blur-xl text-white', badge: 'bg-white text-[#8f2a1f]', icon: '!' },
    info: { panel: 'bg-[#29332e]/95 backdrop-blur-xl text-white', badge: 'bg-[#e8f0e5] text-[#29332e]', icon: 'i' },
};

function ToastPanel({ toast, onClose }: { toast?: ToastState; onClose: () => void }) {
    const style = toast ? toastStyles[toast.tone] : undefined;

    return (
        <div className="pointer-events-none fixed inset-x-0 top-0 z-[60] flex justify-center px-3 pt-3 sm:px-6 sm:pt-5">
            {toast && style && (
                <div
                    role={toast.tone === 'error' ? 'alert' : 'status'}
                    aria-live={toast.tone === 'error' ? 'assertive' : 'polite'}
                    className={`pointer-events-auto flex w-full max-w-2xl items-center gap-4 rounded-2xl border border-white/15 p-4 shadow-2xl ring-1 ring-black/10 transition-all duration-500 ease-[cubic-bezier(0.22,1,0.36,1)] motion-reduce:transition-none sm:p-5 ${style.panel} ${
                        toast.open ? 'translate-y-0 opacity-100' : '-translate-y-[150%] opacity-0'
                    }`}
                >
                    <span
                        aria-hidden="true"
                        className={`grid size-12 shrink-0 place-items-center rounded-xl text-2xl font-black ${style.badge}`}
                    >
                        {style.icon}
                    </span>
                    <div className="min-w-0 flex-1">
                        <p className="text-base font-bold leading-6 sm:text-lg">{toast.title}</p>
                        {toast.message && <p className="mt-0.5 text-sm leading-5 text-white/75">{toast.message}</p>}
                    </div>
                    <button
                        aria-keyshortcuts="Escape"
                        aria-label="Dismiss notification"
                        className={`grid size-11 shrink-0 place-items-center rounded-xl bg-white/10 text-xl font-semibold transition hover:bg-white/20 ${focusRing}`}
                        onClick={onClose}
                        type="button"
                    >
                        ×
                    </button>
                </div>
            )}
        </div>
    );
}

/* -------------------------------------------------------------------------- */
/* Modal: intensely blurred backdrop, closes on Escape or backdrop click.     */

/* -------------------------------------------------------------------------- */

function Modal({
    title,
    description,
    onClose,
    onEscape,
    children,
    footer,
    size = 'md',
}: {
    title: ReactNode;
    description?: string;
    onClose: () => void;
    onEscape?: () => void;
    children: ReactNode;
    footer: ReactNode;
    size?: 'md' | 'lg';
}) {
    const [shown, setShown] = useState(false);
    const panelRef = useRef<HTMLDivElement>(null);
    const onEscapeRef = useRef(onEscape);
    onEscapeRef.current = onEscape;

    useEffect(() => {
        const frame = requestAnimationFrame(() => setShown(true));
        const previousOverflow = document.body.style.overflow;
        document.body.style.overflow = 'hidden';

        function onKey(event: KeyboardEvent) {
            if (event.key === 'Escape') {
                (onEscapeRef.current ?? onClose)();
            }
        }

        window.addEventListener('keydown', onKey);

        return () => {
            cancelAnimationFrame(frame);
            document.body.style.overflow = previousOverflow;
            window.removeEventListener('keydown', onKey);
        };
    }, [onClose]);

    return (
        <HotkeyScopeProvider scopeRef={panelRef}>
        <div className="fixed inset-0 z-50 grid place-items-center p-3 sm:p-6">
            <div
                aria-hidden="true"
                className={`absolute inset-0 glass-scrim bg-[#0c1812]/60 backdrop-blur-lg transition-opacity duration-300 motion-reduce:transition-none ${
                    shown ? 'opacity-100' : 'opacity-0'
                }`}
                onClick={onClose}
            />
            <div
                ref={panelRef}
                role="dialog"
                aria-modal="true"
                aria-label={typeof title === 'string' ? title : 'Dialog'}
                className={`relative flex max-h-[92vh] w-full ${size === 'lg' ? 'max-w-4xl' : 'max-w-lg'} flex-col overflow-hidden glass rounded-3xl border border-white/70 bg-white/90 backdrop-blur-xl backdrop-saturate-150 shadow-[inset_0_1px_0_rgba(255,255,255,0.95),0_30px_90px_-20px_rgba(8,24,16,0.7)] transition-all duration-300 ease-out motion-reduce:transition-none ${
                    shown ? 'translate-y-0 scale-100 opacity-100' : 'translate-y-4 scale-95 opacity-0'
                }`}
            >
                <div className="flex items-start justify-between gap-4 border-b border-[#edf0ed] px-5 py-4 sm:px-6 sm:py-5">
                    <div>
                        <h2 className="text-xl font-bold tracking-tight text-[#172a24]">{title}</h2>
                        {description && <p className="mt-1 text-sm leading-5 text-[#728078]">{description}</p>}
                    </div>
                    <button
                        aria-keyshortcuts="Escape"
                        aria-label="Close"
                        className={`grid size-11 shrink-0 place-items-center rounded-xl bg-[#f0f3f0] text-xl font-semibold text-[#526258] transition hover:bg-[#e6ece7] ${focusRing}`}
                        onClick={onClose}
                        type="button"
                    >
                        ×
                    </button>
                </div>
                <div className="min-h-0 flex-1 overflow-y-auto px-5 py-5 sm:px-6">{children}</div>
                <div className="flex flex-col-reverse gap-3 border-t border-white/60 bg-[#f7f9f7]/70 px-5 py-4 sm:flex-row sm:justify-end sm:px-6">
                    {footer}
                </div>
            </div>
        </div>
        </HotkeyScopeProvider>
    );
}

const unitKeys = { amount: 'Alt+A', percent: 'Alt+P' };

const fieldClass =
    'h-14 w-full rounded-xl border-2 border-[#dce4dd] bg-[#f7f9f7] px-4 text-base font-medium outline-none transition placeholder:font-normal placeholder:text-[#97a198] focus:border-[#3f8062] focus:bg-white focus:ring-4 focus:ring-[#3f8062]/10';
const secondaryButton = `inline-flex min-h-14 items-center justify-center rounded-xl border-2 border-[#dce4dd] bg-white px-6 text-base font-bold text-[#40564a] transition hover:bg-[#f0f5ef] ${focusRing}`;
const primaryButton = `inline-flex min-h-14 items-center justify-center rounded-xl bg-[#38734e] px-6 text-base font-bold text-white shadow-sm transition hover:bg-[#2f6543] disabled:cursor-not-allowed disabled:bg-[#9bad9d] disabled:shadow-none ${focusRing}`;
const pagerButton = secondaryButton.replace('min-h-14', 'min-h-11');
const cartPagerButton = pagerButton.replace('px-6', 'px-3');

function Segmented<T extends string>({
    label,
    options,
    value,
    onChange,
    hotkeys,
}: {
    label: string;
    options: readonly T[];
    value: T;
    onChange: (value: T) => void;
    hotkeys?: Partial<Record<T, string>>;
}) {
    useHotkeys(
        hotkeys
            ? (Object.keys(hotkeys) as T[]).map((option) => ({
                  keys: hotkeys[option] as string,
                  onTrigger: () => onChange(option),
              }))
            : [],
    );

    return (
        <div role="group" aria-label={label} className="grid auto-cols-fr grid-flow-col gap-2">
            {options.map((option) => {
                const active = value === option;
                const hotkey = hotkeys?.[option];
                return (
                    <button
                        key={option}
                        aria-keyshortcuts={hotkey ? ariaKeyShortcuts(hotkey) : undefined}
                        aria-pressed={active}
                        className={`min-h-12 rounded-xl px-3 text-sm font-semibold capitalize transition ${focusRing} ${
                            active
                                ? 'bg-[#173b32] text-white shadow-sm'
                                : 'bg-[#f0f3f0] text-[#526258] hover:bg-[#e6ece7]'
                        }`}
                        onClick={() => onChange(option)}
                        type="button"
                    >
                        <KeyLabel hotkey={hotkey} tone={active ? 'onDark' : 'onLight'}>
                            {option}
                        </KeyLabel>
                    </button>
                );
            })}
        </div>
    );
}

/* -------------------------------------------------------------------------- */
/* Customer modal                                                             */

/* -------------------------------------------------------------------------- */

function CustomerModal({
    current,
    customers,
    onClose,
    onSelect,
}: {
    current?: Customer;
    customers: Customer[];
    onClose: () => void;
    onSelect: (customer?: Customer) => void;
}) {
    const [query, setQuery] = useState('');
    const [name, setName] = useState('');
    const searchRef = useRef<HTMLInputElement>(null);

    const matches = useMemo(() => {
        const q = query.trim().toLowerCase();
        if (!q) return customers.slice(0, 6);
        return customers.filter((customer) => customer.name.toLowerCase().includes(q)).slice(0, 6);
    }, [customers, query]);

    function save() {
        if (!name.trim()) return;
        onSelect({ name: name.trim() });
    }

    useHotkeys([
        { keys: 'F8', onTrigger: save },
        { keys: 'F2', target: searchRef },
        ...matches.map((customer, index) => ({ keys: `Alt+${index + 1}`, onTrigger: () => onSelect(customer) })),
        ...(current ? [{ keys: 'F6', onTrigger: () => onSelect(undefined) }] : []),
    ]);

    return (
        <Modal
            title="Add customer"
            // description="Attach a customer to this sale, or continue as a walk-in."
            onClose={onClose}
            footer={
                <>
                    {current && (
                        <button
                            aria-keyshortcuts={ariaKeyShortcuts('F6')}
                            className={secondaryButton}
                            onClick={() => onSelect(undefined)}
                            type="button"
                        >
                            <KeyLabel hotkey="F6">Remove customer</KeyLabel>
                        </button>
                    )}
                    <button aria-keyshortcuts="Escape" className={secondaryButton} onClick={onClose} type="button">
                        <KeyLabel hotkey="Esc">Cancel</KeyLabel>
                    </button>
                    <button
                        aria-keyshortcuts={ariaKeyShortcuts('F8')}
                        className={primaryButton}
                        disabled={!name.trim()}
                        onClick={save}
                        type="button"
                    >
                        <KeyLabel hotkey="F8" tone="onDark">
                            Save new customer
                        </KeyLabel>
                    </button>
                </>
            }
        >
            <div className="space-y-6">
                {customers.length > 0 && (
                    <section aria-label="Existing customers">
                        <label className="block">
                            <span className="text-sm font-semibold text-[#35483d]">Find a customer</span>
                            <span className="relative mt-2 block">
                                <input
                                    ref={searchRef}
                                    autoFocus
                                    aria-keyshortcuts={ariaKeyShortcuts('F2')}
                                    className={`${fieldClass} pr-16`}
                                    onChange={(event) => setQuery(event.target.value)}
                                    placeholder="Search by name or phone"
                                    type="search"
                                    value={query}
                                />
                                <KeyTag
                                    className="pointer-events-none absolute right-4 top-1/2 -translate-y-1/2"
                                    value="F2"
                                />
                            </span>
                        </label>
                        <ul className="mt-3 space-y-2">
                            {matches.length ? (
                                matches.map((customer, index) => (
                                    <li key={customer.id ?? customer.name}>
                                        <button
                                            className={`flex min-h-14 w-full items-center justify-between gap-3 rounded-xl border-2 border-[#e1e7e1] bg-[#fbfcfb] px-4 text-left transition hover:border-[#9dbb9e] hover:bg-[#f3f8f2] ${focusRing}`}
                                            aria-keyshortcuts={ariaKeyShortcuts(`Alt+${index + 1}`)}
                                            onClick={() => onSelect(customer)}
                                            type="button"
                                        >
                                            <span className="flex min-w-0 items-center gap-3">
                                                <KeyTag value={`Alt+${index + 1}`} />
                                                <span className="truncate font-semibold text-[#29382f]">
                                                    {customer.name}
                                                </span>
                                            </span>
                                        </button>
                                    </li>
                                ))
                            ) : (
                                <li className="rounded-xl bg-[#f7f9f7] px-4 py-3 text-sm text-[#849188]">
                                    No customer matches “{query}”. Add them below.
                                </li>
                            )}
                        </ul>
                    </section>
                )}

                <section aria-label="New customer" className="space-y-3">
                    <h3 className="text-sm font-semibold text-[#35483d]">New customer</h3>
                    <input
                        autoFocus={customers.length === 0}
                        aria-label="Customer name"
                        className={fieldClass}
                        onChange={(event) => setName(event.target.value)}
                        placeholder="Full name"
                        value={name}
                    />
                </section>
            </div>
        </Modal>
    );
}

/* -------------------------------------------------------------------------- */
/* Held orders modal                                                          */

/* -------------------------------------------------------------------------- */

function HeldOrdersModal({
    orders,
    hasCurrentSale,
    onClose,
    onOpen,
}: {
    orders: HeldOrder[];
    hasCurrentSale: boolean;
    onClose: () => void;
    onOpen: (id: number) => void;
}) {
    const timeFormat = new Intl.DateTimeFormat('en-PH', { timeStyle: 'short' });

    // Keys 1–9 open the first nine orders in the list.
    useHotkeys(
        orders.slice(0, 9).map((order, index) => ({ keys: String(index + 1), onTrigger: () => onOpen(order.id) })),
    );

    return (
        <Modal
            title="Open other order"
            description={
                hasCurrentSale
                    ? 'Your current sale will be put on hold before the order you pick opens.'
                    : 'Pick a held order to continue it.'
            }
            onClose={onClose}
            footer={
                <button aria-keyshortcuts="Escape" className={secondaryButton} onClick={onClose} type="button">
                    <KeyLabel hotkey="Esc">Cancel</KeyLabel>
                </button>
            }
        >
            <ul className="space-y-3">
                {orders.map((order, index) => {
                    const units = order.lines.reduce((sum, line) => sum + line.quantity, 0);
                    const amount = order.lines.reduce((sum, line) => sum + priceOf(line) * line.quantity, 0);
                    return (
                        <li key={order.id}>
                            <button
                                aria-keyshortcuts={index < 9 ? String(index + 1) : undefined}
                                className={`flex min-h-20 w-full items-center gap-4 rounded-xl border-2 border-b-4 border-[#aebdb1] border-b-[#6f8a76] bg-[#f4f7f2] px-4 py-3 text-left transition hover:bg-white active:translate-y-[2px] active:border-b-2 ${focusRing}`}
                                onClick={() => onOpen(order.id)}
                                type="button"
                            >
                                {index < 9 && <KeyTag value={String(index + 1)} />}
                                <span className="min-w-0 flex-1">
                                    <span className="block font-bold text-[#172a24]">Order #{order.id}</span>
                                    <span className="block truncate text-sm text-[#40564a]">
                                        {order.customer ? order.customer.nickname : 'Walk-in'} · {units}{' '}
                                        {units === 1 ? 'item' : 'items'} · held{' '}
                                        {timeFormat.format(new Date(order.created_at))}
                                    </span>
                                </span>
                                <span className="shrink-0 text-lg font-bold tabular-nums text-[#244b34]">
                                    {formatPrice(amount)}
                                </span>
                            </button>
                        </li>
                    );
                })}
            </ul>
        </Modal>
    );
}

function ReprintReceiptsModal({
    checkouts,
    details,
    detailLoading,
    staffs,
    onClose,
    onSelect,
    processingId,
    error,
}: {
    checkouts: SaleRecord[];
    details: Record<number, InvoicePreview | null>;
    detailLoading: Set<number>;
    staffs: Staff[];
    onClose: () => void;
    onSelect: (checkout: SaleRecord) => void;
    processingId?: number;
    error?: string;
}) {
    const dateFormat = new Intl.DateTimeFormat('en-PH', { dateStyle: 'medium', timeStyle: 'short' });

    return (
        <Modal
            size="lg"
            title="Reprint receipts"
            // description="Recent checkouts are listed from newest to oldest."
            onClose={onClose}
            footer={
                <button aria-keyshortcuts="Escape" className={secondaryButton} onClick={onClose} type="button">
                    <KeyLabel hotkey="Esc">Close</KeyLabel>
                </button>
            }
        >
            {error && (
                <p className="mb-3 rounded-xl bg-[#fdeceb] px-4 py-3 text-sm font-medium text-[#8f2a1f]" role="alert">
                    {error}
                </p>
            )}
            {checkouts.length === 0 ? (
                <p className="rounded-xl bg-[#f7f9f7] px-4 py-3 text-sm text-[#849188]">
                    No completed checkouts are available.
                </p>
            ) : (
                <div className="overflow-x-auto rounded-xl border-2 border-[#e1e7e1]">
                    <table className="w-full min-w-[44rem] text-left" aria-label="Recent checkouts">
                        <thead className="bg-[#f3f7f2] text-xs font-bold uppercase tracking-wide text-[#728078]">
                            <tr>
                                <th className="px-4 py-3">Receipt</th>
                                <th className="px-4 py-3">Customer</th>
                                <th className="px-4 py-3">Billables</th>
                                <th className="px-4 py-3">Service staff</th>
                                <th className="px-4 py-3 text-right">Total</th>
                            </tr>
                        </thead>
                        <tbody className="divide-y divide-[#e1e7e1]">
                            {checkouts.map((checkout) => {
                                const eligible = isToday(checkout.created_at) || isYesterday(checkout.created_at);
                                const preview = details[checkout.id];
                                const counts = billableCounts(preview?.order_items);
                                const serviceStaff = serviceStaffNames(preview?.order_items, staffs);
                                return (
                                    <tr
                                        className={`transition ${
                                            eligible ? 'hover:bg-[#f3f8f2]' : 'bg-[#f7f9f7] opacity-60'
                                        }`}
                                    >
                                        <td className="px-4 py-3">
                                            <button
                                                className={`text-left ${eligible ? `cursor-pointer ${focusRing}` : 'cursor-not-allowed'}`}
                                                disabled={!eligible || processingId !== undefined}
                                                onClick={() => onSelect(checkout)}
                                                type="button"
                                            >
                                                <span className="block font-bold text-[#29382f]">
                                                    Receipt No. {checkout.serial_number}
                                                </span>
                                                <span className="mt-1 block text-sm text-[#728078]">
                                                    {dateFormat.format(new Date(checkout.created_at))}
                                                    {!eligible && ' · Reprint unavailable after yesterday'}
                                                </span>
                                            </button>
                                            {checkout.adjustment && (
                                                <Pill className="mt-1 bg-[#fff1cc] text-[#6b4a00]">
                                                    Adjustment checkout
                                                </Pill>
                                            )}
                                        </td>
                                        <td className="px-4 py-3 text-sm font-medium text-[#40564a]">
                                            {detailLoading.has(checkout.id)
                                                ? 'Loading…'
                                                : (preview?.customer_name ?? 'Walk-in')}
                                        </td>
                                        <td className="px-4 py-3 text-sm text-[#40564a]">
                                            <span className="flex flex-wrap gap-1.5">
                                                {counts.map(({ label, count }) => (
                                                    <Pill key={label} className="bg-[#e8f0e5] text-[#36513b]">
                                                        {label}: {count}
                                                    </Pill>
                                                ))}
                                            </span>
                                        </td>
                                        <td className="px-4 py-3">
                                            <span className="flex flex-wrap gap-1.5">
                                                {serviceStaff.length > 0 ? (
                                                    serviceStaff.map((name) => (
                                                        <Pill key={name} className="bg-[#e3eef5] text-[#28516b]">
                                                            {name}
                                                        </Pill>
                                                    ))
                                                ) : (
                                                    <span className="text-sm text-[#849188]">—</span>
                                                )}
                                            </span>
                                        </td>
                                        <td className="px-4 py-3 text-right">
                                            <span className="block text-base font-bold tabular-nums text-[#244b34]">
                                                {formatPrice(checkout.total)}
                                            </span>
                                            {processingId === checkout.id && (
                                                <span className="text-xs text-[#728078]">Loading…</span>
                                            )}
                                        </td>
                                    </tr>
                                );
                            })}
                        </tbody>
                    </table>
                </div>
            )}
        </Modal>
    );
}

/* -------------------------------------------------------------------------- */
/* Checkout modal (also used for adjustment checkout)                         */

/* -------------------------------------------------------------------------- */

function CheckoutModal({
    adjustable,
    customer,
    subtotal,
    processing,
    error,
    onClose,
    onConfirm,
}: {
    adjustable: boolean;
    customer?: Customer;
    subtotal: number;
    processing: boolean;
    error?: string;
    onClose: () => void;
    onConfirm: (payment: Payment) => void;
}) {
    const [mode, setMode] = useState<'amount' | 'percent'>('amount');
    const [value, setValue] = useState('');
    const [reason, setReason] = useState('');
    const [method, setMethod] = useState<PaymentMethod>('Cash');
    const [tendered, setTendered] = useState('');
    const cashRef = useRef<HTMLInputElement>(null);
    const adjustValueRef = useRef<HTMLInputElement>(null);
    const adjustReasonRef = useRef<HTMLInputElement>(null);

    const numericValue = Number(value);
    const rawAdjustment = mode === 'percent' ? (subtotal * numericValue) / 100 : numericValue;
    const adjustmentAmount = adjustable && Number.isFinite(rawAdjustment) && rawAdjustment > 0 ? rawAdjustment : 0;
    const signedAdjustment = -adjustmentAmount;
    const total = Math.max(0, Math.round((subtotal + signedAdjustment) * 100) / 100);

    const adjustmentError = !adjustable
        ? undefined
        : adjustmentAmount <= 0
          ? 'Enter the adjustment amount.'
          : adjustmentAmount > subtotal
            ? 'A discount can’t be more than the subtotal.'
            : !reason.trim()
              ? 'Add a reason for the adjustment.'
              : undefined;

    const tenderedAmount = method === 'Cash' ? Number(tendered) : total;
    const change = method === 'Cash' ? Math.max(0, tenderedAmount - total) : 0;
    const paymentError =
        method === 'Cash' && !(tenderedAmount >= total && tendered !== '')
            ? 'Cash received must cover the total.'
            : undefined;
    const canConfirm = !adjustmentError && !paymentError;

    const quickCash = useMemo(() => {
        const roundUp = (step: number) => Math.ceil(total / step) * step;
        return Array.from(new Set([total, roundUp(100), roundUp(500), roundUp(1000)]))
            .filter((amount) => amount > 0)
            .slice(0, 4);
    }, [total]);

    function confirm() {
        if (!canConfirm || processing) return;
        onConfirm({
            method,
            total,
            tendered: tenderedAmount,
            adjustment: adjustable
                ? { direction: 'discount', amount: adjustmentAmount, reason: reason.trim() }
                : undefined,
        });
    }

    useHotkeys([
        { keys: 'F8', onTrigger: confirm },
        { keys: 'F4', target: cashRef },
        ...(adjustable
            ? [
                  { keys: 'F5', target: adjustValueRef },
                  { keys: 'F6', target: adjustReasonRef },
              ]
            : []),
        ...(method === 'Cash'
            ? quickCash.map((amount, index) => ({
                  keys: `Shift+${index + 1}`,
                  onTrigger: () => setTendered(String(amount)),
              }))
            : []),
    ]);

    return (
        <Modal
            title={adjustable ? 'Adjustment checkout' : 'Checkout'}
            description={
                adjustable
                    ? 'Apply a discount, then take payment.'
                    : customer
                      ? `Take payment for ${customer.name}.`
                      : 'Take payment for this walk-in sale.'
            }
            onClose={onClose}
            footer={
                <>
                    <button aria-keyshortcuts="Escape" className={secondaryButton} onClick={onClose} type="button">
                        <KeyLabel hotkey="Esc">Cancel</KeyLabel>
                    </button>
                    <button
                        aria-keyshortcuts={ariaKeyShortcuts('F8')}
                        className={primaryButton}
                        disabled={!canConfirm || processing}
                        onClick={confirm}
                        type="button"
                    >
                        <KeyLabel hotkey="F8" tone="onDark">
                            {processing ? 'Saving invoice…' : `Charge ${formatPrice(total)}`}
                        </KeyLabel>
                    </button>
                </>
            }
        >
            <div className="space-y-6">
                {error && (
                    <p className="rounded-xl bg-[#fdeceb] px-4 py-3 text-sm font-medium text-[#8f2a1f]" role="alert">
                        {error}
                    </p>
                )}
                {adjustable && (
                    <section aria-label="Adjustment" className="space-y-3">
                        <Segmented
                            label="Adjustment unit"
                            options={['amount', 'percent'] as const}
                            value={mode}
                            onChange={setMode}
                            hotkeys={unitKeys}
                        />
                        <span className="relative block">
                            <input
                                ref={adjustValueRef}
                                autoFocus
                                aria-describedby={adjustmentError && value !== '' ? 'adjustment-error' : undefined}
                                aria-invalid={Boolean(adjustmentError) && value !== ''}
                                aria-keyshortcuts={ariaKeyShortcuts('F5')}
                                aria-label={mode === 'percent' ? 'Adjustment percent' : 'Adjustment amount'}
                                className={`${fieldClass} pr-16 tabular-nums`}
                                inputMode="decimal"
                                min="0"
                                onChange={(event) => setValue(event.target.value)}
                                placeholder={mode === 'percent' ? 'Percent, e.g. 10' : 'Amount in PHP, e.g. 150'}
                                type="number"
                                value={value}
                            />
                            <KeyTag
                                className="pointer-events-none absolute right-4 top-1/2 -translate-y-1/2"
                                value="F3"
                            />
                        </span>
                        <span className="relative block">
                            <input
                                ref={adjustReasonRef}
                                aria-describedby={adjustmentError && value !== '' ? 'adjustment-error' : undefined}
                                aria-invalid={Boolean(adjustmentError) && value !== '' && !reason.trim()}
                                aria-keyshortcuts={ariaKeyShortcuts('F6')}
                                aria-label="Reason for adjustment"
                                className={`${fieldClass} pr-16`}
                                onChange={(event) => setReason(event.target.value)}
                                placeholder="Reason (e.g. loyalty discount)"
                                value={reason}
                            />
                            <KeyTag
                                className="pointer-events-none absolute right-4 top-1/2 -translate-y-1/2"
                                value="F6"
                            />
                        </span>
                        {adjustmentError && value !== '' && (
                            <p className="text-sm font-medium text-amber-700" id="adjustment-error" role="alert">
                                {adjustmentError}
                            </p>
                        )}
                    </section>
                )}

                <section aria-label="Payment method" className="space-y-3">
                    <h3 className="text-sm font-semibold text-[#35483d]">Payment method</h3>
                    <Segmented
                        label="Payment method"
                        options={paymentMethods}
                        value={method}
                        onChange={setMethod}
                        hotkeys={paymentKeys}
                    />
                    {method === 'Cash' && (
                        <>
                            <span className="relative block">
                                <input
                                    ref={cashRef}
                                    autoFocus={!adjustable}
                                    aria-keyshortcuts={ariaKeyShortcuts('F4')}
                                    aria-label="Cash received"
                                    className={`${fieldClass} pr-16 tabular-nums`}
                                    inputMode="decimal"
                                    min="0"
                                    onChange={(event) => setTendered(event.target.value)}
                                    placeholder="Cash received"
                                    type="number"
                                    value={tendered}
                                />
                                <KeyTag
                                    className="pointer-events-none absolute right-4 top-1/2 -translate-y-1/2"
                                    value="F4"
                                />
                            </span>
                            <div className="flex flex-wrap gap-2">
                                {quickCash.map((amount, index) => (
                                    <button
                                        key={amount}
                                        aria-keyshortcuts={ariaKeyShortcuts(`Shift+${index + 1}`)}
                                        className={`min-h-11 rounded-lg bg-[#edf3e9] px-4 text-sm font-bold tabular-nums text-[#40564a] transition hover:bg-[#e0ebdb] ${focusRing}`}
                                        onClick={() => setTendered(String(amount))}
                                        type="button"
                                    >
                                        <KeyLabel hotkey={`Shift+${index + 1}`}>{formatPrice(amount)}</KeyLabel>
                                    </button>
                                ))}
                            </div>
                        </>
                    )}
                </section>

                <section aria-label="Summary" className="rounded-2xl bg-[#e8f0e6] p-5">
                    <div className="mb-3 flex items-center justify-between gap-3 border-b border-[#cfddce] pb-3 text-sm">
                        <span className="font-medium text-[#58705c]">Customer</span>
                        <span className="truncate font-bold text-[#173b32]">
                            {customer ? customer.name : 'Walk-in'}
                        </span>
                    </div>
                    <div className="flex items-center justify-between text-sm font-medium text-[#58705c]">
                        <span>Subtotal</span>
                        <span className="tabular-nums">{formatPrice(subtotal)}</span>
                    </div>
                    {adjustable && adjustmentAmount > 0 && (
                        <div className="mt-2 flex items-center justify-between text-sm font-medium text-[#58705c]">
                            <span className="capitalize">Discount</span>
                            <span className="tabular-nums">−{formatPrice(adjustmentAmount)}</span>
                        </div>
                    )}
                    <div className="mt-3 flex items-end justify-between border-t border-[#cfddce] pt-3">
                        <span className="text-sm font-bold text-[#36513b]">Total due</span>
                        <span className="text-3xl font-bold tracking-tight tabular-nums text-[#244b34]">
                            {formatPrice(total)}
                        </span>
                    </div>
                    {method === 'Cash' && tendered !== '' && (
                        <div className="mt-3 flex items-center justify-between text-sm font-semibold text-[#36513b]">
                            <span>Change</span>
                            <span className="tabular-nums">{formatPrice(change)}</span>
                        </div>
                    )}
                </section>
            </div>
        </Modal>
    );
}

function VoidInvoiceModal({
    invoice,
    processing,
    error,
    onClose,
    onConfirm,
}: {
    invoice: SaleRecord;
    processing: boolean;
    error?: string;
    onClose: () => void;
    onConfirm: (details: { manager_employee_id: string; manager_pin: string; reason: string }) => void;
}) {
    const [managerEmployeeId, setManagerEmployeeId] = useState('');
    const [managerPin, setManagerPin] = useState('');
    const [reason, setReason] = useState('');

    function confirm() {
        if (!managerEmployeeId.trim() || !managerPin || !reason.trim() || processing) return;
        onConfirm({
            manager_employee_id: managerEmployeeId.trim(),
            manager_pin: managerPin,
            reason: reason.trim(),
        });
    }

    useHotkeys([{ keys: 'F8', onTrigger: confirm }]);

    return (
        <Modal
            title={`Void invoice #${invoice.serial_number}`}
            description="Voiding requires a manager PIN and is available only before today's Z-Reading."
            onClose={onClose}
            footer={
                <>
                    <button aria-keyshortcuts="Escape" className={secondaryButton} onClick={onClose} type="button">
                        Cancel
                    </button>
                    <button
                        aria-keyshortcuts={ariaKeyShortcuts('F8')}
                        className={primaryButton}
                        disabled={processing || !managerEmployeeId.trim() || !managerPin || !reason.trim()}
                        onClick={confirm}
                        type="button"
                    >
                        <KeyLabel hotkey="F8" tone="onDark">
                            {processing ? 'Saving void…' : 'Void invoice'}
                        </KeyLabel>
                    </button>
                </>
            }
        >
            <div className="space-y-3">
                <p className="rounded-xl bg-amber-50 px-4 py-3 text-sm text-amber-900">
                    This will preserve the invoice and create a separately numbered void adjustment.
                </p>
                {error && (
                    <p className="rounded-xl bg-[#fdeceb] px-4 py-3 text-sm font-medium text-[#8f2a1f]" role="alert">
                        {error}
                    </p>
                )}
                <input
                    aria-label="Manager employee ID"
                    autoComplete="username"
                    className={fieldClass}
                    onChange={(event) => setManagerEmployeeId(event.target.value)}
                    placeholder="Manager employee ID"
                    value={managerEmployeeId}
                />
                <input
                    aria-label="Manager PIN"
                    autoComplete="current-password"
                    className={fieldClass}
                    inputMode="numeric"
                    onChange={(event) => setManagerPin(event.target.value)}
                    placeholder="Manager PIN"
                    type="password"
                    value={managerPin}
                />
                <textarea
                    aria-label="Reason for void"
                    className={`${fieldClass} h-28 py-3`}
                    onChange={(event) => setReason(event.target.value)}
                    placeholder="Reason for void"
                    value={reason}
                />
            </div>
        </Modal>
    );
}

function VoidInvoicePicker({
    invoices,
    details,
    detailLoading,
    staffs,
    onClose,
    onSelect,
}: {
    invoices: SaleRecord[];
    details: Record<number, InvoicePreview | null>;
    detailLoading: Set<number>;
    staffs: Staff[];
    onClose: () => void;
    onSelect: (invoice: SaleRecord) => void;
}) {
    return (
        <Modal
            title="Void Invoice"
            // description="Only completed invoices from today that are not included in a Z-Reading can be voided."
            onClose={onClose}
            size={'lg'}
            footer={
                <button aria-keyshortcuts="Escape" className={secondaryButton} onClick={onClose} type="button">
                    Cancel
                </button>
            }
        >
            <div className="overflow-x-auto rounded-xl border-2 border-[#e1e7e1]">
                <table className="w-full min-w-[42rem] text-left" aria-label="Invoices available to void">
                    <thead className="bg-[#f3f7f2] text-xs font-bold uppercase tracking-wide text-[#728078]">
                        <tr>
                            <th className="px-4 py-3">Invoice</th>
                            <th className="px-4 py-3">Customer</th>
                            <th className="px-4 py-3">Billables</th>
                            <th className="px-4 py-3">Service staff</th>
                            <th className="px-4 py-3 text-right">Total</th>
                        </tr>
                    </thead>
                    <tbody className="divide-y divide-[#e1e7e1]">
                        {invoices.map((invoice) => (
                            <tr key={invoice.id} className="transition hover:bg-[#f3f8f2]">
                                {(() => {
                                    const preview = details[invoice.id];
                                    const counts = billableCounts(preview?.order_items);
                                    const serviceStaff = serviceStaffNames(preview?.order_items, staffs);
                                    return (
                                        <>
                                            <td className="px-4 py-3">
                                                <button
                                                    className={`text-left ${focusRing}`}
                                                    onClick={() => onSelect(invoice)}
                                                    type="button"
                                                >
                                                    <span className="block font-semibold text-[#29382f]">
                                                        Invoice No. {invoice.serial_number}
                                                    </span>
                                                    <span className="mt-1 block text-sm text-[#728078]">
                                                        {detailLoading.has(invoice.id)
                                                            ? 'Loading details…'
                                                            : 'Select to void'}
                                                    </span>
                                                </button>
                                            </td>
                                            <td className="px-4 py-3 text-sm font-medium text-[#40564a]">
                                                {detailLoading.has(invoice.id)
                                                    ? 'Loading…'
                                                    : (preview?.customer_name ?? 'Walk-in')}
                                            </td>
                                            <td className="px-4 py-3">
                                                <span className="flex flex-wrap gap-1.5">
                                                    {counts.map(({ label, count }) => (
                                                        <Pill key={label} className="bg-[#e8f0e5] text-[#36513b]">
                                                            {label}: {count}
                                                        </Pill>
                                                    ))}
                                                </span>
                                            </td>
                                            <td className="px-4 py-3">
                                                <span className="flex flex-wrap gap-1.5">
                                                    {serviceStaff.length > 0 ? (
                                                        serviceStaff.map((name) => (
                                                            <Pill key={name} className="bg-[#e3eef5] text-[#28516b]">
                                                                {name}
                                                            </Pill>
                                                        ))
                                                    ) : (
                                                        <span className="text-sm text-[#849188]">—</span>
                                                    )}
                                                </span>
                                            </td>
                                            <td className="px-4 py-3 text-right font-bold tabular-nums text-[#315b45]">
                                                {formatPrice(invoice.total)}
                                            </td>
                                        </>
                                    );
                                })()}
                            </tr>
                        ))}
                    </tbody>
                </table>
            </div>
        </Modal>
    );
}

function CommissionPayoutModal({
    staffs,
    commissions,
    payouts,
    summaries,
    staffLoading,
    staffError,
    commissionLoading,
    approvalProcessing,
    payoutProcessing,
    error,
    onClose,
    onStaffChange,
    onApprove,
    onConfirm,
    onReprint,
}: {
    staffs: Staff[];
    commissions: StaffCommission[];
    payouts: CommissionPayout[];
    summaries: Record<number, CommissionStaffSummary>;
    staffLoading: boolean;
    staffError?: string;
    commissionLoading: boolean;
    approvalProcessing: boolean;
    payoutProcessing: boolean;
    error?: string;
    onClose: () => void;
    onStaffChange: (staff: Staff) => void;
    onApprove: (staff: Staff, commissionIds: number[]) => void;
    onConfirm: (staff: Staff, commissionIds: number[]) => void;
    onReprint: (payout: CommissionPayout) => void;
}) {
    const [step, setStep] = useState<'staff' | 'detail'>('staff');
    const [staffId, setStaffId] = useState<number>();
    const [view, setView] = useState<'commissions' | 'payouts'>('commissions');
    const [selectedIds, setSelectedIds] = useState<number[]>([]);
    const selected = staffs.find((staff) => staff.id === staffId);
    const pending = commissions.filter((commission) => commission.status === 'pending');
    const payable = commissions.filter(
        (commission) =>
            (commission.status === 'approved' || commission.status === 'reversed') && commission.payout_id == null,
    );
    const selectedPendingIds = selectedIds.filter((id) => pending.some((commission) => commission.id === id));
    const selectedPayableIds = selectedIds.filter((id) => payable.some((commission) => commission.id === id));
    const payoutCommissionIds = [
        ...new Set([
            ...selectedPayableIds,
            ...payable.filter((commission) => commission.status === 'reversed').map((commission) => commission.id),
        ]),
    ];
    const selectedTotal = commissions
        .filter((commission) => payoutCommissionIds.includes(commission.id))
        .reduce((total, commission) => total + (Number(commission.commission_amount) || 0), 0);
    const selectableIds = [...new Set([...pending, ...payable].map((commission) => commission.id))];
    const selectedCount = payoutCommissionIds.length;

    useEffect(() => {
        setSelectedIds([]);
        if (step === 'detail' && !selected) {
            setStep('staff');
        }
    }, [commissions, selected, step, staffId]);

    function selectStaff(id: number) {
        setStaffId(id);
        setStep('detail');
        setView('commissions');
        setSelectedIds([]);
        const staff = staffs.find((candidate) => candidate.id === id);
        if (staff) onStaffChange(staff);
    }

    function backToStaff() {
        setStep('staff');
        setStaffId(undefined);
        setView('commissions');
        setSelectedIds([]);
    }

    function toggleCommission(id: number) {
        setSelectedIds((current) =>
            current.includes(id) ? current.filter((value) => value !== id) : [...current, id],
        );
    }

    function toggleAll(ids: number[]) {
        setSelectedIds((current) => {
            const allSelected = ids.every((id) => current.includes(id));
            return allSelected ? current.filter((id) => !ids.includes(id)) : [...new Set([...current, ...ids])];
        });
    }

    useHotkeys([
        {
            keys: 'F8',
            onTrigger: () =>
                step === 'detail' &&
                view === 'commissions' &&
                selected &&
                selectedCount > 0 &&
                selectedTotal > 0 &&
                onConfirm(selected, payoutCommissionIds),
        },
        ...(step === 'staff'
            ? staffs.slice(0, 9).map((staff, index) => ({
                  keys: `Alt+${index + 1}`,
                  onTrigger: () => selectStaff(staff.id),
              }))
            : []),
    ]);

    return (
        <Modal
            title={
                step === 'detail' && selected ? (
                    <div className="flex items-center gap-3">
                        <button
                            aria-label="Back to staff"
                            className={`rounded-lg px-2 py-1 text-sm font-bold text-[#38734e] hover:bg-[#e8f0e6] ${focusRing}`}
                            onClick={backToStaff}
                            type="button"
                        >
                            ← Staffs
                        </button>
                        <span>Commission payout · {selected.name}</span>
                    </div>
                ) : (
                    'Commission payout'
                )
            }
            onClose={onClose}
            onEscape={step === 'detail' ? backToStaff : onClose}
            footer={
                step === 'staff' ? (
                    <button aria-keyshortcuts="Escape" className={secondaryButton} onClick={onClose} type="button">
                        Cancel
                    </button>
                ) : view === 'payouts' ? (
                    <>
                        <button className={secondaryButton} onClick={backToStaff} type="button">
                            ← Staffs
                        </button>
                        <button aria-keyshortcuts="Escape" className={secondaryButton} onClick={onClose} type="button">
                            Cancel
                        </button>
                    </>
                ) : (
                    <>
                        <button aria-keyshortcuts="Escape" className={secondaryButton} onClick={onClose} type="button">
                            Cancel
                        </button>
                        <button
                            disabled={selectedPendingIds.length === 0 || approvalProcessing || payoutProcessing}
                            onClick={() => selected && onApprove(selected, selectedPendingIds)}
                            type="button"
                            className={secondaryButton}
                        >
                            {approvalProcessing ? 'Approving…' : `Approve selected (${selectedPendingIds.length})`}
                        </button>
                        <button
                            aria-keyshortcuts={ariaKeyShortcuts('F8')}
                            className={primaryButton}
                            disabled={selectedCount === 0 || selectedTotal <= 0 || approvalProcessing || payoutProcessing}
                            onClick={() => selected && onConfirm(selected, payoutCommissionIds)}
                            type="button"
                        >
                            <KeyLabel hotkey="F8" tone="onDark">
                                {payoutProcessing ? 'Generating payout…' : `Generate and pay (${selectedCount})`}
                            </KeyLabel>
                        </button>
                    </>
                )
            }
        >
            <div className="space-y-3">
                {error && (
                    <p className="rounded-xl bg-[#fdeceb] px-4 py-3 text-sm font-medium text-[#8f2a1f]" role="alert">
                        {error}
                    </p>
                )}
                <p className="text-xs font-semibold text-[#849188]">
                    {step === 'detail' && selected ? `Staffs › ${selected.name}` : 'Staffs'}
                </p>
                {step === 'staff' && staffLoading ? (
                    <div className="h-14 animate-pulse rounded-xl bg-[#edf1ed]" />
                ) : step === 'staff' && staffError ? (
                    <p className="rounded-xl bg-[#fdeceb] px-4 py-3 text-sm font-medium text-[#8f2a1f]" role="alert">
                        {staffError}
                    </p>
                ) : step === 'staff' && staffs.length === 0 ? (
                    <p className="rounded-xl bg-[#f7f9f7] px-4 py-3 text-sm text-[#849188]">
                        No staff members available.
                    </p>
                ) : step === 'staff' ? (
                    <div className="max-h-72 space-y-2 overflow-y-auto" role="listbox" aria-label="Staff member">
                        {staffs.map((staff, index) => {
                            const summary = summaries[staff.id];
                            const muted = summary && summary.pendingCount === 0 && summary.payoutCount === 0;
                            return (
                                <button
                                    key={staff.id}
                                    aria-keyshortcuts={index < 9 ? ariaKeyShortcuts(`Alt+${index + 1}`) : undefined}
                                    className={`flex min-h-14 w-full items-center gap-3 rounded-xl border-2 border-[#e1e7e1] bg-[#fbfcfb] px-4 text-left transition hover:border-[#9dbb9e] hover:bg-[#f3f8f2] ${focusRing} ${
                                        muted ? 'opacity-55' : ''
                                    }`}
                                    onClick={() => selectStaff(staff.id)}
                                    role="option"
                                    type="button"
                                >
                                    {index < 9 && <KeyTag value={`Alt+${index + 1}`} />}
                                    <span className="min-w-0 flex-1">
                                        <span className="block truncate font-semibold text-[#29382f]">{staff.name}</span>
                                        <span className="block text-xs text-[#849188]">
                                            {summary
                                                ? `${summary.pendingCount} pending · ${formatPrice(summary.pendingTotal)}`
                                                : 'Loading summary…'}
                                        </span>
                                    </span>
                                </button>
                            );
                        })}
                    </div>
                ) : null}
                {step === 'detail' && selected && (
                    <>
                        <div className="grid grid-cols-2 gap-2 rounded-xl bg-[#f0f3f0] p-1" role="tablist">
                            {(['commissions', 'payouts'] as const).map((tab) => (
                                <button
                                    key={tab}
                                    aria-selected={view === tab}
                                    className={`rounded-lg px-3 py-2 text-sm font-bold capitalize ${focusRing} ${
                                        view === tab ? 'bg-white text-[#173b32] shadow-sm' : 'text-[#728078]'
                                    }`}
                                    onClick={() => setView(tab)}
                                    role="tab"
                                    type="button"
                                >
                                    {tab}
                                </button>
                            ))}
                        </div>
                        {view === 'commissions' && (
                    <section className="space-y-3 border-t border-[#edf0ed] pt-4" aria-label="Commission records">
                        <div className="flex items-center justify-between gap-3">
                            <div>
                                <h3 className="text-sm font-semibold text-[#35483d]">{selected.name} commissions</h3>
                                <p className="text-xs text-[#849188]">
                                    {pending.length} pending · {selectedPayableIds.length} selected for payout ·{' '}
                                    {formatPrice(selectedTotal)}
                                </p>
                            </div>
                            {pending.length > 0 && (
                                <button
                                    className="text-xs font-bold text-[#38734e] hover:text-[#245e3d]"
                                    onClick={() => toggleAll(selectableIds)}
                                    type="button"
                                >
                                    Select all ({pending.length})
                                </button>
                            )}
                        </div>
                        {commissionLoading ? (
                            <div className="h-28 animate-pulse rounded-xl bg-[#edf1ed]" />
                        ) : pending.length === 0 && payable.length === 0 ? (
                            <p className="rounded-xl bg-[#f7f9f7] px-4 py-3 text-sm text-[#849188]">
                                No pending commissions
                            </p>
                        ) : (
                            <ul className="max-h-64 space-y-2 overflow-y-auto">
                                {commissions.map((commission) => {
                                    const selectable =
                                        commission.status === 'pending' ||
                                        payable.some((item) => item.id === commission.id);
                                    const checked = selectedIds.includes(commission.id);
                                    return (
                                        <li key={commission.id}>
                                            <label
                                                className={`flex items-center gap-3 rounded-xl border-2 px-3 py-2 ${
                                                    selectable
                                                        ? 'cursor-pointer border-[#e1e7e1] bg-[#fbfcfb]'
                                                        : 'border-[#edf0ed] bg-[#f7f9f7] opacity-60'
                                                }`}
                                            >
                                                <input
                                                    checked={checked}
                                                    disabled={!selectable}
                                                    onChange={() => toggleCommission(commission.id)}
                                                    type="checkbox"
                                                />
                                                <span className="min-w-0 flex-1">
                                                    <span className="block text-sm font-semibold text-[#40564a]">
                                                        Commission #{commission.id}
                                                    </span>
                                                    <span className="block text-xs text-[#849188]">
                                                        {formatPayoutDate(commission.created_at)} ·{' '}
                                                        {commission.status ?? 'unknown'}
                                                    </span>
                                                </span>
                                                <span className="text-sm font-bold tabular-nums text-[#315b45]">
                                                    {formatPrice(Number(commission.commission_amount) || 0)}
                                                </span>
                                            </label>
                                        </li>
                                    );
                                })}
                            </ul>
                        )}
                    </section>
                        )}
                        {view === 'payouts' && (
                            <section className="space-y-3 border-t border-[#edf0ed] pt-4" aria-label="Commission payouts">
                                <h3 className="text-sm font-semibold text-[#35483d]">Payouts</h3>
                    {payouts.length === 0 ? (
                        <p className="mt-2 rounded-xl bg-[#f7f9f7] px-4 py-3 text-sm text-[#849188]">
                            No payouts to reprint.
                        </p>
                    ) : (
                        <ul className="mt-2 space-y-2">
                            {payouts.map((payout) => {
                                return (
                                    <li
                                        key={payout.id}
                                        className="flex items-center justify-between gap-3 rounded-xl bg-[#f7f9f7] px-3 py-2"
                                    >
                                        <span className="min-w-0 truncate text-sm font-medium text-[#40564a]">
                                            {formatPrice(Number(payout.total_commission_amount) || 0)}
                                            <span className="block text-xs font-normal text-[#849188]">
                                                {payout.payout_reference ?? `Payout #${payout.id}`} ·{' '}
                                                {formatPayoutDate(payout.issued_at ?? payout.created_at)}
                                            </span>
                                        </span>
                                        <button
                                            className={`${secondaryButton} min-h-10 px-3 text-sm`}
                                            onClick={() => onReprint(payout)}
                                            type="button"
                                        >
                                            Reprint
                                        </button>
                                    </li>
                                );
                            })}
                        </ul>
                    )}
                            </section>
                        )}
                    </>
                )}
            </div>
        </Modal>
    );
}

function formatPayoutDate(value?: string | null): string {
    if (!value) return 'Date unavailable';
    const date = new Date(value);
    if (Number.isNaN(date.getTime())) return 'Date unavailable';
    return new Intl.DateTimeFormat('en-PH', { dateStyle: 'medium', timeStyle: 'short' }).format(date);
}

/* -------------------------------------------------------------------------- */
/* Action tiles: a fixed grid where each action names the cell it sits in.    */
/*                                                                            */
/* Clickable state never relies on colour alone:                              */
/*   ready       → light, solid, raised "keycap" tile with a thick bottom edge */
/*   unavailable → flat, dashed outline, dim text, and the reason written out  */
/* -------------------------------------------------------------------------- */

type TileTone = 'neutral' | 'warning' | 'danger' | 'primary';

interface ActionTileConfig {
    id: string;
    label: string;
    /** Secondary line under the label (shown when the tile is ready). */
    hint?: string;
    /** Key that triggers the tile, e.g. "F9" or "H". Shown as a tag on the tile. */
    hotkey?: string;
    /** 1-based grid cell. rowSpan/colSpan let a tile cover several cells. */
    cell: { row: number; col: number; rowSpan?: number; colSpan?: number };
    tone: TileTone;
    disabled?: boolean;
    /** Shown on the tile in place of the hint while it is unavailable. */
    disabledReason?: string;
    onTrigger: () => void;
}

/** Size of the action grid. Cells that no action claims render as empty slots. */
const ACTION_GRID = { columns: 4, rows: 4 };

const tileClasses: Record<TileTone, { ready: string; tag: KeyTone }> = {
    neutral: {
        ready: 'border-[#c8d5ca] border-b-[#7f9886] bg-[#eef3ec] text-[#10241b] hover:bg-white',
        tag: 'onLight',
    },
    warning: {
        ready: 'border-[#f3d27a] border-b-[#a87a1c] bg-[#ffe08a] text-[#352500] hover:bg-[#ffeaa8]',
        tag: 'onLight',
    },
    danger: {
        ready: 'border-[#f2c1b8] border-b-[#a9483a] bg-[#ffd9d2] text-[#4f0f07] hover:bg-[#ffe8e3]',
        tag: 'onLight',
    },
    primary: {
        ready: 'border-[#e6f9a0] border-b-[#7f9d22] bg-[#d6f36a] text-[#0f261c] hover:bg-[#e4fa8c]',
        tag: 'onAccent',
    },
};

const tileUnavailable = 'cursor-not-allowed border-2 border-dashed border-white/35 bg-transparent text-[#b9c2bb]';

function ActionTile({ action, hotkeysEnabled }: { action: ActionTileConfig; hotkeysEnabled: boolean }) {
    const ref = useRef<HTMLButtonElement>(null);
    const [pressed, setPressed] = useState(false);
    const timer = useRef<number | undefined>(undefined);
    const { row, col, rowSpan = 1, colSpan = 1 } = action.cell;
    const style = tileClasses[action.tone];
    const large = rowSpan > 1;
    const hint = action.disabled ? action.disabledReason : action.hint;

    useEffect(() => () => window.clearTimeout(timer.current), []);

    // The hotkey clicks the tile's own button, so keyboard and touch share one code path.
    useHotkeys(
        action.hotkey
            ? [
                  {
                      keys: action.hotkey,
                      target: ref,
                      onTrigger: () => {
                          if (action.disabled) return;
                          setPressed(true);
                          window.clearTimeout(timer.current);
                          timer.current = window.setTimeout(() => setPressed(false), 160);
                      },
                  },
              ]
            : [],
        hotkeysEnabled,
    );

    const readyClass = `border-2 border-b-4 shadow-[0_3px_0_rgba(0,0,0,0.4)] ${style.ready} ${
        pressed
            ? 'translate-y-[2px] border-b-2 shadow-none'
            : 'active:translate-y-[2px] active:border-b-2 active:shadow-none'
    }`;

    return (
        <button
            ref={ref}
            aria-keyshortcuts={action.hotkey ? ariaKeyShortcuts(action.hotkey) : undefined}
            className={`relative flex h-full w-full min-w-0 flex-col justify-end rounded-xl p-3 text-left font-bold transition duration-100 focus-visible:outline-4 focus-visible:outline-offset-2 focus-visible:outline-white motion-reduce:transition-none ${
                action.disabled ? tileUnavailable : readyClass
            } ${large ? 'p-4' : ''}`}
            disabled={action.disabled}
            onClick={action.onTrigger}
            style={{ gridRow: `${row} / span ${rowSpan}`, gridColumn: `${col} / span ${colSpan}` }}
            type="button"
        >
            {action.hotkey && (
                <KeyTag
                    className="absolute right-2.5 top-2.5"
                    tone={action.disabled ? 'onDark' : style.tag}
                    value={action.hotkey}
                />
            )}
            <span className={`block w-full leading-tight ${large ? 'text-2xl' : 'line-clamp-2 text-sm'}`}>
                {action.label}
            </span>
            {hint && (
                <span
                    className={`mt-0.5 block w-full truncate font-semibold tabular-nums ${action.disabled ? '' : 'opacity-80'} ${
                        large ? 'text-base' : 'text-xs'
                    }`}
                >
                    {hint}
                </span>
            )}
        </button>
    );
}

function ActionLegend() {
    return (
        <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs font-semibold text-white/80">
            <span className="inline-flex items-center gap-2">
                <span
                    aria-hidden="true"
                    className="h-3.5 w-6 rounded border-2 border-b-4 border-[#c8d5ca] border-b-[#7f9886] bg-[#eef3ec]"
                />
                Ready
            </span>
            <span className="inline-flex items-center gap-2">
                <span aria-hidden="true" className="h-3.5 w-6 rounded border-2 border-dashed border-white/50" />
                Unavailable
            </span>
        </div>
    );
}

function ActionGrid({ actions, hotkeysEnabled }: { actions: ActionTileConfig[]; hotkeysEnabled: boolean }) {
    const { columns, rows } = ACTION_GRID;
    const layoutKey = actions.map((action) => `${action.id}:${JSON.stringify(action.cell)}`).join('|');

    const emptyCells = useMemo(() => {
        const taken = new Set<string>();
        for (const { cell } of actions) {
            for (let r = cell.row; r < cell.row + (cell.rowSpan ?? 1); r++) {
                for (let c = cell.col; c < cell.col + (cell.colSpan ?? 1); c++) taken.add(`${r}:${c}`);
            }
        }
        const empty: { row: number; col: number }[] = [];
        for (let row = 1; row <= rows; row++) {
            for (let col = 1; col <= columns; col++) if (!taken.has(`${row}:${col}`)) empty.push({ row, col });
        }
        return empty;
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [layoutKey, columns, rows]);

    // Flags a tile placed outside the grid or on top of another one.
    useEffect(() => {
        const seen = new Map<string, string>();
        for (const { id, cell } of actions) {
            const { row, col, rowSpan = 1, colSpan = 1 } = cell;
            if (row < 1 || col < 1 || row + rowSpan - 1 > rows || col + colSpan - 1 > columns) {
                console.warn(`Action "${id}" is outside the ${columns}×${rows} action grid.`);
            }
            for (let r = row; r < row + rowSpan; r++) {
                for (let c = col; c < col + colSpan; c++) {
                    const owner = seen.get(`${r}:${c}`);
                    if (owner) console.warn(`Actions "${owner}" and "${id}" overlap at row ${r}, column ${c}.`);
                    else seen.set(`${r}:${c}`, id);
                }
            }
        }
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [layoutKey, columns, rows]);

    return (
        <div
            role="group"
            aria-label="Sale actions"
            className="mt-3 grid gap-2"
            style={{
                gridTemplateColumns: `repeat(${columns}, minmax(0, 1fr))`,
                gridTemplateRows: `repeat(${rows}, ${ACTION_ROW_HEIGHT})`,
            }}
        >
            {emptyCells.map(({ row, col }) => (
                <div
                    key={`empty-${row}-${col}`}
                    aria-hidden="true"
                    className="rounded-xl border border-white/10 bg-white/[0.03]"
                    style={{ gridRow: row, gridColumn: col }}
                />
            ))}
            {actions.map((action) => (
                <ActionTile key={action.id} action={action} hotkeysEnabled={hotkeysEnabled} />
            ))}
        </div>
    );
}

function AddItemModal({
    item,
    staffs,
    staffLoading,
    staffError,
    onClose,
    onConfirm,
}: {
    item: CatalogItem;
    staffs: Staff[];
    staffLoading: boolean;
    staffError?: string;
    onClose: () => void;
    onConfirm: (staff?: Staff) => void;
}) {
    const [staffId, setStaffId] = useState<number>();
    const [error, setError] = useState('');

    useEffect(() => {
        const previousFocus = document.activeElement;
        return () => {
            if (previousFocus instanceof HTMLElement) previousFocus.focus();
        };
    }, []);

    function choose(id: number) {
        setStaffId(id);
        setError('');
    }

    function submit(event?: FormEvent<HTMLFormElement>) {
        event?.preventDefault();
        if (item.kind !== 'service') {
            onConfirm();
            return;
        }

        const chosen = staffs.find((staff) => staff.id === staffId);
        if (!chosen) {
            setError('Choose a staff member from the list.');
            return;
        }

        onConfirm(chosen);
    }

    useHotkeys([
        { keys: 'F8', onTrigger: () => submit() },
        ...staffs.slice(0, 9).map((staff, index) => ({ keys: `Alt+${index + 1}`, onTrigger: () => choose(staff.id) })),
    ]);

    return (
        <Modal
            title="Confirm item"
            description={
                item.kind === 'service'
                    ? 'Assign this service to a staff member before adding it to the sale.'
                    : undefined
            }
            onClose={onClose}
            footer={
                <>
                    <button aria-keyshortcuts="Escape" className={secondaryButton} onClick={onClose} type="button">
                        <KeyLabel hotkey="Esc">Cancel</KeyLabel>
                    </button>
                    <button
                        aria-keyshortcuts={ariaKeyShortcuts('F8')}
                        className={primaryButton}
                        form="add-item-form"
                        type="submit"
                    >
                        <KeyLabel hotkey="F8" tone="onDark">
                            Confirm and add
                        </KeyLabel>
                    </button>
                </>
            }
        >
            <form id="add-item-form" onSubmit={submit}>
                <div className="rounded-xl border border-[#dce4dd] bg-[#f7f9f7] p-4">
                    <div className="flex items-center gap-1.5">
                        <KindPill kind={item.kind} />
                        <IdPill id={item.id} />
                    </div>
                    <p className="mt-1 text-base font-semibold text-[#29382f]">{item.name}</p>
                    <p className="mt-2 text-sm font-bold tabular-nums text-[#315b45]">{formatPrice(priceOf(item))}</p>
                </div>
                {item.kind === 'service' && (
                    <>
                        <h3 className="mt-5 text-sm font-semibold text-[#35483d]" id="item-staff-label">
                            Staff member
                        </h3>
                        <div
                            aria-describedby={error ? 'item-staff-error' : 'item-staff-hint'}
                            aria-labelledby="item-staff-label"
                            className="mt-2 max-h-64 space-y-2 overflow-y-auto"
                            role="group"
                        >
                            {staffLoading ? (
                                <div className="h-14 animate-pulse rounded-xl bg-[#edf1ed]" />
                            ) : staffError ? (
                                <p
                                    className="rounded-xl bg-[#fdeceb] px-4 py-3 text-sm font-medium text-[#8f2a1f]"
                                    role="alert"
                                >
                                    {staffError}
                                </p>
                            ) : staffs.length === 0 ? (
                                <p className="rounded-xl bg-[#f7f9f7] px-4 py-3 text-sm text-[#849188]">
                                    No staff members available.
                                </p>
                            ) : (
                                staffs.map((staff, index) => {
                                    const selected = staff.id === staffId;
                                    return (
                                        <button
                                            key={staff.id}
                                            aria-keyshortcuts={
                                                index < 9 ? ariaKeyShortcuts(`Alt+${index + 1}`) : undefined
                                            }
                                            aria-pressed={selected}
                                            className={`flex min-h-14 w-full items-center gap-3 rounded-xl border-2 px-4 text-left transition ${focusRing} ${
                                                selected
                                                    ? 'border-[#38734e] bg-[#e8f0e6]'
                                                    : 'border-[#e1e7e1] bg-[#fbfcfb] hover:border-[#9dbb9e] hover:bg-[#f3f8f2]'
                                            }`}
                                            onClick={() => choose(staff.id)}
                                            type="button"
                                        >
                                            {index < 9 && <KeyTag value={`Alt+${index + 1}`} />}
                                            <span className="min-w-0 flex-1 truncate font-semibold text-[#29382f]">
                                                {staff.name}
                                            </span>
                                            {selected && (
                                                <span aria-hidden="true" className="font-black text-[#38734e]">
                                                    ✓
                                                </span>
                                            )}
                                        </button>
                                    );
                                })
                            )}
                        </div>
                        {error ? (
                            <p className="mt-2 text-sm font-medium text-[#8f2a1f]" id="item-staff-error" role="alert">
                                {error}
                            </p>
                        ) : (
                            <p className="mt-2 text-xs leading-5 text-[#849188]" id="item-staff-hint">
                                Pick who performed this service. The assignment is saved with the order.
                            </p>
                        )}
                    </>
                )}
            </form>
        </Modal>
    );
}

/** Hold Delete and press 1–9 or 0. Runs in the capture phase so the plain digit never reaches the catalog hotkeys. */
function useDeleteChord(onPick: (index: number) => void, enabled: boolean) {
    const latest = useRef(onPick);
    latest.current = onPick;

    useEffect(() => {
        if (!enabled) return;
        let held = false;

        const isField = (target: EventTarget | null) =>
            target instanceof HTMLElement &&
            (target.isContentEditable || ['INPUT', 'TEXTAREA', 'SELECT'].includes(target.tagName));

        const onDown = (event: KeyboardEvent) => {
            if (isField(event.target)) return; // Delete keeps working normally while typing
            if (event.key === 'Delete') {
                held = true;
                event.preventDefault();
                return;
            }
            if (!held) return;
            const match = /^(?:Digit|Numpad)(\d)$/.exec(event.code);
            if (!match) return;
            event.preventDefault();
            event.stopPropagation();
            if (event.repeat) return;
            const digit = Number(match[1]);
            latest.current(digit === 0 ? 9 : digit - 1);
        };
        const onUp = (event: KeyboardEvent) => {
            if (event.key === 'Delete') held = false;
        };
        const reset = () => {
            held = false;
        };

        window.addEventListener('keydown', onDown, true);
        window.addEventListener('keyup', onUp, true);
        window.addEventListener('blur', reset);
        return () => {
            window.removeEventListener('keydown', onDown, true);
            window.removeEventListener('keyup', onUp, true);
            window.removeEventListener('blur', reset);
        };
    }, [enabled]);
}

/** Two keycaps: Del + digit. KeyTag can't show this itself because it reads "Del+1" as just "1". */
function ChordTag({ digit }: { digit: string }) {
    return (
        <span className="inline-flex shrink-0 items-center gap-1">
            <KeyTag value="Del" />
            <KeyTag value={digit} />
        </span>
    );
}

export default function PointOfSale(settings: PrintSettings) {
    // useKioskGuard();

    const [items, setItems] = useState<CatalogItem[]>([]);
    const [activeOrder, setActiveOrder] = useState<CustomerOrder>();
    const [orderLoading, setOrderLoading] = useState(true);
    const [orderError, setOrderError] = useState<string>();
    const [category, setCategory] = useState<Category>('All items');
    const [search, setSearch] = useState('');
    const [loading, setLoading] = useState(true);
    const [catalogError, setCatalogError] = useState<string>();
    const [clock, setClock] = useState<Date>();
    const [customers, setCustomers] = useState<Customer[]>([]);
    const [staffs, setStaffs] = useState<Staff[]>([]);
    const [staffLoading, setStaffLoading] = useState(true);
    const [staffError, setStaffError] = useState<string>();
    const [orders, setOrders] = useState<CustomerOrder[]>([]);
    const [sales, setSales] = useState<SaleRecord[]>([]);
    const [modal, setModal] = useState<
        | 'customer'
        | 'held'
        | 'checkout'
        | 'adjustment'
        | 'reprint'
        | 'void-picker'
        | 'void-confirm'
        | 'commission-payout'
        | null
    >(null);
    const [selectedVoidInvoice, setSelectedVoidInvoice] = useState<SaleRecord>();
    const [checkoutProcessing, setCheckoutProcessing] = useState(false);
    const [checkoutError, setCheckoutError] = useState<string>();
    const [voidProcessing, setVoidProcessing] = useState(false);
    const [voidError, setVoidError] = useState<string>();
    const [reprintProcessingId, setReprintProcessingId] = useState<number>();
    const [reprintError, setReprintError] = useState<string>();
    const [invoiceDetails, setInvoiceDetails] = useState<Record<number, InvoicePreview | null>>({});
    const [invoiceDetailLoading, setInvoiceDetailLoading] = useState<Set<number>>(new Set());
    const invoiceDetailRequests = useRef(new Set<number>());
    const [payoutProcessing, setPayoutProcessing] = useState(false);
    const [approvalProcessing, setApprovalProcessing] = useState(false);
    const [payoutError, setPayoutError] = useState<string>();
    const [commissionLoading, setCommissionLoading] = useState(false);
    const [staffCommissions, setStaffCommissions] = useState<StaffCommission[]>([]);
    const [recentPayouts, setRecentPayouts] = useState<CommissionPayout[]>([]);
    const [commissionSummaries, setCommissionSummaries] = useState<Record<number, CommissionStaffSummary>>({});
    const [pendingItem, setPendingItem] = useState<CatalogItem>();
    const [selectedItemIndex, setSelectedItemIndex] = useState(0);
    const [catalogPage, setCatalogPage] = useState(0);
    const [toast, setToast] = useState<ToastState>();
    const toastTimers = useRef<number[]>([]);
    const searchRef = useRef<HTMLInputElement>(null);
    const catalogGroupRef = useRef<HTMLDivElement>(null);
    const itemButtonRefs = useRef<Array<HTMLButtonElement | null>>([]);

    // Page hotkeys pause while a modal is open; the modal registers its own.
    const hotkeysEnabled = modal === null && pendingItem === undefined;

    useHotkeys(
        [
            { keys: 'F2', target: searchRef },
            ...categories.map((tab) => ({
                keys: categoryKeys[tab],
                onTrigger: () => {
                    setCategory(tab);
                    setSelectedItemIndex(0);
                    setCatalogPage(0);
                },
            })),
            { keys: 'ArrowUp', onTrigger: () => navigateCatalogPage(-1) },
            { keys: 'ArrowDown', onTrigger: () => navigateCatalogPage(1) },
            ...Array.from({ length: 10 }, (_, index) => {
                const key = index === 9 ? '0' : String(index + 1);
                return {
                    keys: key,
                    onTrigger: () => {
                        const item = pagedItems[index];
                        if (!item) return;
                        setSelectedItemIndex(index);
                        setPendingItem(item);
                    },
                };
            }),
        ],
        hotkeysEnabled,
    );

    const dismissToast = useCallback(() => {
        toastTimers.current.forEach((timer) => window.clearTimeout(timer));
        toastTimers.current = [];
        setToast((current) => (current ? { ...current, open: false } : current));
        toastTimers.current.push(window.setTimeout(() => setToast(undefined), 550));
    }, []);

    const showToast = useCallback((tone: ToastTone, title: string, message?: string) => {
        toastTimers.current.forEach((timer) => window.clearTimeout(timer));
        toastTimers.current = [];
        const id = Date.now();
        setToast({ id, tone, title, message, open: false });
        toastTimers.current.push(
            window.setTimeout(() => setToast((c) => (c?.id === id ? { ...c, open: true } : c)), 30),
        );
        toastTimers.current.push(
            window.setTimeout(() => setToast((c) => (c?.id === id ? { ...c, open: false } : c)), 5000),
        );
        toastTimers.current.push(window.setTimeout(() => setToast((c) => (c?.id === id ? undefined : c)), 5600));
    }, []);

    useEffect(() => () => toastTimers.current.forEach((timer) => window.clearTimeout(timer)), []);

    // Esc dismisses the toast.
    useHotkeys(toast?.open ? [{ keys: 'Escape', onTrigger: dismissToast }] : [], hotkeysEnabled);

    useEffect(() => {
        const controller = new AbortController();
        const sources: { path: string; kind: ItemKind }[] = [
            { path: '/billables?type=product&per_page=100', kind: 'product' },
            { path: '/billables?type=service&per_page=100', kind: 'service' },
            { path: '/billables?type=service_package&per_page=100', kind: 'package' },
        ];

        void Promise.all(
            sources.map(async ({ path, kind }) => {
                try {
                    const response = await api.get<CatalogResponse>(path, controller.signal);
                    return { items: itemList(response, kind) };
                } catch (error) {
                    if (controller.signal.aborted) return { items: [] };
                    return {
                        items: [] as CatalogItem[],
                        error: error instanceof ApiError ? error.message : `Unable to load ${kind}s.`,
                    };
                }
            }),
        )
            .then((results) => {
                if (controller.signal.aborted) return;
                setItems(results.flatMap((result) => result.items));
                const errors = results.flatMap((result) => ('error' in result && result.error ? [result.error] : []));
                if (errors.length) setCatalogError(errors.join(' '));
                setLoading(false);
            })
            .catch((error: unknown) => {
                if (controller.signal.aborted) return;
                setCatalogError(error instanceof ApiError ? error.message : 'Unable to load the catalog.');
                setLoading(false);
            });

        return () => controller.abort();
    }, []);

    useEffect(() => {
        const controller = new AbortController();
        loadAllPages<ApiCustomer>('/customers', controller.signal)
            .then((records) => setCustomers(records.map((customer) => ({ id: customer.id, name: customer.nickname }))))
            .catch((error) => {
                if (controller.signal.aborted) return;
                showToast(
                    'error',
                    'Customers unavailable',
                    error instanceof ApiError ? error.message : 'Unable to load customers.',
                );
            });
        return () => controller.abort();
    }, [showToast]);

    // Staff come from the paginated /staffs endpoint; the list is in `data`.
    useEffect(() => {
        const controller = new AbortController();
        api.get<PaginatedResponse<Staff>>('/staffs?per_page=100', controller.signal)
            .then((response) => {
                setStaffs([...response.data].sort((a, b) => a.name.localeCompare(b.name)));
            })
            .catch((error) => {
                if (controller.signal.aborted) return;
                setStaffError(error instanceof ApiError ? error.message : 'Unable to load staff.');
            })
            .finally(() => {
                if (!controller.signal.aborted) setStaffLoading(false);
            });
        return () => controller.abort();
    }, []);

    useEffect(() => {
        const controller = new AbortController();

        async function loadCurrentOrder() {
            try {
                const orders = await loadAllPages<CustomerOrder>('/orders', controller.signal);
                setOrders(orders);
                const current = orders.find((order) => !order.is_held);
                if (current) {
                    setActiveOrder(current);
                } else {
                    const created = await api.post<CustomerOrder>('/orders', {});
                    if (!controller.signal.aborted) setActiveOrder(created);
                }
            } catch (error) {
                if (controller.signal.aborted) return;
                setOrderError(error instanceof ApiError ? error.message : 'Unable to load the current order.');
            } finally {
                if (!controller.signal.aborted) setOrderLoading(false);
            }
        }

        void loadCurrentOrder();
        return () => controller.abort();
    }, []);

    useEffect(() => {
        const controller = new AbortController();
        loadInvoices(controller.signal)
            .then(setSales)
            .catch((error) => {
                if (controller.signal.aborted) return;
                showToast(
                    'error',
                    'Sales unavailable',
                    error instanceof ApiError ? error.message : 'Unable to load invoices.',
                );
            });
        return () => controller.abort();
    }, [showToast]);

    useEffect(() => {
        setClock(new Date());
        const interval = window.setInterval(() => setClock(new Date()), 1000);
        return () => window.clearInterval(interval);
    }, []);

    const cart = useMemo(
        () => (activeOrder ? cartLinesFor(activeOrder, items, staffs) : []),
        [activeOrder, items, staffs],
    );
    const held = useMemo(
        () =>
            orders
                .filter((order) => order.is_held && (order.items?.length ?? 0) > 0)
                .map((order) => toHeldOrder(order, items, staffs)),
        [items, orders, staffs],
    );
    const customer = activeOrder?.customer
        ? { id: activeOrder.customer.id, name: activeOrder.customer.nickname }
        : undefined;

    const visibleItems = useMemo(() => {
        const normalizedSearch = search.trim().toLowerCase();
        const selectedKind = categoryKinds[category];

        return items.filter(
            (item) =>
                (!selectedKind || item.kind === selectedKind) &&
                (!normalizedSearch || item.name.toLowerCase().includes(normalizedSearch)),
        );
    }, [category, items, search]);

    const hasList = !loading && visibleItems.length > 0;

    useEffect(() => {
        const element = listRef.current;
        if (!element) return;

        const measure = () => {
            const fit = Math.floor((element.clientHeight + ROW_GAP) / (ROW_HEIGHT + ROW_GAP));
            setPageSize(Math.max(MIN_PAGE_SIZE, Math.min(MAX_PAGE_SIZE, fit)));
        };

        measure();
        const observer = new ResizeObserver(measure);
        observer.observe(element);
        return () => observer.disconnect();
    }, [hasList]);

    const [pageSize, setPageSize] = useState(MAX_PAGE_SIZE);
    const [cartPage, setCartPage] = useState(0);
    const [cartPageSize, setCartPageSize] = useState(MAX_PAGE_SIZE);
    const cartListRef = useRef<HTMLUListElement>(null);
    const listRef = useRef<HTMLDivElement>(null);

    const pageCount = Math.ceil(visibleItems.length / pageSize);
    const pagedItems = visibleItems.slice(catalogPage * pageSize, (catalogPage + 1) * pageSize);

    useEffect(() => {
        setSelectedItemIndex(0);
        setCatalogPage(0);
    }, [category, search]);

    useEffect(() => {
        setCatalogPage((current) => Math.min(current, Math.max(pageCount - 1, 0)));
    }, [pageCount]);

    const total = cart.reduce((sum, line) => sum + priceOf(line) * line.quantity, 0);
    const count = cart.length;
    const hasItems = cart.length > 0;
    const todaysSales = sales.filter((sale) => isToday(sale.created_at));

    const cartPageCount = Math.ceil(cart.length / cartPageSize);
    const pagedCart = cart.slice(cartPage * cartPageSize, (cartPage + 1) * cartPageSize);
    const hasCart = cart.length > 0;
    const voidableSales = todaysSales.filter((sale) => sale.status === 'completed' && sale.z_reading_id == null);

    useEffect(() => {
        if (modal !== 'reprint' && modal !== 'void-picker') return;

        const candidates =
            modal === 'reprint'
                ? sales.filter(
                      (sale) =>
                          sale.status === 'completed' && (isToday(sale.created_at) || isYesterday(sale.created_at)),
                  )
                : voidableSales;
        const ids = [...new Set(candidates.map((sale) => sale.id))].filter(
            (id) => invoiceDetails[id] === undefined && !invoiceDetailRequests.current.has(id),
        );
        if (ids.length === 0) return;

        ids.forEach((id) => invoiceDetailRequests.current.add(id));
        setInvoiceDetailLoading((current) => new Set([...current, ...ids]));
        ids.forEach((id) => {
            void api
                .get<InvoicePreview>(`/invoices/${id}/reprint`)
                .then((detail) => {
                    setInvoiceDetails((current) => ({ ...current, [id]: detail }));
                })
                .catch(() => {
                    setInvoiceDetails((current) => ({ ...current, [id]: null }));
                })
                .finally(() => {
                    invoiceDetailRequests.current.delete(id);
                    setInvoiceDetailLoading((current) => {
                        const next = new Set(current);
                        next.delete(id);
                        return next;
                    });
                });
        });
    }, [invoiceDetails, invoiceDetailLoading, modal, sales, todaysSales, voidableSales]);

    // Fit as many basket rows as the panel height allows.
    useEffect(() => {
        const element = cartListRef.current;
        if (!element) return;

        const measure = () => {
            const fit = Math.floor((element.clientHeight + CART_ROW_GAP) / (CART_ROW_HEIGHT + CART_ROW_GAP));
            setCartPageSize(Math.max(1, Math.min(MAX_PAGE_SIZE, fit)));
        };

        measure();
        const observer = new ResizeObserver(measure);
        observer.observe(element);
        return () => observer.disconnect();
    }, [hasCart]);

    // Keep the page valid after removals, and jump to the newest item after an add.
    useEffect(() => {
        setCartPage((current) => Math.min(current, Math.max(cartPageCount - 1, 0)));
    }, [cartPageCount, cart.length]);

    function navigateCartPage(direction: -1 | 1) {
        setCartPage((current) => Math.max(0, Math.min(current + direction, cartPageCount - 1)));
    }

    // Hold Delete + 1–9 / 0 removes that row on the current page.
    useDeleteChord((index) => {
        if (pagedCart[index]) void removeCartItem(cartPage * cartPageSize + index);
    }, hotkeysEnabled);

    useHotkeys(
        [
            { keys: 'PageUp', onTrigger: () => navigateCartPage(-1) },
            { keys: 'PageDown', onTrigger: () => navigateCartPage(1) },
        ],
        hotkeysEnabled,
    );

    async function reloadOrder(id: number) {
        const updated = await api.get<CustomerOrder>(`/orders/${id}`);
        setActiveOrder(updated);
        return updated;
    }

    async function refreshOrders(preferredId?: number) {
        const records = await loadAllPages<CustomerOrder>('/orders');
        setOrders(records);
        const selected =
            records.find((order) => order.id === preferredId && !order.is_held) ??
            records.find((order) => !order.is_held);
        if (selected) return reloadOrder(selected.id);

        const created = await api.post<CustomerOrder>('/orders', {});
        setOrders((current) => [created, ...current]);
        setActiveOrder(created);
        return created;
    }

    async function confirmAddItem(item: CatalogItem, staff?: Staff) {
        if (!activeOrder) {
            showToast('error', 'Order unavailable', orderError ?? 'Wait for the current order to load.');
            return;
        }

        try {
            await api.post(`/orders/${activeOrder.id}/items`, {
                payable_type: item.kind === 'package' ? 'service_package' : item.kind,
                payable_id: item.id,
                quantity: 1,
                service_provider: staff?.id,
            });
            await reloadOrder(activeOrder.id);
        } catch (error) {
            showToast(
                'error',
                'Item not saved',
                error instanceof ApiError ? error.message : 'Unable to add this item.',
            );
            return;
        }

        setCartPage(Number.MAX_SAFE_INTEGER); // clamped to the last page by the effect above
        setPendingItem(undefined);
        showToast('success', 'Item saved to order', staff ? `${item.name} assigned to ${staff.name}.` : item.name);
    }

    async function removeCartItem(index: number) {
        const line = cart[index];
        if (!activeOrder || !line) return;
        try {
            await api.delete(`/orders/${activeOrder.id}/items/${line.orderItemId}`);
            await reloadOrder(activeOrder.id);
        } catch (error) {
            showToast(
                'error',
                'Item not removed',
                error instanceof ApiError ? error.message : 'Unable to remove this item.',
            );
        }
    }

    function openAddItem(item: CatalogItem, index: number) {
        setSelectedItemIndex(index);
        setPendingItem(item);
    }

    function navigateCatalogPage(direction: -1 | 1) {
        const nextPage = Math.max(0, Math.min(catalogPage + direction, pageCount - 1));
        if (nextPage === catalogPage) return;
        catalogGroupRef.current?.focus();
        setCatalogPage(nextPage);
        setSelectedItemIndex(0);
    }

    async function clearOrderItems() {
        if (!activeOrder) return;
        try {
            await api.delete(`/orders/${activeOrder.id}/items`, {});
            await reloadOrder(activeOrder.id);
            showToast('info', 'Order items cleared', 'The current order remains open and stored on the server.');
        } catch (error) {
            showToast(
                'error',
                'Order not cleared',
                error instanceof ApiError ? error.message : 'Unable to clear this order.',
            );
        }
    }

    async function holdSale() {
        if (!hasItems || !activeOrder) return;
        const id = activeOrder.id;
        try {
            await api.post(`/orders/${id}/hold`, {});
            setActiveOrder(undefined);
            await refreshOrders();
            showToast('success', `Sale held as order #${id}`, 'Reopen it any time with Open other order.');
        } catch (error) {
            showToast(
                'error',
                'Order not held',
                error instanceof ApiError ? error.message : 'Unable to hold this order.',
            );
        }
    }

    async function openHeldOrder(id: number) {
        const target = held.find((order) => order.id === id);
        if (!target) return;

        try {
            if (activeOrder) await api.post(`/orders/${activeOrder.id}/hold`, {});
            await api.post(`/orders/${id}/unhold`, {});
            await refreshOrders(id);
            setModal(null);
            showToast(
                'success',
                `Order #${id} reopened`,
                hasItems ? `Your current order was held as #${activeOrder?.id}.` : undefined,
            );
        } catch (error) {
            showToast(
                'error',
                'Order not reopened',
                error instanceof ApiError ? error.message : 'Unable to reopen this order.',
            );
        }
    }

    async function printDailySales() {
        if (!todaysSales.length) {
            showToast('info', 'Nothing to print', 'No sales have been completed today.');
            return;
        }

        try {
            const previews = await Promise.all(
                todaysSales.map(async (sale) => {
                    if (invoiceDetails[sale.id] !== undefined) return [sale.id, invoiceDetails[sale.id]] as const;
                    try {
                        return [sale.id, await api.get<InvoicePreview>(`/invoices/${sale.id}/reprint`)] as const;
                    } catch {
                        return [sale.id, null] as const;
                    }
                }),
            );
            const details = Object.fromEntries(previews) as Record<number, InvoicePreview | null>;
            setInvoiceDetails((current) => ({ ...current, ...details }));
            printHtml(buildDailyReport(todaysSales, new Date(), settings, details, staffs, items));
        } catch (error) {
            showToast(
                'error',
                'Unable to print daily sales',
                error instanceof ApiError ? error.message : 'Unable to load invoice details.',
            );
            return;
        }
        const sum = todaysSales.reduce((acc, sale) => acc + sale.total, 0);
        showToast(
            'success',
            'Printing today’s sales',
            `${todaysSales.length} ${todaysSales.length === 1 ? 'sale' : 'sales'} · ${formatPrice(sum)}`,
        );
    }

    async function reprintReceipt(checkout: SaleRecord) {
        if (reprintProcessingId !== undefined) return;
        setReprintProcessingId(checkout.id);
        setReprintError(undefined);

        try {
            const receipt = await api.get<ReprintReceipt>(`/invoices/${checkout.id}/reprint`);
            const lines = receipt.order_items.map((item, index) => {
                const kind: ItemKind =
                    item.payable_type === 'product'
                        ? 'product'
                        : item.payable_type === 'service'
                          ? 'service'
                          : 'package';
                const entry = items.find((candidate) => candidate.id === item.payable_id && candidate.kind === kind);
                const snapshot = receipt.invoice_items[index];
                return {
                    ...(entry ?? {
                        id: item.payable_id,
                        name: `Unavailable ${kind} #${item.payable_id}`,
                        price: 0,
                        kind,
                    }),
                    price: snapshot?.unit_price ?? entry?.price ?? 0,
                    quantity: item.quantity,
                    staff:
                        item.service_provider == null
                            ? undefined
                            : (staffs.find((staff) => staff.id === item.service_provider)?.name ??
                              `Staff #${item.service_provider}`),
                    staffId: item.service_provider ?? undefined,
                    orderItemId: item.id,
                };
            });
            const method: PaymentMethod =
                receipt.payment_method === 'card'
                    ? 'Card'
                    : receipt.payment_method === 'e_wallet'
                      ? 'E-wallet'
                      : 'Cash';
            const tendered =
                receipt.payment_amount == null
                    ? Number(receipt.invoice.net_amount_payable)
                    : receipt.payment_amount / 100;
            printHtml(
                buildReceipt(
                    receipt.invoice,
                    lines,
                    receipt.customer_name ? { name: receipt.customer_name } : undefined,
                    { method, total: Number(receipt.invoice.net_amount_payable), tendered },
                    settings,
                ),
            );
            showToast('success', 'Receipt sent to printer', `Receipt No. ${receipt.invoice.serial_number}.`);
        } catch (error) {
            setReprintError(error instanceof ApiError ? error.message : 'Unable to load this receipt for reprinting.');
        } finally {
            setReprintProcessingId(undefined);
        }
    }

    const closeModal = useCallback(() => setModal(null), []);

    async function selectCustomer(next?: Customer) {
        if (!activeOrder) return;
        try {
            let selected = next;
            if (selected && !selected.id) {
                const created = await api.post<ApiCustomer>(
                    '/customers',
                    { nickname: selected.name },
                    { headers: { 'X-Client': 'pos' } },
                );
                const persistedCustomer = { id: created.id, name: created.nickname };
                selected = persistedCustomer;
                setCustomers((current) => [persistedCustomer, ...current]);
            }

            const updated = await api.patch<CustomerOrder>(`/orders/${activeOrder.id}`, {
                customer_id: selected?.id ?? null,
            });
            setActiveOrder(updated);
            setModal(null);
            showToast(
                selected ? 'success' : 'info',
                selected ? 'Customer added' : 'Customer removed',
                selected ? `${selected.name} is attached to this order.` : 'This order continues as a walk-in.',
            );
        } catch (error) {
            showToast(
                'error',
                'Customer not saved',
                error instanceof ApiError ? error.message : 'Unable to update this order.',
            );
        }
    }

    async function completeSale(payment: Payment) {
        if (!activeOrder || checkoutProcessing) return;
        setCheckoutProcessing(true);
        setCheckoutError(undefined);

        try {
            const receiptLines = cart.map((line) => ({ ...line }));
            const receiptCustomer = customer ? { ...customer } : undefined;
            const invoice = await api.post<ApiInvoice>('/invoices', {
                customer_order_id: activeOrder.id,
                payment_method: payment.method === 'E-wallet' ? 'e_wallet' : payment.method.toLowerCase(),
                cash_received: payment.method === 'Cash' ? payment.tendered : undefined,
                discount_amount: payment.adjustment?.direction === 'discount' ? payment.adjustment.amount : undefined,
                discount_reason: payment.adjustment?.direction === 'discount' ? payment.adjustment.reason : undefined,
            });
            printHtml(buildReceipt(invoice, receiptLines, receiptCustomer, payment, settings));
            setSales((current) => [toSaleRecord(invoice), ...current.filter((sale) => sale.id !== invoice.id)]);
            setModal(null);
            setActiveOrder(undefined);
            const change =
                payment.method === 'Cash' ? Math.max(0, payment.tendered - Number(invoice.net_amount_payable)) : 0;
            showToast(
                'success',
                'Sale completed',
                `Invoice No. ${invoice.serial_number} · ${formatPrice(Number(invoice.net_amount_payable))} paid by ${payment.method.toLowerCase()}${change > 0 ? ` · change ${formatPrice(change)}` : ''}. Receipt sent to printer.`,
            );
            try {
                await refreshOrders();
            } catch (error) {
                showToast(
                    'error',
                    'New order unavailable',
                    error instanceof ApiError ? error.message : 'Create the next order before continuing.',
                );
            }
        } catch (error) {
            setCheckoutError(error instanceof ApiError ? error.message : 'Unable to complete checkout.');
        } finally {
            setCheckoutProcessing(false);
        }
    }

    async function voidInvoice(details: { manager_employee_id: string; manager_pin: string; reason: string }) {
        if (!selectedVoidInvoice || voidProcessing) return;
        const invoice = selectedVoidInvoice;
        setVoidProcessing(true);
        setVoidError(undefined);

        try {
            await api.post(`/invoices/${invoice.id}/void`, details);
            setModal(null);
            setSelectedVoidInvoice(undefined);
            showToast(
                'success',
                'Invoice voided',
                `A void adjustment was recorded for invoice #${invoice.serial_number}.`,
            );
            try {
                setSales(await loadInvoices());
            } catch (error) {
                showToast(
                    'error',
                    'Sales refresh failed',
                    error instanceof ApiError ? error.message : 'Reload the page to refresh invoices.',
                );
            }
        } catch (error) {
            setVoidError(error instanceof ApiError ? error.message : 'Unable to void this invoice.');
        } finally {
            setVoidProcessing(false);
        }
    }

    async function loadCommissionPayouts(staffId: number) {
        const params = new URLSearchParams({
            staff_id: String(staffId),
            per_page: '100',
            page: '1',
        });
        const first = await api.get<PaginatedResponse<CommissionPayout>>(`/commission-payouts?${params.toString()}`);
        const pages = await Promise.all(
            Array.from({ length: Math.max(0, first.last_page - 1) }, (_, index) =>
                api.get<PaginatedResponse<CommissionPayout>>(
                    `/commission-payouts?${new URLSearchParams({
                        ...Object.fromEntries(params),
                        page: String(index + 2),
                    }).toString()}`,
                ),
            ),
        );
        return [first, ...pages].flatMap((page) => page.data);
    }

    async function loadStaffCommissions(staff: Staff) {
        setCommissionLoading(true);
        setPayoutError(undefined);
        setStaffCommissions([]);
        setRecentPayouts([]);

        try {
            const [staffRecords, staffPayouts] = await Promise.all([
                loadCommissions(staff.id),
                loadCommissionPayouts(staff.id),
            ]);
            setStaffCommissions(staffRecords);
            setRecentPayouts(staffPayouts);
            const pending = staffRecords.filter((commission) => commission.status === 'pending');
            setCommissionSummaries((current) => ({
                ...current,
                [staff.id]: {
                    pendingCount: pending.length,
                    pendingTotal: pending.reduce(
                        (total, commission) => total + (Number(commission.commission_amount) || 0),
                        0,
                    ),
                    payoutCount: staffPayouts.length,
                },
            }));
        } catch (error) {
            setStaffCommissions([]);
            setRecentPayouts([]);
            setPayoutError(error instanceof ApiError ? error.message : 'Unable to load commission records.');
        } finally {
            setCommissionLoading(false);
        }
    }

    async function approveCommissionPayouts(staff: Staff, commissionIds: number[]) {
        if (approvalProcessing || payoutProcessing) return;
        setPayoutError(undefined);

        try {
            if (commissionIds.length === 0) {
                showToast('info', 'No commissions selected', 'Select one or more pending commission records first.');
                return;
            }

            setApprovalProcessing(true);
            await api.post<StaffCommission[]>('/commissions/approve', {
                commission_ids: commissionIds,
            });
            await loadStaffCommissions(staff);

            showToast('success', 'Commissions approved', `${commissionIds.length} commission(s) are ready for payout.`);
        } catch (error) {
            setPayoutError(error instanceof ApiError ? error.message : 'Unable to approve commissions.');
        } finally {
            setApprovalProcessing(false);
        }
    }

    async function generateCommissionPayout(staff: Staff, commissionIds: number[]) {
        if (approvalProcessing || payoutProcessing) return;
        if (commissionIds.length === 0) {
            setPayoutError('Select one or more approved commission records to generate a payout.');
            return;
        }
        setPayoutProcessing(true);
        setPayoutError(undefined);

        try {
            const payout = await api.post<CommissionPayout>('/commission-payouts', {
                staff_id: staff.id,
                commission_ids: commissionIds,
                disbursement_method: 'cash',
            });
            const payoutCommissions = await loadCommissions(staff.id, undefined, payout.id);

            setRecentPayouts((current) => [payout, ...current.filter((item) => item.id !== payout.id)].slice(0, 10));
            printHtml(buildCommissionPayoutReport(payout, staff, payoutCommissions, settings));
            await loadStaffCommissions(staff);
            showToast(
                'success',
                'Commission payout generated',
                `${staff.name} · ${formatPrice(Number(payout.total_commission_amount) || 0)} dispensed. Breakdown sent to printer.`,
            );
        } catch (error) {
            setPayoutError(error instanceof Error ? error.message : 'Unable to generate the commission payout.');
        } finally {
            setPayoutProcessing(false);
        }
    }

    async function openCommissionPayout() {
        setPayoutError(undefined);
        setStaffCommissions([]);
        setRecentPayouts([]);
        setCommissionSummaries({});
        setModal('commission-payout');
        try {
            const summaries = await Promise.all(
                staffs.map(async (staff) => {
                    const [pending, staffPayouts] = await Promise.all([
                        loadCommissions(staff.id, 'pending'),
                        loadCommissionPayouts(staff.id),
                    ]);
                    return [
                        staff.id,
                        {
                            pendingCount: pending.length,
                            pendingTotal: pending.reduce(
                                (total, commission) => total + (Number(commission.commission_amount) || 0),
                                0,
                            ),
                            payoutCount: staffPayouts.length,
                        },
                    ] as const;
                }),
            );
            setCommissionSummaries(Object.fromEntries(summaries));
        } catch (error) {
            setPayoutError(error instanceof ApiError ? error.message : 'Unable to load commission summaries.');
        }
    }

    async function reprintCommissionPayout(payout: CommissionPayout) {
        const staff = staffs.find((candidate) => candidate.id === payout.staff_id);
        if (!staff) {
            setPayoutError('The staff member for this payout is no longer available.');
            return;
        }

        try {
            const breakdown = await loadCommissions(staff.id, undefined, payout.id);
            printHtml(buildCommissionPayoutReport(payout, staff, breakdown, settings));
            showToast(
                'success',
                'Commission breakdown sent to printer',
                `${staff.name} · ${payout.payout_reference ?? `Payout #${payout.id}`}.`,
            );
        } catch (error) {
            setPayoutError(error instanceof ApiError ? error.message : 'Unable to load the payout breakdown.');
        }
    }

    /**
     * The action grid. To move or add a tile, change its `cell` (1-based row/col, optional rowSpan/colSpan).
     * Unclaimed cells show as empty slots; overlapping or out-of-grid tiles log a console warning.
     */
    const actions: ActionTileConfig[] = [
        {
            id: 'customer',
            label: customer ? customer.name : 'Add customer',
            hint: customer ? 'Change customer' : undefined,
            hotkey: 'F1',
            cell: { row: 1, col: 1 },
            tone: 'neutral',
            onTrigger: () => setModal('customer'),
        },
        {
            id: 'hold',
            label: 'Hold sale',
            hotkey: 'F4',
            cell: { row: 1, col: 2 },
            tone: 'neutral',
            disabled: !hasItems,
            disabledReason: 'Add items first',
            onTrigger: holdSale,
        },
        {
            id: 'open-order',
            label: 'Open other order',
            hint: `${held.length} on hold`,
            hotkey: 'F6',
            cell: { row: 1, col: 3 },
            tone: 'neutral',
            disabled: held.length === 0,
            disabledReason: 'No held orders',
            onTrigger: () => setModal('held'),
        },
        {
            id: 'void',
            label: 'Void invoice',
            hotkey: 'F3',
            cell: { row: 1, col: 4 },
            tone: 'danger',
            disabled: voidableSales.length === 0,
            disabledReason: 'No eligible invoices',
            onTrigger: () => setModal('void-picker'),
        },
        {
            id: 'print',
            label: 'Print today’s sales',
            hint: `${todaysSales.length} ${todaysSales.length === 1 ? 'sale' : 'sales'} today`,
            hotkey: 'F8',
            cell: { row: 2, col: 1 },
            tone: 'neutral',
            disabled: todaysSales.length === 0,
            disabledReason: 'No sales yet today',
            onTrigger: printDailySales,
        },
        {
            id: 'clear',
            label: 'Clear order items',
            hotkey: 'F7',
            cell: { row: 2, col: 2 },
            tone: 'danger',
            disabled: !hasItems,
            disabledReason: 'Add items first',
            onTrigger: clearOrderItems,
        },
        {
            id: 'checkout',
            label: 'Checkout',
            hint: hasItems ? formatPrice(total) : undefined,
            hotkey: 'F10',
            cell: { row: 2, col: 3, rowSpan: 2, colSpan: 2 },
            tone: 'primary',
            disabled: !hasItems,
            disabledReason: 'Add items first',
            onTrigger: () => setModal('checkout'),
        },
        {
            id: 'adjustment',
            label: 'Adjustment checkout',
            hotkey: 'F9',
            cell: { row: 3, col: 1, colSpan: 2 },
            tone: 'warning',
            disabled: !hasItems,
            disabledReason: 'Add items first',
            onTrigger: () => setModal('adjustment'),
        },
        {
            id: 'commission-payout',
            label: 'Commission payout',
            hint: 'Approve, pay, and print',
            hotkey: 'F11',
            cell: { row: 4, col: 1, colSpan: 2 },
            tone: 'warning',
            disabled: staffLoading || staffs.length === 0,
            disabledReason: staffLoading ? 'Loading staff' : 'No staff available',
            onTrigger: () => void openCommissionPayout(),
        },
        {
            id: 'reprint',
            label: 'Reprint (receipts)',
            hint: `${sales.length} ${sales.length === 1 ? 'checkout' : 'checkouts'}`,
            cell: { row: 4, col: 3, colSpan: 2 },
            tone: 'neutral',
            disabled: sales.length === 0,
            disabledReason: 'No checkouts yet',
            onTrigger: () => setModal('reprint'),
        },
    ];

    return (
        <>
            <Head title="Point of sale" />
            <ToastPanel toast={toast} onClose={dismissToast} />
            <div className="min-h-screen bg-[#e6ebe6] bg-[radial-gradient(60rem_40rem_at_8%_-10%,rgba(214,243,106,0.45),transparent_60%),radial-gradient(50rem_36rem_at_100%_0%,rgba(63,128,98,0.35),transparent_55%),radial-gradient(48rem_40rem_at_60%_110%,rgba(120,170,200,0.35),transparent_60%)] text-[#202923]">
                <header className="glass flex h-[72px] items-center justify-between border-b border-white/70 bg-white/70 px-4 shadow-[inset_0_-1px_0_rgba(23,59,50,0.06)] sm:px-7">
                    <div className="flex items-center gap-4">
                        <Link
                            href="/bo"
                            aria-label="Return to workspace"
                            className={`grid size-11 place-items-center rounded-xl bg-[#173b32] text-lg font-black text-[#d6f36a] transition hover:bg-[#245347] ${focusRing}`}
                        >
                            Q
                        </Link>
                        <div>
                            <p className="text-[11px] font-bold uppercase tracking-[0.16em] text-[#728078]">
                                Quarta point of sale
                            </p>
                            <h1 className="text-lg font-semibold tracking-tight text-[#172a24]">
                                {orderLoading
                                    ? 'Loading order…'
                                    : activeOrder
                                      ? `Order #${activeOrder.id} · server saved`
                                      : 'New sale'}
                            </h1>
                        </div>
                    </div>
                    <div className="flex items-center gap-4 text-right sm:gap-8">
                        <div>
                            <p className="text-[10px] font-bold uppercase tracking-[0.14em] text-[#8a968e]">Date</p>
                            <p className="mt-1 text-sm font-semibold tabular-nums">
                                {clock ? new Intl.DateTimeFormat('en-PH', { dateStyle: 'medium' }).format(clock) : '—'}
                            </p>
                        </div>
                        <div>
                            <p className="text-[10px] font-bold uppercase tracking-[0.14em] text-[#8a968e]">Time</p>
                            <p className="mt-1 min-w-[5.5rem] text-sm font-semibold tabular-nums">
                                {clock ? new Intl.DateTimeFormat('en-PH', { timeStyle: 'short' }).format(clock) : '—'}
                            </p>
                        </div>
                        <Link
                            href="/logout"
                            method="post"
                            as="button"
                            className="rounded-lg px-3 py-2 text-sm font-medium text-[#52655a] transition hover:bg-[#f0f4f1] hover:text-[#173b32]"
                        >
                            Sign out
                        </Link>
                    </div>
                </header>

                <main className="mx-auto grid min-h-[calc(100vh-72px)] max-w-[1800px] gap-3 p-3 sm:p-4 xl:h-[calc(100dvh-72px)] xl:min-h-0 xl:grid-cols-[minmax(0,1.9fr)_minmax(360px,0.8fr)] xl:grid-rows-[minmax(0,1fr)] xl:gap-4 xl:p-4">
                    <section className="flex min-h-[650px] flex-col gap-3 xl:min-h-0" aria-label="Catalog">
                        <div className={`${glassPanel} flex min-h-[420px] flex-1 flex-col rounded-3xl p-3 sm:p-4 xl:min-h-0`}>
                            <label className="relative block">
                                <span className="sr-only">Search products and services</span>
                                <span
                                    aria-hidden="true"
                                    className="pointer-events-none absolute left-4 top-1/2 -translate-y-1/2 text-xl text-[#7b8b81]"
                                >
                                    ⌕
                                </span>
                                <input
                                    ref={searchRef}
                                    aria-keyshortcuts={ariaKeyShortcuts('F2')}
                                    className="h-12 w-full rounded-xl border-2 border-[#dce4dd] bg-[#f7f9f7] pl-12 pr-16 text-base font-medium outline-none transition placeholder:font-normal placeholder:text-[#97a198] focus:border-[#3f8062] focus:bg-white focus:ring-4 focus:ring-[#3f8062]/10"
                                    onChange={(event) => {
                                        setSearch(event.target.value);
                                        setSelectedItemIndex(0);
                                        setCatalogPage(0);
                                    }}
                                    onKeyDown={(event) => {
                                        if (event.key === 'Escape') {
                                            setSearch('');
                                            event.currentTarget.blur();
                                        }
                                    }}
                                    placeholder="Search products, services, or packages"
                                    type="search"
                                    value={search}
                                />
                                <KeyTag
                                    className="pointer-events-none absolute right-4 top-1/2 -translate-y-1/2"
                                    value="F2"
                                />
                            </label>

                            <div
                                className="mt-3 flex gap-2 overflow-x-auto pb-1"
                                role="group"
                                aria-label="Catalog categories"
                            >
                                {categories.map((tab) => {
                                    const active = category === tab;
                                    return (
                                        <button
                                            key={tab}
                                            aria-keyshortcuts={ariaKeyShortcuts(categoryKeys[tab])}
                                            aria-pressed={active}
                                            className={`min-h-11 shrink-0 rounded-xl px-5 text-sm font-semibold transition ${focusRing} ${
                                                active
                                                    ? 'bg-[#173b32] text-white shadow-sm'
                                                    : 'bg-[#f0f3f0] text-[#526258] hover:bg-[#e6ece7]'
                                            }`}
                                            onClick={() => {
                                                setCategory(tab);
                                                setSelectedItemIndex(0);
                                                setCatalogPage(0);
                                            }}
                                            type="button"
                                        >
                                            <KeyLabel hotkey={categoryKeys[tab]} tone={active ? 'onDark' : 'onLight'}>
                                                {tab}
                                            </KeyLabel>
                                        </button>
                                    );
                                })}
                                <span
                                    aria-live="polite"
                                    className="ml-auto shrink-0 self-center whitespace-nowrap rounded-xl bg-[#edf3e9] px-4 py-2 text-sm font-medium tabular-nums text-[#40564a]"
                                >
                                    {visibleItems.length ? (
                                        <>
                                            <strong className="text-base font-bold text-[#173b32]">
                                                {catalogPage * pageSize + 1}–
                                                {Math.min((catalogPage + 1) * pageSize, visibleItems.length)}
                                            </strong>{' '}
                                            of{' '}
                                            <strong className="text-base font-bold text-[#173b32]">
                                                {visibleItems.length}
                                            </strong>{' '}
                                            items
                                        </>
                                    ) : (
                                        '0 items'
                                    )}
                                </span>
                            </div>

                            {catalogError && (
                                <p
                                    role="alert"
                                    className="mt-4 rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-800"
                                >
                                    Some catalog items could not be loaded. {catalogError}
                                </p>
                            )}
                            {orderError && (
                                <p
                                    role="alert"
                                    className="mt-4 rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-800"
                                >
                                    The order could not be loaded. {orderError}
                                </p>
                            )}

                            {loading ? (
                                <div className="mt-5 min-h-0 flex-1 space-y-2 overflow-hidden">
                                    {Array.from({ length: 8 }, (_, index) => (
                                        <div key={index} className="h-16 animate-pulse rounded-xl bg-[#edf1ed]" />
                                    ))}
                                </div>
                            ) : visibleItems.length ? (
                                <div
                                    ref={catalogGroupRef}
                                    aria-label="Catalog items. Use Arrow Up and Arrow Down to change pages. Press 1 through 9 or 0 to choose an item on this page."
                                    className="mt-3 flex min-h-0 flex-1 flex-col"
                                    role="group"
                                    tabIndex={0}
                                >
                                    <div ref={listRef} className="min-h-0 flex-1 space-y-1.5 overflow-hidden">
                                        {pagedItems.map((item, index) => {
                                            const hotkey =
                                                index < 9 ? String(index + 1) : index === 9 ? '0' : undefined;
                                            const selected = index === selectedItemIndex;
                                            return (
                                                <button
                                                    key={`${item.kind}-${item.id}`}
                                                    ref={(element) => {
                                                        itemButtonRefs.current[index] = element;
                                                    }}
                                                    aria-keyshortcuts={hotkey ? ariaKeyShortcuts(hotkey) : undefined}
                                                    aria-pressed={selected}
                                                    className={`flex h-[52px] w-full shrink-0 items-center gap-3 rounded-xl border-2 px-4 text-left transition ${
                                                        selected
                                                            ? 'border-[#8bab69] bg-[#f3f8f2]'
                                                            : 'border-[#e1e7e1] bg-[#fbfcfb] hover:border-[#9dbb9e] hover:bg-[#f3f8f2]'
                                                    } ${focusRing}`}
                                                    disabled={orderLoading || !activeOrder}
                                                    onClick={() => openAddItem(item, index)}
                                                    onFocus={() => setSelectedItemIndex(index)}
                                                    type="button"
                                                >
                                                    {hotkey && <KeyTag value={hotkey} />}
                                                    <span className="min-w-0 flex-1">
                                                        <span className="block truncate text-sm font-semibold leading-5 text-[#29382f] sm:text-base">
                                                            {item.name}
                                                        </span>
                                                        <span className="mt-0.5 flex items-center gap-1.5">
                                                            <KindPill kind={item.kind} />
                                                            <IdPill id={item.id} />
                                                        </span>
                                                    </span>
                                                    <span className="shrink-0 text-sm font-bold tabular-nums text-[#315b45] sm:text-base">
                                                        {formatPrice(priceOf(item))}
                                                    </span>
                                                </button>
                                            );
                                        })}
                                    </div>
                                    <nav
                                        aria-label="Catalog pagination"
                                        className="mt-2 flex items-center justify-between"
                                    >
                                        <button
                                            aria-keyshortcuts={ariaKeyShortcuts('ArrowUp')}
                                            className={secondaryButton}
                                            disabled={catalogPage === 0}
                                            onClick={() => navigateCatalogPage(-1)}
                                            type="button"
                                        >
                                            <KeyLabel hotkey="ArrowUp">Previous</KeyLabel>
                                        </button>
                                        <span aria-live="polite" className="text-sm font-medium text-[#526258]">
                                            Page {catalogPage + 1} of {pageCount}
                                        </span>
                                        <button
                                            aria-keyshortcuts={ariaKeyShortcuts('ArrowDown')}
                                            className={secondaryButton}
                                            disabled={catalogPage >= pageCount - 1}
                                            onClick={() => navigateCatalogPage(1)}
                                            type="button"
                                        >
                                            <KeyLabel hotkey="ArrowDown">Next</KeyLabel>
                                        </button>
                                    </nav>
                                </div>
                            ) : (
                                <div className="grid flex-1 place-items-center py-12 text-center">
                                    <div>
                                        <span className="mx-auto grid size-14 place-items-center rounded-2xl bg-[#f0f4ef] text-2xl text-[#819187]">
                                            {loading ? '…' : '⌕'}
                                        </span>
                                        <h2 className="mt-4 text-base font-semibold text-[#35483d]">
                                            {search ? 'No matching items' : 'No items in this category'}
                                        </h2>
                                        <p className="mt-1 max-w-xs text-sm leading-6 text-[#849188]">
                                            {search
                                                ? 'Try another search term or choose a different category.'
                                                : 'Catalog items will appear here when they are available.'}
                                        </p>
                                    </div>
                                </div>
                            )}
                        </div>

                        <section
                            aria-label="Actions"
                            className={`${glassDark} rounded-3xl p-3 sm:p-4`}
                        >
                            <div className="flex flex-wrap items-center justify-between gap-3">
                                <div>
                                    <h2 className="text-sm font-bold text-white">Actions</h2>
                                    <p className="mt-1 text-xs text-white/75">
                                        Tap a tile or press the key shown on it
                                    </p>
                                </div>
                                <ActionLegend />
                            </div>
                            <ActionGrid actions={actions} hotkeysEnabled={hotkeysEnabled} />
                        </section>
                    </section>

                    <aside
                        className={`${glassPanel} flex min-h-[420px] flex-col rounded-3xl p-4 sm:p-5`}
                        aria-label="Current sale"
                    >
                        <div className="flex items-center justify-between border-b border-[#edf0ed] pb-4">
                            <div className="min-w-0">
                                <h2 className="flex items-center">
                                    <svg
                                        aria-hidden="true"
                                        className="size-12 text-[#173b32]"
                                        fill="none"
                                        stroke="currentColor"
                                        strokeLinecap="round"
                                        strokeLinejoin="round"
                                        strokeWidth="2"
                                        viewBox="0 0 24 24"
                                    >
                                        <path d="M3 9h18l-1.6 9.1a2 2 0 0 1-2 1.7H6.6a2 2 0 0 1-2-1.7L3 9Z" />
                                        <path d="M8 9l3-5M16 9l-3-5" />
                                        <path d="M10 13v3M14 13v3" />
                                    </svg>
                                    <span className="sr-only">Current sale</span>
                                </h2>
                                <p className="mt-1.5 flex min-w-0 items-center gap-2">
                                    {customer ? (
                                        <>
                                            <Pill className="bg-[#173b32] text-white">Customer</Pill>
                                            <span
                                                className="truncate text-base font-bold text-[#173b32]"
                                                title={customer.name}
                                            >
                                                {customer.name}
                                            </span>
                                        </>
                                    ) : (
                                        <Pill className="border border-dashed border-[#c9cfca] text-[#8a968e]">
                                            Walk-in
                                        </Pill>
                                    )}
                                </p>
                            </div>
                            <span className="grid size-10 shrink-0 place-items-center rounded-xl bg-[#edf3e9] text-sm font-bold text-[#55724d]">
                                {count}
                            </span>
                        </div>

                        {cart.length ? (
                            <>
                                <ul
    ref={cartListRef}
    className="mt-3 min-h-0 flex-1 overflow-hidden rounded-lg border border-[#e6e2d3] bg-[#fffef9] px-3 font-mono shadow-inner"
>
                                    {pagedCart.map((line, index) => {
                                        const cartIndex = cartPage * cartPageSize + index;
                                        const digit = index < 9 ? String(index + 1) : index === 9 ? '0' : undefined;
                                        return (
                                            <li
                                                key={`${line.kind}-${line.id}-${cartIndex}`}
                                                className="flex h-16 items-center gap-2 border-b border-dashed border-[#c9c4b0] last:border-b-0"
                                            >
                                                {digit && <ChordTag digit={digit} />}
                                                <div className="min-w-0 flex-1">
                                                    <p className="truncate text-sm font-bold uppercase leading-5 tracking-tight text-[#1f2420]">
                                                        {line.name}
                                                    </p>
                                                    <p className="mt-0.5 truncate text-xs uppercase tabular-nums text-[#6b6f66]">
                                                        {line.quantity} × {formatPrice(priceOf(line))}
                                                        {' · '}
                                                        {line.kind} #{line.id}
                                                        {line.staff
                                                            ? ` · ${line.staff}`
                                                            : line.kind === 'service'
                                                              ? ' · unassigned'
                                                              : ''}
                                                    </p>
                                                </div>
                                                <p className="shrink-0 text-sm font-bold tabular-nums text-[#1f2420]">
                                                    {formatPrice(priceOf(line) * line.quantity)}
                                                </p>
                                                <button
                                                    aria-keyshortcuts={digit ? `Delete+${digit}` : undefined}
                                                    aria-label={`Remove item ${cartIndex + 1}: ${line.name}`}
                                                    className={`grid size-10 shrink-0 place-items-center rounded-lg border border-[#dce4dd] text-lg font-semibold text-[#40564a] transition hover:bg-[#f0f5ef] ${focusRing}`}
                                                    onClick={() => removeCartItem(cartIndex)}
                                                    type="button"
                                                >
                                                    ×
                                                </button>
                                            </li>
                                        );
                                    })}
                                </ul>
                                <nav
                                    aria-label="Basket pagination"
                                    className="mt-2 flex items-center justify-between gap-2"
                                >
                                    <button
                                        aria-keyshortcuts={ariaKeyShortcuts('PageUp')}
                                        className={cartPagerButton}
                                        disabled={cartPage === 0}
                                        onClick={() => navigateCartPage(-1)}
                                        type="button"
                                    >
                                        <KeyLabel hotkey="PageUp">Prev</KeyLabel>
                                    </button>
                                    <span
                                        aria-live="polite"
                                        className="text-sm font-medium tabular-nums text-[#526258]"
                                    >
                                        {cartPage + 1} / {cartPageCount}
                                    </span>
                                    <button
                                        aria-keyshortcuts={ariaKeyShortcuts('PageDown')}
                                        className={cartPagerButton}
                                        disabled={cartPage >= cartPageCount - 1}
                                        onClick={() => navigateCartPage(1)}
                                        type="button"
                                    >
                                        <KeyLabel hotkey="PageDown">Next</KeyLabel>
                                    </button>
                                </nav>
                            </>
                        ) : (
                            <div className="grid flex-1 place-items-center py-10 text-center">
                                <div>
                                    <span className="mx-auto grid size-14 place-items-center rounded-2xl bg-[#f0f4ef] text-2xl text-[#819187]">
                                        +
                                    </span>
                                    <h3 className="mt-4 text-sm font-semibold text-[#35483d]">Your sale is empty</h3>
                                    <p className="mt-1 max-w-[220px] text-sm leading-6 text-[#849188]">
                                        Tap a product or service to add it to the sale.
                                    </p>
                                </div>
                            </div>
                        )}

                        <div className="mt-4 rounded-2xl border border-dashed border-[#c9c4b0] bg-[#fffef9] p-5 font-mono sm:p-6">
                            <div className="flex items-center justify-between text-sm font-medium text-[#58705c]">
                                <span>Subtotal</span>
                                <span className="tabular-nums">{formatPrice(total)}</span>
                            </div>
                            <div className="mt-3 flex items-end justify-between border-t-2 border-double border-[#9a957f] pt-4">
                                <span className="text-sm font-bold text-[#36513b]">Total due</span>
                                <span className="text-3xl font-bold tracking-tight tabular-nums text-[#244b34]">
                                    {formatPrice(total)}
                                </span>
                            </div>
                        </div>
                    </aside>
                </main>
            </div>

            {modal === 'customer' && (
                <CustomerModal
                    current={customer}
                    customers={customers}
                    onClose={closeModal}
                    onSelect={selectCustomer}
                />
            )}
            {modal === 'held' && (
                <HeldOrdersModal orders={held} hasCurrentSale={hasItems} onClose={closeModal} onOpen={openHeldOrder} />
            )}
            {modal === 'reprint' && (
                <ReprintReceiptsModal
                    checkouts={sales.filter((sale) => sale.status === 'completed')}
                    details={invoiceDetails}
                    detailLoading={invoiceDetailLoading}
                    staffs={staffs}
                    error={reprintError}
                    onClose={() => {
                        setReprintError(undefined);
                        closeModal();
                    }}
                    onSelect={reprintReceipt}
                    processingId={reprintProcessingId}
                />
            )}
            {modal === 'checkout' && (
                <CheckoutModal
                    adjustable={false}
                    customer={customer}
                    onClose={closeModal}
                    onConfirm={completeSale}
                    subtotal={total}
                    processing={checkoutProcessing}
                    error={checkoutError}
                />
            )}
            {modal === 'adjustment' && (
                <CheckoutModal
                    adjustable
                    customer={customer}
                    onClose={closeModal}
                    onConfirm={completeSale}
                    subtotal={total}
                    processing={checkoutProcessing}
                    error={checkoutError}
                />
            )}
            {modal === 'void-picker' && (
                <VoidInvoicePicker
                    invoices={voidableSales}
                    details={invoiceDetails}
                    detailLoading={invoiceDetailLoading}
                    staffs={staffs}
                    onClose={closeModal}
                    onSelect={(invoice) => {
                        setSelectedVoidInvoice(invoice);
                        setVoidError(undefined);
                        setModal('void-confirm');
                    }}
                />
            )}
            {modal === 'void-confirm' && selectedVoidInvoice && (
                <VoidInvoiceModal
                    invoice={selectedVoidInvoice}
                    processing={voidProcessing}
                    error={voidError}
                    onClose={() => {
                        setSelectedVoidInvoice(undefined);
                        setModal(null);
                    }}
                    onConfirm={voidInvoice}
                />
            )}
            {modal === 'commission-payout' && (
                <CommissionPayoutModal
                    staffs={staffs}
                    commissions={staffCommissions}
                    payouts={recentPayouts}
                    summaries={commissionSummaries}
                    staffLoading={staffLoading}
                    staffError={staffError}
                    commissionLoading={commissionLoading}
                    approvalProcessing={approvalProcessing}
                    payoutProcessing={payoutProcessing}
                    error={payoutError}
                    onClose={closeModal}
                    onStaffChange={loadStaffCommissions}
                    onApprove={approveCommissionPayouts}
                    onConfirm={generateCommissionPayout}
                    onReprint={reprintCommissionPayout}
                />
            )}
            {pendingItem && (
                <AddItemModal
                    item={pendingItem}
                    staffs={staffs}
                    staffLoading={staffLoading}
                    staffError={staffError}
                    onClose={() => setPendingItem(undefined)}
                    onConfirm={(staff) => confirmAddItem(pendingItem, staff)}
                />
            )}
        </>
    );
}
