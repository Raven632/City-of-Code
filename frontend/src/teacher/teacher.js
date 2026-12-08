import { createTopbar } from "../components/topbar.js";
import { t } from "../core/language.js";
import { teacherApi } from "./teacherApi.js";

const escapeHTML = value => String(value ?? "").replace(/[&<>"']/g, char => ({
    "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#039;"
})[char]);

export function showTeacher(app) {
    const state = { classes: [], students: [], selectedId: null, error: "" };

    app.innerHTML = `
        <main class="teacher">
            <aside class="panel">
                <div class="panel-head">${t("myClasses")}</div>
                <ul class="class-list"></ul>
                <form class="new-class">
                    <input name="name" maxlength="80" placeholder="${t("cc_new_class_placeholder")}" aria-label="${t("className")}" required>
                    <button type="submit" class="btn btn-small btn-primary">+</button>
                </form>
            </aside>
            <section class="class-detail"></section>
        </main>
    `;
    app.prepend(createTopbar("teacher"));

    const list = app.querySelector(".class-list");
    const detail = app.querySelector(".class-detail");
    const newClassForm = app.querySelector(".new-class");

    const selected = () => state.classes.find(c => c.id === state.selectedId);

    function renderList() {
        list.innerHTML = state.classes.length
            ? state.classes.map(c => `
                <li><button type="button" data-id="${c.id}" aria-current="${c.id === state.selectedId}">
                    <span>${escapeHTML(c.name)}</span><span class="mono">${escapeHTML(c.class_code)}</span>
                </button></li>`).join("")
            : `<li class="empty">${t("noClasses")}</li>`;
    }

    function renderDetail() {
        const item = selected();
        const error = state.error ? `<p class="status error" role="alert">${escapeHTML(state.error)}</p>` : "";

        if (!item) {
            detail.innerHTML = `${error}<div class="panel empty">${t("cc_teacher_empty")}</div>`;
            return;
        }

        const rows = state.students.map(s => `
            <tr>
                <td>${escapeHTML(s.name)}</td>
                <td><span class="bar"><div style="width:${Number(s.progress) || 0}%"></div></span><span class="mono">${Number(s.progress) || 0}%</span></td>
            </tr>`).join("");

        detail.innerHTML = `
            ${error}
            <div class="panel class-head">
                <div>
                    <h1>${escapeHTML(item.name)}</h1>
                    <p class="muted">${t("cc_code_hint")}</p>
                </div>
                <div class="code-box">
                    <span class="code">${escapeHTML(item.class_code)}</span>
                    <button type="button" class="btn btn-small" data-copy>${t("cc_copy")}</button>
                </div>
            </div>
            <div class="panel">
                <div class="panel-head">
                    <span>${t("students")} · ${state.students.length}</span>
                    <button type="button" class="btn btn-small btn-ghost" data-refresh>↻ ${t("cc_refresh")}</button>
                </div>
                ${state.students.length
                    ? `<table><thead><tr><th>${t("username")}</th><th>${t("progress")}</th></tr></thead><tbody>${rows}</tbody></table>`
                    : `<p class="empty">${t("noStudents")} ${t("cc_code_hint")}</p>`}
            </div>
        `;
    }

    function render() {
        renderList();
        renderDetail();
        state.error = "";
    }

    async function run(task) {
        try {
            await task();
        } catch (error) {
            state.error = error.message;
        }
        render();
    }

    async function selectClass(id) {
        state.selectedId = id;
        state.students = await teacherApi.getStudents(id);
    }

    list.addEventListener("click", event => {
        const button = event.target.closest("[data-id]");
        if (button) run(() => selectClass(Number(button.dataset.id)));
    });

    detail.addEventListener("click", event => {
        if (event.target.closest("[data-refresh]")) run(() => selectClass(state.selectedId));
        if (event.target.closest("[data-copy]")) {
            navigator.clipboard?.writeText(selected().class_code);
            event.target.textContent = "✓";
        }
    });

    newClassForm.addEventListener("submit", event => {
        event.preventDefault();
        const name = newClassForm.name.value.trim();
        if (!name) return;
        run(async () => {
            const created = await teacherApi.createClass(name);
            newClassForm.reset();
            state.classes = await teacherApi.getClasses();
            await selectClass(created.id);
        });
    });

    run(async () => {
        state.classes = await teacherApi.getClasses();
        if (state.classes.length) await selectClass(state.classes[0].id);
    });
}
