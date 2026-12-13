// Management environment: ONE dashboard for teachers and administrators.
// Both roles use the same shell and sections; app/permissions.js decides which
// sections are visible. The backend stays authoritative for all data.
import "./management.css";

import { getRole } from "../../app/auth.js";
import { canSeeSection } from "../../app/permissions.js";
import { ApiError, apiErrorText } from "../../app/api-client.js";
import { t } from "../../core/language/language.js";
import { escapeHTML } from "../../core/utilities/html.js";
import { createTopbar } from "../../shared/topbar/topbar.js";
import { createMonitor } from "../student/editor/monitor.js";
import * as api from "./api/management.api.js";

import { overviewSection } from "./overview/overview.js";
import { classesSection } from "./classes/classes.js";
import { studentsSection, renderRemoveStudentsList } from "./students/students.js";
import { progressSection } from "./progress/progress.js";
import { activitySection } from "./activity/activity.js";
import { statisticsSection } from "./statistics/statistics.js";
import { teachersSection } from "./teachers/teachers.js";
import { logsSection } from "./logs/logs.js";

const SECTIONS = [
    overviewSection,
    classesSection,
    studentsSection,
    progressSection,
    activitySection,
    statisticsSection,
    teachersSection,
    logsSection
];

const errorText = error => apiErrorText(error);

// 404 on DELETE = it is already gone (double click, second tab, other admin).
const isAlreadyGone = error => error instanceof ApiError && error.status === 404;

export function showManagement(app) {
    const role = getRole();
    const sections = SECTIONS.filter(section => canSeeSection(section.id, role));

    const state = {
        role,
        classes: [],
        students: [],
        selectedClassId: "",
        selectedStudentId: "",
        selectedPage: sections[0].id,
        teachers: [],
        logs: [],
        logFilter: { event: "", level: "" },
        // ids with a delete request in flight: a second click does nothing
        pendingClassIds: new Set(),
        pendingStudentIds: new Set(),
        loading: false,
        error: "",
        notice: ""
    };

    const root = document.createElement("div");
    root.className = "management-page";

    root.innerHTML = `
        <main class="management-layout">

            <section class="management-dashboard">

                <nav
                    class="management-navigation"
                    data-heading="${escapeHTML(t(role === "admin" ? "adminArea" : "teacherArea"))}"
                >
                    ${sections.map(section => `
                        <button type="button" data-page="${section.id}">
                            ${escapeHTML(t(section.navLabelKey(role)))}
                        </button>
                    `).join("")}
                </nav>

                <div id="management-view" class="management-view"></div>

            </section>

            <section class="monitor-drawer" id="management-monitor">

                <button type="button" class="monitor-open">
                    ‹
                </button>

                <div class="monitor-panel">

                    <button type="button" class="monitor-close">
                        ×
                    </button>

                    <div class="monitor-content" id="management-monitor-mount"></div>

                </div>

            </section>

        </main>

        <dialog class="management-modal" id="create-class-dialog">
            <form id="create-class-form">
                <h2>${escapeHTML(t("createNewClass"))}</h2>

                <label for="class-name">
                    ${escapeHTML(t("className"))}
                </label>

                <input
                    id="class-name"
                    name="name"
                    type="text"
                    maxlength="80"
                    required
                    autocomplete="off"
                >

                <div class="management-modal-actions">
                    <button type="button" id="cancel-create">
                        ${escapeHTML(t("cancel"))}
                    </button>

                    <button type="submit">
                        ${escapeHTML(t("createClass"))}
                    </button>
                </div>
            </form>
        </dialog>

        <dialog class="management-modal" id="remove-students-dialog">
            <div class="remove-students-header">
                <h2>${escapeHTML(t("removeStudents"))}</h2>

                <button type="button" id="close-remove-students">
                    ×
                </button>
            </div>

            <div id="remove-students-list"></div>
        </dialog>
    `;

    app.replaceChildren(root);

    root.prepend(createTopbar());
    root.querySelector("#management-monitor-mount").appendChild(createMonitor().element);

    const view = root.querySelector("#management-view");
    const monitor = root.querySelector("#management-monitor");
    const createDialog = root.querySelector("#create-class-dialog");
    const createForm = root.querySelector("#create-class-form");
    const removeDialog = root.querySelector("#remove-students-dialog");
    const removeList = root.querySelector("#remove-students-list");

    // ---------- rendering ----------

    function renderPage() {
        root.querySelectorAll("[data-page]").forEach(button => {
            button.classList.toggle("active", button.dataset.page === state.selectedPage);
        });

        if (state.loading) {
            view.innerHTML = `<p>${escapeHTML(t("loading"))}</p>`;
            return;
        }

        const section = sections.find(item => item.id === state.selectedPage) ?? sections[0];

        view.innerHTML = `
            ${state.error
                ? `<p class="management-error" role="alert">${escapeHTML(state.error)}</p>`
                : ""
            }
            ${state.notice
                ? `<p class="management-notice" role="status">${escapeHTML(state.notice)}</p>`
                : ""
            }

            ${section.render({ state })}
        `;

        state.error = "";
        state.notice = "";
    }

    function showError(error) {
        console.warn("Management dashboard:", error);
        state.error = errorText(error);
        renderPage();
    }

    function showNotice(message) {
        state.notice = message;
        renderPage();
    }

    // ---------- data ----------

    async function loadClasses() {
        const result = await api.getClasses();
        state.classes = Array.isArray(result) ? result : [];

        if (
            state.selectedClassId &&
            !state.classes.some(item => String(item.id) === state.selectedClassId)
        ) {
            state.selectedClassId = "";
            state.students = [];
        }
    }

    async function loadStudents(classId = state.selectedClassId) {
        if (!classId) {
            state.students = [];
            return;
        }

        const result = await api.getStudents(classId);
        state.students = Array.isArray(result) ? result : [];
    }

    // Run an async loader with the loading indicator and error banner.
    async function withLoading(task) {
        state.loading = true;
        renderPage();

        try {
            await task();
        } catch (error) {
            state.error = errorText(error);
        } finally {
            state.loading = false;
            renderPage();
        }
    }

    function refresh() {
        return withLoading(async () => {
            await loadClasses();
            if (state.selectedClassId) await loadStudents();
        });
    }

    async function loadTeachers() {
        const result = await api.getTeachers();
        state.teachers = Array.isArray(result) ? result : [];
    }

    async function loadLogs() {
        const result = await api.getServerLogs(state.logFilter);
        state.logs = Array.isArray(result) ? result : [];
    }

    // Sections whose data is loaded when they are opened.
    const SECTION_LOADERS = { teachers: loadTeachers, logs: loadLogs };

    // ---------- navigation ----------

    root.querySelector(".management-navigation").addEventListener("click", event => {
        const button = event.target.closest("[data-page]");
        if (!button) return;

        state.selectedPage = button.dataset.page;
        state.selectedStudentId = "";

        const loader = SECTION_LOADERS[state.selectedPage];
        if (loader) withLoading(loader);
        else renderPage();
    });

    // ---------- section events ----------

    view.addEventListener("click", event => {
        if (event.target.closest('[data-action="open-create"]')) {
            createDialog.showModal();
            return;
        }

        const deleteClassButton = event.target.closest("[data-delete-class]");
        if (deleteClassButton) {
            deleteClassById(deleteClassButton.dataset.deleteClass);
            return;
        }

        if (event.target.closest('[data-action="refresh-logs"]')) {
            withLoading(loadLogs);
            return;
        }

        const classButton = event.target.closest("[data-select-class]");
        if (classButton) {
            state.selectedClassId = String(classButton.dataset.selectClass);
            state.selectedStudentId = "";
            state.selectedPage = "students";
            withLoading(() => loadStudents(state.selectedClassId));
            return;
        }

        if (event.target.closest("#open-remove-students")) {
            renderRemoveStudentsList(removeList, state);
            removeDialog.showModal();
            return;
        }

        const studentButton = event.target.closest("[data-student-id]");
        if (studentButton) {
            state.selectedStudentId = studentButton.dataset.studentId;
            renderPage();
            return;
        }

        if (event.target.closest('[data-action="close-student"]')) {
            state.selectedStudentId = "";
            renderPage();
        }
    });

    view.addEventListener("change", event => {
        const logFilter = event.target.dataset.logFilter;
        if (logFilter) {
            state.logFilter = { ...state.logFilter, [logFilter]: event.target.value };
            withLoading(loadLogs);
            return;
        }

        if (event.target.id !== "student-class-filter") return;

        state.selectedClassId = event.target.value;
        withLoading(() => loadStudents(state.selectedClassId));
    });

    // ---------- delete class ----------

    async function deleteClassById(classId) {
        const key = String(classId);
        const item = state.classes.find(entry => String(entry.id) === key);
        if (!item || state.pendingClassIds.has(key)) return;

        const question = t("confirmDeleteClass")
            .replace("{name}", item.name)
            .replace("{count}", item.student_count ?? "?");
        if (!window.confirm(question)) return;

        state.pendingClassIds.add(key);
        renderPage();

        try {
            // The class disappears only after the backend confirms.
            await api.deleteClass(key);
            state.pendingClassIds.delete(key);
            removeClassFromState(key);
            showNotice(t("classDeleted").replace("{name}", item.name));
        } catch (error) {
            state.pendingClassIds.delete(key);
            if (isAlreadyGone(error)) {
                removeClassFromState(key);
                showNotice(t("classAlreadyDeleted"));
            } else {
                showError(error);
            }
        }
    }

    function removeClassFromState(key) {
        state.classes = state.classes.filter(entry => String(entry.id) !== key);
        if (state.selectedClassId === key) {
            state.selectedClassId = "";
            state.students = [];
        }
    }

    // ---------- create class ----------

    root.querySelector("#cancel-create").addEventListener("click", () => {
        createDialog.close();
    });

    createForm.addEventListener("submit", async event => {
        event.preventDefault();

        const submitButton = createForm.querySelector('[type="submit"]');
        const name = new FormData(createForm).get("name")?.toString().trim();
        if (!name || submitButton.disabled) return;

        submitButton.disabled = true;

        try {
            await api.createClass({ name });
            createDialog.close();
            createForm.reset();
            await loadClasses();
            state.selectedPage = "classes";
            renderPage();
        } catch (error) {
            createDialog.close();
            showError(error);
        } finally {
            submitButton.disabled = false;
        }
    });

    // ---------- remove students ----------

    root.querySelector("#close-remove-students").addEventListener("click", () => {
        removeDialog.close();
    });

    removeList.addEventListener("click", async event => {
        const button = event.target.closest("[data-remove-student]");
        if (!button) return;

        const studentId = String(button.dataset.removeStudent);
        const student = state.students.find(item => String(item.id) === studentId);
        if (!student || state.pendingStudentIds.has(studentId)) return;

        if (!window.confirm(t("confirmRemoveStudent").replace("{name}", student.name))) return;

        state.pendingStudentIds.add(studentId);
        button.disabled = true;

        const removeFromList = () => {
            state.students = state.students.filter(item => String(item.id) !== studentId);
            const classItem = state.classes.find(item => String(item.id) === state.selectedClassId);
            if (classItem && Number.isFinite(classItem.student_count)) classItem.student_count -= 1;
        };

        // The dialog covers the page, so its result is also shown inside the dialog.
        let dialogMessage = null;

        try {
            // The student disappears from the list only after the backend confirms.
            await api.removeStudent(studentId);
            removeFromList();
            showNotice(t("studentRemoved").replace("{name}", student.name));
            dialogMessage = { className: "management-notice", text: t("studentRemoved").replace("{name}", student.name) };
        } catch (error) {
            if (isAlreadyGone(error)) {
                removeFromList();
                showNotice(t("studentAlreadyRemoved"));
                dialogMessage = { className: "management-notice", text: t("studentAlreadyRemoved") };
            } else {
                showError(error);
                dialogMessage = { className: "management-error", text: errorText(error) };
            }
        } finally {
            state.pendingStudentIds.delete(studentId);
            renderRemoveStudentsList(removeList, state);
            if (dialogMessage) {
                const message = document.createElement("p");
                message.className = dialogMessage.className;
                message.setAttribute("role", "status");
                message.textContent = dialogMessage.text;
                removeList.prepend(message);
            }
        }
    });

    // ---------- slide-out monitor ----------

    root.querySelector(".monitor-open").addEventListener("click", () => {
        monitor.classList.add("open");
    });

    root.querySelector(".monitor-close").addEventListener("click", () => {
        monitor.classList.remove("open");
    });

    refresh();
}
