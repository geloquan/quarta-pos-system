import { Head, Link } from '@inertiajs/react';
import { type FormEvent, useEffect, useState } from 'react';

import { api, ApiError } from '../../api/client';
import ResponsiveDialog from '../../components/ResponsiveDialog';
import AppLayout from '../../layouts/AppLayout';
import type { PaginatedResponse } from '../../types/api';
import type { AuthProps } from '../../types/auth';

type BillableKind = 'product' | 'service' | 'service_package';
type VatType = 'vatable' | 'exempt' | 'zero_rated';
type BillableTab = { kind: BillableKind; label: string };

interface Billable {
    id: number;
    name: string;
    description: string | null;
    price: number | string;
    vat_type?: VatType;
    sc_pwd_eligible?: boolean;
    services?: ServiceChoice[];
}

interface ServiceChoice {
    id: number;
    name: string;
    price: number | string;
}

interface BillableForm {
    name: string;
    description: string;
    price: string;
    service_ids: number[];
    vat_type: VatType;
    sc_pwd_eligible: boolean;
}

const TABS: BillableTab[] = [
    { kind: 'product', label: 'Products' },
    { kind: 'service', label: 'Services' },
    { kind: 'service_package', label: 'Service packages' },
];

const EMPTY_FORM: BillableForm = {
    name: '',
    description: '',
    price: '',
    service_ids: [],
    vat_type: 'vatable',
    sc_pwd_eligible: false,
};

function getErrorMessage(error: unknown): string {
    return error instanceof ApiError ? error.message : 'The request could not be completed.';
}

export default function BillablesPage({ auth }: AuthProps) {
    const user = auth?.user;
    const isSuperAdmin = user?.role === 'super-admin';
    const [kind, setKind] = useState<BillableKind>('product');
    const [search, setSearch] = useState('');
    const [debouncedSearch, setDebouncedSearch] = useState('');
    const [page, setPage] = useState(1);
    const [reloadKey, setReloadKey] = useState(0);
    const [billables, setBillables] = useState<Billable[]>([]);
    const [lastPage, setLastPage] = useState(1);
    const [total, setTotal] = useState(0);
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState<string>();
    const [dialogOpen, setDialogOpen] = useState(false);
    const [editing, setEditing] = useState<Billable>();
    const [form, setForm] = useState<BillableForm>(EMPTY_FORM);
    const [saving, setSaving] = useState(false);
    const [availableServices, setAvailableServices] = useState<ServiceChoice[]>([]);
    const [servicesLoading, setServicesLoading] = useState(false);
    const [servicesError, setServicesError] = useState<string>();
    const [formError, setFormError] = useState<string>();
    const [deleting, setDeleting] = useState<Billable>();
    const [forceDelete, setForceDelete] = useState(false);
    const [deletingRequest, setDeletingRequest] = useState(false);
    const [deleteError, setDeleteError] = useState<string>();

    useEffect(() => {
        const timer = window.setTimeout(() => {
            setDebouncedSearch(search.trim());
            setPage(1);
        }, 250);
        return () => window.clearTimeout(timer);
    }, [search]);

    useEffect(() => {
        const controller = new AbortController();
        const params = new URLSearchParams({
            type: kind,
            page: String(page),
            per_page: '20',
        });
        if (debouncedSearch) params.set('search', debouncedSearch);

        setLoading(true);
        setError(undefined);
        api.get<PaginatedResponse<Billable>>(`/billables?${params.toString()}`, controller.signal)
            .then((response) => {
                setBillables(response.data);
                setLastPage(response.last_page);
                setTotal(response.total);
            })
            .catch((requestError: unknown) => {
                if (!controller.signal.aborted) setError(getErrorMessage(requestError));
            })
            .finally(() => {
                if (!controller.signal.aborted) setLoading(false);
            });

        return () => controller.abort();
    }, [kind, page, debouncedSearch, reloadKey]);

    useEffect(() => {
        if (!dialogOpen || kind !== 'service_package') return;

        const controller = new AbortController();
        async function loadServices() {
            setServicesLoading(true);
            setServicesError(undefined);
            try {
                const services: ServiceChoice[] = [];
                let currentPage = 1;
                let lastPage = 1;
                do {
                    const response = await api.get<PaginatedResponse<ServiceChoice>>(
                        `/billables?type=service&page=${currentPage}&per_page=100`,
                        controller.signal,
                    );
                    services.push(...response.data);
                    lastPage = response.last_page;
                    currentPage += 1;
                } while (currentPage <= lastPage && !controller.signal.aborted);
                if (!controller.signal.aborted) setAvailableServices(services);
            } catch (requestError: unknown) {
                if (!controller.signal.aborted) setServicesError(getErrorMessage(requestError));
            } finally {
                if (!controller.signal.aborted) setServicesLoading(false);
            }
        }

        void loadServices();
        return () => controller.abort();
    }, [dialogOpen, kind]);

    function changeKind(nextKind: BillableKind) {
        setKind(nextKind);
        setPage(1);
    }

    function beginCreate() {
        setEditing(undefined);
        setForm(EMPTY_FORM);
        setFormError(undefined);
        setDialogOpen(true);
    }

    function beginEdit(billable: Billable) {
        setEditing(billable);
        setForm({
            name: billable.name,
            description: billable.description ?? '',
            price: String(billable.price),
            service_ids: billable.services?.map((service) => service.id) ?? [],
            vat_type: billable.vat_type ?? 'vatable',
            sc_pwd_eligible: billable.sc_pwd_eligible ?? false,
        });
        setFormError(undefined);
        setDialogOpen(true);
    }

    async function saveBillable(event: FormEvent<HTMLFormElement>) {
        event.preventDefault();
        const price = Number(form.price);
        if (!Number.isFinite(price)) {
            setFormError('Enter a valid price.');
            return;
        }

        setSaving(true);
        setFormError(undefined);
        const payload = {
            type: kind,
            name: form.name.trim(),
            description: kind === 'product' ? form.description.trim() || null : form.description.trim(),
            price,
            ...(kind === 'service_package' ? { service_ids: form.service_ids } : {}),
            ...(kind === 'product' ? { vat_type: form.vat_type, sc_pwd_eligible: form.sc_pwd_eligible } : {}),
        };

        try {
            if (editing) {
                await api.patch<Billable>(`/billables/${editing.id}`, payload);
            } else {
                await api.post<Billable>('/billables', payload);
            }
            setDialogOpen(false);
            setReloadKey((value) => value + 1);
        } catch (requestError: unknown) {
            setFormError(getErrorMessage(requestError));
        } finally {
            setSaving(false);
        }
    }

    async function deleteBillable() {
        if (!deleting) return;
        setDeletingRequest(true);
        setDeleteError(undefined);
        try {
            await api.delete(`/billables/${deleting.id}`, { type: kind, force_delete: forceDelete });
            setDeleting(undefined);
            setForceDelete(false);
            setReloadKey((value) => value + 1);
        } catch (requestError: unknown) {
            setDeleteError(getErrorMessage(requestError));
        } finally {
            setDeletingRequest(false);
        }
    }

    const currentLabel = TABS.find((tab) => tab.kind === kind)?.label ?? 'Billables';
    const serviceOptions = Array.from(
        new Map([...availableServices, ...(editing?.services ?? [])].map((service) => [service.id, service])).values(),
    );

    return (
        <>
            <Head title="Billables" />
            <AppLayout currentPath="/bo/billables" user={user}>
                <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-end">
                    <div>
                        <p className="text-sm font-medium text-[#6c8b73]">BACK OFFICE</p>
                        <h1 className="mt-2 text-3xl font-semibold tracking-[-0.04em] text-[#172a24] sm:text-4xl">
                            Billables
                        </h1>
                        <p className="mt-2 text-sm text-[#73827b]">Manage products, services, and service packages.</p>
                    </div>
                    <button
                        className="rounded-xl bg-[#123b32] px-4 py-3 text-sm font-semibold text-white transition hover:bg-[#1c5144]"
                        onClick={beginCreate}
                        type="button"
                    >
                        Add {kind === 'service_package' ? 'service package' : kind}
                    </button>
                </div>

                <nav
                    aria-label="Back office sections"
                    className="mt-8 flex gap-1 overflow-x-auto border-b border-[#e4ebe5]"
                >
                    <Link
                        className="-mb-px whitespace-nowrap border-b-2 border-transparent px-4 py-3 text-sm font-medium text-[#73827b] hover:text-[#123b32]"
                        href="/bo"
                    >
                        Overview
                    </Link>
                    <Link
                        aria-current="page"
                        className="-mb-px whitespace-nowrap border-b-2 border-[#123b32] px-4 py-3 text-sm font-semibold text-[#123b32]"
                        href="/bo/billables"
                    >
                        Billables
                    </Link>
                    <Link
                        className="-mb-px whitespace-nowrap border-b-2 border-transparent px-4 py-3 text-sm font-medium text-[#73827b] hover:text-[#123b32]"
                        href="/bo/staffs"
                    >
                        Staff Manage
                    </Link>
                    <Link
                        className="-mb-px whitespace-nowrap border-b-2 border-transparent px-4 py-3 text-sm font-medium text-[#73827b] hover:text-[#123b32]"
                        href="/bo/users"
                    >
                        User Manage
                    </Link>
                </nav>

                <div className="mt-7 flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
                    <div className="flex gap-2 overflow-x-auto" aria-label="Billable types">
                        {TABS.map((tab) => (
                            <button
                                key={tab.kind}
                                aria-pressed={kind === tab.kind}
                                className={`whitespace-nowrap rounded-full px-4 py-2 text-sm font-semibold transition ${
                                    kind === tab.kind
                                        ? 'bg-[#123b32] text-white'
                                        : 'border border-[#dce4de] bg-white text-[#52665a] hover:bg-[#f1f5ef]'
                                }`}
                                onClick={() => changeKind(tab.kind)}
                                type="button"
                            >
                                {tab.label}
                            </button>
                        ))}
                    </div>
                    <label className="w-full sm:max-w-sm">
                        <span className="sr-only">Search {currentLabel.toLowerCase()}</span>
                        <input
                            className="w-full rounded-xl border border-[#dce4de] bg-white px-4 py-3 text-sm text-[#263a30] outline-none focus:border-[#6c8b73] focus:ring-2 focus:ring-[#6c8b73]/20"
                            maxLength={255}
                            onChange={(event) => setSearch(event.target.value)}
                            placeholder={`Search ${currentLabel.toLowerCase()}...`}
                            type="search"
                            value={search}
                        />
                    </label>
                </div>

                {error && (
                    <p
                        role="alert"
                        className="mt-5 rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-800"
                    >
                        {error}
                    </p>
                )}

                <section className="mt-5 overflow-hidden rounded-2xl border border-[#e4ebe5] bg-white shadow-[0_6px_24px_rgba(27,55,40,0.03)]">
                    <div className="flex items-center justify-between border-b border-[#edf1ed] px-5 py-4 sm:px-6">
                        <div>
                            <h2 className="font-semibold text-[#263a30]">{currentLabel}</h2>
                            <p className="mt-1 text-xs text-[#8a968e]">{total} current records</p>
                        </div>
                        {loading && <span className="text-xs text-[#849188]">Loading...</span>}
                    </div>
                    <div className="overflow-x-auto">
                        <table className="w-full min-w-[640px] text-left text-sm">
                            <thead className="bg-[#f8faf8] text-xs uppercase tracking-wide text-[#849188]">
                                <tr>
                                    <th className="px-5 py-3 font-semibold sm:px-6">Name</th>
                                    <th className="px-5 py-3 font-semibold sm:px-6">Description</th>
                                    <th className="px-5 py-3 font-semibold sm:px-6">Price</th>
                                    {kind === 'product' && (
                                        <th className="px-5 py-3 font-semibold sm:px-6">Tax / eligibility</th>
                                    )}
                                    <th className="px-5 py-3 text-right font-semibold sm:px-6">Actions</th>
                                </tr>
                            </thead>
                            <tbody className="divide-y divide-[#edf1ed]">
                                {!loading && billables.length === 0 ? (
                                    <tr>
                                        <td
                                            className="px-6 py-10 text-center text-sm text-[#849188]"
                                            colSpan={kind === 'product' ? 5 : 4}
                                        >
                                            {debouncedSearch
                                                ? 'No matching billables found.'
                                                : `No ${currentLabel.toLowerCase()} yet.`}
                                        </td>
                                    </tr>
                                ) : (
                                    billables.map((billable) => (
                                        <tr key={billable.id} className="text-[#52665a]">
                                            <td className="px-5 py-4 font-medium text-[#263a30] sm:px-6">
                                                {billable.name}
                                            </td>
                                            <td className="max-w-xs truncate px-5 py-4 sm:px-6">
                                                {billable.description || '—'}
                                            </td>
                                            <td className="px-5 py-4 tabular-nums sm:px-6">
                                                ₱{Number(billable.price).toFixed(2)}
                                            </td>
                                            {kind === 'product' && (
                                                <td className="px-5 py-4 sm:px-6">
                                                    {billable.vat_type ?? '—'} ·{' '}
                                                    {billable.sc_pwd_eligible ? 'SC/PWD eligible' : 'Not eligible'}
                                                </td>
                                            )}
                                            <td className="px-5 py-4 sm:px-6">
                                                <div className="flex justify-end gap-3">
                                                    <button
                                                        className="font-semibold text-[#315b4c] hover:text-[#123b32]"
                                                        onClick={() => beginEdit(billable)}
                                                        type="button"
                                                    >
                                                        Edit
                                                    </button>
                                                    <button
                                                        className="font-semibold text-red-700 hover:text-red-900"
                                                        onClick={() => {
                                                            setDeleting(billable);
                                                            setForceDelete(false);
                                                            setDeleteError(undefined);
                                                        }}
                                                        type="button"
                                                    >
                                                        Delete
                                                    </button>
                                                </div>
                                            </td>
                                        </tr>
                                    ))
                                )}
                            </tbody>
                        </table>
                    </div>
                    <div className="flex items-center justify-between border-t border-[#edf1ed] px-5 py-4 sm:px-6">
                        <p className="text-xs text-[#849188]">
                            Page {page} of {lastPage}
                        </p>
                        <div className="flex gap-2">
                            <button
                                className="rounded-lg border border-[#dce4de] px-3 py-2 text-xs font-semibold text-[#52665a] disabled:opacity-40"
                                disabled={page <= 1 || loading}
                                onClick={() => setPage((value) => Math.max(1, value - 1))}
                                type="button"
                            >
                                Previous
                            </button>
                            <button
                                className="rounded-lg border border-[#dce4de] px-3 py-2 text-xs font-semibold text-[#52665a] disabled:opacity-40"
                                disabled={page >= lastPage || loading}
                                onClick={() => setPage((value) => Math.min(lastPage, value + 1))}
                                type="button"
                            >
                                Next
                            </button>
                        </div>
                    </div>
                </section>
            </AppLayout>

            <ResponsiveDialog
                open={dialogOpen}
                onClose={() => {
                    if (!saving) setDialogOpen(false);
                }}
                title={`${editing ? 'Edit' : 'Add'} ${kind === 'service_package' ? 'service package' : kind}`}
            >
                <form className="space-y-4 py-5" onSubmit={saveBillable}>
                    {editing && (
                        <p className="rounded-lg bg-[#f1f5ef] px-3 py-2 text-sm text-[#52665a]">
                            Saving creates a new current version and preserves this record in history.
                        </p>
                    )}
                    <label className="block text-sm font-medium text-[#52665a]">
                        Name
                        <input
                            autoComplete="off"
                            className="mt-1.5 w-full rounded-xl border border-[#dce4de] px-3 py-2.5 text-[#263a30] outline-none focus:border-[#6c8b73] focus:ring-2 focus:ring-[#6c8b73]/20"
                            maxLength={255}
                            onChange={(event) => setForm((value) => ({ ...value, name: event.target.value }))}
                            required
                            value={form.name}
                        />
                    </label>
                    <label className="block text-sm font-medium text-[#52665a]">
                        Description{kind === 'product' ? ' (optional)' : ''}
                        <textarea
                            className="mt-1.5 w-full rounded-xl border border-[#dce4de] px-3 py-2.5 text-[#263a30] outline-none focus:border-[#6c8b73] focus:ring-2 focus:ring-[#6c8b73]/20"
                            maxLength={255}
                            onChange={(event) => setForm((value) => ({ ...value, description: event.target.value }))}
                            required={kind !== 'product'}
                            rows={3}
                            value={form.description}
                        />
                    </label>
                    <label className="block text-sm font-medium text-[#52665a]">
                        Price
                        <input
                            className="mt-1.5 w-full rounded-xl border border-[#dce4de] px-3 py-2.5 text-[#263a30] outline-none focus:border-[#6c8b73] focus:ring-2 focus:ring-[#6c8b73]/20"
                            min="0"
                            onChange={(event) => setForm((value) => ({ ...value, price: event.target.value }))}
                            required
                            step="0.01"
                            type="number"
                            value={form.price}
                        />
                    </label>
                    {kind === 'service_package' && (
                        <fieldset className="space-y-2">
                            <legend className="text-sm font-medium text-[#52665a]">
                                Included services ({form.service_ids.length} selected)
                            </legend>
                            <p className="text-xs text-[#849188]">Select at least three services for this package.</p>
                            {servicesLoading ? (
                                <p className="text-sm text-[#849188]">Loading services...</p>
                            ) : servicesError ? (
                                <p role="alert" className="text-sm text-red-700">
                                    {servicesError}
                                </p>
                            ) : serviceOptions.length === 0 ? (
                                <p className="text-sm text-[#849188]">No services are available to add.</p>
                            ) : (
                                <div className="max-h-48 space-y-2 overflow-y-auto rounded-xl border border-[#dce4de] p-3">
                                    {serviceOptions.map((service) => (
                                        <label
                                            key={service.id}
                                            className="flex items-center justify-between gap-3 text-sm text-[#52665a]"
                                        >
                                            <span className="flex items-center gap-2">
                                                <input
                                                    checked={form.service_ids.includes(service.id)}
                                                    onChange={(event) =>
                                                        setForm((value) => ({
                                                            ...value,
                                                            service_ids: event.target.checked
                                                                ? [...value.service_ids, service.id]
                                                                : value.service_ids.filter((id) => id !== service.id),
                                                        }))
                                                    }
                                                    type="checkbox"
                                                />
                                                {service.name}
                                            </span>
                                            <span className="tabular-nums">₱{Number(service.price).toFixed(2)}</span>
                                        </label>
                                    ))}
                                </div>
                            )}
                        </fieldset>
                    )}
                    {kind === 'product' && (
                        <>
                            <label className="block text-sm font-medium text-[#52665a]">
                                VAT type
                                <select
                                    className="mt-1.5 w-full rounded-xl border border-[#dce4de] px-3 py-2.5 text-[#263a30] outline-none focus:border-[#6c8b73] focus:ring-2 focus:ring-[#6c8b73]/20"
                                    onChange={(event) => {
                                        const vatType = event.target.value;
                                        if (vatType === 'vatable' || vatType === 'exempt' || vatType === 'zero_rated') {
                                            setForm((value) => ({ ...value, vat_type: vatType }));
                                        }
                                    }}
                                    required
                                    value={form.vat_type}
                                >
                                    <option value="vatable">Vatable</option>
                                    <option value="exempt">Exempt</option>
                                    <option value="zero_rated">Zero-rated</option>
                                </select>
                            </label>
                            <label className="flex items-center gap-2 text-sm text-[#52665a]">
                                <input
                                    checked={form.sc_pwd_eligible}
                                    onChange={(event) =>
                                        setForm((value) => ({ ...value, sc_pwd_eligible: event.target.checked }))
                                    }
                                    type="checkbox"
                                />
                                Senior citizen / PWD eligible
                            </label>
                        </>
                    )}
                    {formError && (
                        <p role="alert" className="rounded-lg bg-red-50 px-3 py-2 text-sm text-red-700">
                            {formError}
                        </p>
                    )}
                    <div className="flex justify-end gap-2 border-t border-[#edf1ed] pt-4">
                        <button
                            className="rounded-lg border border-[#dce4de] px-4 py-2.5 text-sm font-semibold text-[#52665a]"
                            disabled={saving}
                            onClick={() => setDialogOpen(false)}
                            type="button"
                        >
                            Cancel
                        </button>
                        <button
                            className="rounded-lg bg-[#123b32] px-4 py-2.5 text-sm font-semibold text-white disabled:opacity-50"
                            disabled={saving || (kind === 'service_package' && form.service_ids.length < 3)}
                            type="submit"
                        >
                            {saving ? 'Saving...' : editing ? 'Save changes' : 'Create'}
                        </button>
                    </div>
                </form>
            </ResponsiveDialog>

            <ResponsiveDialog
                open={deleting !== undefined}
                onClose={() => {
                    if (!deletingRequest) setDeleting(undefined);
                }}
                title="Delete billable"
            >
                <div className="space-y-4 py-5">
                    <p className="text-sm leading-6 text-[#52665a]">
                        {forceDelete ? (
                            'Permanently remove this record and its retained history?'
                        ) : (
                            <>
                                Delete <span className="font-semibold text-[#263a30]">{deleting?.name}</span>? This
                                removes it from the current catalog while retaining its history.
                            </>
                        )}
                    </p>
                    {isSuperAdmin && (
                        <label className="flex items-start gap-2 rounded-xl border border-red-200 bg-red-50 p-3 text-sm text-red-800">
                            <input
                                checked={forceDelete}
                                onChange={(event) => setForceDelete(event.target.checked)}
                                type="checkbox"
                            />
                            <span>
                                Permanently force delete this record. This action cannot be undone and is restricted to
                                super-admins.
                            </span>
                        </label>
                    )}
                    {deleteError && (
                        <p role="alert" className="rounded-lg bg-red-50 px-3 py-2 text-sm text-red-700">
                            {deleteError}
                        </p>
                    )}
                    <div className="flex justify-end gap-2 border-t border-[#edf1ed] pt-4">
                        <button
                            className="rounded-lg border border-[#dce4de] px-4 py-2.5 text-sm font-semibold text-[#52665a]"
                            disabled={deletingRequest}
                            onClick={() => setDeleting(undefined)}
                            type="button"
                        >
                            Cancel
                        </button>
                        <button
                            className="rounded-lg bg-red-700 px-4 py-2.5 text-sm font-semibold text-white disabled:opacity-50"
                            disabled={deletingRequest}
                            onClick={deleteBillable}
                            type="button"
                        >
                            {deletingRequest ? 'Deleting...' : forceDelete ? 'Force delete' : 'Delete'}
                        </button>
                    </div>
                </div>
            </ResponsiveDialog>
        </>
    );
}
