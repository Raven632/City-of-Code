// Small render helpers shared by the management sections.
import { t } from "../../core/language/language.js";
import { escapeHTML } from "../../core/utilities/html.js";

export function renderHeader(title, description = "") {
    return `
        <header class="management-heading">
            <div>
                <h1>${escapeHTML(title)}</h1>
                ${description ? `<p>${escapeHTML(description)}</p>` : ""}
            </div>
        </header>
    `;
}

// Placeholder content for a section whose data request is not implemented yet.
export function renderNotConnectedSection(title, requestName) {
    return `
        <section class="management-section">
            <div class="management-section-heading">
                <h2>${escapeHTML(title)}</h2>
            </div>
            <p>${escapeHTML(t("section_not_connected"))}</p>
            <p><code>API REQUEST: ${escapeHTML(requestName)}</code></p>
        </section>
    `;
}

export function getStudentCount(classItem) {
    const count =
        classItem.student_count ??
        classItem.students_count ??
        classItem.studentsCount;

    return Number.isFinite(Number(count)) ? Number(count) : null;
}
