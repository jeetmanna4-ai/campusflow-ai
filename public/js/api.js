const metaApiBase =
    typeof document !== "undefined"
        ? document.querySelector('meta[name="campusflow-api-base"]')?.getAttribute("content") || ""
        : "";

export const API_BASE_URL = String(window?.CAMPUSFLOW_API_BASE || metaApiBase || "").replace(/\/+$/, "");

export function resolveApiUrl(url) {
    if (!url) return API_BASE_URL || "/";
    if (/^https?:\/\//i.test(url)) return url;
    return `${API_BASE_URL}${url.startsWith("/") ? url : `/${url}`}`;
}

export async function apiRequest(url, options = {}) {
    const config = {
        credentials: API_BASE_URL ? "include" : "same-origin",
        headers: {
            "Content-Type": "application/json",
            ...(options.headers || {})
        },
        ...options
    };

    const response = await fetch(resolveApiUrl(url), config);

    let data = {};
    try {
        data = await response.json();
    } catch {
        data = {};
    }

    if (response.status === 401 && !options.skipAuthRedirect) {
        window.location.href = "/";
        throw new Error(data.error || "Session expired. Redirecting to login...");
    }

    if (!response.ok || data.success === false) {
        const err = new Error(data.error || `Request failed (${response.status})`);
        err.status = response.status;
        err.data = data;
        throw err;
    }

    return data;
}
