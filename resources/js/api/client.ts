const API_BASE_URL = '/api';

type ApiErrorPayload = {
    message?: unknown;
};

export class ApiError extends Error {
    constructor(
        message: string,
        readonly status: number,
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

    const payload = (await response.json().catch(() => undefined)) as ApiErrorPayload | T | undefined;

    if (!response.ok) {
        const message =
            payload && typeof payload === 'object' && 'message' in payload && typeof payload.message === 'string'
                ? payload.message
                : `The API request failed with status ${response.status}.`;

        throw new ApiError(message, response.status);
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
};
