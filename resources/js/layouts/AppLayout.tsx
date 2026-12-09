import { Link, usePage } from '@inertiajs/react';
import type { ReactNode } from 'react';

import type { AuthenticatedUser } from '../types/auth';

interface Props {
    children: ReactNode;
    currentPath: string;
    user?: AuthenticatedUser | null;
}

interface NavigationItem {
    label: string;
    href?: string;
    roles: string[];
}

const navigation: NavigationItem[] = [
    { label: 'Back Office', href: '/bo', roles: [] },
    { label: 'Sales', href: '/pos', roles: ['super-admin', 'admin', 'manager', 'staff'] },
    { label: 'Customers', href: '/bo?tab=customers', roles: ['super-admin', 'admin', 'manager', 'staff'] },
    { label: 'Invoices', href: '/bo?tab=invoices', roles: ['super-admin', 'admin', 'manager', 'staff'] },
    { label: 'Customer Orders', href: '/bo?tab=orders', roles: ['super-admin', 'admin', 'manager', 'staff'] },
    { label: 'Billables', href: '/bo/billables', roles: ['super-admin', 'admin'] },
    { label: 'Reports', roles: ['super-admin', 'admin', 'manager'] },
    { label: 'Staff Manage', href: '/bo/staffs', roles: ['admin', 'super-admin'] },
    { label: 'User Manage', href: '/bo/users', roles: ['admin', 'super-admin'] },
];

export default function AppLayout({ children, currentPath, user }: Props) {
    const role = user?.role.toLowerCase() ?? 'guest';
    const { url } = usePage();
    const currentUrl = new URL(url, 'http://localhost');
    const visibleNavigation = navigation.filter(({ roles }) => roles.length === 0 || roles.includes(role));

    return (
        <div className="min-h-screen bg-[#f5f7f5] text-[#172a24] lg:grid lg:grid-cols-[248px_minmax(0,1fr)]">
            <aside className="hidden border-r border-white/10 bg-[#123b32] text-white lg:flex lg:flex-col">
                <Link href="/bo" className="flex items-center gap-3 px-7 py-7" aria-label="Quarta Back Office">
                    <span className="grid size-10 place-items-center rounded-xl bg-[#d6f36a] text-lg font-black text-[#123b32]">
                        Q
                    </span>
                    <span>
                        <span className="block text-base font-semibold tracking-tight">quarta</span>
                        <span className="block text-[10px] font-semibold uppercase tracking-[0.2em] text-white/55">
                            point of sale
                        </span>
                    </span>
                </Link>

                <div className="px-5 pb-3 pt-5 text-[10px] font-bold uppercase tracking-[0.18em] text-white/40">
                    Workspace
                </div>
                <nav className="flex flex-col gap-1 px-3" aria-label="Main navigation">
                    {visibleNavigation.map((item) => {
                        const targetUrl = item.href ? new URL(item.href, 'http://localhost') : undefined;
                        const active = targetUrl
                            ? targetUrl.pathname === currentUrl.pathname &&
                              targetUrl.searchParams.get('tab') === currentUrl.searchParams.get('tab')
                            : item.href === currentPath;

                        return item.href ? (
                            <Link
                                key={item.label}
                                href={item.href}
                                aria-current={active ? 'page' : undefined}
                                className={`flex items-center gap-3 rounded-xl px-4 py-3 text-sm font-medium transition ${
                                    active
                                        ? 'bg-white/12 text-white'
                                        : 'text-white/65 hover:bg-white/8 hover:text-white'
                                }`}
                            >
                                <span className={`size-1.5 rounded-full ${active ? 'bg-[#d6f36a]' : 'bg-white/30'}`} />
                                {item.label}
                            </Link>
                        ) : (
                            <button
                                key={item.label}
                                type="button"
                                disabled
                                title="This section will be added in a later implementation."
                                className="flex cursor-not-allowed items-center gap-3 rounded-xl px-4 py-3 text-left text-sm font-medium text-white/40"
                            >
                                <span className="size-1.5 rounded-full bg-white/20" />
                                {item.label}
                                <span className="ml-auto text-[9px] font-semibold uppercase tracking-wider text-white/35">
                                    Soon
                                </span>
                            </button>
                        );
                    })}
                </nav>

                <div className="mt-auto border-t border-white/10 p-5">
                    <div className="flex items-center gap-3">
                        <span className="grid size-9 place-items-center rounded-full bg-white/10 text-xs font-bold text-[#d6f36a]">
                            {user?.name.slice(0, 1).toUpperCase() ?? '?'}
                        </span>
                        <span className="min-w-0 flex-1">
                            <span className="block truncate text-sm font-medium">
                                {user?.name ?? 'Signed-out preview'}
                            </span>
                            <span className="block text-xs capitalize text-white/50">
                                {role} {user ? 'access' : 'preview'}
                            </span>
                        </span>
                    </div>
                </div>
            </aside>

            <div className="min-w-0">
                <header className="flex items-center justify-between border-b border-[#e7ece8] bg-white px-5 py-4 sm:px-8 lg:px-10">
                    <Link href="/bo" className="flex items-center gap-2 lg:hidden">
                        <span className="grid size-8 place-items-center rounded-lg bg-[#123b32] text-sm font-black text-[#d6f36a]">
                            Q
                        </span>
                        <span className="font-semibold tracking-tight">quarta</span>
                    </Link>
                    <div className="hidden text-sm text-[#73827b] lg:block">
                        Point of sale <span className="px-2 text-[#c5cec8]">/</span>{' '}
                        {currentPath === '/bo'
                            ? currentUrl.searchParams.get('tab') === 'customers'
                                ? 'Customers'
                                : currentUrl.searchParams.get('tab') === 'invoices'
                                  ? 'Invoices'
                                  : currentUrl.searchParams.get('tab') === 'orders'
                                    ? 'Customer Orders'
                                    : 'Back Office'
                            : currentPath === '/bo/staffs'
                              ? 'Staff Manage'
                              : currentPath === '/bo/users'
                                ? 'User Manage'
                                : currentPath === '/bo/billables'
                                  ? 'Billables'
                                  : 'Workspace'}
                    </div>
                    <div className="ml-auto flex items-center gap-3">
                        <span className="hidden rounded-full bg-[#f0f4e9] px-3 py-1.5 text-[11px] font-semibold uppercase tracking-wider text-[#567041] sm:inline-flex">
                            {role} access
                        </span>
                        <span className="grid size-9 place-items-center rounded-full bg-[#e7eee8] text-xs font-bold text-[#315b4c]">
                            {user?.name.slice(0, 1).toUpperCase() ?? '?'}
                        </span>
                        {user && (
                            <Link
                                href="/logout"
                                method="post"
                                as="button"
                                className="rounded-lg px-3 py-2 text-sm font-medium text-[#52655a] transition hover:bg-[#f0f4f1] hover:text-[#173b32]"
                            >
                                Sign out
                            </Link>
                        )}
                    </div>
                </header>
                <main className="mx-auto w-full max-w-[1440px] px-5 py-8 sm:px-8 lg:px-10 lg:py-10">{children}</main>
            </div>
        </div>
    );
}
