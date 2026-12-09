import type { ApiErrorResponse } from '../types/api';

const API_BASE_URL = '/api';

function isApiErrorResponse(payload: unknown): payload is ApiErrorResponse {
    if (typeof payload !== 'object' || payload === null) return false;

    const hasMessage = 'message' in payload && typeof payload.message === 'string';
    const hasErrors =
        'errors' in payload &&
        typeof payload.errors === 'object' &&
        payload.errors !== null &&
        Object.values(payload.errors).every(
            (messages) => Array.isArray(messages) && messages.every((message) => typeof message === 'string'),
        );

    return hasMessage || hasErrors;
}

export class ApiError extends Error {
    constructor(
        message: string,
        readonly status: number,
        readonly code?: string,
        readonly errors?: Record<string, string[]>,
    ) {
        super(message);
        this.name = 'ApiError';
    }
}

export async function apiRequest<T>(path: string, options: RequestInit = {}): Promise<T> {
    const headers = new Headers(options.headers);
    headers.set('Accept', 'application/json');
    if (options.body && !headers.has('Content-Type')) {
        headers.set('Content-Type', 'application/json');
    }
    if (options.method && !['GET', 'HEAD', 'OPTIONS'].includes(options.method.toUpperCase())) {
        const csrfToken = document.querySelector<HTMLMetaElement>('meta[name="csrf-token"]')?.content;
        if (csrfToken) headers.set('X-CSRF-TOKEN', csrfToken);
    }

    const response = await fetch(`${API_BASE_URL}${path}`, {
        ...options,
        credentials: 'same-origin',
        headers,
    });

    if (response.status === 401) {
        if (window.location.pathname !== '/login') window.location.assign('/login');
        throw new ApiError('Your session has expired. Please sign in again.', response.status);
    }

    if (response.status === 419) {
        window.location.reload();
        throw new ApiError('Your session has expired. Refreshing the page.', response.status);
    }

    const responseBody = await response.text();
    let payload: unknown;

    try {
        payload = responseBody ? JSON.parse(responseBody) : undefined;
    } catch {
        throw new ApiError('The API returned an invalid JSON response.', response.status);
    }

    if (!response.ok) {
        const errorPayload = isApiErrorResponse(payload) ? payload : undefined;
        const validationMessage = errorPayload?.errors ? Object.values(errorPayload.errors).flat()[0] : undefined;

        throw new ApiError(
            errorPayload?.message ?? validationMessage ?? `The API request failed with status ${response.status}.`,
            response.status,
            errorPayload?.code,
            errorPayload?.errors,
        );
    }

    if (payload === undefined && response.status !== 204) {
        throw new ApiError('The API returned an empty response.', response.status);
    }

    return payload as T;
}

export const api = {
    get<T>(path: string, signal?: AbortSignal) {
        return apiRequest<T>(path, { method: 'GET', signal });
    },

    post<T>(path: string, body: unknown) {
        return apiRequest<T>(path, { method: 'POST', body: JSON.stringify(body) });
    },

    patch<T>(path: string, body: unknown) {
        return apiRequest<T>(path, { method: 'PATCH', body: JSON.stringify(body) });
    },

    delete<T>(path: string, body?: unknown) {
        return apiRequest<T>(
            path,
            body === undefined ? { method: 'DELETE' } : { method: 'DELETE', body: JSON.stringify(body) },
        );
    },
};
