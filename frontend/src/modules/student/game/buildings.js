// Buildings on the city map.
//
// Data shapes follow the backend models (backend/models.py):
//   building type  (BuildingType):     { code, name, category, width, height,
//                                        max_count, price, requires_access, asset_key }
//   building       (BuildingInstance): { id, building_code, tile_x, tile_y, ... }
//
// width / height = footprint in tiles. ASSUMPTION (to confirm with the
// backend): tile_x / tile_y is the footprint's corner with the smallest
// coordinates, i.e. the building covers tile_x .. tile_x + width - 1.
// A building with tile_x / tile_y = null is unlocked but not placed yet: it is
// not drawn.
//
// A building is drawn with its image (building-images.js); as long as there is
// no image, as a coloured isometric block.

import { textureKey } from "./building-images.js";
import { cornerToWorld } from "./iso.js";

// Block height in pixels per footprint tile (placeholder look only).
const BLOCK_HEIGHT_PER_TILE = 22;

const CATEGORY_COLORS = {
    residential: 0xe07a5f,
    commercial: 0x3d9be9,
    industrial: 0x9a8c98,
    public: 0xf2cc8f,
    nature: 0x81b29a
};
const FALLBACK_COLOR = 0xb8c0cc;

export function isPlaced(building) {
    return Number.isInteger(building.tile_x) && Number.isInteger(building.tile_y);
}

// Stable key for a building, used to find it again when the list changes.
export function buildingKey(building) {
    return building.id != null
        ? `id:${building.id}`
        : `${building.building_code}@${building.tile_x},${building.tile_y}`;
}

// All tiles a building of `type` covers when placed at (tileX, tileY).
export function footprintTiles(type, tileX, tileY) {
    const tiles = [];
    for (let dy = 0; dy < type.height; dy++) {
        for (let dx = 0; dx < type.width; dx++) {
            tiles.push({ tileX: tileX + dx, tileY: tileY + dy });
        }
    }
    return tiles;
}

// Draw order: things further "down" the screen are in front. For grid-aligned
// footprints the front (bottom) corner decides.
export function buildingDepth(type, tileX, tileY) {
    return 100 + (tileX + type.width) + (tileY + type.height);
}

function shade(color, factor) {
    const r = Math.min(255, Math.round(((color >> 16) & 0xff) * factor));
    const g = Math.min(255, Math.round(((color >> 8) & 0xff) * factor));
    const b = Math.min(255, Math.round((color & 0xff) * factor));
    return (r << 16) | (g << 8) | b;
}

// World position of the footprint's bottom corner: the anchor of every building.
export function buildingAnchor(grid, type, tileX, tileY) {
    return cornerToWorld(grid, tileX + type.width, tileY + type.height);
}

// Creates the game object of a building (image or block), anchored at the
// footprint's bottom corner. Its normal scale is object.scale.
export function createBuildingObject(scene, grid, type) {
    const key = textureKey(type.asset_key);

    if (!scene.textures.exists(key)) {
        const graphics = scene.add.graphics();
        drawPlaceholderBuilding(graphics, grid, type);
        return graphics;
    }

    const tiles = type.width + type.height;
    const image = scene.add.image(0, 0, key);
    return image
        .setOrigin(type.width / tiles, 1)
        .setScale(tiles * grid.tileWidth / 2 / image.width);
}

// Draws the placeholder block into `graphics`. Coordinates are relative to
// the footprint's bottom corner, so the graphics object can be positioned
// (and animated) by that single point.
function drawPlaceholderBuilding(graphics, grid, type) {
    const bottom = cornerToWorld(grid, type.width, type.height);
    const rel = point => ({ x: point.x - bottom.x, y: point.y - bottom.y });

    const top = rel(cornerToWorld(grid, 0, 0));
    const right = rel(cornerToWorld(grid, type.width, 0));
    const base = { x: 0, y: 0 };
    const left = rel(cornerToWorld(grid, 0, type.height));

    const lift = BLOCK_HEIGHT_PER_TILE * Math.max(type.width, type.height);
    const up = point => ({ x: point.x, y: point.y - lift });

    const color = CATEGORY_COLORS[type.category] ?? FALLBACK_COLOR;

    graphics.clear();

    // Left and right walls, then the roof.
    graphics.fillStyle(shade(color, 0.7), 1);
    graphics.fillPoints([left, base, up(base), up(left)], true);

    graphics.fillStyle(shade(color, 0.85), 1);
    graphics.fillPoints([base, right, up(right), up(base)], true);

    graphics.fillStyle(color, 1);
    graphics.fillPoints([up(top), up(right), up(base), up(left)], true);

    graphics.lineStyle(1, shade(color, 0.45), 1);
    graphics.strokePoints([up(top), up(right), up(base), up(left)], true);
    graphics.lineBetween(base.x, base.y, base.x, base.y - lift);
}
