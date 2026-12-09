import { Head, Link, usePage } from '@inertiajs/react';
import { useEffect, useState } from 'react';

import { api, ApiError } from '../../api/client';
import AppLayout from '../../layouts/AppLayout';
import type { PaginatedResponse } from '../../types/api';
import type { AuthProps } from '../../types/auth';
import Management from './Management';

interface Product {
    id: number;
    name: string;
    price: number | string;
}

export default function BackOffice({ auth }: AuthProps) {
    const { url } = usePage();
    const selectedTab = new URL(url, 'http://localhost').searchParams.get('tab');
    const activeTab =
        selectedTab === 'customers' || selectedTab === 'invoices' || selectedTab === 'orders'
            ? selectedTab
            : 'overview';
    const [productCount, setProductCount] = useState<number>();
    const [loadingProducts, setLoadingProducts] = useState(true);
    const [error, setError] = useState<string>();

    useEffect(() => {
        if (activeTab !== 'overview') return;
        const controller = new AbortController();

        api.get<PaginatedResponse<Product>>('/billables?type=product', controller.signal)
            .then(({ total }) => setProductCount(total))
            .catch((requestError: unknown) => {
                if (controller.signal.aborted) return;
                setError(requestError instanceof ApiError ? requestError.message : 'Unable to load product data.');
            })
            .finally(() => {
                if (!controller.signal.aborted) setLoadingProducts(false);
            });

        return () => controller.abort();
    }, [activeTab]);

    const user = auth?.user;

    return (
        <>
            <Head title="Back Office" />
            <AppLayout currentPath="/bo" user={user}>
                <div className="flex flex-col justify-between gap-5 sm:flex-row sm:items-end">
                    <div>
                        <p className="text-sm font-medium text-[#6c8b73]">BACK OFFICE</p>
                        <h1 className="mt-2 text-3xl font-semibold tracking-[-0.04em] text-[#172a24] sm:text-4xl">
                            Good day{user?.name ? `, ${user.name.split(' ')[0]}` : ''}.
                        </h1>
                        <p className="mt-2 text-sm text-[#73827b]">
                            Here’s a starting point for your day at the counter.
                        </p>
                    </div>
                    <div className="flex items-center gap-2 self-start rounded-full border border-[#e0e8e1] bg-white px-3 py-2 text-xs font-medium text-[#63736a] sm:self-auto">
                        <span className="size-2 rounded-full bg-[#8cb65e]" />
                        Workspace ready
                    </div>
                </div>

                <nav
                    aria-label="Back office management"
                    className="mt-8 flex gap-1 overflow-x-auto border-b border-[#e4ebe5]"
                >
                    {[
                        { tab: 'overview', label: 'Overview' },
                        { tab: 'customers', label: 'Customers' },
                        { tab: 'invoices', label: 'Invoices' },
                        { tab: 'orders', label: 'Customer Orders' },
                    ].map(({ tab, label }) => (
                        <Link
                            key={tab}
                            aria-current={activeTab === tab ? 'page' : undefined}
                            className={`-mb-px whitespace-nowrap border-b-2 px-4 py-3 text-sm ${
                                activeTab === tab
                                    ? 'border-[#123b32] font-semibold text-[#123b32]'
                                    : 'border-transparent font-medium text-[#73827b] hover:text-[#123b32]'
                            }`}
                            href={tab === 'overview' ? '/bo' : `/bo?tab=${tab}`}
                        >
                            {label}
                        </Link>
                    ))}
                </nav>

                {activeTab !== 'overview' ? (
                    <Management tab={activeTab} />
                ) : (
                    <>
                        <section
                            className="mt-9 grid gap-4 sm:grid-cols-2 xl:grid-cols-4"
                            aria-label="Workspace summary"
                        >
                            <article className="rounded-2xl border border-[#e4ebe5] bg-white p-5 shadow-[0_6px_24px_rgba(27,55,40,0.03)]">
                                <div className="flex items-start justify-between">
                                    <p className="text-sm font-medium text-[#718078]">Products in catalog</p>
                                    <span className="grid size-9 place-items-center rounded-xl bg-[#f0f5e8] text-xs font-bold text-[#648144]">
                                        PR
                                    </span>
                                </div>
                                <p className="mt-5 text-3xl font-semibold tracking-tight text-[#172a24]">
                                    {loadingProducts ? (
                                        <span className="inline-block h-8 w-12 animate-pulse rounded bg-[#edf1ed]" />
                                    ) : (
                                        (productCount ?? '—')
                                    )}
                                </p>
                                <p className="mt-2 text-xs text-[#8a968e]">Loaded from the billables API</p>
                            </article>
                            {[
                                { label: 'Today’s sales', initials: 'SA' },
                                { label: 'Active services', initials: 'SV' },
                                { label: 'Customers', initials: 'CU' },
                            ].map(({ label, initials }) => (
                                <article
                                    key={label}
                                    className="rounded-2xl border border-dashed border-[#dce5dd] bg-[#f9fbf9] p-5"
                                >
                                    <div className="flex items-start justify-between">
                                        <p className="text-sm font-medium text-[#718078]">{label}</p>
                                        <span className="grid size-9 place-items-center rounded-xl bg-[#eef2ef] text-xs font-bold text-[#809087]">
                                            {initials}
                                        </span>
                                    </div>
                                    <p className="mt-5 text-3xl font-semibold tracking-tight text-[#aab5ad]">—</p>
                                    <p className="mt-2 text-xs text-[#8a968e]">Connect this API when ready</p>
                                </article>
                            ))}
                        </section>

                        {error && (
                            <p
                                role="alert"
                                className="mt-5 rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-800"
                            >
                                Product data could not be loaded: {error}
                            </p>
                        )}

                        <section className="mt-8 grid gap-5 xl:grid-cols-[1.5fr_1fr]">
                            <article className="overflow-hidden rounded-2xl border border-[#e4ebe5] bg-white shadow-[0_6px_24px_rgba(27,55,40,0.03)]">
                                <div className="flex items-center justify-between border-b border-[#edf1ed] px-6 py-5">
                                    <div>
                                        <h2 className="font-semibold text-[#263a30]">Catalog snapshot</h2>
                                        <p className="mt-1 text-xs text-[#8a968e]">
                                            Starter view backed by the billables API
                                        </p>
                                    </div>
                                    <span className="rounded-full bg-[#f1f5ef] px-2.5 py-1 text-[10px] font-semibold uppercase tracking-wider text-[#68806c]">
                                        Live API
                                    </span>
                                </div>
                                {loadingProducts ? (
                                    <div className="space-y-3 px-6 py-6" aria-label="Loading products">
                                        <div className="h-4 w-2/3 animate-pulse rounded bg-[#edf1ed]" />
                                        <div className="h-4 w-1/2 animate-pulse rounded bg-[#edf1ed]" />
                                    </div>
                                ) : productCount === 0 ? (
                                    <div className="px-6 py-10 text-center">
                                        <div className="mx-auto grid size-12 place-items-center rounded-2xl bg-[#f0f5e8] text-lg text-[#6d8d4a]">
                                            +
                                        </div>
                                        <h3 className="mt-4 text-sm font-semibold text-[#35483d]">
                                            Your catalog is ready to grow
                                        </h3>
                                        <p className="mx-auto mt-1 max-w-sm text-sm leading-6 text-[#849188]">
                                            Current products from the billables catalog will appear here.
                                        </p>
                                    </div>
                                ) : productCount ? (
                                    <div className="divide-y divide-[#edf1ed] px-6">
                                        <p className="py-5 text-sm text-[#66766d]">
                                            {productCount} products are available through the API.
                                        </p>
                                    </div>
                                ) : (
                                    <div className="px-6 py-8 text-sm text-[#849188]">Product data is unavailable.</div>
                                )}
                            </article>

                            <article className="rounded-2xl bg-[#eaf1e9] p-6">
                                <p className="text-xs font-bold uppercase tracking-[0.16em] text-[#66816d]">
                                    Role-aware workspace
                                </p>
                                <h2 className="mt-3 text-xl font-semibold tracking-tight text-[#20372b]">
                                    Your tools follow your role.
                                </h2>
                                <p className="mt-2 text-sm leading-6 text-[#687c6e]">
                                    Navigation shows the tools available to your signed-in role.
                                </p>
                                {user && (
                                    <div className="mt-6 rounded-xl border border-[#d8e4d7] bg-white/70 px-4 py-3">
                                        <p className="text-[10px] font-bold uppercase tracking-[0.15em] text-[#8a9b8a]">
                                            Current role
                                        </p>
                                        <p className="mt-1 text-sm font-semibold capitalize text-[#385543]">
                                            {user.role}
                                        </p>
                                    </div>
                                )}
                                <p className="mt-3 text-xs leading-5 text-[#7b8d7e]">
                                    Menu visibility is a UI convenience only; authorize every operation on the API.
                                </p>
                            </article>
                        </section>
                    </>
                )}
            </AppLayout>
        </>
    );
}
