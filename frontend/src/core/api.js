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
    if (!response.ok) {
        const error = new Error(data.error || data.msg || `HTTP ${response.status}`);
        error.status = response.status;
        // festes Kürzel für übersetzbare Fehler (z. B. teacher_code_wrong), falls der Server eins schickt
        if (typeof data.code === "string") error.code = data.code;
        throw error;
    }
    return data;
}

export function logout() {
    localStorage.removeItem("token");
    localStorage.removeItem("role");
    localStorage.removeItem("cityOfCode_route");
}

// Startseite des angemeldeten Kontos, sonst die Landingpage
export function homePage() {
    if (!localStorage.getItem("token")) return "start";
    return { teacher: "teacher", student: "student", admin: "admin" }[localStorage.getItem("role")] || "start";
}
