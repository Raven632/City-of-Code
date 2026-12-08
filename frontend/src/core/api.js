// Ein Weg zum Backend: Token mitsenden, Fehlertext des Servers als Error werfen.
export async function api(path, { method = "GET", body } = {}) {
    const token = localStorage.getItem("token");

    const response = await fetch(`/api${path}`, {
        method,
        headers: {
            ...(body ? { "Content-Type": "application/json" } : {}),
            ...(token ? { Authorization: `Bearer ${token}` } : {})
        },
        body: body ? JSON.stringify(body) : undefined
    });

    const data = await response.json().catch(() => ({}));
    if (!response.ok) throw new Error(data.error || data.msg || `HTTP ${response.status}`);
    return data;
}

export function logout() {
    localStorage.removeItem("token");
}
