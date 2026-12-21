// Angaben für Impressum und Datenschutzerklärung (#/impressum, #/datenschutz) und für die Kontaktzeilen
// auf der Anmeldeseite ("Passwort vergessen?", "Wo bekomme ich den Code?").
//
// VOR DEM VERÖFFENTLICHEN AUSFÜLLEN: Jeder Wert in der Form "‹bitte ausfüllen: …›" ist ein Platzhalter.
// Die Seiten zeigen ihn sichtbar markiert an, und deploy/deploy.ps1 warnt, solange einer übrig ist.
// Jeden Wert in einer Zeile lassen: deploy.ps1 prüft Zeile für Zeile.
// Im Impressum steht eine erwachsene Person (Lehrkraft oder Schulleitung), nie eine Schülerin oder ein Schüler.
// Die Texte bitte von der Schule (Schulleitung, Datenschutzbeauftragte Person) prüfen lassen.
//
// Von der Schule ausdrücklich zu entscheiden oder zu bestätigen (Texte in legal.js):
//  1. Impressum: Die Zeile nennt § 5 DDG und § 18 MStV. § 5 DDG gilt für geschäftsmäßige, in der Regel
//     gegen Entgelt angebotene Dienste; City of Code ist nicht kommerziell. Ob § 5 DDG genannt bleibt
//     oder nur § 18 MStV, entscheidet die Schule.
//  2. Rechtsgrundlage (Abschnitt 4) deckt nur den Einsatz auf Veranlassung der Schule. Solange der
//     Server Konten ohne Klasse zulässt (STUDENT_REGISTRATION leer), passt das nicht zu jedem Konto.
//     Deshalb während der Erprobung STUDENT_REGISTRATION=class_code setzen (docs/deploy.ru.md).
//  3. Abschnitt 5 "Zugriff auf den Server haben die verantwortliche Person und das Entwicklungsteam":
//     nur so stehen lassen, wenn die verantwortliche Person wirklich Zugang zum Server hat.

export const PLACEHOLDER = "‹bitte ausfüllen";

export const ANGABEN = {
    // verantwortliche Person: Name der betreuenden Lehrkraft oder der Schulleitung, mit Funktion
    verantwortlich: "‹bitte ausfüllen: Vor- und Nachname der verantwortlichen Lehrkraft oder der Schulleitung, mit Funktion›",

    // Schule und Anschrift (ladungsfähige Anschrift der Schule)
    schule: "Friedrich-Dessauer-Schule Limburg",
    strasse: "‹bitte ausfüllen: Straße und Hausnummer der Schule›",
    ort: "‹bitte ausfüllen: Postleitzahl und Ort›",

    // E-Mail für Fragen, Passwort-Hilfe, Code für Lehrkräfte, Auskunft und Löschung
    email: "‹bitte ausfüllen: E-Mail-Adresse für Fragen zu City of Code›",

    // Datenschutzbeauftragte Person der Schule (Art. 13 Abs. 1 lit. b DSGVO), mit Kontakt
    datenschutzbeauftragt: "‹bitte ausfüllen: Name und Kontakt der oder des Datenschutzbeauftragten der Schule›",

    // Die Schule bestätigt die Rechtsgrundlage in der Datenschutzerklärung (Abschnitt 4).
    // Danach hier das Datum der Bestätigung eintragen, z. B. "5. Januar 2027".
    rechtsgrundlageBestaetigt: "‹bitte ausfüllen: Datum, an dem die Schule die Rechtsgrundlage bestätigt hat›",

    // Stand der Datenschutzerklärung
    stand: "Dezember 2026"
};

// true, solange der Wert noch ein Platzhalter ist
export const isPlaceholder = value => typeof value === "string" && value.startsWith(PLACEHOLDER);

// Kontakt-Adresse, wenn sie ausgefüllt ist, sonst null (die Anmeldeseite verweist dann auf das Impressum)
export const contactEmail = () => (isPlaceholder(ANGABEN.email) ? null : ANGABEN.email);
