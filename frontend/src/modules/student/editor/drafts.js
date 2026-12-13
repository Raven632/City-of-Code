// Code drafts, one per user and level. They stay in this browser on purpose:
// student code is not stored on the server (backend/docs/datenbank.md, 4.8).
import { getSession } from "../../../app/auth.js";

const key = level => `cityOfCode.draft.${getSession()?.user?.id ?? "unknown"}.${level}`;

export function readDraft(level) {
    return localStorage.getItem(key(level));
}

export function saveDraft(level, code) {
    try {
        localStorage.setItem(key(level), code);
    } catch (error) {
        console.warn("Draft could not be saved:", error); // storage full or blocked
    }
}

export function removeDraft(level) {
    localStorage.removeItem(key(level));
}
