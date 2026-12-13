// Overview (dashboard home): statistics cards and the first classes.
import "./overview.css";

import { t } from "../../../core/language/language.js";
import { escapeHTML } from "../../../core/utilities/html.js";
import { renderHeader, getStudentCount } from "../ui.js";
import { renderClassCards, renderCreateClassButton } from "../classes/classes.js";

function getAverageProgress(students) {
    const values = students
        .map(student => Number(student.progress))
        .filter(value => Number.isFinite(value));

    if (!values.length) return "—";

    const average = values.reduce((sum, value) => sum + value, 0) / values.length;
    return `${Math.round(average)}%`;
}

function renderStats(state) {
    const knownStudentCount = state.classes.reduce(
        (sum, item) => sum + (getStudentCount(item) ?? 0),
        0
    );

    const displayedStudentCount = knownStudentCount || state.students.length;

    return `
        <section class="management-stats">
            <article class="management-card">
                <span>${escapeHTML(t("activeClasses"))}</span>
                <strong>${state.classes.length}</strong>
            </article>

            <article class="management-card">
                <span>${escapeHTML(t("students"))}</span>
                <strong>${displayedStudentCount}</strong>
            </article>

            <article class="management-card">
                <span>${escapeHTML(t("averageProgress"))}</span>
                <strong>${escapeHTML(getAverageProgress(state.students))}</strong>
            </article>
        </section>
    `;
}

export const overviewSection = {
    id: "overview",
    navLabelKey: () => "dashboard",

    render({ state }) {
        const isAdmin = state.role === "admin";

        return `
            ${renderHeader(
                t(isAdmin ? "adminDashboard" : "teacherDashboard"),
                t(isAdmin ? "adminOverviewDescription" : "classOverviewDescription")
            )}

            ${renderStats(state)}

            <section class="management-section">
                <div class="management-section-heading">
                    <h2>${escapeHTML(t(isAdmin ? "allClasses" : "myClasses"))}</h2>
                    ${renderCreateClassButton(state.role)}
                </div>

                ${renderClassCards(state, 3)}
            </section>
        `;
    }
};
