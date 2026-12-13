// Portraits of the people who give the tasks. The file name in portraits/ is
// the person's name from levels.json in lower case (e.g. barbara.webp).
const files = import.meta.glob("./portraits/*.{png,webp}", {
    eager: true,
    query: "?url",
    import: "default"
});

const PORTRAITS = Object.fromEntries(
    Object.entries(files).map(([path, url]) => [path.split("/").pop().replace(/\.\w+$/, ""), url])
);

// URL of the portrait, or null if there is no image yet.
export function portraitOf(name) {
    return PORTRAITS[name.toLowerCase()] ?? null;
}
