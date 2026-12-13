// Classes section: class cards and "create class".
// Teacher: own classes. Admin: all classes (the backend decides what is returned).
import "./classes.css";

import { t } from "../../../core/language/language.js";
import { escapeHTML } from "../../../core/utilities/html.js";
import { renderHeader, getStudentCount } from "../ui.js";

export function renderClassCards(state, limit = Infinity) {
    if (!state.classes.length) {
        return `<p>${escapeHTML(t("noClasses"))}</p>`;
    }

    return `
        <div class="management-class-grid">
            ${state.classes.slice(0, limit).map(item => `
                <article class="management-card management-class-card">
                    <h3>${escapeHTML(item.name)}</h3>

                    <p>
                        ${escapeHTML(t("classCode"))}:
                        ${escapeHTML(item.class_code || "—")}
                    </p>
                    <p>
                        ${escapeHTML(t("students"))}:
                        ${getStudentCount(item) ?? "—"}
                    </p>
                    ${item.teacher ? `
                        <p>${escapeHTML(t("teacher"))}: ${escapeHTML(item.teacher)}</p>
                    ` : ""}

                    <button
                        type="button"
                        class="management-secondary-button"
                        data-select-class="${escapeHTML(item.id)}"
                    >
                        ${escapeHTML(t("manageClass"))}
                    </button>

                    <button
                        type="button"
                        class="danger-button"
                        data-delete-class="${escapeHTML(item.id)}"
                        ${state.pendingClassIds.has(String(item.id)) ? "disabled" : ""}
                    >
                        ${escapeHTML(t("deleteClass"))}
                    </button>
                </article>
            `).join("")}
        </div>
    `;
}

// Only teachers create classes (a class belongs to its teacher); the backend
// answers 403 for administrators.
export function renderCreateClassButton(role) {
    if (role !== "teacher") return "";

    return `
        <button
            type="button"
            class="management-primary-button"
            data-action="open-create"
        >
            + ${escapeHTML(t("createClass"))}
        </button>
    `;
}

export const classesSection = {
    id: "classes",
    navLabelKey: role => (role === "admin" ? "allClasses" : "myClasses"),

    render({ state }) {
        const title = t(state.role === "admin" ? "allClasses" : "myClasses");

        return `
            ${renderHeader(title)}

            <section class="management-section">
                <div class="management-section-heading">
                    <h2>${escapeHTML(t("classOverview"))}</h2>
                    ${renderCreateClassButton(state.role)}
                </div>

                ${renderClassCards(state)}
            </section>
        `;
    }
};
