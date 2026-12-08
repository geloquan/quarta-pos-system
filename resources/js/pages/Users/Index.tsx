import {Head, Link} from '@inertiajs/react';
import {type FormEvent, useEffect, useState} from 'react';

import {api, ApiError} from '../../api/client';
import AppLayout from '../../layouts/AppLayout';
import type {PaginatedResponse} from '../../types/api';
import type {AuthProps} from '../../types/auth';

interface User {
  id: number;
  name: string;
  employee_id: string;
  role: 'super-admin' | 'admin' | 'manager' | 'staff';
}

interface UserInput {
  name: string;
  role: Exclude<User['role'], 'super-admin'>;
  create_staff_profile: boolean;
}

const emptyInput: UserInput = {name: '', role: 'staff', create_staff_profile: false};
const pageSize = 20;

function isEditableRole(role: string): role is UserInput['role'] {
  return role === 'admin' || role === 'manager' || role === 'staff';
}

export default function UsersIndex({auth}: AuthProps) {
  const [users, setUsers] = useState<User[]>([]);
  const [input, setInput] = useState<UserInput>(emptyInput);
  const [page, setPage] = useState(1);
  const [lastPage, setLastPage] = useState(1);
  const [total, setTotal] = useState(0);
  const [editingId, setEditingId] = useState<number>();
  const [deletingUser, setDeletingUser] = useState<User>();
  const [deleteAssociatedStaff, setDeleteAssociatedStaff] = useState(false);
  const [showForm, setShowForm] = useState(false);
  const [refresh, setRefresh] = useState(0);
  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string>();

  useEffect(() => {
    const controller = new AbortController();
    setLoading(true);
    setError(undefined);

    api.get<PaginatedResponse<User>>(`/users?page=${page}&per_page=${pageSize}`, controller.signal)
      .then((response) => {
        setUsers(response.data);
        setLastPage(response.last_page);
        setTotal(response.total);
      })
      .catch((requestError: unknown) => {
        if (controller.signal.aborted) return;
        setError(requestError instanceof ApiError ? requestError.message : 'Unable to load users.');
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

  function beginEdit(user: User) {
    if (user.role === 'super-admin') return;
    setEditingId(user.id);
    setInput({name: user.name, role: user.role, create_staff_profile: false});
    setError(undefined);
    setShowForm(true);
  }

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setSubmitting(true);
    setError(undefined);

    try {
      if (editingId === undefined) {
        const payload = input.role === 'staff'
          ? input
          : {name: input.name, role: input.role};
        await api.post<User>('/users', payload);
      } else {
        await api.patch<User>(`/users/${editingId}`, {name: input.name, role: input.role});
      }

      setShowForm(false);
      setEditingId(undefined);
      setInput(emptyInput);
      setPage(1);
      setRefresh((value) => value + 1);
    } catch (requestError) {
      setError(requestError instanceof ApiError ? requestError.message : 'Unable to save this user.');
    } finally {
      setSubmitting(false);
    }
  }

  async function removeUser() {
    if (!deletingUser) return;
    setSubmitting(true);
    setError(undefined);

    try {
      await api.delete(`/users/${deletingUser.id}`, {
        delete_associated_staff: deleteAssociatedStaff,
      });
      setDeletingUser(undefined);
      setDeleteAssociatedStaff(false);
      setPage(1);
      setRefresh((value) => value + 1);
    } catch (requestError) {
      setError(requestError instanceof ApiError ? requestError.message : 'Unable to delete this user.');
    } finally {
      setSubmitting(false);
    }
  }

  const user = auth?.user;
  const canManageUsers = user?.role === 'admin' || user?.role === 'super-admin';
  const editingUser = users.find((listedUser) => listedUser.id === editingId);

  return (
    <>
      <Head title="Users"/>
      <AppLayout currentPath="/bo/users" user={user}>
        <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-end">
          <div>
            <p className="text-sm font-medium text-[#6c8b73]">BACK OFFICE</p>
            <h1 className="mt-2 text-3xl font-semibold tracking-[-0.04em] text-[#172a24] sm:text-4xl">
              Users
            </h1>
            <p className="mt-2 text-sm text-[#73827b]">Manage team accounts and their access roles.</p>
          </div>
          {canManageUsers && !showForm && (
            <button
              className="rounded-xl bg-[#123b32] px-4 py-3 text-sm font-semibold text-white transition hover:bg-[#1c5144]"
              onClick={beginCreate}
              type="button"
            >
              Add user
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
          {canManageUsers && (
            <Link
              className="-mb-px border-b-2 border-transparent px-4 py-3 text-sm font-medium text-[#73827b] hover:text-[#123b32]"
              href="/bo/staffs"
            >
              Staff Manage
            </Link>
          )}
          {canManageUsers && (
            <Link
              aria-current="page"
              className="-mb-px border-b-2 border-[#123b32] px-4 py-3 text-sm font-semibold text-[#123b32]"
              href="/bo/users"
            >
              User Manage
            </Link>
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
                  {editingId === undefined ? 'Create user' : 'Edit user'}
                </h2>
                <p className="mt-1 text-xs text-[#8a968e]">
                  Enter the account details and choose an access role.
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
            <div className="mt-5 grid gap-4 sm:grid-cols-2">
              <label className="block">
                <span className="mb-2 block text-sm font-medium text-[#31443b]">Name</span>
                <input
                  autoComplete="name"
                  className="h-11 w-full rounded-xl border border-[#dce4de] px-3 text-sm outline-none focus:border-[#3f8062] focus:ring-4 focus:ring-[#3f8062]/10"
                  maxLength={64}
                  onChange={(event) => setInput({...input, name: event.target.value})}
                  required
                  value={input.name}
                />
              </label>
              <div>
                <span className="mb-2 block text-sm font-medium text-[#31443b]">Employee ID</span>
                <p
                  className="flex h-11 items-center rounded-xl border border-[#dce4de] bg-[#f8faf8] px-3 text-sm text-[#687c6e]">
                  {editingUser?.employee_id ?? 'Assigned automatically (0000, 0001, …)'}
                </p>
              </div>
              <label className="block">
                <span className="mb-2 block text-sm font-medium text-[#31443b]">Role</span>
                <select
                  className="h-11 w-full rounded-xl border border-[#dce4de] bg-white px-3 text-sm capitalize outline-none focus:border-[#3f8062] focus:ring-4 focus:ring-[#3f8062]/10"
                  onChange={(event) => {
                    if (isEditableRole(event.target.value))
                      setInput({
                        ...input,
                        role: event.target.value,
                        create_staff_profile: event.target.value === 'staff' && input.create_staff_profile,
                      });
                  }}
                  value={input.role}
                >
                  <option value="admin">Admin</option>
                  <option value="manager">Manager</option>
                  <option value="staff">Staff</option>
                </select>
              </label>
            </div>
            {editingId === undefined && input.role === 'staff' && (
              <label className="mt-4 flex items-start gap-3 rounded-xl bg-[#f8faf8] p-4 text-sm">
                <input
                  checked={input.create_staff_profile}
                  className="mt-0.5 size-4 accent-[#123b32]"
                  onChange={(event) => setInput({...input, create_staff_profile: event.target.checked})}
                  type="checkbox"
                />
                <span>
                  <span className="block font-medium text-[#31443b]">Also create a staff profile</span>
                  <span className="mt-1 block text-xs text-[#73827b]">
                    This user will be linked to a staff profile for POS services.
                  </span>
                </span>
              </label>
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
                {submitting ? 'Saving…' : editingId === undefined ? 'Create user' : 'Save changes'}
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

        {deletingUser && (
          <div className="mt-6 rounded-2xl border border-red-200 bg-white p-5 sm:p-6">
            <h2 className="font-semibold text-[#263a30]">Delete {deletingUser.name}?</h2>
            <p className="mt-1 text-sm text-[#73827b]">
              The user account will be soft-deleted and prevented from signing in.
            </p>
            <label className="mt-4 flex items-start gap-3 rounded-xl bg-[#f8faf8] p-4 text-sm">
              <input
                checked={deleteAssociatedStaff}
                className="mt-0.5 size-4 accent-[#123b32]"
                onChange={(event) => setDeleteAssociatedStaff(event.target.checked)}
                type="checkbox"
              />
              <span>
                <span className="block font-medium text-[#31443b]">Also delete linked staff profiles</span>
                <span className="mt-1 block text-xs text-[#73827b]">
                  Any active staff profiles linked to this user will also be soft-deleted.
                </span>
              </span>
            </label>
            <div className="mt-5 flex justify-end gap-3">
              <button
                className="rounded-xl border border-[#dce4de] px-4 py-3 text-sm font-semibold text-[#52665a]"
                disabled={submitting}
                onClick={() => setDeletingUser(undefined)}
                type="button"
              >
                Cancel
              </button>
              <button
                className="rounded-xl bg-red-700 px-4 py-3 text-sm font-semibold text-white disabled:opacity-60"
                disabled={submitting}
                onClick={removeUser}
                type="button"
              >
                {submitting ? 'Deleting…' : 'Delete user'}
              </button>
            </div>
          </div>
        )}

        <section
          className="mt-8 overflow-hidden rounded-2xl border border-[#e4ebe5] bg-white shadow-[0_6px_24px_rgba(27,55,40,0.03)]">
          <div className="flex items-center justify-between border-b border-[#edf1ed] px-5 py-4 sm:px-6">
            <div>
              <h2 className="font-semibold text-[#263a30]">Team accounts</h2>
              <p className="mt-1 text-xs text-[#8a968e]">{total} users</p>
            </div>
            <button
              aria-label="Refresh users"
              className="rounded-lg border border-[#dce4de] px-3 py-2 text-xs font-semibold text-[#52665a] hover:bg-[#f7faf7]"
              onClick={() => setRefresh((value) => value + 1)}
              type="button"
            >
              Refresh
            </button>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full min-w-[560px] text-left text-sm">
              <thead className="bg-[#f8faf8] text-xs uppercase tracking-wide text-[#849188]">
              <tr>
                <th className="px-5 py-3 font-semibold sm:px-6">Name</th>
                <th className="px-5 py-3 font-semibold sm:px-6">Employee ID</th>
                <th className="px-5 py-3 font-semibold sm:px-6">Role</th>
                <th className="px-5 py-3 text-right font-semibold sm:px-6">Action</th>
              </tr>
              </thead>
              <tbody className="divide-y divide-[#edf1ed]">
              {loading ? (
                <tr>
                  <td className="px-5 py-8 text-center text-[#849188]" colSpan={4}>
                    Loading users…
                  </td>
                </tr>
              ) : users.length === 0 ? (
                <tr>
                  <td className="px-5 py-8 text-center text-[#849188]" colSpan={4}>
                    No users found.
                  </td>
                </tr>
              ) : (
                users.map((listedUser) => (
                  <tr key={listedUser.id}>
                    <td className="px-5 py-4 font-medium text-[#263a30] sm:px-6">
                      {listedUser.name}
                    </td>
                    <td className="px-5 py-4 text-[#687c6e] sm:px-6">
                      {listedUser.employee_id}
                    </td>
                    <td className="px-5 py-4 capitalize text-[#687c6e] sm:px-6">
                      {listedUser.role}
                    </td>
                    <td className="px-5 py-4 text-right sm:px-6">
                      <div className="flex justify-end gap-3">
                        <button
                          className="font-semibold text-[#3f8062] hover:text-[#123b32] disabled:cursor-not-allowed disabled:text-[#aab5ad]"
                          disabled={listedUser.role === 'super-admin'}
                          onClick={() => beginEdit(listedUser)}
                          type="button"
                        >
                          {listedUser.role === 'super-admin' ? 'Protected' : 'Edit'}
                        </button>
                        {listedUser.role !== 'super-admin' && (
                          <button
                            className="font-semibold text-red-700 hover:text-red-900"
                            onClick={() => {
                              setDeletingUser(listedUser);
                              setDeleteAssociatedStaff(false);
                              setError(undefined);
                            }}
                            type="button"
                          >
                            Delete
                          </button>
                        )}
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
