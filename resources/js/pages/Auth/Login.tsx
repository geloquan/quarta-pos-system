import {Head, useForm} from '@inertiajs/react';
import type {FormEvent} from 'react';

export default function Login() {
    const {data, setData, post, processing, errors} = useForm({
        employee_id: '',
        password: '',
    });

    function submit(event: FormEvent<HTMLFormElement>) {
        event.preventDefault();
        post('/login');
    }

    return (
        <>
            <Head title="Sign in" />
            <main className="min-h-screen bg-white lg:grid lg:grid-cols-[1.05fr_0.95fr]">
                <section className="relative hidden min-h-screen overflow-hidden bg-[#123b32] px-14 py-12 text-white lg:flex lg:flex-col lg:justify-between xl:px-20">
                    <div className="absolute -right-36 -top-32 size-[520px] rounded-full border border-white/10" />
                    <div className="absolute -right-16 top-[-3rem] size-[360px] rounded-full border border-white/10" />
                    <div className="absolute bottom-[-11rem] left-[-6rem] size-[420px] rounded-full bg-[#d6f36a]/10 blur-3xl" />

                    <div className="relative flex items-center gap-3">
                        <span className="grid size-11 place-items-center rounded-xl bg-[#d6f36a] text-xl font-black text-[#123b32]">
                            Q
                        </span>
                        <span>
                            <span className="block text-lg font-semibold tracking-tight">quarta</span>
                            <span className="block text-[10px] font-semibold uppercase tracking-[0.2em] text-white/55">
                                point of sale
                            </span>
                        </span>
                    </div>

                    <div className="relative max-w-xl pb-10">
                        <div className="mb-6 inline-flex items-center gap-2 rounded-full border border-white/15 bg-white/5 px-3 py-1.5 text-xs text-white/75">
                            <span className="size-1.5 rounded-full bg-[#d6f36a]" />
                            A clearer view of your business
                        </div>
                        <h1 className="max-w-lg text-5xl font-semibold leading-[1.08] tracking-[-0.04em] xl:text-6xl">
                            Keep every sale moving.
                        </h1>
                        <p className="mt-6 max-w-md text-base leading-7 text-white/65">
                            One calm workspace for your counter, your team, and the details that keep the day running.
                        </p>
                    </div>

                    <p className="relative text-xs text-white/40">
                        A POS workspace for the people behind every good day.
                    </p>
                </section>

                <section className="flex min-h-screen items-center justify-center px-6 py-12 sm:px-10">
                    <div className="w-full max-w-[420px]">
                        <div className="mb-12 flex items-center gap-3 lg:hidden">
                            <span className="grid size-10 place-items-center rounded-xl bg-[#123b32] text-lg font-black text-[#d6f36a]">
                                Q
                            </span>
                            <span className="font-semibold tracking-tight">quarta</span>
                        </div>
                        <p className="text-sm font-semibold text-[#6c8b73]">WELCOME BACK</p>
                        <h2 className="mt-3 text-3xl font-semibold tracking-[-0.035em] text-[#172a24]">
                            Sign in to your workspace
                        </h2>
                        <p className="mt-2 text-sm leading-6 text-[#73827b]">Use your team credentials to continue.</p>

                        <form className="mt-9 space-y-5" onSubmit={submit}>
                            <label className="block">
                                <span className="mb-2 block text-sm font-medium text-[#31443b]">Employee ID</span>
                                <input
                                    autoComplete="username"
                                    className="h-12 w-full rounded-xl border border-[#dce4de] bg-white px-4 text-sm outline-none transition placeholder:text-[#a2aea6] focus:border-[#3f8062] focus:ring-4 focus:ring-[#3f8062]/10"
                                    onChange={(event) => setData('employee_id', event.target.value)}
                                    placeholder="e.g. QRT-1042"
                                    required
                                    value={data.employee_id}
                                />
                            </label>

                            <label className="block">
                                <span className="mb-2 block text-sm font-medium text-[#31443b]">Password</span>
                                <input
                                    autoComplete="current-password"
                                    className="h-12 w-full rounded-xl border border-[#dce4de] bg-white px-4 text-sm outline-none transition placeholder:text-[#a2aea6] focus:border-[#3f8062] focus:ring-4 focus:ring-[#3f8062]/10"
                                    onChange={(event) => setData('password', event.target.value)}
                                    placeholder="Enter your password"
                                    required
                                    type="password"
                                    value={data.password}
                                />
                            </label>

                            {(errors.employee_id || errors.password) && (
                                <p
                                    role="alert"
                                    className="rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700"
                                >
                                    {errors.employee_id ?? errors.password}
                                </p>
                            )}

                            <button
                                className="flex h-12 w-full items-center justify-center rounded-xl bg-[#123b32] px-4 text-sm font-semibold text-white transition hover:bg-[#1c5144] focus:outline-none focus:ring-4 focus:ring-[#123b32]/20 disabled:cursor-wait disabled:opacity-70"
                                disabled={processing}
                                type="submit"
                            >
                                {processing ? 'Signing in…' : 'Sign in'}
                            </button>
                        </form>
                    </div>
                </section>
            </main>
        </>
    );
}
