export class ApiError extends Error {
    status;
    constructor(message, status) {
        super(message);
        this.name = "ApiError";
        this.status = status;
    }
}
export async function requestJson(url, options = {}) {
    const headers = new Headers(options.headers);
    if (!(options.body instanceof FormData))
        headers.set("Content-Type", "application/json");
    const response = await fetch(url, { ...options, headers });
    const payload = (await response.json().catch(() => ({})));
    if (!response.ok) {
        throw new ApiError(payload.detail ?? `Request failed with status ${response.status}`, response.status);
    }
    return payload;
}
export function errorMessage(error) {
    return error instanceof Error ? error.message : "An unexpected error occurred";
}
