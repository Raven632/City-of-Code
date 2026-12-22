// Schrift: IBM Plex Sans für die Oberfläche, IBM Plex Mono nur für Code (lokal gebündelt, kein CDN)
import "@fontsource/ibm-plex-sans/400.css";
import "@fontsource/ibm-plex-sans/500.css";
import "@fontsource/ibm-plex-sans/600.css";
import "@fontsource/ibm-plex-mono/400.css";
import "@fontsource/ibm-plex-mono/500.css";
import { router } from "./core/router.js";
import { homePage, getToken, dropLegacyLogin } from "./core/api.js";

import { showRegistration } from "./registration/registration.js";
import { showStart } from "./start/start.js";
import { showTeacher } from "./teacher/teacher.js";
import { showVideo } from "./video/video.js";
import { showImpressum, showDatenschutz } from "./legal/legal.js";
import { LEGAL_READY } from "./legal/angaben.js";


const routes = {
    start: showStart,
    registration: showRegistration,
    // Rundgang als Video: ohne Anmeldung erreichbar
    video: showVideo,
    // Impressum und Datenschutz: ohne Anmeldung erreichbar, aber erst, wenn alle Angaben ausgefüllt sind
    ...(LEGAL_READY ? { impressum: showImpressum, datenschutz: showDatenschutz } : {}),
    // Spielansicht mit Phaser und Python erst bei Bedarf laden (Startseite bleibt schnell)
    student: app => import("./student/student.js").then(m => (router.current === "student" ? m.showStudent(app) : undefined)),
    teacher: showTeacher,
    // Admin-Ansicht ist nur ein Entwurf ohne Backend: nur beim Entwickeln (npm run dev),
    // nicht in der gebauten Seite auf dem Server
    ...(import.meta.env.DEV ? { admin: app => import("./admin/admin.js").then(m => m.showAdmin(app)) } : {})
};

// Geschützte Seiten nur mit Anmeldung
const NEEDS_LOGIN = new Set(["student", "teacher", "admin"]);

export function startApp() {
    // alte Anmeldung aus localStorage (vor der Umstellung auf sessionStorage) entfernen
    dropLegacyLogin();

    router.setRoutes(routes);
    // gilt für jeden Seitenwechsel, auch für eingetippte Adressen (#/student)
    router.setGuard(name => {
        if (NEEDS_LOGIN.has(name) && !getToken()) {
            sessionStorage.setItem("authTab", "login");
            return "registration";
        }
        // Angemeldet auf der Anmeldeseite: direkt weiter zur eigenen Startseite
        if (name === "registration" && getToken()) return homePage();
        return name;
    });

    let route = router.getSavedRoute();
    if (!route || !Object.hasOwn(routes, route)) route = "start";
    router.show(route);
}

startApp();

// DEV TOOL: nur mit ?dev in der Adresse, damit die Leiste in der Präsentation fehlt
if (new URLSearchParams(location.search).has("dev")) {
    const devTools = document.createElement("div");
    devTools.className = "dev-tools";
    devTools.innerHTML = `
        <strong>DEV</strong>
        <button data-role="start">Start</button>
        <button data-role="registration">Registration</button>
        <button data-role="student">Student</button>
        <button data-role="teacher">Teacher</button>
        ${import.meta.env.DEV ? '<button data-role="admin">AdminGod</button>' : ""}
    `;
    devTools.querySelectorAll("button").forEach(button => {
        button.addEventListener("click", () => router.show(button.dataset.role));
    });
    document.body.appendChild(devTools);
}
