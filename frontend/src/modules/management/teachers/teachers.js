// Teacher list — administrators only (see app/permissions.js).
// Data: GET /api/admin/teachers (loaded by management.js when the section opens).
// Deleting accounts (DELETE ACCOUNT) is not connected yet.
import { t } from "../../../core/language/language.js";
import { escapeHTML } from "../../../core/utilities/html.js";
import { formatDate } from "../../../core/utilities/format.js";
import { renderHeader } from "../ui.js";

export const teachersSection = {
    id: "teachers",
    navLabelKey: () => "teachers",

    render({ state }) {
        const rows = state.teachers.map(teacher => `
            <tr>
                <td>${escapeHTML(teacher.name)}</td>
                <td>${escapeHTML(teacher.class_count)}</td>
                <td>${escapeHTML(formatDate(teacher.created_at))}</td>
                <td>${escapeHTML(formatDate(teacher.last_active_at))}</td>
            </tr>
        `).join("");

        return `
            ${renderHeader(t("teachers"), t("teachersDescription"))}

            <section class="management-section">
                ${state.teachers.length ? `
                    <div class="management-table-wrapper">
                        <table class="management-table">
                            <thead>
                                <tr>
                                    <th>${escapeHTML(t("teacher"))}</th>
                                    <th>${escapeHTML(t("account_classes"))}</th>
                                    <th>${escapeHTML(t("account_created"))}</th>
                                    <th>${escapeHTML(t("account_last_active"))}</th>
                                </tr>
                            </thead>
                            <tbody>${rows}</tbody>
                        </table>
                    </div>
                ` : `<p>${escapeHTML(t("noTeachers"))}</p>`}
            </section>
        `;
    }
};
