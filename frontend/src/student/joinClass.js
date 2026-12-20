// "Klasse beitreten": Dialog aus dem Kontomenü für Schüler*innen, die sich ohne Klassencode registriert haben.
// Enter tritt bei, Esc oder "Abbrechen" schließt. Ein Wechsel der Klasse ist nicht vorgesehen (Server: 409).
import { t } from "../core/language.js";
import { api } from "../core/api.js";

// Kürzel aus der Antwort des Servers -> Text in der eingestellten Sprache
const ERRORS = {
    class_code_missing: "ui_join_class_err_missing",
    class_code_wrong: "ui_join_class_err_wrong",
    already_in_class: "ui_join_class_err_already"
};

function errorKey(error) {
    if (ERRORS[error.code]) return ERRORS[error.code];
    // nginx begrenzt die Versuche (wie bei Anmeldung und Registrierung)
    if (error.status === 429) return "ui_join_class_err_busy";
    return "ui_join_class_err_other";
}

// modal: Dialog-Helfer der Spielseite, gibt { el, close } zurück.
// onJoined({ class_id, class_name }) nach dem Beitritt, onAlready() wenn schon eine Klasse eingetragen ist,
// onSessionLost() bei abgelaufener Anmeldung, onClosed() nach jedem Schließen (Fokus zurück zum Menü).
export function openJoinClass({ modal, onJoined, onAlready, onSessionLost, onClosed }) {
    const { el, close } = modal(`
        <form class="g-join" novalidate>
            <h2 id="g-join-title">${t("ui_join_class")}</h2>
            <p>${t("ui_join_class_text")}</p>
            <label class="field g-join-field">
                <span>${t("ui_join_class_code")}</span>
                <input name="classCode" maxlength="20" autocomplete="off" autocapitalize="off" autocorrect="off" spellcheck="false" placeholder="${t("ui_auth_class_code_placeholder")}" aria-describedby="g-join-error">
            </label>
            <p class="g-join-error" id="g-join-error" role="alert"></p>
            <div class="g-modal-actions">
                <button type="button" class="btn" data-cancel>${t("ui_join_class_cancel")}</button>
                <button type="submit" class="btn btn-primary" data-submit>${t("ui_join_class_submit")}</button>
            </div>
        </form>`);
    el.setAttribute("aria-labelledby", "g-join-title");

    const form = el.querySelector("form");
    const input = form.querySelector("input");
    const submit = form.querySelector("[data-submit]");
    const errorEl = form.querySelector(".g-join-error");
    let busy = false;
    let closed = false;

    const showError = key => {
        errorEl.textContent = key ? t(key) : "";
        input.setAttribute("aria-invalid", String(Boolean(key)));
    };

    function finish({ focusMenu = true } = {}) {
        if (closed) return;
        closed = true;
        document.removeEventListener("keydown", onKey, true);
        // nur den eigenen Dialog schließen, falls inzwischen ein anderer offen ist
        if (el.isConnected) close();
        if (focusMenu) onClosed?.();
    }

    // Esc schließt den Dialog und geht nicht weiter (z. B. nicht an das Platzieren im Spiel)
    function onKey(event) {
        if (!el.isConnected) return finish({ focusMenu: false });
        if (event.key !== "Escape") return;
        event.preventDefault();
        event.stopPropagation();
        finish();
    }
    document.addEventListener("keydown", onKey, true);

    form.querySelector("[data-cancel]").addEventListener("click", () => finish());
    input.addEventListener("input", () => {
        if (errorEl.textContent && !submit.disabled) showError(null);
    });

    form.addEventListener("submit", async event => {
        event.preventDefault();
        if (busy || closed) return;
        // Leerzeichen am Rand weg; Groß-/Kleinschreibung gleicht der Server an
        const code = input.value.trim();
        if (!code) {
            showError("ui_join_class_err_missing");
            input.focus();
            return;
        }
        busy = true;
        submit.disabled = true;
        showError(null);
        let result;
        try {
            result = await api("/student/class", { method: "POST", body: { class_code: code } });
        } catch (error) {
            busy = false;
            if (closed) return;
            if (error.status === 401 || error.status === 422) {
                finish({ focusMenu: false });
                onSessionLost?.();
                return;
            }
            showError(errorKey(error));
            if (error.code === "already_in_class") {
                // nochmal versuchen ändert nichts: "Beitreten" verschwindet, "Abbrechen" heißt jetzt "Schließen"
                onAlready?.();
                submit.hidden = true;
                const cancel = form.querySelector("[data-cancel]");
                cancel.textContent = t("g_close");
                cancel.focus();
                return;
            }
            submit.disabled = false;
            input.focus();
            input.select();
            return;
        }
        busy = false;
        finish();
        onJoined?.(result);
    });

    input.focus();
}
