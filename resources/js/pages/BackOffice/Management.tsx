import { useEffect, useMemo, useState, type FormEvent, type ReactNode } from 'react';

import { api, ApiError } from '../../api/client';
import type { PaginatedResponse } from '../../types/api';

type ManagementTab = 'customers' | 'invoices' | 'orders';
type InvoiceStatus = 'completed' | 'voided' | 'returned';
type InvoiceSort = 'created_at' | 'serial_number' | 'net_amount_payable' | 'status';
type SortDirection = 'asc' | 'desc';

interface CustomerRecord {
    id: number;
    nickname: string;
    created_at: string;
    updated_at: string;
}

interface InvoiceRecord {
    id: number;
    serial_number: string;
    customer_order_id: number | null;
    cashier_user_id: number;
    status: InvoiceStatus;
    gross_amount: number | string;
    vatable_sales: number | string;
    vat_amount: number | string;
    vat_exempt_sales: number | string;
    zero_rated_sales: number | string;
    total_discount_amount: number | string;
    net_amount_payable: number | string;
    created_at: string;
    updated_at: string;
}

interface OrderItemRecord {
    id: number;
    payable_type: string;
    payable_id: number;
    quantity: number;
}

interface OrderRecord {
    id: number;
    customer_id: number | null;
    cashier_user_id: number | null;
    is_held: boolean;
    remarks: string | null;
    created_at: string;
    updated_at: string;
    customer: CustomerRecord | null;
    items: OrderItemRecord[];
}

const PER_PAGE_OPTIONS = [10, 25, 50, 100];
const TABLE_CLASS = 'w-full min-w-[720px] text-left text-sm';
const CELL_CLASS = 'px-4 py-3.5 text-[#52665a] sm:px-5';
const HEADER_CLASS = 'whitespace-nowrap px-4 py-3 text-xs font-semibold uppercase tracking-wide text-[#849188] sm:px-5';

async function loadAllPages<T>(path: string, signal: AbortSignal): Promise<{ data: T[]; total: number }> {
    const data: T[] = [];
    let page = 1;
    let lastPage = 1;
    let total = 0;

    do {
        const response = await api.get<PaginatedResponse<T>>(`${path}?page=${page}&per_page=100`, signal);
        data.push(...response.data);
        total = response.total;
        lastPage = Math.max(response.last_page, 1);
        page += 1;
    } while (page <= lastPage && !signal.aborted);

    return { data, total };
}

function useRecords<T>(tab: ManagementTab, reloadKey = 0) {
    const [records, setRecords] = useState<T[]>([]);
    const [total, setTotal] = useState(0);
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState<string>();

    useEffect(() => {
        const controller = new AbortController();
        const endpoints: Record<ManagementTab, string> = {
            customers: '/customers',
            invoices: '/invoices',
            orders: '/orders',
        };

        setLoading(true);
        setError(undefined);
        void loadAllPages<T>(endpoints[tab], controller.signal)
            .then(({ data, total: count }) => {
                if (controller.signal.aborted) return;
                setRecords(data);
                setTotal(count);
            })
            .catch((requestError: unknown) => {
                if (controller.signal.aborted) return;
                setError(requestError instanceof ApiError ? requestError.message : 'Unable to load records.');
            })
            .finally(() => {
                if (!controller.signal.aborted) setLoading(false);
            });

        return () => controller.abort();
    }, [tab, reloadKey]);

    return { records, total, loading, error };
}

function formatDate(value: string) {
    const date = new Date(value);
    return Number.isNaN(date.getTime())
        ? '—'
        : new Intl.DateTimeFormat('en-PH', { dateStyle: 'medium', timeStyle: 'short' }).format(date);
}

function formatMoney(value: number | string) {
    const amount = Number(value);
    return Number.isFinite(amount)
        ? new Intl.NumberFormat('en-PH', { style: 'currency', currency: 'PHP' }).format(amount)
        : '—';
}

function Pagination({
    page,
    setPage,
    perPage,
    setPerPage,
    total,
}: {
    page: number;
    setPage: (page: number) => void;
    perPage: number;
    setPerPage: (perPage: number) => void;
    total: number;
}) {
    const lastPage = Math.max(1, Math.ceil(total / perPage));
    const first = total === 0 ? 0 : (page - 1) * perPage + 1;
    const last = Math.min(page * perPage, total);

    return (
        <div className="flex flex-col gap-3 border-t border-[#edf1ed] px-4 py-4 sm:flex-row sm:items-center sm:justify-between sm:px-5">
            <p className="text-xs text-[#849188]" aria-live="polite">
                Showing {first}–{last} of {total.toLocaleString()} matching records · Page {page} of {lastPage}
            </p>
            <div className="flex flex-wrap items-center gap-2">
                <label className="flex items-center gap-2 text-xs text-[#718078]">
                    Rows
                    <select
                        className="rounded-lg border border-[#dce4de] bg-white px-2 py-1.5 text-xs text-[#263a30]"
                        onChange={(event) => {
                            setPerPage(Number(event.target.value));
                            setPage(1);
                        }}
                        value={perPage}
                    >
                        {PER_PAGE_OPTIONS.map((size) => (
                            <option key={size} value={size}>
                                {size}
                            </option>
                        ))}
                    </select>
                </label>
                <button
                    className="rounded-lg border border-[#dce4de] px-3 py-2 text-xs font-semibold text-[#52665a] disabled:opacity-40"
                    disabled={page <= 1}
                    onClick={() => setPage(Math.max(1, page - 1))}
                    type="button"
                >
                    Previous
                </button>
                <button
                    className="rounded-lg border border-[#dce4de] px-3 py-2 text-xs font-semibold text-[#52665a] disabled:opacity-40"
                    disabled={page >= lastPage}
                    onClick={() => setPage(Math.min(lastPage, page + 1))}
                    type="button"
                >
                    Next
                </button>
            </div>
        </div>
    );
}

function RecordPanel({
    title,
    description,
    total,
    loading,
    error,
    children,
}: {
    title: string;
    description: string;
    total: number;
    loading: boolean;
    error?: string;
    children: ReactNode;
}) {
    return (
        <section className="mt-6 overflow-hidden rounded-2xl border border-[#e4ebe5] bg-white shadow-[0_6px_24px_rgba(27,55,40,0.03)]">
            <div className="flex flex-col gap-1 border-b border-[#edf1ed] px-5 py-4 sm:flex-row sm:items-center sm:justify-between sm:px-6">
                <div>
                    <h2 className="font-semibold text-[#263a30]">{title}</h2>
                    <p className="mt-1 text-xs text-[#8a968e]">{description}</p>
                </div>
                <span className="text-xs font-medium text-[#718078]" aria-live="polite">
                    {loading ? 'Loading…' : `${total.toLocaleString()} total`}
                </span>
            </div>
            {error && (
                <p
                    className="m-4 rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-800"
                    role="alert"
                >
                    {error}
                </p>
            )}
            {children}
        </section>
    );
}

export function CustomersTable() {
    const [reloadKey, setReloadKey] = useState(0);
    const { records, total, loading, error } = useRecords<CustomerRecord>('customers', reloadKey);
    const [search, setSearch] = useState('');
    const [newNickname, setNewNickname] = useState('');
    const [saving, setSaving] = useState(false);
    const [createError, setCreateError] = useState<string>();
    const [page, setPage] = useState(1);
    const [perPage, setPerPage] = useState(25);
    const filtered = useMemo(() => {
        const query = search.trim().toLocaleLowerCase();
        return records.filter(
            (customer) =>
                !query || customer.nickname.toLocaleLowerCase().includes(query) || String(customer.id).includes(query),
        );
    }, [records, search]);
    const rows = filtered.slice((page - 1) * perPage, page * perPage);

    useEffect(() => setPage(1), [search, perPage]);

    async function createCustomer(event: FormEvent<HTMLFormElement>) {
        event.preventDefault();
        const nickname = newNickname.trim();
        if (!nickname) {
            setCreateError('Enter a customer name.');
            return;
        }

        setSaving(true);
        setCreateError(undefined);
        try {
            await api.post<CustomerRecord>('/customers', { nickname });
            setNewNickname('');
            setReloadKey((value) => value + 1);
        } catch (requestError) {
            setCreateError(requestError instanceof ApiError ? requestError.message : 'Unable to save this customer.');
        } finally {
            setSaving(false);
        }
    }

    return (
        <RecordPanel
            description="Customer records available to authenticated roles."
            error={error}
            loading={loading}
            title="Customers"
            total={total}
        >
            <form
                className="flex flex-col gap-3 border-b border-[#edf1ed] bg-[#fbfcfb] px-4 py-4 sm:flex-row sm:items-end sm:px-5"
                onSubmit={createCustomer}
            >
                <label className="w-full sm:max-w-sm">
                    <span className="mb-1 block text-xs font-medium text-[#718078]">Add a customer</span>
                    <input
                        className="w-full rounded-xl border border-[#dce4de] bg-white px-4 py-2.5 text-sm text-[#263a30] outline-none focus:border-[#6c8b73] focus:ring-2 focus:ring-[#6c8b73]/20"
                        maxLength={255}
                        onChange={(event) => setNewNickname(event.target.value)}
                        placeholder="Customer name"
                        value={newNickname}
                    />
                </label>
                <button
                    className="rounded-xl bg-[#123b32] px-4 py-2.5 text-sm font-semibold text-white disabled:opacity-50"
                    disabled={saving}
                    type="submit"
                >
                    {saving ? 'Saving…' : 'Add customer'}
                </button>
                {createError && (
                    <p className="text-sm text-red-700" role="alert">
                        {createError}
                    </p>
                )}
            </form>
            <div className="flex flex-col gap-3 px-4 py-4 sm:flex-row sm:items-center sm:justify-between sm:px-5">
                <label className="w-full sm:max-w-sm">
                    <span className="sr-only">Search customers by name or ID</span>
                    <input
                        className="w-full rounded-xl border border-[#dce4de] bg-white px-4 py-2.5 text-sm text-[#263a30] outline-none focus:border-[#6c8b73] focus:ring-2 focus:ring-[#6c8b73]/20"
                        onChange={(event) => setSearch(event.target.value)}
                        placeholder="Filter by customer name or ID…"
                        type="search"
                        value={search}
                    />
                </label>
                <p className="text-xs text-[#849188]" aria-live="polite">
                    {filtered.length.toLocaleString()} matching · {total.toLocaleString()} total records
                </p>
            </div>
            <div className="overflow-x-auto">
                <table className={TABLE_CLASS}>
                    <thead className="bg-[#f8faf8]">
                        <tr>
                            <th className={HEADER_CLASS}>ID</th>
                            <th className={HEADER_CLASS}>Customer</th>
                            <th className={HEADER_CLASS}>Created</th>
                            <th className={HEADER_CLASS}>Last updated</th>
                        </tr>
                    </thead>
                    <tbody className="divide-y divide-[#edf1ed]">
                        {rows.map((customer) => (
                            <tr key={customer.id}>
                                <td className={CELL_CLASS}>#{customer.id}</td>
                                <td className={`${CELL_CLASS} font-medium text-[#263a30]`}>{customer.nickname}</td>
                                <td className={CELL_CLASS}>{formatDate(customer.created_at)}</td>
                                <td className={CELL_CLASS}>{formatDate(customer.updated_at)}</td>
                            </tr>
                        ))}
                        {!loading && rows.length === 0 && (
                            <tr>
                                <td className="px-5 py-10 text-center text-sm text-[#849188]" colSpan={4}>
                                    {search ? 'No customers match this filter.' : 'No customers found.'}
                                </td>
                            </tr>
                        )}
                    </tbody>
                </table>
            </div>
            <Pagination
                page={page}
                perPage={perPage}
                setPage={setPage}
                setPerPage={setPerPage}
                total={filtered.length}
            />
        </RecordPanel>
    );
}

const INVOICE_COLUMNS = [
    { key: 'status', label: 'Status' },
    { key: 'created_at', label: 'Issued at' },
    { key: 'cashier_user_id', label: 'Cashier ID' },
    { key: 'customer_order_id', label: 'Order ID' },
    { key: 'gross_amount', label: 'Gross' },
    { key: 'total_discount_amount', label: 'Discount' },
    { key: 'vatable_sales', label: 'Vatable sales' },
    { key: 'vat_amount', label: 'VAT' },
    { key: 'vat_exempt_sales', label: 'VAT exempt' },
    { key: 'zero_rated_sales', label: 'Zero-rated' },
    { key: 'updated_at', label: 'Updated at' },
] as const;
type InvoiceColumn = (typeof INVOICE_COLUMNS)[number]['key'];

const DEFAULT_INVOICE_COLUMNS: InvoiceColumn[] = [
    'created_at',
    'cashier_user_id',
    'customer_order_id',
    'gross_amount',
    'vat_amount',
];

export function InvoicesTable() {
    const { records, total, loading, error } = useRecords<InvoiceRecord>('invoices');
    const [search, setSearch] = useState('');
    const [status, setStatus] = useState<InvoiceStatus | 'all'>('all');
    const [dateFrom, setDateFrom] = useState('');
    const [dateTo, setDateTo] = useState('');
    const [minimum, setMinimum] = useState('');
    const [maximum, setMaximum] = useState('');
    const [sort, setSort] = useState<InvoiceSort>('created_at');
    const [direction, setDirection] = useState<SortDirection>('desc');
    const [visibleColumns, setVisibleColumns] = useState<InvoiceColumn[]>(DEFAULT_INVOICE_COLUMNS);
    const [page, setPage] = useState(1);
    const [perPage, setPerPage] = useState(25);
    const [expanded, setExpanded] = useState<number[]>([]);

    const filtered = useMemo(() => {
        const query = search.trim().toLocaleLowerCase();
        const min = minimum === '' ? undefined : Number(minimum);
        const max = maximum === '' ? undefined : Number(maximum);
        return records
            .filter((invoice) => {
                const amount = Number(invoice.net_amount_payable);
                const date = invoice.created_at.slice(0, 10);
                const searchable = [
                    invoice.serial_number,
                    invoice.status,
                    invoice.cashier_user_id,
                    invoice.customer_order_id ?? '',
                    invoice.id,
                ]
                    .join(' ')
                    .toLocaleLowerCase();
                return (
                    (!query || searchable.includes(query)) &&
                    (status === 'all' || invoice.status === status) &&
                    (!dateFrom || date >= dateFrom) &&
                    (!dateTo || date <= dateTo) &&
                    (min === undefined || amount >= min) &&
                    (max === undefined || amount <= max)
                );
            })
            .sort((left, right) => {
                let result = 0;
                if (sort === 'created_at') result = left.created_at.localeCompare(right.created_at);
                if (sort === 'serial_number')
                    result = left.serial_number.localeCompare(right.serial_number, undefined, { numeric: true });
                if (sort === 'status') result = left.status.localeCompare(right.status);
                if (sort === 'net_amount_payable') {
                    result = Number(left.net_amount_payable) - Number(right.net_amount_payable);
                }
                return direction === 'asc' ? result : -result;
            });
    }, [records, search, status, dateFrom, dateTo, minimum, maximum, sort, direction]);
    const rows = filtered.slice((page - 1) * perPage, page * perPage);
    const filteredNet = filtered.reduce((sum, invoice) => sum + Number(invoice.net_amount_payable || 0), 0);

    useEffect(() => setPage(1), [search, status, dateFrom, dateTo, minimum, maximum, perPage, sort, direction]);

    function toggleColumn(column: InvoiceColumn) {
        setVisibleColumns((current) =>
            current.includes(column) ? current.filter((value) => value !== column) : [...current, column],
        );
    }

    function toggleExpanded(id: number) {
        setExpanded((current) => (current.includes(id) ? current.filter((value) => value !== id) : [...current, id]));
    }

    return (
        <RecordPanel
            description="Finalized invoices are read-only; staff results are restricted to their own sales."
            error={error}
            loading={loading}
            title="Invoices"
            total={total}
        >
            <div className="grid gap-3 border-b border-[#edf1ed] px-4 py-4 sm:grid-cols-2 xl:grid-cols-4 sm:px-5">
                <label className="sm:col-span-2">
                    <span className="sr-only">Search invoices by serial, ID, cashier, or order</span>
                    <input
                        className="w-full rounded-xl border border-[#dce4de] bg-white px-4 py-2.5 text-sm text-[#263a30] outline-none focus:border-[#6c8b73] focus:ring-2 focus:ring-[#6c8b73]/20"
                        onChange={(event) => setSearch(event.target.value)}
                        placeholder="Search serial, invoice ID, cashier ID, or order ID…"
                        type="search"
                        value={search}
                    />
                </label>
                <label className="text-xs font-medium text-[#718078]">
                    Status
                    <select
                        className="mt-1 block w-full rounded-xl border border-[#dce4de] bg-white px-3 py-2.5 text-sm text-[#263a30]"
                        onChange={(event) => setStatus(event.target.value as InvoiceStatus | 'all')}
                        value={status}
                    >
                        <option value="all">All statuses</option>
                        <option value="completed">Completed</option>
                        <option value="voided">Voided</option>
                        <option value="returned">Returned</option>
                    </select>
                </label>
                <label className="text-xs font-medium text-[#718078]">
                    Sort by
                    <select
                        className="mt-1 block w-full rounded-xl border border-[#dce4de] bg-white px-3 py-2.5 text-sm text-[#263a30]"
                        onChange={(event) => setSort(event.target.value as InvoiceSort)}
                        value={sort}
                    >
                        <option value="created_at">Issue date</option>
                        <option value="serial_number">Serial number</option>
                        <option value="net_amount_payable">Net amount</option>
                        <option value="status">Status</option>
                    </select>
                </label>
                <label className="text-xs font-medium text-[#718078]">
                    From
                    <input
                        className="mt-1 block w-full rounded-xl border border-[#dce4de] bg-white px-3 py-2.5 text-sm text-[#263a30]"
                        onChange={(event) => setDateFrom(event.target.value)}
                        type="date"
                        value={dateFrom}
                    />
                </label>
                <label className="text-xs font-medium text-[#718078]">
                    Through
                    <input
                        className="mt-1 block w-full rounded-xl border border-[#dce4de] bg-white px-3 py-2.5 text-sm text-[#263a30]"
                        onChange={(event) => setDateTo(event.target.value)}
                        type="date"
                        value={dateTo}
                    />
                </label>
                <label className="text-xs font-medium text-[#718078]">
                    Minimum net amount
                    <input
                        className="mt-1 block w-full rounded-xl border border-[#dce4de] bg-white px-3 py-2.5 text-sm text-[#263a30]"
                        min="0"
                        onChange={(event) => setMinimum(event.target.value)}
                        step="0.01"
                        type="number"
                        value={minimum}
                    />
                </label>
                <label className="text-xs font-medium text-[#718078]">
                    Maximum net amount
                    <input
                        className="mt-1 block w-full rounded-xl border border-[#dce4de] bg-white px-3 py-2.5 text-sm text-[#263a30]"
                        min="0"
                        onChange={(event) => setMaximum(event.target.value)}
                        step="0.01"
                        type="number"
                        value={maximum}
                    />
                </label>
            </div>
            <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#edf1ed] px-4 py-3 sm:px-5">
                <p className="text-xs text-[#718078]" aria-live="polite">
                    {filtered.length.toLocaleString()} matching of {total.toLocaleString()} invoices · Filtered net
                    total <strong className="text-[#263a30]">{formatMoney(filteredNet)}</strong>
                </p>
                <div className="flex items-center gap-3">
                    <button
                        className="rounded-lg border border-[#dce4de] px-3 py-2 text-xs font-semibold text-[#52665a]"
                        onClick={() => setDirection((value) => (value === 'asc' ? 'desc' : 'asc'))}
                        type="button"
                    >
                        {direction === 'asc' ? 'Ascending' : 'Descending'}
                    </button>
                    <details className="relative">
                        <summary className="cursor-pointer rounded-lg border border-[#dce4de] px-3 py-2 text-xs font-semibold text-[#52665a]">
                            Columns ({visibleColumns.length + 1}/{INVOICE_COLUMNS.length + 1})
                        </summary>
                        <div className="absolute right-0 z-10 mt-2 w-52 rounded-xl border border-[#dce4de] bg-white p-3 shadow-xl">
                            <label className="flex items-center gap-2 py-1 text-xs text-[#52665a]">
                                <input checked disabled type="checkbox" />
                                Invoice serial
                            </label>
                            {INVOICE_COLUMNS.map((column) => (
                                <label className="flex items-center gap-2 py-1 text-xs text-[#52665a]" key={column.key}>
                                    <input
                                        checked={visibleColumns.includes(column.key)}
                                        onChange={() => toggleColumn(column.key)}
                                        type="checkbox"
                                    />
                                    {column.label}
                                </label>
                            ))}
                        </div>
                    </details>
                </div>
            </div>
            <div className="overflow-x-auto">
                <table className={TABLE_CLASS}>
                    <thead className="bg-[#f8faf8]">
                        <tr>
                            <th className={HEADER_CLASS}>Serial</th>
                            {INVOICE_COLUMNS.filter((column) => visibleColumns.includes(column.key)).map((column) => (
                                <th className={HEADER_CLASS} key={column.key}>
                                    {column.label}
                                </th>
                            ))}
                            <th className={HEADER_CLASS}>Details</th>
                        </tr>
                    </thead>
                    <tbody className="divide-y divide-[#edf1ed]">
                        {rows.map((invoice) => (
                            <FragmentRow
                                columns={visibleColumns}
                                invoice={invoice}
                                key={invoice.id}
                                onToggle={() => toggleExpanded(invoice.id)}
                                expanded={expanded.includes(invoice.id)}
                            />
                        ))}
                        {!loading && rows.length === 0 && (
                            <tr>
                                <td
                                    className="px-5 py-10 text-center text-sm text-[#849188]"
                                    colSpan={visibleColumns.length + 3}
                                >
                                    {total === 0 ? 'No invoices found.' : 'No invoices match these filters.'}
                                </td>
                            </tr>
                        )}
                    </tbody>
                </table>
            </div>
            <Pagination
                page={page}
                perPage={perPage}
                setPage={setPage}
                setPerPage={setPerPage}
                total={filtered.length}
            />
        </RecordPanel>
    );
}

function FragmentRow({
    invoice,
    columns,
    expanded,
    onToggle,
}: {
    invoice: InvoiceRecord;
    columns: InvoiceColumn[];
    expanded: boolean;
    onToggle: () => void;
}) {
    const values: Record<InvoiceColumn, ReactNode> = {
        status: invoice.status,
        created_at: formatDate(invoice.created_at),
        cashier_user_id: `#${invoice.cashier_user_id}`,
        customer_order_id: invoice.customer_order_id ? `#${invoice.customer_order_id}` : '—',
        gross_amount: formatMoney(invoice.gross_amount),
        total_discount_amount: formatMoney(invoice.total_discount_amount),
        vatable_sales: formatMoney(invoice.vatable_sales),
        vat_amount: formatMoney(invoice.vat_amount),
        vat_exempt_sales: formatMoney(invoice.vat_exempt_sales),
        zero_rated_sales: formatMoney(invoice.zero_rated_sales),
        updated_at: formatDate(invoice.updated_at),
    };

    return (
        <>
            <tr>
                <td className={`${CELL_CLASS} font-semibold tabular-nums text-[#263a30]`}>{invoice.serial_number}</td>
                {columns.map((column) => (
                    <td className={CELL_CLASS} key={column}>
                        {column === 'status' ? (
                            <span
                                className={`rounded-full px-2.5 py-1 text-xs font-semibold ${
                                    invoice.status === 'completed'
                                        ? 'bg-emerald-50 text-emerald-800'
                                        : invoice.status === 'voided'
                                          ? 'bg-red-50 text-red-800'
                                          : 'bg-amber-50 text-amber-800'
                                }`}
                            >
                                {invoice.status}
                            </span>
                        ) : (
                            values[column]
                        )}
                    </td>
                ))}
                <td className={CELL_CLASS}>
                    <button
                        aria-expanded={expanded}
                        className="font-semibold text-[#315b4c] hover:text-[#123b32]"
                        onClick={onToggle}
                        type="button"
                    >
                        {expanded ? 'Hide' : 'View'}
                    </button>
                </td>
            </tr>
            {expanded && (
                <tr className="bg-[#fbfcfb]">
                    <td className="px-5 py-4" colSpan={columns.length + 2}>
                        <dl className="grid gap-3 text-xs sm:grid-cols-3">
                            <div>
                                <dt className="text-[#849188]">Net amount payable</dt>
                                <dd className="mt-1 font-semibold text-[#263a30]">
                                    {formatMoney(invoice.net_amount_payable)}
                                </dd>
                            </div>
                            <div>
                                <dt className="text-[#849188]">VAT-exempt sales</dt>
                                <dd className="mt-1 font-medium text-[#52665a]">
                                    {formatMoney(invoice.vat_exempt_sales)}
                                </dd>
                            </div>
                            <div>
                                <dt className="text-[#849188]">Zero-rated sales</dt>
                                <dd className="mt-1 font-medium text-[#52665a]">
                                    {formatMoney(invoice.zero_rated_sales)}
                                </dd>
                            </div>
                        </dl>
                        <p className="mt-3 text-[11px] text-[#849188]">
                            Finalized invoices are immutable. Corrections must use the authorized adjustment workflow.
                        </p>
                    </td>
                </tr>
            )}
        </>
    );
}

export function OrdersTable() {
    const { records, total, loading, error } = useRecords<OrderRecord>('orders');
    const [search, setSearch] = useState('');
    const [heldFilter, setHeldFilter] = useState<'all' | 'held' | 'active'>('all');
    const [page, setPage] = useState(1);
    const [perPage, setPerPage] = useState(25);
    const filtered = useMemo(() => {
        const query = search.trim().toLocaleLowerCase();
        return records.filter((order) => {
            const lines = (order.items ?? []).map((item) => `${item.payable_type} ${item.payable_id}`).join(' ');
            const searchable = [
                order.id,
                order.customer?.nickname ?? '',
                order.remarks ?? '',
                lines,
                order.is_held ? 'held' : 'active',
            ]
                .join(' ')
                .toLocaleLowerCase();
            return (
                (!query || searchable.includes(query)) &&
                (heldFilter === 'all' || (heldFilter === 'held' ? order.is_held : !order.is_held))
            );
        });
    }, [records, search, heldFilter]);
    const rows = filtered.slice((page - 1) * perPage, page * perPage);

    useEffect(() => setPage(1), [search, heldFilter, perPage]);

    return (
        <RecordPanel
            description="Draft orders visible to your account; customer order APIs scope results to the signed-in user."
            error={error}
            loading={loading}
            title="Customer orders"
            total={total}
        >
            <div className="flex flex-col gap-3 px-4 py-4 sm:flex-row sm:items-center sm:justify-between sm:px-5">
                <label className="w-full sm:max-w-sm">
                    <span className="sr-only">Search customer orders</span>
                    <input
                        className="w-full rounded-xl border border-[#dce4de] bg-white px-4 py-2.5 text-sm text-[#263a30] outline-none focus:border-[#6c8b73] focus:ring-2 focus:ring-[#6c8b73]/20"
                        onChange={(event) => setSearch(event.target.value)}
                        placeholder="Search order, customer, note, or billable ID…"
                        type="search"
                        value={search}
                    />
                </label>
                <label className="flex items-center gap-2 text-xs font-medium text-[#718078]">
                    State
                    <select
                        className="rounded-lg border border-[#dce4de] bg-white px-3 py-2 text-xs text-[#263a30]"
                        onChange={(event) => setHeldFilter(event.target.value as 'all' | 'held' | 'active')}
                        value={heldFilter}
                    >
                        <option value="all">All orders</option>
                        <option value="active">Active</option>
                        <option value="held">Held</option>
                    </select>
                </label>
                <p className="text-xs text-[#849188]" aria-live="polite">
                    {filtered.length.toLocaleString()} matching · {total.toLocaleString()} total records
                </p>
            </div>
            <div className="overflow-x-auto">
                <table className={TABLE_CLASS}>
                    <thead className="bg-[#f8faf8]">
                        <tr>
                            <th className={HEADER_CLASS}>Order</th>
                            <th className={HEADER_CLASS}>Customer</th>
                            <th className={HEADER_CLASS}>State</th>
                            <th className={HEADER_CLASS}>Lines / units</th>
                            <th className={HEADER_CLASS}>Created</th>
                            <th className={HEADER_CLASS}>Items</th>
                        </tr>
                    </thead>
                    <tbody className="divide-y divide-[#edf1ed]">
                        {rows.map((order) => {
                            const items = order.items ?? [];
                            const units = items.reduce((sum, item) => sum + item.quantity, 0);
                            return (
                                <tr key={order.id}>
                                    <td className={`${CELL_CLASS} font-semibold text-[#263a30]`}>#{order.id}</td>
                                    <td className={CELL_CLASS}>{order.customer?.nickname ?? 'Walk-in'}</td>
                                    <td className={CELL_CLASS}>
                                        <span
                                            className={`rounded-full px-2.5 py-1 text-xs font-semibold ${
                                                order.is_held
                                                    ? 'bg-amber-50 text-amber-800'
                                                    : 'bg-emerald-50 text-emerald-800'
                                            }`}
                                        >
                                            {order.is_held ? 'Held' : 'Active'}
                                        </span>
                                    </td>
                                    <td className={CELL_CLASS}>
                                        {items.length} lines · {units} units
                                    </td>
                                    <td className={CELL_CLASS}>{formatDate(order.created_at)}</td>
                                    <td className={CELL_CLASS}>
                                        {items.length ? (
                                            <details>
                                                <summary className="cursor-pointer font-semibold text-[#315b4c]">
                                                    Show lines
                                                </summary>
                                                <ul className="mt-2 space-y-1 text-xs text-[#718078]">
                                                    {items.map((item) => (
                                                        <li key={item.id}>
                                                            {item.payable_type} #{item.payable_id} × {item.quantity}
                                                        </li>
                                                    ))}
                                                </ul>
                                            </details>
                                        ) : (
                                            '—'
                                        )}
                                    </td>
                                </tr>
                            );
                        })}
                        {!loading && rows.length === 0 && (
                            <tr>
                                <td className="px-5 py-10 text-center text-sm text-[#849188]" colSpan={6}>
                                    {search || heldFilter !== 'all'
                                        ? 'No customer orders match these filters.'
                                        : 'No open customer orders found.'}
                                </td>
                            </tr>
                        )}
                    </tbody>
                </table>
            </div>
            <Pagination
                page={page}
                perPage={perPage}
                setPage={setPage}
                setPerPage={setPerPage}
                total={filtered.length}
            />
        </RecordPanel>
    );
}

export default function Management({ tab }: { tab: ManagementTab }) {
    if (tab === 'customers') return <CustomersTable />;
    if (tab === 'invoices') return <InvoicesTable />;
    return <OrdersTable />;
}
