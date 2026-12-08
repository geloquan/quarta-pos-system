import { Head, Link } from '@inertiajs/react';
import { type FormEvent, useEffect, useState } from 'react';

import { api, ApiError } from '../../api/client';
import AppLayout from '../../layouts/AppLayout';
import type { PaginatedResponse } from '../../types/api';
import type { AuthProps } from '../../types/auth';

interface Staff {
    id: number;
    name: string;
    user_id: number | null;
}

interface StaffInput {
    name: string;
    create_account: boolean;
}

const emptyInput: StaffInput = { name: '', create_account: false };
const pageSize = 20;

export default function StaffIndex({ auth }: AuthProps) {
    const [staffs, setStaffs] = useState<Staff[]>([]);
    const [input, setInput] = useState<StaffInput>(emptyInput);
    const [page, setPage] = useState(1);
    const [lastPage, setLastPage] = useState(1);
    const [total, setTotal] = useState(0);
    const [editingId, setEditingId] = useState<number>();
    const [deletingStaff, setDeletingStaff] = useState<Staff>();
    const [deleteAssociatedUser, setDeleteAssociatedUser] = useState(false);
    const [showForm, setShowForm] = useState(false);
    const [refresh, setRefresh] = useState(0);
    const [loading, setLoading] = useState(true);
    const [submitting, setSubmitting] = useState(false);
    const [error, setError] = useState<string>();

    useEffect(() => {
        const controller = new AbortController();
        setLoading(true);
        setError(undefined);

        api.get<PaginatedResponse<Staff>>(`/staffs?page=${page}&per_page=${pageSize}`, controller.signal)
            .then((response) => {
                setStaffs(response.data);
                setLastPage(response.last_page);
                setTotal(response.total);
            })
            .catch((requestError: unknown) => {
                if (controller.signal.aborted) return;
                setError(requestError instanceof ApiError ? requestError.message : 'Unable to load staff.');
            })
            .finally(() => {
                if (!controller.signal.aborted) setLoading(false);
            });

        return () => controller.abort();
    }, [page, refresh]);

    function beginCreate() {
        setEditingId(undefined);
        setInput(emptyInput);
        setError(undefined);
        setShowForm(true);
    }

    function beginEdit(staff: Staff) {
        setEditingId(staff.id);
        setInput({ name: staff.name, create_account: false });
        setError(undefined);
        setShowForm(true);
    }

    async function submit(event: FormEvent<HTMLFormElement>) {
        event.preventDefault();
        setSubmitting(true);
        setError(undefined);

        try {
            if (editingId === undefined) {
                await api.post<Staff>('/staffs', input);
            } else {
                const editingStaff = staffs.find((staff) => staff.id === editingId);
                const payload = editingStaff?.user_id == null ? input : { name: input.name };
                await api.patch<Staff>(`/staffs/${editingId}`, payload);
            }

            setShowForm(false);
            setEditingId(undefined);
            setInput(emptyInput);
            setPage(1);
            setRefresh((value) => value + 1);
        } catch (requestError) {
            setError(requestError instanceof ApiError ? requestError.message : 'Unable to save this staff profile.');
        } finally {
            setSubmitting(false);
        }
    }

    async function removeStaff() {
        if (!deletingStaff) return;
        setSubmitting(true);
        setError(undefined);

        try {
            await api.delete(`/staffs/${deletingStaff.id}`, {
                delete_associated_user: deleteAssociatedUser,
            });
            setDeletingStaff(undefined);
            setDeleteAssociatedUser(false);
            setPage(1);
            setRefresh((value) => value + 1);
        } catch (requestError) {
            setError(requestError instanceof ApiError ? requestError.message : 'Unable to delete this staff profile.');
        } finally {
            setSubmitting(false);
        }
    }

    const user = auth?.user;
    const canManageStaff = user?.role === 'admin' || user?.role === 'super-admin';
    const editingStaff = staffs.find((staff) => staff.id === editingId);
    const canCreateAccount = editingId === undefined || editingStaff?.user_id == null;

    return (
        <>
            <Head title="Staff" />
            <AppLayout currentPath="/bo/staffs" user={user}>
                <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-end">
                    <div>
                        <p className="text-sm font-medium text-[#6c8b73]">BACK OFFICE</p>
                        <h1 className="mt-2 text-3xl font-semibold tracking-[-0.04em] text-[#172a24] sm:text-4xl">
                            Staff
                        </h1>
                        <p className="mt-2 text-sm text-[#73827b]">
                            Manage staff profiles and optional staff accounts.
                        </p>
                    </div>
                    {canManageStaff && !showForm && (
                        <button
                            className="rounded-xl bg-[#123b32] px-4 py-3 text-sm font-semibold text-white transition hover:bg-[#1c5144]"
                            onClick={beginCreate}
                            type="button"
                        >
                            Add staff
                        </button>
                    )}
                </div>

                <nav aria-label="Back office sections" className="mt-8 flex gap-1 border-b border-[#e4ebe5]">
                    <Link
                        className="-mb-px border-b-2 border-transparent px-4 py-3 text-sm font-medium text-[#73827b] hover:text-[#123b32]"
                        href="/bo"
                    >
                        Overview
                    </Link>
                    {canManageStaff && (
                        <>
                            <Link
                                aria-current="page"
                                className="-mb-px border-b-2 border-[#123b32] px-4 py-3 text-sm font-semibold text-[#123b32]"
                                href="/bo/staffs"
                            >
                                Staff Manage
                            </Link>
                            <Link
                                className="-mb-px border-b-2 border-transparent px-4 py-3 text-sm font-medium text-[#73827b] hover:text-[#123b32]"
                                href="/bo/users"
                            >
                                User Manage
                            </Link>
                        </>
                    )}
                </nav>

                {showForm && (
                    <form
                        className="mt-8 rounded-2xl border border-[#e4ebe5] bg-white p-5 shadow-[0_6px_24px_rgba(27,55,40,0.03)] sm:p-6"
                        onSubmit={submit}
                    >
                        <div className="flex items-start justify-between gap-4">
                            <div>
                                <h2 className="font-semibold text-[#263a30]">
                                    {editingId === undefined ? 'Create staff profile' : 'Edit staff profile'}
                                </h2>
                                <p className="mt-1 text-xs text-[#8a968e]">
                                    Add a profile for assigning staff to services at checkout.
                                </p>
                            </div>
                            <button
                                className="text-sm font-medium text-[#687c6e] hover:text-[#20372b]"
                                onClick={() => setShowForm(false)}
                                type="button"
                            >
                                Cancel
                            </button>
                        </div>
                        <div className="mt-5 max-w-xl">
                            <label className="block">
                                <span className="mb-2 block text-sm font-medium text-[#31443b]">Name</span>
                                <input
                                    autoComplete="name"
                                    className="h-11 w-full rounded-xl border border-[#dce4de] px-3 text-sm outline-none focus:border-[#3f8062] focus:ring-4 focus:ring-[#3f8062]/10"
                                    maxLength={64}
                                    onChange={(event) => setInput({ ...input, name: event.target.value })}
                                    required
                                    value={input.name}
                                />
                            </label>
                        </div>
                        {canCreateAccount && (
                            <label className="mt-4 flex max-w-xl items-start gap-3 rounded-xl bg-[#f8faf8] p-4 text-sm">
                                <input
                                    checked={input.create_account}
                                    className="mt-0.5 size-4 accent-[#123b32]"
                                    onChange={(event) => setInput({ ...input, create_account: event.target.checked })}
                                    type="checkbox"
                                />
                                <span>
                                    <span className="block font-medium text-[#31443b]">
                                        Also create a staff account
                                    </span>
                                    <span className="mt-1 block text-xs text-[#73827b]">
                                        The account gets the Staff role, an automatically assigned employee ID, and the
                                        default password.
                                    </span>
                                </span>
                            </label>
                        )}
                        {editingStaff?.user_id != null && (
                            <p className="mt-4 max-w-xl rounded-xl bg-[#f8faf8] px-4 py-3 text-sm text-[#687c6e]">
                                This profile is already linked to a user account.
                            </p>
                        )}
                        {error && (
                            <p
                                className="mt-4 rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700"
                                role="alert"
                            >
                                {error}
                            </p>
                        )}
                        <div className="mt-5 flex justify-end">
                            <button
                                className="rounded-xl bg-[#123b32] px-4 py-3 text-sm font-semibold text-white transition hover:bg-[#1c5144] disabled:cursor-wait disabled:opacity-60"
                                disabled={submitting}
                                type="submit"
                            >
                                {submitting ? 'Saving…' : editingId === undefined ? 'Create staff' : 'Save changes'}
                            </button>
                        </div>
                    </form>
                )}

                {!showForm && error && (
                    <p
                        className="mt-6 rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-800"
                        role="alert"
                    >
                        {error}
                    </p>
                )}

                {deletingStaff && (
                    <div className="mt-6 rounded-2xl border border-red-200 bg-white p-5 sm:p-6">
                        <h2 className="font-semibold text-[#263a30]">Delete {deletingStaff.name}?</h2>
                        <p className="mt-1 text-sm text-[#73827b]">
                            The staff profile will be soft-deleted and hidden from active staff lists.
                        </p>
                        {deletingStaff.user_id != null && (
                            <label className="mt-4 flex items-start gap-3 rounded-xl bg-[#f8faf8] p-4 text-sm">
                                <input
                                    checked={deleteAssociatedUser}
                                    className="mt-0.5 size-4 accent-[#123b32]"
                                    onChange={(event) => setDeleteAssociatedUser(event.target.checked)}
                                    type="checkbox"
                                />
                                <span>
                                    <span className="block font-medium text-[#31443b]">Also delete the linked user</span>
                                    <span className="mt-1 block text-xs text-[#73827b]">
                                        The user account will also be soft-deleted.
                                    </span>
                                </span>
                            </label>
                        )}
                        <div className="mt-5 flex justify-end gap-3">
                            <button
                                className="rounded-xl border border-[#dce4de] px-4 py-3 text-sm font-semibold text-[#52665a]"
                                disabled={submitting}
                                onClick={() => setDeletingStaff(undefined)}
                                type="button"
                            >
                                Cancel
                            </button>
                            <button
                                className="rounded-xl bg-red-700 px-4 py-3 text-sm font-semibold text-white disabled:opacity-60"
                                disabled={submitting}
                                onClick={removeStaff}
                                type="button"
                            >
                                {submitting ? 'Deleting…' : 'Delete staff'}
                            </button>
                        </div>
                    </div>
                )}

                <section className="mt-8 overflow-hidden rounded-2xl border border-[#e4ebe5] bg-white shadow-[0_6px_24px_rgba(27,55,40,0.03)]">
                    <div className="flex items-center justify-between border-b border-[#edf1ed] px-5 py-4 sm:px-6">
                        <div>
                            <h2 className="font-semibold text-[#263a30]">Staff profiles</h2>
                            <p className="mt-1 text-xs text-[#8a968e]">{total} staff profiles</p>
                        </div>
                        <button
                            aria-label="Refresh staff"
                            className="rounded-lg border border-[#dce4de] px-3 py-2 text-xs font-semibold text-[#52665a] hover:bg-[#f7faf7]"
                            onClick={() => setRefresh((value) => value + 1)}
                            type="button"
                        >
                            Refresh
                        </button>
                    </div>
                    <div className="overflow-x-auto">
                        <table className="w-full min-w-[480px] text-left text-sm">
                            <thead className="bg-[#f8faf8] text-xs uppercase tracking-wide text-[#849188]">
                                <tr>
                                    <th className="px-5 py-3 font-semibold sm:px-6">Name</th>
                                    <th className="px-5 py-3 font-semibold sm:px-6">Account</th>
                                    <th className="px-5 py-3 text-right font-semibold sm:px-6">Action</th>
                                </tr>
                            </thead>
                            <tbody className="divide-y divide-[#edf1ed]">
                                {loading ? (
                                    <tr>
                                        <td className="px-5 py-8 text-center text-[#849188]" colSpan={3}>
                                            Loading staff…
                                        </td>
                                    </tr>
                                ) : staffs.length === 0 ? (
                                    <tr>
                                        <td className="px-5 py-8 text-center text-[#849188]" colSpan={3}>
                                            No staff profiles found.
                                        </td>
                                    </tr>
                                ) : (
                                    staffs.map((staff) => (
                                        <tr key={staff.id}>
                                            <td className="px-5 py-4 font-medium text-[#263a30] sm:px-6">
                                                {staff.name}
                                            </td>
                                            <td className="px-5 py-4 text-[#687c6e] sm:px-6">
                                                {staff.user_id == null ? 'No account' : 'Linked'}
                                            </td>
                                            <td className="px-5 py-4 text-right sm:px-6">
                                                <div className="flex justify-end gap-3">
                                                    <button
                                                        className="font-semibold text-[#3f8062] hover:text-[#123b32]"
                                                        onClick={() => beginEdit(staff)}
                                                        type="button"
                                                    >
                                                        Edit
                                                    </button>
                                                    <button
                                                        className="font-semibold text-red-700 hover:text-red-900"
                                                        onClick={() => {
                                                            setDeletingStaff(staff);
                                                            setDeleteAssociatedUser(false);
                                                            setError(undefined);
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
        </>
    );
}
