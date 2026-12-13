import {Head, Link} from '@inertiajs/react';
import {type FormEvent, useEffect, useMemo, useState} from 'react';

import {api, ApiError} from '../../api/client';
import ResponsiveDialog from '../../components/ResponsiveDialog';
import AppLayout from '../../layouts/AppLayout';
import type {PaginatedResponse} from '../../types/api';
import type {AuthProps} from '../../types/auth';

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

interface StaffChoice {
  id: number;
  name: string;
}

type CommissionType = 'percentage' | 'fixed';

interface CommissionRuleForm {
  commission_type: CommissionType;
  commission_value: string;
  staff_id: string;
}

interface CommissionRule {
  id: number;
  billable_type: string;
  billable_id: number;
  staff_id: number | null;
  previous_id: number | null;
  version: number;
  is_current: boolean;
  commission_type: CommissionType;
  commission_value: number | string;
  is_active: boolean;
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
  commission_rules: CommissionRuleForm[];
}

const TABS: BillableTab[] = [
  {kind: 'product', label: 'Products'},
  {kind: 'service', label: 'Services'},
  {kind: 'service_package', label: 'Service packages'},
];

const EMPTY_FORM: BillableForm = {
  name: '',
  description: '',
  price: '',
  service_ids: [],
  vat_type: 'vatable',
  sc_pwd_eligible: false,
  commission_rules: [],
};

function getErrorMessage(error: unknown): string {
  return error instanceof ApiError ? error.message : 'The request could not be completed.';
}

const VAT_OPTIONS: { value: VatType; label: string }[] = [
  {value: 'vatable', label: 'Vatable'},
  {value: 'exempt', label: 'Exempt'},
  {value: 'zero_rated', label: 'Zero-rated'},
];

function formatPeso(amount: number): string {
  return `₱${amount.toLocaleString('en-PH', {minimumFractionDigits: 2, maximumFractionDigits: 2})}`;
}

function Toggle({
                  checked,
                  onChange,
                  label,
                  description,
                  danger = false,
                }: {
  checked: boolean;
  onChange: (next: boolean) => void;
  label: string;
  description?: string;
  danger?: boolean;
}) {
  return (
    <button
      aria-checked={checked}
      className={`flex w-full items-start gap-3 rounded-xl border p-3 text-left transition ${
        danger
          ? 'border-red-200 bg-red-50 text-red-800'
          : 'border-[#dce4de] bg-white text-[#52665a] hover:bg-[#f8faf8]'
      }`}
      onClick={() => onChange(!checked)}
      role="switch"
      type="button"
    >
            <span
              className={`relative mt-0.5 h-5 w-9 shrink-0 rounded-full transition ${
                checked ? (danger ? 'bg-red-700' : 'bg-[#123b32]') : 'bg-[#cfd8d2]'
              }`}
            >
                <span
                  className={`absolute top-0.5 h-4 w-4 rounded-full bg-white shadow transition-all ${
                    checked ? 'left-[18px]' : 'left-0.5'
                  }`}
                />
            </span>
      <span className="text-sm">
                <span className="block font-medium">{label}</span>
        {description && <span className="mt-0.5 block text-xs opacity-80">{description}</span>}
            </span>
    </button>
  );
}

export default function BillablesPage({auth}: AuthProps) {
  const user = auth?.user;
  const isSuperAdmin = user?.role === 'super-admin';
  const canManageBillables = user?.role === 'admin' || isSuperAdmin;
  const [kind, setKind] = useState<BillableKind>('product');
  const [search, setSearch] = useState('');
  const [debouncedSearch, setDebouncedSearch] = useState('');
  const [page, setPage] = useState(1);
  const [perPage, setPerPage] = useState(20);
  const [reloadKey, setReloadKey] = useState(0);
  const [billables, setBillables] = useState<Billable[]>([]);
  const [total, setTotal] = useState(0);
  const [minimumPrice, setMinimumPrice] = useState('');
  const [maximumPrice, setMaximumPrice] = useState('');
  const [vatFilter, setVatFilter] = useState<VatType | 'all'>('all');
  const [eligibilityFilter, setEligibilityFilter] = useState<'all' | 'eligible' | 'not_eligible'>('all');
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
  const [staffOptions, setStaffOptions] = useState<StaffChoice[]>([]);
  const [commissionRules, setCommissionRules] = useState<CommissionRule[]>([]);
  const [commissionLoading, setCommissionLoading] = useState(false);
  const [commissionError, setCommissionError] = useState<string>();
  const [discountMode, setDiscountMode] = useState<'percent' | 'fixed'>('percent');
  const [discountInput, setDiscountInput] = useState('');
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
    setLoading(true);
    setError(undefined);

    async function loadMatchingBillables() {
      try {
        const records: Billable[] = [];
        let currentPage = 1;
        let lastPage = 1;
        let recordCount = 0;
        do {
          const params = new URLSearchParams({
            type: kind,
            page: String(currentPage),
            per_page: '100',
          });
          if (debouncedSearch) params.set('search', debouncedSearch);
          const response = await api.get<PaginatedResponse<Billable>>(
            `/billables?${params.toString()}`,
            controller.signal,
          );
          records.push(...response.data);
          lastPage = Math.max(response.last_page, 1);
          recordCount = response.total;
          currentPage += 1;
        } while (currentPage <= lastPage && !controller.signal.aborted);

        if (!controller.signal.aborted) {
          setBillables(records);
          setTotal(recordCount);
        }
      } catch (requestError) {
        if (!controller.signal.aborted) setError(getErrorMessage(requestError));
      } finally {
        if (!controller.signal.aborted) setLoading(false);
      }
    }

    void loadMatchingBillables();

    return () => controller.abort();
  }, [kind, debouncedSearch, reloadKey]);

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

  useEffect(() => {
    if (!dialogOpen || kind !== 'service') return;

    const controller = new AbortController();
    setCommissionLoading(true);
    setCommissionError(undefined);

    async function loadCommissionOptions() {
      try {
        const staffResponse = await api.get<PaginatedResponse<StaffChoice>>(
          '/staffs?page=1&per_page=100',
          controller.signal,
        );
        let rules: CommissionRule[] = [];
        if (editing) {
          rules = await api.get<CommissionRule[]>(
            `/billables/${editing.id}/commission-rules`,
            controller.signal,
          );
        }
        if (controller.signal.aborted) return;
        setStaffOptions(staffResponse.data);
        setCommissionRules(rules);
        const currentRules = rules.filter((rule) => rule.is_current);
        if (currentRules.length > 0) {
          setForm((value) => ({
            ...value,
            commission_rules: currentRules.map((rule) => ({
              commission_type: rule.commission_type,
              commission_value: String(rule.commission_value),
              staff_id: rule.staff_id == null ? '' : String(rule.staff_id),
            })),
          }));
        }
      } catch (requestError: unknown) {
        if (!controller.signal.aborted) setCommissionError(getErrorMessage(requestError));
      } finally {
        if (!controller.signal.aborted) setCommissionLoading(false);
      }
    }

    void loadCommissionOptions();
    return () => controller.abort();
  }, [dialogOpen, kind, editing]);

  function changeKind(nextKind: BillableKind) {
    setKind(nextKind);
    setPage(1);
    setVatFilter('all');
    setEligibilityFilter('all');
    setMinimumPrice('');
    setMaximumPrice('');
  }

  function beginCreate() {
    setEditing(undefined);
    setForm(EMPTY_FORM);
    setDiscountInput('');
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
      commission_rules: [],
    });
    setDiscountInput('');
    setFormError(undefined);
    setDialogOpen(true);
  }

  function updateCommissionRule(index: number, changes: Partial<CommissionRuleForm>) {
    setForm((value) => ({
      ...value,
      commission_rules: value.commission_rules.map((rule, ruleIndex) =>
        ruleIndex === index ? {...rule, ...changes} : rule,
      ),
    }));
  }

  function addDefaultCommissionRule() {
    setForm((value) => ({
      ...value,
      commission_rules: [
        ...value.commission_rules,
        {commission_type: 'percentage', commission_value: '0', staff_id: ''},
      ],
    }));
  }

  function addStaffCommissionRule() {
    setForm((value) => {
      const assignedStaff = new Set(value.commission_rules.map((rule) => rule.staff_id));
      const nextStaff = staffOptions.find((staff) => !assignedStaff.has(String(staff.id)));
      return {
        ...value,
        commission_rules: [
          ...value.commission_rules,
          {
            commission_type: 'percentage',
            commission_value: '0',
            staff_id: nextStaff ? String(nextStaff.id) : '',
          },
        ],
      };
    });
  }

  function removeCommissionRule(index: number) {
    setForm((value) => ({
      ...value,
      commission_rules: value.commission_rules.filter((_, ruleIndex) => ruleIndex !== index),
    }));
  }

  async function saveBillable(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const price = Number(form.price);
    if (!Number.isFinite(price)) {
      setFormError('Enter a valid price.');
      return;
    }
    if (kind === 'service') {
      const duplicateScopes = form.commission_rules.some(
        (rule, index) =>
          form.commission_rules.slice(index + 1).some((other) => other.staff_id === rule.staff_id),
      );
      if (duplicateScopes) {
        setFormError('Each staff member can have only one commission rule, and there can be only one default rule.');
        return;
      }
      if (form.commission_rules.some((rule) => !Number.isFinite(Number(rule.commission_value)))) {
        setFormError('Enter a valid value for every commission rule.');
        return;
      }
    }

    setSaving(true);
    setFormError(undefined);
    const payload = {
      type: kind,
      name: form.name.trim(),
      description: kind === 'product' ? form.description.trim() || null : form.description.trim(),
      price,
      ...(kind === 'service_package' ? {service_ids: form.service_ids} : {}),
      ...(kind === 'product' ? {vat_type: form.vat_type, sc_pwd_eligible: form.sc_pwd_eligible} : {}),
      ...(kind === 'service'
        ? {
            commission_rules: form.commission_rules.map((rule) => ({
              commission_type: rule.commission_type,
              commission_value: Number(rule.commission_value),
              staff_id: rule.staff_id ? Number(rule.staff_id) : null,
            })),
          }
        : {}),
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
      await api.delete(`/billables/${deleting.id}`, {type: kind, force_delete: forceDelete});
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
  const selectedServices = serviceOptions.filter((service) => form.service_ids.includes(service.id));
  const servicesTotal = selectedServices.reduce((sum, service) => sum + Number(service.price), 0);
  const packagePrice = Number(form.price) || 0;
  const discountAmount = servicesTotal - packagePrice;
  const discountPercent = servicesTotal > 0 ? (discountAmount / servicesTotal) * 100 : 0;
  const defaultCommissionRule = form.commission_rules.find((rule) => rule.staff_id === '');
  const defaultCommissionRuleIndex = form.commission_rules.findIndex((rule) => rule.staff_id === '');
  const staffCommissionRules = form.commission_rules
    .map((rule, index) => ({rule, index}))
    .filter(({rule}) => rule.staff_id !== '');
  const matchingBillables = useMemo(() => {
    const minimum = minimumPrice === '' ? undefined : Number(minimumPrice);
    const maximum = maximumPrice === '' ? undefined : Number(maximumPrice);
    return billables.filter((billable) => {
      const price = Number(billable.price);
      return (
        (minimum === undefined || price >= minimum) &&
        (maximum === undefined || price <= maximum) &&
        (kind !== 'product' || vatFilter === 'all' || billable.vat_type === vatFilter) &&
        (kind !== 'product' ||
          eligibilityFilter === 'all' ||
          billable.sc_pwd_eligible === (eligibilityFilter === 'eligible'))
      );
    });
  }, [billables, minimumPrice, maximumPrice, kind, vatFilter, eligibilityFilter]);
  const lastPage = Math.max(1, Math.ceil(matchingBillables.length / perPage));
  const visibleBillables = matchingBillables.slice((page - 1) * perPage, page * perPage);

  useEffect(() => {
    setPage((current) => Math.min(current, lastPage));
  }, [lastPage]);

  useEffect(() => {
    setPage(1);
  }, [minimumPrice, maximumPrice, vatFilter, eligibilityFilter, perPage]);

  function adjustPrice(delta: number) {
    setForm((value) => {
      const next = Math.max(0, (Number(value.price) || 0) + delta);
      return {...value, price: String(Math.round(next * 100) / 100)};
    });
  }

  function applyDiscount(mode: 'percent' | 'fixed', amount: number) {
    if (servicesTotal <= 0 || !Number.isFinite(amount) || amount < 0) return;
    const next =
      mode === 'percent'
        ? servicesTotal * (1 - Math.min(amount, 100) / 100)
        : Math.max(0, servicesTotal - amount);
    setForm((value) => ({...value, price: next.toFixed(2)}));
  }

  return (
    <>
      <Head title="Billables"/>
      <AppLayout currentPath="/bo/billables" user={user}>
        <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-end">
          <div>
            <p className="text-sm font-medium text-[#6c8b73]">BACK OFFICE</p>
            <h1 className="mt-2 text-3xl font-semibold tracking-[-0.04em] text-[#172a24] sm:text-4xl">
              Billables
            </h1>
            <p className="mt-2 text-sm text-[#73827b]">Manage products, services, and service packages.</p>
          </div>
          {canManageBillables && (
            <button
              className="rounded-xl bg-[#123b32] px-4 py-3 text-sm font-semibold text-white transition hover:bg-[#1c5144]"
              onClick={beginCreate}
              type="button"
            >
              Add {kind === 'service_package' ? 'service package' : kind}
            </button>
          )}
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

        <div className="mt-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-5">
          <label className="text-xs font-medium text-[#718078]">
            Minimum price
            <input
              className="mt-1 block w-full rounded-xl border border-[#dce4de] bg-white px-3 py-2.5 text-sm text-[#263a30]"
              min="0"
              onChange={(event) => setMinimumPrice(event.target.value)}
              step="0.01"
              type="number"
              value={minimumPrice}
            />
          </label>
          <label className="text-xs font-medium text-[#718078]">
            Maximum price
            <input
              className="mt-1 block w-full rounded-xl border border-[#dce4de] bg-white px-3 py-2.5 text-sm text-[#263a30]"
              min="0"
              onChange={(event) => setMaximumPrice(event.target.value)}
              step="0.01"
              type="number"
              value={maximumPrice}
            />
          </label>
          {kind === 'product' && (
            <label className="text-xs font-medium text-[#718078]">
              VAT category
              <select
                className="mt-1 block w-full rounded-xl border border-[#dce4de] bg-white px-3 py-2.5 text-sm text-[#263a30]"
                onChange={(event) => setVatFilter(event.target.value as VatType | 'all')}
                value={vatFilter}
              >
                <option value="all">All VAT categories</option>
                <option value="vatable">Vatable</option>
                <option value="exempt">Exempt</option>
                <option value="zero_rated">Zero-rated</option>
              </select>
            </label>
          )}
          {kind === 'product' && (
            <label className="text-xs font-medium text-[#718078]">
              SC/PWD eligibility
              <select
                className="mt-1 block w-full rounded-xl border border-[#dce4de] bg-white px-3 py-2.5 text-sm text-[#263a30]"
                onChange={(event) =>
                  setEligibilityFilter(event.target.value as 'all' | 'eligible' | 'not_eligible')
                }
                value={eligibilityFilter}
              >
                <option value="all">All products</option>
                <option value="eligible">Eligible</option>
                <option value="not_eligible">Not eligible</option>
              </select>
            </label>
          )}
          <p className="self-end pb-2 text-xs text-[#849188]" aria-live="polite">
            {matchingBillables.length.toLocaleString()} matching of {total.toLocaleString()} name-matched{' '}
            {currentLabel.toLowerCase()}
          </p>
        </div>

        {error && (
          <p
            role="alert"
            className="mt-5 rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-800"
          >
            {error}
          </p>
        )}

        <section
          className="mt-5 overflow-hidden rounded-2xl border border-[#e4ebe5] bg-white shadow-[0_6px_24px_rgba(27,55,40,0.03)]">
          <div className="flex items-center justify-between border-b border-[#edf1ed] px-5 py-4 sm:px-6">
            <div>
              <h2 className="font-semibold text-[#263a30]">{currentLabel}</h2>
              <p className="mt-1 text-xs text-[#8a968e]">
                Showing {matchingBillables.length === 0 ? 0 : (page - 1) * perPage + 1}–
                {Math.min(page * perPage, matchingBillables.length)} of{' '}
                {matchingBillables.length.toLocaleString()} filtered records
              </p>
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
                {canManageBillables && (
                  <th className="px-5 py-3 text-right font-semibold sm:px-6">Actions</th>
                )}
              </tr>
              </thead>
              <tbody className="divide-y divide-[#edf1ed]">
              {!loading && visibleBillables.length === 0 ? (
                <tr>
                  <td
                    className="px-6 py-10 text-center text-sm text-[#849188]"
                    colSpan={(kind === 'product' ? 4 : 3) + (canManageBillables ? 1 : 0)}
                  >
                    {debouncedSearch ||
                    minimumPrice ||
                    maximumPrice ||
                    vatFilter !== 'all' ||
                    eligibilityFilter !== 'all'
                      ? 'No matching billables found.'
                      : `No ${currentLabel.toLowerCase()} yet.`}
                  </td>
                </tr>
              ) : (
                visibleBillables.map((billable) => (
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
                    {canManageBillables && (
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
                    )}
                  </tr>
                ))
              )}
              </tbody>
            </table>
          </div>
          <div className="flex items-center justify-between border-t border-[#edf1ed] px-5 py-4 sm:px-6">
            <div className="flex flex-wrap items-center gap-3">
              <label className="flex items-center gap-2 text-xs text-[#849188]">
                Rows
                <select
                  className="rounded-lg border border-[#dce4de] bg-white px-2 py-1.5 text-xs text-[#263a30]"
                  onChange={(event) => {
                    setPerPage(Number(event.target.value));
                    setPage(1);
                  }}
                  value={perPage}
                >
                  {[20, 50, 100].map((size) => (
                    <option key={size} value={size}>
                      {size}
                    </option>
                  ))}
                </select>
              </label>
              <p className="text-xs text-[#849188]">
                Page {page} of {lastPage}
              </p>
            </div>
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
        size={kind === 'service' ? 'md' : 'sm'}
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
              onChange={(event) => setForm((value) => ({...value, name: event.target.value}))}
              required
              value={form.name}
            />
          </label>
          <label className="block text-sm font-medium text-[#52665a]">
            Description{kind === 'product' ? ' (optional)' : ''}
            <textarea
              className="mt-1.5 w-full rounded-xl border border-[#dce4de] px-3 py-2.5 text-[#263a30] outline-none focus:border-[#6c8b73] focus:ring-2 focus:ring-[#6c8b73]/20"
              maxLength={255}
              onChange={(event) => setForm((value) => ({...value, description: event.target.value}))}
              required={kind !== 'product'}
              rows={3}
              value={form.description}
            />
          </label>
          <div>
            <label className="block text-sm font-medium text-[#52665a]" htmlFor="billable-price">
              Price
            </label>
            <div className="mt-1.5 flex items-stretch gap-2">
              <button
                aria-label="Decrease price by 200 pesos"
                className="rounded-xl border border-[#dce4de] px-3 text-sm font-semibold text-[#52665a] hover:bg-[#f1f5ef] disabled:opacity-40"
                disabled={(Number(form.price) || 0) <= 0}
                onClick={() => adjustPrice(-200)}
                type="button"
              >
                −200
              </button>
              <div className="relative flex-1">
                                <span
                                  className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-sm text-[#849188]">
                                    ₱
                                </span>
                <input
                  className="w-full rounded-xl border border-[#dce4de] py-2.5 pl-7 pr-3 text-[#263a30] tabular-nums outline-none focus:border-[#6c8b73] focus:ring-2 focus:ring-[#6c8b73]/20"
                  id="billable-price"
                  inputMode="decimal"
                  min="0"
                  onChange={(event) => setForm((value) => ({...value, price: event.target.value}))}
                  placeholder="0.00"
                  required
                  step="0.01"
                  type="number"
                  value={form.price}
                />
              </div>
              <button
                aria-label="Increase price by 200 pesos"
                className="rounded-xl bg-[#123b32] px-3 text-sm font-semibold text-white hover:bg-[#1c5144]"
                onClick={() => adjustPrice(200)}
                type="button"
              >
                +200
              </button>
            </div>
          </div>
          {kind === 'service' && (
            <fieldset className="space-y-3 rounded-xl border border-[#dce4de] p-4">
              <legend className="px-1 text-sm font-medium text-[#52665a]">Commission rules</legend>
              <p className="text-xs text-[#849188]">
                Add a default rule, staff-specific rules, or leave this empty. Staff-specific rules take precedence at checkout.
              </p>
              {commissionLoading ? (
                <p className="text-sm text-[#849188]">Loading commission settings...</p>
              ) : (
                <>
                  <div className="space-y-3">
                    <div className="rounded-lg border border-[#cdded1] bg-[#f8fbf8] p-3">
                      <div className="flex items-center justify-between gap-3">
                        <div>
                          <h3 className="text-sm font-semibold text-[#263a30]">Default rule</h3>
                          <p className="text-xs text-[#849188]">Used when no staff-specific rule matches.</p>
                        </div>
                        {defaultCommissionRule && (
                          <button
                            className="rounded-lg border border-red-200 px-3 py-2 text-xs font-semibold text-red-700"
                            onClick={() => removeCommissionRule(defaultCommissionRuleIndex)}
                            type="button"
                          >
                            Remove
                          </button>
                        )}
                      </div>
                      {defaultCommissionRule ? (
                        <div className="mt-3 grid gap-3 sm:grid-cols-2">
                          <label className="block text-sm font-medium text-[#52665a]">
                            Type
                            <select
                              className="mt-1.5 w-full rounded-xl border border-[#dce4de] bg-white px-3 py-2.5 text-[#263a30]"
                              onChange={(event) =>
                                updateCommissionRule(defaultCommissionRuleIndex, {
                                  commission_type: event.target.value as CommissionType,
                                })
                              }
                              value={defaultCommissionRule.commission_type}
                            >
                              <option value="percentage">Percentage</option>
                              <option value="fixed">Fixed amount</option>
                            </select>
                          </label>
                          <label className="block text-sm font-medium text-[#52665a]">
                            {defaultCommissionRule.commission_type === 'percentage' ? 'Rate (%)' : 'Amount (₱)'}
                            <input
                              className="mt-1.5 w-full rounded-xl border border-[#dce4de] px-3 py-2.5 text-[#263a30]"
                              min="0"
                              onChange={(event) =>
                                updateCommissionRule(defaultCommissionRuleIndex, {
                                  commission_value: event.target.value,
                                })
                              }
                              required
                              step="0.01"
                              type="number"
                              value={defaultCommissionRule.commission_value}
                            />
                          </label>
                        </div>
                      ) : (
                        <button
                          className="mt-3 rounded-lg border border-[#dce4de] px-3 py-2 text-xs font-semibold text-[#52665a]"
                          onClick={addDefaultCommissionRule}
                          type="button"
                        >
                          Add default rule
                        </button>
                      )}
                    </div>
                    <div className="rounded-lg border border-[#edf1ed] p-3">
                      <div className="flex items-center justify-between gap-3">
                        <div>
                          <h3 className="text-sm font-semibold text-[#263a30]">Staff-specific rules</h3>
                          <p className="text-xs text-[#849188]">These override the default for the selected staff member.</p>
                        </div>
                        <button
                          className="rounded-lg border border-[#dce4de] px-3 py-2 text-xs font-semibold text-[#52665a]"
                          onClick={addStaffCommissionRule}
                          type="button"
                        >
                          Add staff rule
                        </button>
                      </div>
                      <div className="mt-3 space-y-3">
                        {staffCommissionRules.length === 0 ? (
                          <p className="text-xs text-[#849188]">No staff-specific rules configured.</p>
                        ) : (
                          staffCommissionRules.map(({rule, index}) => (
                            <div key={index} className="rounded-lg border border-[#edf1ed] p-3">
                              <div className="grid gap-3 sm:grid-cols-[1fr_1fr_1fr_auto]">
                                <label className="block text-sm font-medium text-[#52665a]">
                                  Staff
                                  <select
                                    className="mt-1.5 w-full rounded-xl border border-[#dce4de] bg-white px-3 py-2.5 text-[#263a30]"
                                    onChange={(event) =>
                                      updateCommissionRule(index, {staff_id: event.target.value})
                                    }
                                    value={rule.staff_id}
                                  >
                                    <option value="">Select staff</option>
                                    {staffOptions.map((staff) => (
                                      <option key={staff.id} value={staff.id}>
                                        {staff.name}
                                      </option>
                                    ))}
                                  </select>
                                </label>
                                <label className="block text-sm font-medium text-[#52665a]">
                                  Type
                                  <select
                                    className="mt-1.5 w-full rounded-xl border border-[#dce4de] bg-white px-3 py-2.5 text-[#263a30]"
                                    onChange={(event) =>
                                      updateCommissionRule(index, {
                                        commission_type: event.target.value as CommissionType,
                                      })
                                    }
                                    value={rule.commission_type}
                                  >
                                    <option value="percentage">Percentage</option>
                                    <option value="fixed">Fixed amount</option>
                                  </select>
                                </label>
                                <label className="block text-sm font-medium text-[#52665a]">
                                  {rule.commission_type === 'percentage' ? 'Rate (%)' : 'Amount (₱)'}
                                  <input
                                    className="mt-1.5 w-full rounded-xl border border-[#dce4de] px-3 py-2.5 text-[#263a30]"
                                    min="0"
                                    onChange={(event) =>
                                      updateCommissionRule(index, {commission_value: event.target.value})
                                    }
                                    required
                                    step="0.01"
                                    type="number"
                                    value={rule.commission_value}
                                  />
                                </label>
                                <button
                                  className="self-end rounded-lg border border-red-200 px-3 py-2 text-xs font-semibold text-red-700"
                                  onClick={() => removeCommissionRule(index)}
                                  type="button"
                                >
                                  Remove
                                </button>
                              </div>
                            </div>
                          ))
                        )}
                      </div>
                    </div>
                  </div>
                  {commissionError && (
                    <p role="alert" className="text-sm text-red-700">
                      {commissionError}
                    </p>
                  )}
                  {commissionRules.length > 0 && (
                    <div className="border-t border-[#edf1ed] pt-3">
                      <p className="text-xs font-medium uppercase tracking-wide text-[#849188]">
                        Preserved rule versions
                      </p>
                      <div className="mt-2 space-y-1 text-xs text-[#52665a]">
                        {commissionRules.slice(0, 5).map((rule) => (
                          <p key={rule.id}>
                            <span
                              className={`mr-2 inline-block rounded-full px-2 py-0.5 text-[11px] font-semibold tabular-nums ${
                                rule.is_current
                                  ? 'bg-[#123b32] text-white'
                                  : 'border border-[#dce4de] bg-[#f1f5ef] text-[#52665a]'
                              }`}
                            >
                              v{rule.version}
                            </span>
                            {rule.staff_id == null
                              ? 'Default'
                              : staffOptions.find((staff) => staff.id === rule.staff_id)?.name ??
                                `Staff #${rule.staff_id}`}{' '}
                            ·{' '}
                            {rule.commission_type === 'percentage'
                              ? `${rule.commission_value}%`
                              : formatPeso(Number(rule.commission_value))}
                            {rule.is_current ? ' · current' : ''}
                          </p>
                        ))}
                      </div>
                    </div>
                  )}
                </>
              )}
            </fieldset>
          )}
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
                  {serviceOptions.map((service) => {
                    const selected = form.service_ids.includes(service.id);
                    return (
                      <button
                        key={service.id}
                        aria-pressed={selected}
                        className={`flex w-full items-center justify-between gap-3 rounded-lg border px-3 py-2 text-left text-sm transition ${
                          selected
                            ? 'border-[#123b32] bg-[#f1f5ef] text-[#123b32]'
                            : 'border-transparent text-[#52665a] hover:bg-[#f8faf8]'
                        }`}
                        onClick={() =>
                          setForm((value) => ({
                            ...value,
                            service_ids: selected
                              ? value.service_ids.filter((id) => id !== service.id)
                              : [...value.service_ids, service.id],
                          }))
                        }
                        type="button"
                      >
                                                <span className="flex items-center gap-2">
                                                    <span
                                                      className={`flex h-4 w-4 items-center justify-center rounded text-[10px] font-bold ${
                                                        selected
                                                          ? 'bg-[#123b32] text-white'
                                                          : 'border border-[#c5d0c8] bg-white text-transparent'
                                                      }`}
                                                    >
                                                        ✓
                                                    </span>
                                                  {service.name}
                                                </span>
                        <span className="tabular-nums">
                                                    {formatPeso(Number(service.price))}
                                                </span>
                      </button>
                    );
                  })}
                </div>
              )}
              <div className="space-y-2 rounded-xl bg-[#f1f5ef] p-3 text-sm text-[#52665a]">
                <div className="flex justify-between">
                  <span>Services total</span>
                  <span className="font-medium tabular-nums text-[#263a30]">
                                        {formatPeso(servicesTotal)}
                                    </span>
                </div>
                <div className="flex justify-between">
                  <span>Package price</span>
                  <span className="font-medium tabular-nums text-[#263a30]">
                                        {form.price === '' ? '—' : formatPeso(packagePrice)}
                                    </span>
                </div>
                {form.price !== '' && servicesTotal > 0 && (
                  <div className="flex justify-between border-t border-[#dce4de] pt-2">
                    <span>{discountAmount >= 0 ? 'Discount' : 'Above services total'}</span>
                    <span
                      className={`font-semibold tabular-nums ${
                        discountAmount >= 0 ? 'text-[#123b32]' : 'text-red-700'
                      }`}
                    >
                                            {formatPeso(Math.abs(discountAmount))} (
                      {Math.abs(discountPercent).toFixed(1)}%{' '}
                      {discountAmount >= 0 ? 'off' : 'over'})
                                        </span>
                  </div>
                )}
                <div className="space-y-2 border-t border-[#dce4de] pt-2">
                  <div
                    aria-label="Discount type"
                    className="flex flex-wrap items-center gap-2"
                    role="radiogroup"
                  >
                    <span className="text-xs text-[#849188]">Discount</span>
                    {(['percent', 'fixed'] as const).map((mode) => (
                      <button
                        key={mode}
                        aria-checked={discountMode === mode}
                        className={`whitespace-nowrap rounded-full px-3 py-1 text-xs font-semibold transition ${
                          discountMode === mode
                            ? 'bg-[#123b32] text-white'
                            : 'border border-[#dce4de] bg-white text-[#52665a] hover:bg-[#f8faf8]'
                        }`}
                        onClick={() => {
                          setDiscountMode(mode);
                          if (discountInput !== '')
                            applyDiscount(mode, Number(discountInput));
                        }}
                        role="radio"
                        type="button"
                      >
                        {mode === 'percent' ? '% off' : '₱ off'}
                      </button>
                    ))}
                  </div>
                  <div className="flex flex-wrap items-center gap-2">
                    {(discountMode === 'percent' ? [5, 10, 15, 20] : [100, 200, 300, 500]).map(
                      (preset) => {
                        const active =
                          form.price !== '' &&
                          servicesTotal > 0 &&
                          Math.abs(
                            (discountMode === 'percent'
                              ? discountPercent
                              : discountAmount) - preset,
                          ) < 0.005;
                        return (
                          <button
                            key={preset}
                            aria-pressed={active}
                            className={`whitespace-nowrap rounded-full px-3 py-1 text-xs font-semibold transition disabled:opacity-40 ${
                              active
                                ? 'bg-[#123b32] text-white'
                                : 'border border-[#dce4de] bg-white text-[#52665a] hover:bg-[#f8faf8]'
                            }`}
                            disabled={servicesTotal <= 0}
                            onClick={() => {
                              setDiscountInput('');
                              applyDiscount(discountMode, preset);
                            }}
                            type="button"
                          >
                            {discountMode === 'percent'
                              ? `${preset}% off`
                              : `₱${preset} off`}
                          </button>
                        );
                      },
                    )}
                  </div>
                  <div className="flex items-center gap-2">
                    <input
                      aria-label="Custom discount amount"
                      className="w-full rounded-full border border-[#dce4de] bg-white px-4 py-1.5 text-xs tabular-nums text-[#263a30] outline-none focus:border-[#6c8b73] focus:ring-2 focus:ring-[#6c8b73]/20 disabled:opacity-40"
                      disabled={servicesTotal <= 0}
                      inputMode="decimal"
                      min="0"
                      onChange={(event) => {
                        setDiscountInput(event.target.value);
                        if (event.target.value !== '') {
                          applyDiscount(discountMode, Number(event.target.value));
                        }
                      }}
                      placeholder={discountMode === 'percent' ? 'Custom % off' : 'Custom ₱ off'}
                      step="0.01"
                      type="number"
                      value={discountInput}
                    />
                  </div>
                </div>
              </div>
            </fieldset>
          )}
          {kind === 'product' && (
            <>
              <div>
                                <span className="block text-sm font-medium text-[#52665a]" id="vat-type-label">
                                    VAT type
                                </span>
                <div
                  aria-labelledby="vat-type-label"
                  className="mt-1.5 flex flex-wrap gap-2"
                  role="radiogroup"
                >
                  {VAT_OPTIONS.map((option) => (
                    <button
                      key={option.value}
                      aria-checked={form.vat_type === option.value}
                      className={`whitespace-nowrap rounded-full px-4 py-2 text-sm font-semibold transition ${
                        form.vat_type === option.value
                          ? 'bg-[#123b32] text-white'
                          : 'border border-[#dce4de] bg-white text-[#52665a] hover:bg-[#f1f5ef]'
                      }`}
                      onClick={() => setForm((value) => ({...value, vat_type: option.value}))}
                      role="radio"
                      type="button"
                    >
                      {option.label}
                    </button>
                  ))}
                </div>
              </div>
              <Toggle
                checked={form.sc_pwd_eligible}
                description="Allows the SC/PWD discount to apply to this product."
                label="Senior citizen / PWD eligible"
                onChange={(next) => setForm((value) => ({...value, sc_pwd_eligible: next}))}
              />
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
            <Toggle
              checked={forceDelete}
              danger
              description="This action cannot be undone and is restricted to super-admins."
              label="Permanently force delete this record"
              onChange={setForceDelete}
            />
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
