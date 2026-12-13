// Copy of the tables `building_types` and `level_unlocks` (source: backend/seed.py)
// for texts: names in both languages and "what does this level unlock?".
// The map itself uses the rows from GET /api/student/buildings.
import { getLanguage } from "../../../core/language/language.js";

// code, German name, English name, footprint (n × n tiles), max_count
const ROWS = [
    ["bauamt", "Bauamt", "Building Office", 3, 1],
    ["ortsschild", "Ortsschild", "Town Sign", 1, 1],
    ["wohnhaus", "Wohnhaus", "House", 2, 10],
    ["lagerhaus", "Lagerhaus", "Warehouse", 3, 1],
    ["stromstation", "Stromstation", "Power Station", 3, 1],
    ["buergerbuero", "Bürgerbüro", "Citizens' Office", 3, 1],
    ["bank", "Bank", "Bank", 3, 1],
    ["rathaus", "Rathaus", "Town Hall", 4, 1],
    ["feuerwehr", "Feuerwehr", "Fire Station", 3, 2],
    ["verkehrszentrale", "Verkehrszentrale", "Traffic Control", 3, 1],
    ["wohnkomplex", "Wohnkomplex", "Apartment Complex", 4, 1],
    ["forstbetrieb", "Forstbetrieb", "Forestry", 3, 1],
    ["strassenmeisterei", "Straßenmeisterei", "Road Maintenance", 2, 1],
    ["recyclingzentrum", "Recyclingzentrum", "Recycling Centre", 4, 1],
    ["fabrik", "Fabrik", "Factory", 5, 1],
    ["stadtpark", "Stadtpark", "City Park", 5, 1],
    ["notrufzentrale", "Notrufzentrale", "Emergency Call Centre", 3, 1],
    ["krankenhaus", "Krankenhaus", "Hospital", 5, 1],
    ["schule", "Schule", "School", 4, 1],
    ["universitaet", "Universität", "University", 6, 1]
];

export const BUILDING_TYPES = ROWS.map(([code, german, english, size, max_count]) => ({
    code,
    name: getLanguage() === "en" ? english : german,
    category: "main",
    width: size,
    height: size,
    max_count,
    price: null,
    requires_access: false,
    asset_key: code
}));

// Buildings per level: index 0 = level 1.
const UNLOCKS = [
    { bauamt: 1 }, { ortsschild: 1 }, { wohnhaus: 1 }, { lagerhaus: 1 }, { stromstation: 1 },
    { buergerbuero: 1 }, { bank: 1 }, { rathaus: 1 }, { feuerwehr: 2 }, { verkehrszentrale: 1 },
    { wohnhaus: 9, wohnkomplex: 1 }, { forstbetrieb: 1 }, { strassenmeisterei: 1 },
    { recyclingzentrum: 1 }, { fabrik: 1 }, { stadtpark: 1 }, { notrufzentrale: 1 },
    { krankenhaus: 1 }, { schule: 1 }, { universitaet: 1 }
];

// [{ type, count }] – what solving this level unlocks.
export function unlocksOfLevel(number) {
    return Object.entries(UNLOCKS[number - 1] ?? {}).map(([code, count]) => ({
        type: BUILDING_TYPES.find(type => type.code === code),
        count
    }));
}
