// Aussehen der 20 Gebäudetypen (Footprint aus dem Katalog des Backends, hier nur die Optik).
// Gedämpfte Farben, damit die Stadt ruhig wirkt.
// style: "office" (Flachdach), "house" (Satteldach), "dome" (Kuppel), "park" (keine Box), "sign" (Schild)
// accent: kleines Merkmal auf dem Dach / an der Fassade

export const BUILDINGS = {
    bauamt:            { name: { de: "Bauamt", en: "Building Authority" },        wall: "#cfc8ba", roof: "#8f5a45", height: 46, style: "office", accent: "crane" },
    ortsschild:        { name: { de: "Ortsschild", en: "Town Sign" },             wall: "#c9b26a", roof: "#4d6248", height: 30, style: "sign" },
    wohnhaus:          { name: { de: "Wohnhaus", en: "House" },                   wall: "#d8d3c9", roof: "#8e5446", height: 26, style: "house" },
    lagerhaus:         { name: { de: "Lagerhaus", en: "Warehouse" },              wall: "#9c8268", roof: "#5f6873", height: 34, style: "house", accent: "crates" },
    stromstation:      { name: { de: "Stromstation", en: "Power Station" },       wall: "#c2c7cd", roof: "#3f5678", height: 34, style: "office", accent: "solar" },
    buergerbuero:      { name: { de: "Bürgerbüro", en: "Citizens' Office" },      wall: "#d3cbbb", roof: "#56705a", height: 42, style: "office", accent: "awning" },
    bank:              { name: { de: "Bank", en: "Bank" },                        wall: "#d2cdc3", roof: "#6f6858", height: 48, style: "office", accent: "columns" },
    rathaus:           { name: { de: "Rathaus", en: "Town Hall" },                wall: "#d6ccb6", roof: "#4a5f80", height: 58, style: "dome", accent: "flag" },
    feuerwehr:         { name: { de: "Feuerwehr", en: "Fire Station" },           wall: "#a65a50", roof: "#4c5056", height: 40, style: "office", accent: "gate" },
    verkehrszentrale:  { name: { de: "Verkehrszentrale", en: "Traffic Control" }, wall: "#bcc3cc", roof: "#323b48", height: 56, style: "office", accent: "antenna" },
    wohnkomplex:       { name: { de: "Wohnkomplex", en: "Apartment Complex" },    wall: "#d0ccc4", roof: "#636c78", height: 88, style: "office", accent: "balconies" },
    forstbetrieb:      { name: { de: "Forstbetrieb", en: "Forestry" },            wall: "#86684c", roof: "#4b6248", height: 30, style: "house", accent: "logs" },
    strassenmeisterei: { name: { de: "Straßenmeisterei", en: "Road Depot" },      wall: "#b88a4a", roof: "#44474c", height: 28, style: "office", accent: "stripes" },
    recyclingzentrum:  { name: { de: "Recyclingzentrum", en: "Recycling Center" }, wall: "#7f9474", roof: "#3f5c4b", height: 36, style: "office", accent: "bins" },
    fabrik:            { name: { de: "Fabrik", en: "Factory" },                   wall: "#9a958e", roof: "#55504a", height: 50, style: "office", accent: "chimney" },
    stadtpark:         { name: { de: "Stadtpark", en: "City Park" },              wall: "#5f7a4f", roof: "#5f7a4f", height: 0,  style: "park" },
    notrufzentrale:    { name: { de: "Notrufzentrale", en: "Emergency Center" },  wall: "#cdd1d6", roof: "#8a4a4e", height: 52, style: "office", accent: "antenna" },
    krankenhaus:       { name: { de: "Krankenhaus", en: "Hospital" },             wall: "#dadde1", roof: "#8a97a6", height: 76, style: "office", accent: "cross" },
    schule:            { name: { de: "Schule", en: "School" },                    wall: "#cdbb98", roof: "#8a5444", height: 50, style: "house", accent: "clock" },
    universitaet:      { name: { de: "Universität", en: "University" },           wall: "#d4d8dd", roof: "#56708a", height: 92, style: "dome", accent: "glass" }
};

export function buildingName(code, lang = "de") {
    const entry = BUILDINGS[code];
    return entry ? (entry.name[lang] || entry.name.de) : code;
}
