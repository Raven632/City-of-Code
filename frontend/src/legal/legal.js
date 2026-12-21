// Impressum (#/impressum) und Datenschutzerklärung (#/datenschutz): ruhige Textseiten, ohne Anmeldung erreichbar.
// Der Text ist nur auf Deutsch; in der englischen Oberfläche steht darüber ein Satz auf Englisch.
// Namen, Anschrift und Kontakt kommen aus angaben.js (Platzhalter sind dort markiert und hier sichtbar).
import { router } from "../core/router.js";
import { t, getLanguage, setLanguage } from "../core/language.js";
import { brandHTML } from "../components/logo.js";
import { ICONS } from "../components/icons.js";
import { ANGABEN, isPlaceholder } from "./angaben.js";
import "../styles/auth.css";
import "../styles/legal.css";

const escapeHTML = text => String(text).replace(/[&<>"']/g, ch => (
    { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[ch]
));

// Wert aus angaben.js: Platzhalter sichtbar markiert, sonst als Text
function value(key) {
    const text = ANGABEN[key];
    return isPlaceholder(text)
        ? `<span class="lg-todo">${escapeHTML(text)}</span>`
        : escapeHTML(text);
}

function email() {
    const text = ANGABEN.email;
    return isPlaceholder(text) ? value("email") : `<a href="mailto:${escapeHTML(text)}">${escapeHTML(text)}</a>`;
}

const address = () => `${value("verantwortlich")}<br>${value("schule")}<br>${value("strasse")}<br>${value("ort")}`;

function impressumHTML() {
    return `
        <h1 id="lg-title" tabindex="-1">Impressum</h1>
        <p class="lg-lead">Angaben nach § 5 Digitale-Dienste-Gesetz (DDG) und § 18 Medienstaatsvertrag (MStV)</p>

        <p>City of Code ist ein nicht kommerzielles Schulprojekt der Friedrich-Dessauer-Schule Limburg:
        ein Lernspiel, mit dem Schülerinnen und Schüler im Informatikunterricht Python lernen.
        Es gibt keine Werbung und keine kostenpflichtigen Angebote.</p>

        <h2>Anbieter</h2>
        <p>${address()}</p>

        <h2>Kontakt</h2>
        <p>E-Mail: ${email()}</p>

        <h2>Verantwortlich für den Inhalt nach § 18 Abs. 2 MStV</h2>
        <p>${value("verantwortlich")}, Anschrift wie oben</p>

        <h2>Entwicklung</h2>
        <p>Khalil, Leon und Vladyslav, Schülerteam der Friedrich-Dessauer-Schule Limburg.
        City of Code ist ein Prototyp: Die Missionen 1 bis 5 sind spielbar.</p>

        <h2>Datenschutz</h2>
        <p>Welche Daten City of Code speichert und wofür, steht in der <a href="#/datenschutz">Datenschutzerklärung</a>.</p>
    `;
}

function confirmedHTML() {
    const date = ANGABEN.rechtsgrundlageBestaetigt;
    return isPlaceholder(date)
        ? `<p>${value("rechtsgrundlageBestaetigt")}</p>`
        : `<p>Die Schule hat diese Angabe am ${escapeHTML(date)} bestätigt.</p>`;
}

function datenschutzHTML() {
    return `
        <h1 id="lg-title" tabindex="-1">Datenschutzerklärung</h1>
        <p class="lg-lead">Informationen nach Art. 13 DSGVO für City of Code (cityofcode.de)</p>

        <section class="lg-summary" aria-labelledby="lg-summary-title">
            <h2 id="lg-summary-title">Kurz erklärt</h2>
            <p>Für City of Code brauchst du nur einen Benutzernamen und ein Passwort. Nimm bitte nicht deinen
            vollen Namen, ein Spitzname reicht. Gespeichert wird, welche Missionen du gelöst hast und wo deine
            Gebäude stehen, damit deine Stadt beim nächsten Mal noch da ist. Wenn du in einer Klasse bist, sieht
            deine Lehrkraft deinen Benutzernamen und deinen Fortschritt. Dein Python-Code läuft nur in deinem
            Browser und wird nicht an den Server geschickt. Es gibt keine Werbung und kein Tracking, und deine
            Daten werden nicht verkauft. Wenn du Fragen hast oder dein Konto löschen lassen möchtest, sprich mit
            deiner Lehrkraft.</p>
        </section>

        <h2>1. Verantwortlich</h2>
        <p>${address()}<br>E-Mail: ${email()}</p>
        <p>Datenschutzbeauftragte Person der Schule: ${value("datenschutzbeauftragt")}</p>

        <h2>2. Welche Daten gespeichert werden</h2>
        <p>Bei der Registrierung und beim Spielen speichert der Server von City of Code:</p>
        <ul>
            <li>den Benutzernamen und die Rolle (Schülerin oder Schüler, Lehrkraft). Den Benutzernamen wählt man selbst, ein Spitzname genügt.</li>
            <li>das Passwort, nur als Hashwert. Aus dem Hashwert lässt sich das Passwort nicht zurückrechnen.</li>
            <li>die Klasse, wenn bei der Registrierung oder später im Spiel ein Klassencode eingegeben wurde</li>
            <li>den Spielstand: Name der Stadt (ab Mission 2), Fortschritt je Mission mit der Zahl der Prüfversuche
            und den Zeitpunkten von Lösung und Abschluss, freigeschaltete Gebäude mit ihrer Position auf der Karte
            und City-Coins. Ein Zähler für genutzte Hinweise ist vorgesehen, wird im Prototyp aber nicht verwendet.</li>
            <li>Zeitpunkte: Registrierung, letzte Aktivität und letzte Abmeldung</li>
            <li>bei Lehrkräften zusätzlich die angelegten Klassen mit Namen und Klassencode</li>
        </ul>
        <p>Eine E-Mail-Adresse, der echte Name, das Alter oder die Schule werden nicht abgefragt.</p>

        <h2>3. Zweck</h2>
        <p>Die Daten dienen nur dazu, das Lernspiel im Unterricht bereitzustellen: für die Anmeldung, damit Stadt
        und Fortschritt gespeichert bleiben, und damit die Lehrkraft den Lernstand ihrer Klasse sieht. Sie sieht
        für jedes Konto ihrer Klasse den Benutzernamen, die aktuelle Mission, den Fortschritt je Modul und die
        letzte Aktivität und kann diese Übersicht als CSV-Datei herunterladen. Für Werbung oder andere Zwecke
        werden die Daten nicht genutzt und nicht verkauft.</p>

        <h2>4. Rechtsgrundlage</h2>
        <p>Wird City of Code im Unterricht auf Veranlassung der Schule eingesetzt, ist die Rechtsgrundlage
        Art. 6 Abs. 1 lit. e DSGVO in Verbindung mit den Vorschriften des Hessischen Schulgesetzes zur
        Datenverarbeitung in der Schule (§§ 83 und 83a HSchG).</p>
        ${confirmedHTML()}

        <h2>5. Server, Hosting und Domain</h2>
        <p>Der Server von City of Code läuft bei Oracle Cloud Infrastructure in einem Rechenzentrum in
        Frankfurt am Main. Dort liegen die Datenbank und die Protokolle. Die Verbindung zum Server ist mit HTTPS
        verschlüsselt.</p>
        <p>Die Domain cityofcode.de ist bei IONOS registriert. Die Namensauflösung (DNS) übernimmt Cloudflare:
        Dort wird nur die Adresse des Servers nachgeschlagen. Die Seite selbst und alle Eingaben laufen nicht über
        Cloudflare, sondern direkt zum Server.</p>
        <p>Zugriff auf den Server haben die verantwortliche Person und das Entwicklungsteam, für Betrieb und
        Fehlersuche.</p>

        <h2>6. Keine Cookies, kein Tracking, keine fremden Inhalte</h2>
        <p>City of Code verwendet keine Cookies, keine Analyse- oder Tracking-Werkzeuge und keine Werbung.
        Schriften und die Python-Laufzeit (Pyodide) liegen auf dem eigenen Server. Beim Spielen werden keine
        Inhalte von anderen Anbietern geladen.</p>
        <p>Der Link „Über das Projekt“ auf der Startseite führt zur Projektseite des Teams auf einer externen Website
        (city-of-code-codequest.leonbach1.chatgpt.site). Wer ihm folgt, verlässt City of Code; dort gelten die
        Datenschutzhinweise des jeweiligen Anbieters.</p>

        <h2>7. Speicher im Browser</h2>
        <p>City of Code legt einige Werte im Browser ab:</p>
        <ul>
            <li>Anmeldung (sessionStorage): ein Anmeldeschlüssel (Token) und die Rolle. Sie gelten nur im
            geöffneten Tab, höchstens 8 Stunden, und werden beim Schließen des Tabs gelöscht. Stellt der Browser
            geschlossene Tabs wieder her, kann die Anmeldung zurückkommen. An gemeinsam genutzten Rechnern bitte
            deshalb immer abmelden. Beim Abmelden werden sie sofort gelöscht, und der Server erkennt die
            bisherigen Anmeldeschlüssel des Kontos danach nicht mehr an. Ausgenommen sind die Demo-Konten zum
            Ausprobieren, die sich mehrere Personen teilen: Dort endet nur die Anmeldung im eigenen Browser.</li>
            <li>Code-Entwürfe und Eingaben je Mission sowie Einstellungen wie Sprache und Ton (localStorage).
            Sie bleiben in diesem Browser auf diesem Gerät, auch auf gemeinsam genutzten Schulrechnern, bis sie im
            Browser gelöscht werden. Sie werden nicht an den Server geschickt.</li>
        </ul>

        <h2>8. Python-Code läuft im Browser</h2>
        <p>Der Python-Code, den man im Spiel schreibt, wird im eigenen Browser ausgeführt und geprüft. Der Code
        selbst wird nicht an den Server geschickt. Der Server erfährt nur, dass eine Prüfung nicht bestanden wurde
        (für die Zahl der Versuche) oder dass eine Mission gelöst ist, bei Mission 2 zusätzlich den gewählten
        Namen der Stadt, und wohin ein Gebäude gesetzt wurde.</p>

        <h2>9. Protokolle des Servers</h2>
        <p>Bei jedem Aufruf speichert der Webserver einen Protokolleintrag mit IP-Adresse, Zeitpunkt, aufgerufener
        Adresse, Statuscode, übertragener Datenmenge, zuvor besuchter Seite (Referrer) und Browserkennung.
        Zusätzlich protokolliert der Server Anmeldungen, fehlgeschlagene Anmeldeversuche (bei einem vorhandenen
        Konto mit dessen Nummer und Benutzernamen, sonst ohne den eingegebenen Namen), Registrierungen,
        Abmeldungen und Versuche mit einem falschen Code für Lehrkräfte (ohne den Code selbst), jeweils mit
        IP-Adresse und gegebenenfalls der Nummer des Kontos. Passwörter, Anmeldeschlüssel und Codes werden nie
        protokolliert.</p>
        <p>Die Protokolle dienen der Sicherheit des Dienstes, dem Schutz vor dem Erraten von Passwörtern und der
        Fehlersuche. Sie werden nach Größe rotiert, nicht nach Zeit: Je Dienst bleiben höchstens drei Dateien zu
        je 10 MB erhalten, ältere Einträge werden dabei überschrieben. Wird ein Dienst bei einer Aktualisierung
        des Servers ersetzt, werden seine bisherigen Protokolle gelöscht. Weil City of Code wenig genutzt wird,
        können Einträge bis dahin mehrere Monate erhalten bleiben.</p>

        <h2>10. Speicherdauer und Löschung</h2>
        <p>Konto und Spielstand bleiben gespeichert, solange das Konto besteht. Im Prototyp lässt sich das Konto
        noch nicht selbst löschen. Schülerinnen und Schüler wenden sich dafür an ihre Lehrkraft, Lehrkräfte und
        alle anderen an ${email()}. Das Konto wird dann mit allen Spieldaten gelöscht. Bei einer Lehrkraft werden
        auch ihre Klassen gelöscht; die Schülerkonten darin bleiben mit ihrem Fortschritt erhalten, nur ohne
        Klasse.</p>
        <p>Lehrkräfte können ihre Klassen im Lehrerbereich löschen. Die Schülerkonten bleiben dabei mit ihrem
        Fortschritt erhalten, nur ohne Klasse.</p>

        <h2>11. Rechte</h2>
        <p>Alle, deren Daten City of Code speichert, haben das Recht auf</p>
        <ul>
            <li>Auskunft über die gespeicherten Daten (Art. 15 DSGVO)</li>
            <li>Berichtigung falscher Daten (Art. 16 DSGVO)</li>
            <li>Löschung (Art. 17 DSGVO)</li>
            <li>Einschränkung der Verarbeitung (Art. 18 DSGVO)</li>
            <li>Datenübertragbarkeit, soweit sie anwendbar ist (Art. 20 DSGVO)</li>
            <li>Widerspruch gegen die Verarbeitung (Art. 21 DSGVO)</li>
        </ul>
        <p>Anfragen bitte an ${email()} oder über die Lehrkraft.</p>

        <h2>12. Beschwerde bei der Aufsichtsbehörde</h2>
        <p>Wer meint, dass die Verarbeitung gegen das Datenschutzrecht verstößt, kann sich bei der Aufsichtsbehörde
        beschweren:</p>
        <p>Der Hessische Beauftragte für Datenschutz und Informationsfreiheit<br>
        Wilhelmstraße 7<br>
        65185 Wiesbaden<br>
        Telefon 0611 1408-0<br>
        <a href="mailto:poststelle@datenschutz.hessen.de">poststelle@datenschutz.hessen.de</a><br>
        <a href="https://datenschutz.hessen.de" rel="noopener">datenschutz.hessen.de</a></p>

        <p class="lg-stand">Stand: ${value("stand")}</p>
    `;
}

function showLegal(app, { titleKey, body }) {
    const language = getLanguage();
    window.scrollTo(0, 0);
    document.title = `${t(titleKey)} – City of Code`;

    app.innerHTML = `
        <div class="ui-auth ui-legal">
            <header class="au-header">
                <div class="au-header-inner">
                    ${brandHTML("button")}
                    <div class="au-header-right">
                        <div class="lang-switch" role="group" aria-label="${t("ui_language")}">
                            <button type="button" data-lang="de" aria-pressed="${language === "de"}">DE</button>
                            <button type="button" data-lang="en" aria-pressed="${language === "en"}">EN</button>
                        </div>
                        <button type="button" class="btn btn-sm au-back" data-start aria-label="${t("ui_home")}">${ICONS.arrowLeft}<span>${t("ui_home")}</span></button>
                    </div>
                </div>
            </header>

            <main class="lg-main">
                ${language === "de" ? "" : `<p class="lg-only-de" lang="en">${t("ui_legal_only_german")}</p>`}
                <article class="lg-article" lang="de">
                    ${body()}
                </article>
                <nav class="lg-links" aria-label="${t("ui_legal_links")}">${legalLinksHTML()}</nav>
            </main>
        </div>
    `;

    app.querySelectorAll("[data-start], [data-brand]").forEach(button => button.addEventListener("click", () => {
        router.show("start");
    }));
    app.querySelectorAll("[data-lang]").forEach(button => {
        button.addEventListener("click", () => {
            setLanguage(button.dataset.lang);
            location.reload();
        });
    });
}

export function showImpressum(app) {
    showLegal(app, { titleKey: "ui_legal_impressum", body: impressumHTML });
}

export function showDatenschutz(app) {
    showLegal(app, { titleKey: "ui_legal_privacy", body: datenschutzHTML });
}

// "Impressum · Datenschutz" als zwei Links (Startseite, Anmeldung, Menü, Textseiten).
// Hash-Links: der Router zeigt die Seite, ein neuer Tab funktioniert ohne Anmeldung.
export function legalLinksHTML(className = "") {
    const cls = className ? ` class="${className}"` : "";
    return `<a${cls} href="#/impressum">${t("ui_legal_impressum")}</a>`
        + `<span class="lg-dot" aria-hidden="true">·</span>`
        + `<a${cls} href="#/datenschutz">${t("ui_legal_privacy")}</a>`;
}
