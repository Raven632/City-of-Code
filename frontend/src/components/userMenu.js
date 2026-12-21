// Menü oben rechts für angemeldete Konten (Spiel und Lehrerbereich):
// Name mit Pfeil, darunter Sprache, "Zur Startseite", "Abmelden" und klein "Impressum · Datenschutz".
// Im Spiel zusätzlich "Klasse beitreten" (joinClass), sichtbar nur für Schüler*innen ohne Klasse.
import { t, getLanguage, setLanguage } from "../core/language.js";
import { ICONS } from "./icons.js";
import { legalLinksHTML } from "../legal/legal.js";

export function userMenuHTML({ joinClass = false } = {}) {
    const language = getLanguage();
    // bis der Name geladen ist, steht "Konto" auf dem Knopf (auch für Screenreader)
    return `
        <div class="user-menu">
            <button type="button" class="btn btn-ghost btn-sm user-menu-button" data-usermenu aria-expanded="false" aria-controls="user-menu-panel">
                <span data-user>${t("ui_account")}</span>${ICONS.chevronDown}
            </button>
            <div class="user-menu-panel" id="user-menu-panel" data-menu hidden>
                <div class="user-menu-row">
                    <span>${t("ui_language")}</span>
                    <div class="lang-switch" role="group" aria-label="${t("ui_language")}">
                        <button type="button" data-lang="de" aria-pressed="${language === "de"}">DE</button>
                        <button type="button" data-lang="en" aria-pressed="${language === "en"}">EN</button>
                    </div>
                </div>
                ${joinClass ? `<button type="button" class="user-menu-item" data-join-class hidden>${t("ui_join_class")}</button>` : ""}
                <button type="button" class="user-menu-item" data-home>${t("ui_to_start")}</button>
                <button type="button" class="user-menu-item" data-logout>${t("ui_logout")}</button>
                <nav class="user-menu-legal" aria-label="${t("ui_legal_links")}">${legalLinksHTML()}</nav>
            </div>
        </div>`;
}

// schließt ein offenes Menü, z. B. wenn im Spiel ein Dialog aufgeht
export function closeUserMenu() {
    document.querySelectorAll(".user-menu [data-menu]:not([hidden])").forEach(panel => {
        panel.hidden = true;
        panel.closest(".user-menu").querySelector("[data-usermenu]").setAttribute("aria-expanded", "false");
    });
}

// onHome / onLogout / onJoinClass kommen von der Seite (Router, Abmelden, Dialog im Spiel).
// Die Listener am Dokument entfernen sich selbst, sobald das Menü nicht mehr auf der Seite ist.
export function bindUserMenu(container, { onHome, onLogout, onJoinClass }) {
    const root = container.querySelector(".user-menu");
    const button = root.querySelector("[data-usermenu]");
    const panel = root.querySelector("[data-menu]");

    const setOpen = open => {
        panel.hidden = !open;
        button.setAttribute("aria-expanded", String(open));
    };

    button.addEventListener("click", event => {
        event.stopPropagation();
        setOpen(panel.hidden);
    });

    // pointerdown statt click: Tippen auf die Phaser-Karte erzeugt auf Touch-Geräten keinen click
    const onDocument = event => {
        if (!root.isConnected) {
            document.removeEventListener("pointerdown", onDocument);
            document.removeEventListener("keydown", onDocument);
            return;
        }
        if (panel.hidden) return;
        if (event.type === "keydown") {
            if (event.key !== "Escape") return;
            setOpen(false);
            // Escape gehört dem Menü: nicht zusätzlich das Platzieren im Spiel abbrechen
            event.stopPropagation();
            if (root.contains(document.activeElement)) button.focus();
        } else if (!root.contains(event.target)) {
            setOpen(false);
        }
    };
    document.addEventListener("pointerdown", onDocument);
    document.addEventListener("keydown", onDocument);

    // mit Tab aus dem Menü heraus: schließen (relatedTarget fehlt bei Mausklicks, das regelt pointerdown)
    root.addEventListener("focusout", event => {
        if (event.relatedTarget && !root.contains(event.relatedTarget)) setOpen(false);
    });

    root.querySelectorAll("[data-lang]").forEach(langButton => langButton.addEventListener("click", () => {
        if (langButton.dataset.lang === getLanguage()) return setOpen(false);
        setLanguage(langButton.dataset.lang);
        location.reload();
    }));
    root.querySelector("[data-home]").addEventListener("click", () => {
        setOpen(false);
        onHome();
    });
    root.querySelector("[data-logout]").addEventListener("click", () => {
        setOpen(false);
        onLogout();
    });
    // Impressum und Datenschutz sind normale Links (#/impressum): nur das Menü schließen
    root.querySelectorAll(".user-menu-legal a").forEach(link => link.addEventListener("click", () => setOpen(false)));
    const joinButton = root.querySelector("[data-join-class]");
    joinButton?.addEventListener("click", () => {
        setOpen(false);
        onJoinClass?.();
    });

    return {
        setName(name) {
            root.querySelector("[data-user]").textContent = name || t("ui_account");
            // Anfangsbuchstabe für schmale Bildschirme (theme.css)
            const initial = [...(name || "").trim()][0];
            if (initial) button.dataset.initial = initial.toUpperCase();
            else delete button.dataset.initial;
        },
        // nur ohne Klasse anbieten (state.user.class_id ist null)
        setJoinClass(visible) {
            if (joinButton) joinButton.hidden = !visible;
        },
        // nach einem Dialog aus dem Menü: Fokus zurück auf den Menüknopf
        focus: () => button.focus(),
        close: () => setOpen(false)
    };
}
