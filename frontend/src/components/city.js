// shortcut: Level-Titel und Gebäude sind aus backend/seed.py kopiert; später per API laden
export const LEVELS = [
    ["Systemstart", "Bauamt"],
    ["Der Name der Stadt", "Ortsschild"],
    ["Die ersten Bewohner", "Wohnhaus"],
    ["Das Materialdepot", "Lagerhaus"],
    ["Energieversorgung", "Stromstation"],
    ["Bürgerregistrierung", "Bürgerbüro"],
    ["Das Stadtbudget", "Bank"],
    ["Das Rathaus", "Rathaus"],
    ["Feueralarm", "Feuerwehr"],
    ["Verkehrssteuerung", "Verkehrszentrale"],
    ["Wohnungsnot", "Wohnkomplex"],
    ["Holzversorgung", "Forstbetrieb"],
    ["Die Nachtschicht", "Straßenmeisterei"],
    ["Der Müllkreislauf", "Recyclingzentrum"],
    ["Die Produktionsroutine", "Fabrik"],
    ["Das grüne Herz", "Stadtpark"],
    ["Die Notrufzentrale", "Notrufzentrale"],
    ["Krankenhausbetrieb", "Krankenhaus"],
    ["Das Bildungszentrum", "Schule"],
    ["Der Systemcheck", "Universität"]
];

const COLS = 14;
const ROWS = 9;
const ROAD_ROW = 4;
const ROAD_COLS = [4, 9];

// Bauplätze in Bau-Reihenfolge, alle direkt an einer Straße
const SLOTS = [
    [3, 5], [5, 5], [3, 3], [5, 3], [3, 6], [5, 6], [3, 8], [5, 8], [3, 10], [5, 10],
    [3, 1], [5, 1], [3, 12], [5, 12], [2, 3], [6, 5], [2, 10], [6, 8], [1, 3], [7, 10]
];

// eine Farbe pro Kapitel (Level 1-4, 5-10, 11-14, 15-20)
const CHAPTER_COLORS = ["#4f7fb0", "#b07a4f", "#6a8f4f", "#8a5fa8"];
const chapterOf = level => (level <= 4 ? 0 : level <= 10 ? 1 : level <= 14 ? 2 : 3);

export function createCity({ built = 0, highlightNew = false, showNext = true } = {}) {
    const city = document.createElement("div");
    city.className = "city";
    city.style.setProperty("--cols", COLS);
    city.style.setProperty("--rows", ROWS);
    city.setAttribute("role", "img");
    city.setAttribute("aria-label", `Stadt mit ${built} Gebäuden`);

    const buildingAt = new Map(SLOTS.map(([r, c], i) => [`${r},${c}`, i]));

    for (let r = 0; r < ROWS; r++) {
        for (let c = 0; c < COLS; c++) {
            const tile = document.createElement("div");
            tile.className = "tile";

            const index = buildingAt.get(`${r},${c}`);
            if (r === ROAD_ROW || ROAD_COLS.includes(c)) {
                tile.classList.add("road");
            } else if (index !== undefined && index < built) {
                const [, name] = LEVELS[index];
                tile.classList.add("building");
                tile.style.setProperty("--b", CHAPTER_COLORS[chapterOf(index + 1)]);
                tile.textContent = String(index + 1).padStart(2, "0");
                tile.title = `${name} (Level ${index + 1})`;
                if (highlightNew && index === built - 1) tile.classList.add("new");
            } else if (showNext && index === built) {
                tile.classList.add("next");
                tile.title = "Nächster Bauplatz";
            }

            city.appendChild(tile);
        }
    }

    return city;
}
