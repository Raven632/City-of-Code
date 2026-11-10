import { createTopbar } from "../components/topbar.js";
import { createMonitor } from "../components/monitor.js";
import { t } from "../core/language.js";
import { teacherApi } from "./teacherApi.js";

export function showTeacher(app) {
    if (!app) {
        console.error("showTeacher: app element was not provided.");
        return;
    }

    const state = {
        classes: [],
        students: [],
        selectedClassId: "",
        selectedPage: "home",
        loading: false,
        monitorOpen: false,
        error: ""
    };

    const label = (key, fallback) => {
        const translated = t(key);
        return translated && translated !== key ? translated : fallback;
    };

    const escapeHTML = value => String(value ?? "").replace(/[&<>"']/g, char => ({
        "&": "&amp;",
        "<": "&lt;",
        ">": "&gt;",
        '"': "&quot;",
        "'": "&#039;"
    })[char]);

    const root = document.createElement("div");
    root.className = "teacher-page";

    root.innerHTML = `
        <main class="teacher-layout">

            <section class="teacher-dashboard">

                <nav class="teacher-navigation">
                    <button type="button" data-page="home" class="active">
                        Dashboard
                    </button>

                    <button type="button" data-page="classes">
                        Meine Klassen
                    </button>

                    <button type="button" data-page="students">
                        Schüler
                    </button>
                </nav>

                <div id="teacher-view" class="teacher-view"></div>

            </section>

            <section class="monitor-drawer" id="teacher-monitor">

                <button type="button" class="monitor-open">
                    ‹
                </button>

                <div class="monitor-panel">

                    <button type="button" class="monitor-close">
                        ×
                    </button>

                    <div class="monitor-content" id="teacher-monitor-mount"></div>

                </div>

            </section>

        </main>

        <dialog class="teacher-modal" id="create-class-dialog">

            <form id="create-class-form">

                <h2>${escapeHTML(label("createNewClass", "Neue Klasse erstellen"))}</h2>

                <label for="class-name">
                    ${escapeHTML(label("className", "Klassenname"))}
                </label>

                <input
                    id="class-name"
                    name="name"
                    type="text"
                    maxlength="80"
                    required
                    autocomplete="off"
                >

                <div class="teacher-modal-actions">

                    <button type="button" id="cancel-create">
                        ${escapeHTML(label("cancel", "Abbrechen"))}
                    </button>

                    <button type="submit">
                        ${escapeHTML(label("createClass", "Klasse erstellen"))}
                    </button>

                </div>

            </form>

        </dialog>

        <dialog class="teacher-modal" id="remove-students-dialog">

            <div class="remove-students-header">

                <h2>${escapeHTML(label("removeStudents", "Schüler entfernen"))}</h2>

                <button type="button" id="close-remove-students">
                    ×
                </button>

            </div>

            <div id="remove-students-list"></div>

        </dialog>
    `;

    app.replaceChildren(root);

    // TOPBAR
    root.prepend(createTopbar("teacher"));

    // MONITOR
    root.querySelector("#teacher-monitor-mount")
        .appendChild(createMonitor("teacher"));

    const view = root.querySelector("#teacher-view");

    const monitor = root.querySelector("#teacher-monitor");

    const createDialog = root.querySelector("#create-class-dialog");

    const removeDialog = root.querySelector("#remove-students-dialog");

    const createForm = root.querySelector("#create-class-form");


    // ERROR HANDLING

    function showError(error) {
        console.error("Teacher dashboard:", error);

        state.error = error?.message ||
            label("requestFailed", "Die Anfrage ist fehlgeschlagen.");

        renderPage();
    }


    // STATISTICS

    function getStudentCount(classItem) {
        const count =
            classItem.student_count ??
            classItem.students_count ??
            classItem.studentsCount;

        return Number.isFinite(Number(count))
            ? Number(count)
            : null;
    }

    function getAverageProgress() {
        const values = state.students
            .map(student => Number(student.progress))
            .filter(value => Number.isFinite(value));

        if (!values.length) return "—";

        const average =
            values.reduce((sum, value) => sum + value, 0) /
            values.length;

        return `${Math.round(average)}%`;
    }


    // HEADER

    function renderHeader(title, description = "") {
        return `
            <header class="teacher-heading">

                <div>
                    <h1>${escapeHTML(title)}</h1>

                    ${description
                        ? `<p>${escapeHTML(description)}</p>`
                        : ""
                    }
                </div>

            </header>
        `;
    }


    // STATISTICS CARDS

    function renderStats() {
        const knownStudentCount = state.classes.reduce(
            (sum, item) => sum + (getStudentCount(item) ?? 0),
            0
        );

        const displayedStudentCount =
            knownStudentCount || state.students.length;

        return `
            <section class="teacher-stats">

                <article class="teacher-card">
                    <span>${escapeHTML(label("activeClasses", "Klassen"))}</span>
                    <strong>${state.classes.length}</strong>
                </article>

                <article class="teacher-card">
                    <span>${escapeHTML(label("students", "Schüler"))}</span>
                    <strong>${displayedStudentCount}</strong>
                </article>

                <article class="teacher-card">
                    <span>${escapeHTML(label("averageProgress", "Durchschnittlicher Fortschritt"))}</span>
                    <strong>${escapeHTML(getAverageProgress())}</strong>
                </article>

            </section>
        `;
    }


    // CLASS CARDS

    function renderClassCards(limit = Infinity) {
        if (!state.classes.length) {
            return `<p>${escapeHTML(label("noClasses", "Du hast noch keine Klassen."))}</p>`;
        }

        return `
            <div class="teacher-class-grid">

                ${state.classes.slice(0, limit).map(item => `

                    <article class="teacher-card teacher-class-card">

                        <h3>${escapeHTML(item.name)}</h3>

                        <p>
                            ${escapeHTML(label("classCode", "Class Code"))}:
                            ${escapeHTML(item.class_code || "—")}
                        </p>
                        <p>
                            ${escapeHTML(label("students", "Schüler"))}:
                            ${getStudentCount(item) ?? "—"}
                        </p>

                        <button
                            type="button"
                            class="teacher-secondary-button"
                            data-select-class="${escapeHTML(item.id)}"
                        >
                            ${escapeHTML(label("manageClass", "Klasse verwalten"))}
                        </button>

                    </article>

                `).join("")}

            </div>
        `;
    }


    // HOME PAGE

    function renderHome() {
        return `

            ${renderHeader(
                label("teacherDashboard", "Teacher Dashboard"),
                label("classOverviewDescription", "Klassen und Schülerverwaltung")
            )}

            ${renderStats()}

            <section class="teacher-section">

                <div class="teacher-section-heading">

                    <h2>${escapeHTML(label("myClasses", "Meine Klassen"))}</h2>

                    <button
                        type="button"
                        class="teacher-primary-button"
                        data-action="open-create"
                    >
                        + ${escapeHTML(label("createClass", "Klasse erstellen"))}
                    </button>

                </div>

                ${renderClassCards(3)}

            </section>
        `;
    }


    // CLASSES PAGE

    function renderClasses() {
        return `

            ${renderHeader(label("myClasses", "Meine Klassen"))}

            <section class="teacher-section">

                <div class="teacher-section-heading">

                    <h2>${escapeHTML(label("classOverview", "Klassenübersicht"))}</h2>

                    <button
                        type="button"
                        class="teacher-primary-button"
                        data-action="open-create"
                    >
                        + ${escapeHTML(label("createClass", "Klasse erstellen"))}
                    </button>

                </div>

                ${renderClassCards()}

            </section>
        `;
    }


    // STUDENTS PAGE

    function renderStudents() {
        const options = state.classes.map(item => `
            <option
                value="${escapeHTML(item.id)}"
                ${String(item.id) === state.selectedClassId ? "selected" : ""}
            >
                ${escapeHTML(item.name)}
            </option>
        `).join("");

        return `

            ${renderHeader(label("students", "Schüler"))}

            <section class="teacher-section">

                <div class="teacher-section-heading">

                    <h2>${escapeHTML(label("students", "Schüler"))}</h2>

                    <select id="student-class-filter">

                        <option value="">
                            ${escapeHTML(label("selectClass", "Klasse auswählen"))}
                        </option>

                        ${options}

                    </select>

                    <button
                        type="button"
                        id="open-remove-students"
                        class="danger-button"
                        ${state.students.length ? "" : "disabled"}
                    >
                        ${escapeHTML(label("removeStudents", "Schüler entfernen"))}
                    </button>

                </div>

                <div id="students-list">
                    ${renderStudentTable()}
                </div>

            </section>
        `;
    }


    // STUDENT TABLE

    function renderStudentTable() {
        if (!state.selectedClassId) {
            return `<p>${escapeHTML(label("selectClassFirst", "Bitte wähle zuerst eine Klasse aus."))}</p>`;
        }

        if (!state.students.length) {
            return `<p>${escapeHTML(label("noStudents", "Keine Schüler in dieser Klasse gefunden."))}</p>`;
        }

        return `

            <div class="teacher-table-wrapper">

                <table class="teacher-table">

                    <thead>
                        <tr>
                            <th>${escapeHTML(label("student", "Name"))}</th>
                            <th>${escapeHTML(label("progress", "Fortschritt"))}</th>
                            <th>${escapeHTML(label("activities", "Aktivitäten"))}</th>
                        </tr>
                    </thead>

                    <tbody>

                        ${state.students.map(student => `

                            <tr>

                                <td>${escapeHTML(student.name)}</td>

                                <td>
                                    ${student.progress == null
                                        ? "—"
                                        : `${escapeHTML(student.progress)}%`
                                    }
                                </td>

                                <td>
                                    <button
                                        type="button"
                                        class="teacher-secondary-button"
                                        data-student-id="${escapeHTML(student.id)}"
                                    >
                                        ${escapeHTML(label("activities", "Aktivitäten"))}
                                    </button>
                                </td>

                            </tr>

                        `).join("")}

                    </tbody>

                </table>

            </div>
        `;
    }


    // REMOVE STUDENTS LIST

    function renderRemoveStudentsList() {
        const list = root.querySelector("#remove-students-list");

        if (!state.students.length) {
            list.innerHTML = `<p>${escapeHTML(label("noStudents", "Keine Schüler gefunden."))}</p>`;
            return;
        }

        list.innerHTML = state.students.map(student => `

            <div class="remove-student-row">

                <span>${escapeHTML(student.name)}</span>

                <button
                    type="button"
                    class="remove-student-button"
                    data-remove-student="${escapeHTML(student.id)}"
                    aria-label="${escapeHTML(label("remove", "Entfernen"))} ${escapeHTML(student.name)}"
                >
                    ×
                </button>

            </div>

        `).join("");
    }


    // RENDER PAGE

    function renderPage() {
        root.querySelectorAll("[data-page]").forEach(button => {
            button.classList.toggle(
                "active",
                button.dataset.page === state.selectedPage
            );
        });

        if (state.loading) {
            view.innerHTML = `<p>${escapeHTML(label("loading", "Laden…"))}</p>`;
            return;
        }

        let content;

        if (state.selectedPage === "classes") {
            content = renderClasses();
        } else if (state.selectedPage === "students") {
            content = renderStudents();
        } else {
            content = renderHome();
        }

        view.innerHTML = `
            ${state.error
                ? `<p class="teacher-error" role="alert">${escapeHTML(state.error)}</p>`
                : ""
            }

            ${content}
        `;

        state.error = "";
    }


    // LOAD CLASSES

    async function loadClasses() {
        const result = await teacherApi.getClasses();

        state.classes = Array.isArray(result) ? result : [];

        if (
            state.selectedClassId &&
            !state.classes.some(
                item => String(item.id) === state.selectedClassId
            )
        ) {
            state.selectedClassId = "";
            state.students = [];
        }
    }


    // LOAD STUDENTS

    async function loadStudents(classId = state.selectedClassId) {
        if (!classId) {
            state.students = [];
            return;
        }

        const result = await teacherApi.getStudents(classId);

        state.students = Array.isArray(result) ? result : [];
    }


    // REFRESH

    async function refresh() {
        state.loading = true;
        renderPage();

        try {
            await loadClasses();

            if (state.selectedClassId) {
                await loadStudents();
            }

        } catch (error) {
            state.error = error?.message ||
                label("requestFailed", "Die Anfrage ist fehlgeschlagen.");

        } finally {
            state.loading = false;
            renderPage();
        }
    }


    // NAVIGATION

    root.querySelectorAll("[data-page]").forEach(button => {

        button.addEventListener("click", () => {

            state.selectedPage = button.dataset.page;

            renderPage();

        });

    });


    // DASHBOARD EVENTS

    view.addEventListener("click", async event => {

        const createButton = event.target.closest('[data-action="open-create"]');

        if (createButton) {
            createDialog.showModal();
            return;
        }


        // SELECT CLASS

        const classButton = event.target.closest("[data-select-class]");

        if (classButton) {

            state.selectedClassId = String(classButton.dataset.selectClass);

            state.selectedPage = "students";

            state.loading = true;

            renderPage();

            try {
                await loadStudents(state.selectedClassId);

            } catch (error) {
                state.error = error?.message ||
                    label("requestFailed", "Die Anfrage ist fehlgeschlagen.");

            } finally {
                state.loading = false;
                renderPage();
            }

            return;
        }


        // REMOVE STUDENTS DIALOG

        const removeButton = event.target.closest("#open-remove-students");

        if (removeButton) {
            renderRemoveStudentsList();
            removeDialog.showModal();
            return;
        }


        // STUDENT ACTIVITIES

        const studentButton = event.target.closest("[data-student-id]");

        if (studentButton) {
            console.info(
                "Selected student:",
                studentButton.dataset.studentId
            );
        }

    });


    // CLASS FILTER

    view.addEventListener("change", async event => {

        if (event.target.id !== "student-class-filter") return;

        state.selectedClassId = event.target.value;

        state.loading = true;

        renderPage();

        try {
            await loadStudents(state.selectedClassId);

        } catch (error) {
            state.error = error?.message ||
                label("requestFailed", "Die Anfrage ist fehlgeschlagen.");

        } finally {
            state.loading = false;
            renderPage();
        }

    });


    // CREATE CLASS

    root.querySelector("#cancel-create").addEventListener("click", () => {
        createDialog.close();
    });


    createForm.addEventListener("submit", async event => {

        event.preventDefault();

        const submitButton = createForm.querySelector('[type="submit"]');

        const name = new FormData(createForm)
            .get("name")
            ?.toString()
            .trim();

        if (!name) return;

        submitButton.disabled = true;

        try {

            await teacherApi.createClass(name);

            createDialog.close();

            createForm.reset();

            await loadClasses();

            state.selectedPage = "classes";

            renderPage();

        } catch (error) {

            showError(error);

        } finally {

            submitButton.disabled = false;

        }

    });


    // REMOVE STUDENTS

    root.querySelector("#close-remove-students").addEventListener("click", () => {
        removeDialog.close();
    });


    root.querySelector("#remove-students-list").addEventListener("click", async event => {

        const button = event.target.closest("[data-remove-student]");

        if (!button) return;

        const studentId = button.dataset.removeStudent;

        const student = state.students.find(
            item => String(item.id) === String(studentId)
        );

        if (!student) return;

        if (!window.confirm(
            `${label("remove", "Schüler entfernen")}: ${student.name}?`
        )) {
            return;
        }

        button.disabled = true;

        try {

            await teacherApi.removeStudent(studentId);

            state.students = state.students.filter(
                item => String(item.id) !== String(studentId)
            );

            renderPage();

            renderRemoveStudentsList();
        } catch (error) {
            button.disabled = false;
            showError(error);
        }
    });

    // MONITOR
    root.querySelector(".monitor-open").addEventListener("click", () => {
        monitor.classList.add("open");
        state.monitorOpen = true;
    });

    root.querySelector(".monitor-close").addEventListener("click", () => {
        monitor.classList.remove("open");
        state.monitorOpen = false;
    });

    // LANGUAGE CHANGE
    const handleLanguageChange = () => {
        renderPage();
        if (state.monitorOpen) {
            monitor.classList.add("open");
        }
    };

    window.addEventListener("languagechange", handleLanguageChange);

    // INITIALIZATION
    refresh();

    // CLEANUP
    return () => {
        window.removeEventListener(
            "languagechange",
            handleLanguageChange
        );
    };
}