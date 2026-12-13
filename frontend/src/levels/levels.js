// Alle 20 Missionen. Die Texte sind zweisprachig ({ de, en }), Code und Variablennamen bleiben deutsch.
//
// Format eines Levels:
// {
//   number, chapter, week,            // 1–20, Kapitel 1–4, Python-Woche 1–6 (wie backend/catalog.py)
//   key: "level_01",                  // Name der Validator-Funktion (= levels.validator_key)
//   npc: "barbara",                   // wer das Stadtproblem vorstellt (siehe npcs.js)
//   title, concept,                   // { de, en }
//   unlock: [{ code, count }],        // freigeschaltete Gebäude (wie level_unlocks)
//   hook,                             // HOOK: das Stadtproblem (Sprechblase)
//   decision: { question, options: [{ text, correct, feedback }] } | null   // ENTSCHEIDUNG, 3 Antworten
//   learn: { title, text, example },  // LERNEN: kurze Erklärung + Beispielcode (string)
//   task,                             // Kurzfassung der Aufgabe
//   goals: [{ de, en }],              // Ziele; der Validator liefert je Ziel true/false (gleiche Reihenfolge)
//   starter: { de, en },              // Startcode im Editor
//   inputs: ["8"] | null,             // Standard-Eingaben für input() (nur Level mit input)
//   hints: [{ kind: "idea"|"concept"|"scaffold", text, code? }],   // Denkansatz, Konzept, Codegerüst
//   solution: "…",                    // freiwillige Musterlösung (4. Hinweis)
//   payoff, tease,                    // REAKTION und TEASER nach dem Platzieren
//   reaction: "survey" | …            // Effekt auf der Karte (siehe game/reactions.js)
//   board: [{ de, en }] | undefined   // nur Level 20: Anzeige CITY SYSTEM CONTROL statt Zielliste
// }
import chapter1 from "./chapter1.js";
import chapter2 from "./chapter2.js";
import chapter3 from "./chapter3.js";
import chapter4 from "./chapter4.js";

// Prototyp: spielbar sind die ersten 5 Missionen (Kapitel I komplett + Mission 5 aus Kapitel II).
// Entwürfe für spätere Missionen liegen schon in den Kapiteldateien, sind aber noch nicht geprüft
// und werden erst freigegeben, wenn diese Zahl erhöht wird.
export const PROTOTYPE_LAST_LEVEL = 5;

export const ALL_LEVELS = [...chapter1, ...chapter2, ...chapter3, ...chapter4].sort((a, b) => a.number - b.number);
export const LEVELS = ALL_LEVELS.filter(level => level.number <= PROTOTYPE_LAST_LEVEL);

export const CHAPTERS = [
    { number: 1, roman: "I", title: { de: "Die Gründung", en: "The Founding" }, topic: { de: "Variablen", en: "Variables" }, levels: [1, 4] },
    { number: 2, roman: "II", title: { de: "Die Stadt erwacht", en: "The City Awakens" }, topic: { de: "Bedingungen", en: "Conditions" }, levels: [5, 10] },
    { number: 3, roman: "III", title: { de: "Die Stadt wächst", en: "The City Grows" }, topic: { de: "Schleifen", en: "Loops" }, levels: [11, 14] },
    { number: 4, roman: "IV", title: { de: "Die intelligente Stadt", en: "The Smart City" }, topic: { de: "Funktionen", en: "Functions" }, levels: [15, 20] }
];

// Kapitel, die im Prototyp mindestens eine Mission haben
export const PLAYABLE_CHAPTERS = CHAPTERS.filter(chapter => chapter.levels[0] <= PROTOTYPE_LAST_LEVEL);

export function getLevel(number) {
    return LEVELS.find(level => level.number === number) || null;
}
