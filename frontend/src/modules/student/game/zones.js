// City zones: one area of the map per learning module (Pflichtenheft A08).
//
// In Tiled the zones are rectangle objects on an object layer named "zones",
// each with a custom int property "module" (1 = Variablen, 2 = Bedingungen,
// 3 = Schleifen, 4 = Funktionen). Tiles outside every zone (e.g. main roads)
// are always open.
//
// Tiled stores object positions on isometric maps in "tile height" units on
// both axes: an object at x = 64 on a 64x32 map starts at tile_x = 2.

export const ZONE_LAYER = "zones";

function readProperty(object, name) {
    const properties = object.properties;
    if (Array.isArray(properties)) return properties.find(item => item.name === name)?.value;
    return properties?.[name];
}

// Reads the zones from a Phaser tilemap. Returns [] if the map has no zone layer.
export function readZones(map) {
    const layer = map.getObjectLayer(ZONE_LAYER);
    if (!layer) {
        console.warn(`City map has no "${ZONE_LAYER}" object layer: every tile is open.`);
        return [];
    }

    const unit = map.tileHeight;

    return layer.objects
        .filter(object => object.rectangle && Number.isInteger(readProperty(object, "module")))
        .map(object => ({
            module: readProperty(object, "module"),
            tileX: Math.round(object.x / unit),
            tileY: Math.round(object.y / unit),
            width: Math.round(object.width / unit),
            height: Math.round(object.height / unit)
        }));
}

export function zoneAt(zones, tileX, tileY) {
    return zones.find(zone =>
        tileX >= zone.tileX && tileX < zone.tileX + zone.width &&
        tileY >= zone.tileY && tileY < zone.tileY + zone.height
    ) ?? null;
}
