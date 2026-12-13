// Content of the 20 levels in the current language.
//
// levels.json (German, source: Leon's "Final Production Master V1"):
//   number, chapter, title  – must match the `levels` table (backend/seed.py)
//   npc, story, learn, task – texts
//   inputs                  – answers for input() when the student presses "Run"
//   starter, solution       – code as a list of lines
//   hints                   – in order; the last one is a code skeleton
// levels.en.json (English): the same texts by level number. Variable names and
// expected outputs stay German there, because validators.py checks them.
import { getLanguage } from "../../../core/language/language.js";
import german from "./levels.json";
import english from "./levels.en.json";

// The page reloads when the language changes, so this is decided once.
export const LEVELS = getLanguage() === "en"
    ? german.map(level => ({ ...level, ...english[level.number] }))
    : german;

export const CHAPTERS = [
    { number: 1, nameKey: "variables" },
    { number: 2, nameKey: "conditions" },
    { number: 3, nameKey: "loops" },
    { number: 4, nameKey: "functions" }
];

export function getLevel(number) {
    return LEVELS.find(level => level.number === number) ?? null;
}
