// Students section: students of a selected class, "remove students" dialog
// and the Student Details view.
import "./students.css";

import { t } from "../../../core/language/language.js";
import { escapeHTML } from "../../../core/utilities/html.js";
import { renderHeader, renderNotConnectedSection } from "../ui.js";

function renderClassFilter(state) {
    const options = state.classes.map(item => `
        <option
            value="${escapeHTML(item.id)}"
            ${String(item.id) === state.selectedClassId ? "selected" : ""}
        >
            ${escapeHTML(item.name)}
        </option>
    `).join("");

    return `
        <select id="student-class-filter">
            <option value="">
                ${escapeHTML(t("selectClass"))}
            </option>
            ${options}
        </select>
    `;
}

function renderStudentTable(state) {
    if (!state.selectedClassId) {
        return `<p>${escapeHTML(t("selectClassFirst"))}</p>`;
    }

    if (!state.students.length) {
        return `<p>${escapeHTML(t("noStudents"))}</p>`;
    }

    return `
        <div class="management-table-wrapper">
            <table class="management-table">
                <thead>
                    <tr>
                        <th>${escapeHTML(t("student"))}</th>
                        <th>${escapeHTML(t("progress"))}</th>
                        <th>${escapeHTML(t("activities"))}</th>
                    </tr>
                </thead>

                <tbody>
                    ${state.students.map(student => `
                        <tr>
                            <td>${escapeHTML(student.name)}</td>
                            <td>
                                ${student.progress == null ? "—" : `${escapeHTML(student.progress)}%`}
                            </td>
                            <td>
                                <button
                                    type="button"
                                    class="management-secondary-button"
                                    data-student-id="${escapeHTML(student.id)}"
                                >
                                    ${escapeHTML(t("activities"))}
                                </button>
                            </td>
                        </tr>
                    `).join("")}
                </tbody>
            </table>
        </div>
    `;
}

function renderStudentDetails(state) {
    const student = state.students.find(
        item => String(item.id) === String(state.selectedStudentId)
    );

    return `
        ${renderHeader(student?.name ?? t("studentDetails"), t("studentDetails"))}

        <section class="management-section">
            <div class="management-section-heading">
                <h2>${escapeHTML(t("studentDetails"))}</h2>
                <button type="button" class="management-secondary-button" data-action="close-student">
                    ← ${escapeHTML(t("students"))}
                </button>
            </div>
        </section>

        ${renderNotConnectedSection(t("progress"), "LOAD STUDENT DETAILS")}
    `;
}

export function renderRemoveStudentsList(listElement, state) {
    if (!state.students.length) {
        listElement.innerHTML = `<p>${escapeHTML(t("noStudents"))}</p>`;
        return;
    }

    listElement.innerHTML = state.students.map(student => `
        <div class="remove-student-row">
            <span>${escapeHTML(student.name)}</span>

            <button
                type="button"
                class="remove-student-button"
                data-remove-student="${escapeHTML(student.id)}"
                aria-label="${escapeHTML(t("remove"))} ${escapeHTML(student.name)}"
            >
                ×
            </button>
        </div>
    `).join("");
}

export const studentsSection = {
    id: "students",
    navLabelKey: () => "students",

    render({ state }) {
        if (state.selectedStudentId) {
            return renderStudentDetails(state);
        }

        return `
            ${renderHeader(t("students"))}

            <section class="management-section">
                <div class="management-section-heading">
                    <h2>${escapeHTML(t("students"))}</h2>

                    ${renderClassFilter(state)}

                    <button
                        type="button"
                        id="open-remove-students"
                        class="danger-button"
                        ${state.students.length ? "" : "disabled"}
                    >
                        ${escapeHTML(t("removeStudents"))}
                    </button>
                </div>

                <div id="students-list">
                    ${renderStudentTable(state)}
                </div>
            </section>
        `;
    }
};
