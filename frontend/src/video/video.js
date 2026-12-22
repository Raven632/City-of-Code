// Rundgang als Video (#/video): eine Seite nur für den Film, darunter Sprungmarken zu den Abschnitten.
// Ohne Anmeldung erreichbar; Links stehen auf der Startseite (Kopfzeile, unter dem Spiel, Fußzeile).
// Die Datei liegt auf dem eigenen Server, es gibt keinen fremden Player und keine Cookies.
import { t } from "../core/language.js";
import { reducedMotion } from "../core/motion.js";
import { pageHeaderHTML, bindPageHeader } from "../components/pageHeader.js";
import "../styles/video.css";

const VIDEO = "assets/video/rundgang.mp4";
const POSTER = "assets/video/rundgang.webp";

// Beginn der Abschnitte in Sekunden, sobald auch die eingeblendete Zeile zur Szene passt.
// Bei einem neuen Video hier und in ui_video_part_1 … 12 anpassen.
const PARTS = [3, 22.6, 32.9, 43.9, 54.6, 77.3, 89.5, 122.8, 171.9, 183.4, 203.3, 222.4];

const clock = seconds => `${Math.floor(seconds / 60)}:${String(Math.floor(seconds % 60)).padStart(2, "0")}`;

export function showVideo(app) {
    window.scrollTo(0, 0);
    document.title = `${t("ui_lp_video")} – City of Code`;

    app.innerHTML = `
        <div class="ui-auth ui-video">
            ${pageHeaderHTML()}

            <main class="vd-main">
                <h1 id="vd-title">${t("ui_video_title")}</h1>
                <p class="vd-lead">${t("ui_video_lead")}</p>

                <video class="vd-player" src="${VIDEO}" poster="${POSTER}" width="1920" height="1080"
                    controls playsinline preload="metadata" aria-labelledby="vd-title" aria-describedby="vd-note">
                    <a href="${VIDEO}">${t("ui_video_file")}</a>
                </video>
                <p class="vd-note" id="vd-note">${t("ui_video_note")}</p>

                <section aria-labelledby="vd-parts-title">
                    <h2 id="vd-parts-title">${t("ui_video_parts")}</h2>
                    <ol class="vd-parts">
                        ${PARTS.map((start, i) => `
                            <li><button type="button" class="vd-part" data-part="${i}">
                                <span class="vd-time">${clock(start)}</span><span>${t(`ui_video_part_${i + 1}`)}</span>
                            </button></li>`).join("")}
                    </ol>
                </section>
            </main>
        </div>
    `;

    bindPageHeader(app);

    const video = app.querySelector("video");
    const buttons = [...app.querySelectorAll("[data-part]")];

    // Sprung zu einem Abschnitt und abspielen. Auf manchen Handys ist vor dem ersten Abspielen noch nichts
    // geladen: dann erst springen, wenn die Länge des Films bekannt ist.
    function jumpTo(start) {
        const seek = () => { video.currentTime = start; };
        if (video.readyState >= HTMLMediaElement.HAVE_METADATA) seek();
        else video.addEventListener("loadedmetadata", seek, { once: true });
        video.play().catch(() => { /* Browser verbietet das Abspielen: die Stelle ist trotzdem gewählt */ });
        // nur scrollen, wenn der Film größtenteils außerhalb des Bildschirms liegt: sonst rutscht die Liste unter dem
        // Mauszeiger weg, und ein anderer Abschnitt sieht ausgewählt aus
        const { top, bottom, height } = video.getBoundingClientRect();
        const visible = Math.min(bottom, window.innerHeight) - Math.max(top, 0);
        if (visible < height * 0.6) video.scrollIntoView({ block: "nearest", behavior: reducedMotion ? "auto" : "smooth" });
    }
    buttons.forEach((button, i) => button.addEventListener("click", () => jumpTo(PARTS[i])));

    // Der laufende Abschnitt ist in der Liste markiert (vor dem ersten Abspielen keiner)
    function markPart() {
        const current = video.currentTime > 0 ? PARTS.filter(start => start <= video.currentTime + 0.05).length - 1 : -1;
        buttons.forEach((button, i) => {
            if (i === current) button.setAttribute("aria-current", "true");
            else button.removeAttribute("aria-current");
        });
    }
    video.addEventListener("timeupdate", markPart);
    video.addEventListener("seeking", markPart);

    // Seite verlassen: anhalten und den Rest nicht weiter laden
    return () => {
        video.pause();
        video.removeAttribute("src");
        video.load();
    };
}
