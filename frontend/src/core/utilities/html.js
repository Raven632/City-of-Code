const HTML_ESCAPES = {
    "&": "&amp;",
    "<": "&lt;",
    ">": "&gt;",
    '"': "&quot;",
    "'": "&#039;"
};

// Escape any value before inserting it into an HTML template string.
export function escapeHTML(value) {
    return String(value ?? "").replace(/[&<>"']/g, char => HTML_ESCAPES[char]);
}
