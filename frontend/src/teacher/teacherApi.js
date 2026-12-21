import { getToken } from "../core/api.js";

const API_BASE_URL = "/api";

function authHeader() {
    const token = getToken();
    return token ? { Authorization: `Bearer ${token}` } : {};
}

// Fehler mit HTTP-Status, damit die Seite 403 (kein Zugriff) und 401 (abgelaufen) unterscheiden kann
async function failure(response) {
    const data = await response.json().catch(() => ({}));
    const error = new Error(data.message || data.error || data.msg || `HTTP ${response.status}`);
    error.status = response.status;
    return error;
}

async function request(path, options = {}) {
    const response = await fetch(`${API_BASE_URL}${path}`, {
        ...options,
        headers: {
            "Content-Type": "application/json",
            ...authHeader(),
            ...options.headers,
        },
    });

    if (!response.ok) throw await failure(response);

    return response.json().catch(() => ({}));
}

// Dateiname aus "Content-Disposition: attachment; filename=..." lesen
function fileName(header) {
    const utf8 = /filename\*=UTF-8''([^;]+)/i.exec(header || "");
    if (utf8) return decodeURIComponent(utf8[1].trim());
    const plain = /filename="?([^";]+)"?/i.exec(header || "");
    return plain ? plain[1].trim() : "klasse.csv";
}

export const teacherApi = {
    async getClasses() {
        const data = await request("/teacher/classes");
        return data.classes ?? data;
    },

    async createClass(name) {
        return request("/teacher/classes", {
            method: "POST",
            body: JSON.stringify({ name }),
        });
    },

    async getStudents(classId) {
        const data = await request(
            `/teacher/classes/${classId}/students`
        );

        return data.students ?? data;
    },

    // Klasse löschen; die Schülerkonten bleiben ohne Klasse bestehen. Antwort: { id, unlinked_students }
    // Der Code legt die Klasse fest: IDs gelöschter Klassen vergibt SQLite neu (sonst 404)
    async deleteClass(classId, classCode) {
        return request(`/teacher/classes/${classId}`, {
            method: "DELETE",
            body: JSON.stringify({ class_code: classCode }),
        });
    },

    async removeStudent(studentId) {
        return request(`/teacher/students/${studentId}`, {
            method: "DELETE",
        });
    },

    // A15: CSV mit Token holen und über eine Blob-URL herunterladen
    async exportCsv(classId) {
        const response = await fetch(`${API_BASE_URL}/teacher/classes/${classId}/export.csv`, {
            headers: authHeader(),
        });

        if (!response.ok) throw await failure(response);

        const url = URL.createObjectURL(await response.blob());
        const link = document.createElement("a");
        link.href = url;
        link.download = fileName(response.headers.get("Content-Disposition"));
        document.body.append(link);
        link.click();
        link.remove();
        setTimeout(() => URL.revokeObjectURL(url), 1000);
    },
};
