// Bewegung reduzieren: Systemeinstellung "prefers-reduced-motion", einmal beim Laden gelesen.
// Die Stadt (CityScene) bekommt das Flag über cityGame.js; CSS fragt die Media-Query selbst ab.
export const reducedMotion = typeof window !== "undefined"
    && Boolean(window.matchMedia?.("(prefers-reduced-motion: reduce)").matches);
