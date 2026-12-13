// The city scene: isometric tilemap, grid overlay, locked module zones, tile
// highlight under the pointer and camera controls.
//
// The scene only draws state; it never talks to the backend. The state comes
// from outside (game.js) through the game registry, and changes are shown live:
//   "unlockedModules"  e.g. [1, 2]          – open zones
//   "buildingTypes"    BuildingType rows    – catalogue (footprint, category)
//   "buildings"        BuildingInstance rows – placed buildings
import * as Phaser from "phaser";

import { t } from "../../../core/language/language.js";
import { setupCameraControls } from "./camera-controls.js";
import { BUILDING_IMAGES } from "./building-images.js";
import {
    buildingAnchor,
    buildingDepth,
    buildingKey,
    createBuildingObject,
    footprintTiles,
    isPlaced
} from "./buildings.js";
import { cornerToWorld, mapBounds, tileDiamond, worldToTile } from "./iso.js";
import { TEST_MAP, TEST_TILESET, drawTestTileset } from "./test-map.js";
import { readZones, zoneAt } from "./zones.js";

const MAP_KEY = "city-map";
const GROUND_LAYER = "ground";
// Not drawn. A tile on this layer may be built on; roads, water and rocks are
// left empty. A map without this layer is buildable everywhere.
const BUILDABLE_LAYER = "Buildable";

const GRID_COLOR = 0x0b1d35;
const GRID_ALPHA = 0.25;
const GRID_ALPHA_BUILDING = 0.8; // while placing a building
const HOVER_COLOR = 0x42d1ff;
const LOCKED_HOVER_COLOR = 0xff6b6b;
const VALID_COLOR = 0x4ade80;

// Draw order: ground < grid (5) < zones (6, 7) < hover (10) < buildings (100+) < placement.
const HOVER_DEPTH = 10;
const PLACEMENT_DEPTH = 1000;
const GHOST_ALPHA = 0.65;

const LOCKED_FILL = 0x061426;
const LOCKED_ALPHA = 0.62;
const ZONE_BORDER = 0x9cb2cc;
const UNLOCK_DURATION = 900;

// Translation keys of the module names (Pflichtenheft: four learning modules).
const MODULE_NAMES = { 1: "variables", 2: "conditions", 3: "loops", 4: "functions" };

const APPEAR_DURATION = 700;
const APPEAR_DROP = 60;

export const UNLOCKED_MODULES_KEY = "unlockedModules";
export const BUILDING_TYPES_KEY = "buildingTypes";
export const BUILDINGS_KEY = "buildings";

export class CityScene extends Phaser.Scene {
    constructor() {
        super("city");
    }

    preload() {
        // TEMPORARY: the test map is passed as a JSON object. The real map
        // will be loaded from a URL, e.g. "/assets/maps/city.tmj".
        this.load.tilemapTiledJSON(MAP_KEY, TEST_MAP);
        BUILDING_IMAGES.forEach(({ key, url }) => this.load.image(key, url));
    }

    create() {
        this.textures.addCanvas(TEST_TILESET.textureKey, drawTestTileset());

        const map = this.make.tilemap({ key: MAP_KEY });
        const tileset = map.addTilesetImage(TEST_TILESET.name, TEST_TILESET.textureKey);

        // Phaser draws iso tile (0, 0) with its left edge at the layer's x.
        // Shift the layer right so the whole map has positive coordinates.
        const layerX = (map.height - 1) * map.tileWidth / 2;
        map.createLayer(GROUND_LAYER, tileset, layerX, 0);

        this.grid = {
            width: map.width,
            height: map.height,
            tileWidth: map.tileWidth,
            tileHeight: map.tileHeight,
            originX: layerX + map.tileWidth / 2,
            originY: 0
        };

        this.buildable = map.getLayer(BUILDABLE_LAYER)?.data ?? null;

        this.gridLines = this.drawGrid();

        this.zones = readZones(map);
        this.zoneOverlays = new Map();
        this.zones.forEach(zone => this.zoneOverlays.set(zone.module, this.createZoneOverlay(zone)));
        this.unlockedModules = new Set();
        this.applyUnlockedModules(this.registry.get(UNLOCKED_MODULES_KEY) ?? [], false);
        this.watchRegistry(UNLOCKED_MODULES_KEY, value => this.applyUnlockedModules(value ?? [], true));

        this.buildingTypes = new Map();
        this.buildingObjects = new Map(); // key -> { building, type, graphics }
        this.occupied = new Map();        // "x,y" -> building key
        this.reportedProblems = new Set();  // each data problem is logged once
        this.setBuildingTypes(this.registry.get(BUILDING_TYPES_KEY) ?? []);
        this.syncBuildings(this.registry.get(BUILDINGS_KEY) ?? [], false);
        this.watchRegistry(BUILDING_TYPES_KEY, value => {
            this.setBuildingTypes(value ?? []);
            this.syncBuildings(this.registry.get(BUILDINGS_KEY) ?? [], false, true);
        });
        this.watchRegistry(BUILDINGS_KEY, value => this.syncBuildings(value ?? [], true));

        this.hover = this.add.graphics().setDepth(HOVER_DEPTH);
        this.hoveredTile = null;
        this.placement = null; // see startPlacement()

        this.cameraControls = setupCameraControls(this, mapBounds(this.grid));

        this.pointerInside = false;
        // pointermove too: the pointer may already be over the map when it loads.
        const enter = () => { this.pointerInside = true; };
        this.input.on("gameover", enter);
        this.input.on("pointermove", enter);
        this.input.on("gameout", () => {
            this.pointerInside = false;
            this.setHoveredTile(null);
        });
        this.input.on("pointerup", pointer => {
            if (!this.placement || this.cameraControls.wasDrag() || !pointer.leftButtonReleased()) return;
            this.updateHover(pointer); // touch: there was no move before the tap
            this.confirmPlacement();
        });
    }

    // Calls `handler(value)` whenever the registry key changes, until the scene stops.
    watchRegistry(key, handler) {
        const listener = (_parent, value) => handler(value);
        this.registry.events.on(`changedata-${key}`, listener);
        this.events.once("shutdown", () => this.registry.events.off(`changedata-${key}`, listener));
    }

    // Runs every frame. The highlight is refreshed here (not only on mouse
    // moves) because dragging and zooming move the map under a still pointer.
    update() {
        if (this.pointerInside) this.updateHover(this.input.activePointer);
    }

    drawGrid() {
        const { width, height } = this.grid;
        const lines = this.add.graphics().setDepth(5).setAlpha(GRID_ALPHA);

        lines.lineStyle(1, GRID_COLOR, 1);

        // Lines along tile_x and along tile_y, from map edge to map edge.
        for (let x = 0; x <= width; x++) {
            const [start] = tileDiamond(this.grid, x, 0);
            const end = tileDiamond(this.grid, x, height)[0];
            lines.lineBetween(start.x, start.y, end.x, end.y);
        }

        for (let y = 0; y <= height; y++) {
            const [start] = tileDiamond(this.grid, 0, y);
            const end = tileDiamond(this.grid, width, y)[0];
            lines.lineBetween(start.x, start.y, end.x, end.y);
        }

        return lines;
    }

    // Dark overlay, border and label over one zone. Hidden once unlocked.
    createZoneOverlay(zone) {
        const corners = [
            cornerToWorld(this.grid, zone.tileX, zone.tileY),
            cornerToWorld(this.grid, zone.tileX + zone.width, zone.tileY),
            cornerToWorld(this.grid, zone.tileX + zone.width, zone.tileY + zone.height),
            cornerToWorld(this.grid, zone.tileX, zone.tileY + zone.height)
        ];

        const shade = this.add.graphics().setDepth(6);
        shade.fillStyle(LOCKED_FILL, LOCKED_ALPHA);
        shade.fillPoints(corners, true);
        shade.lineStyle(2, ZONE_BORDER, 0.5);
        shade.strokePoints(corners, true);

        const center = cornerToWorld(this.grid, zone.tileX + zone.width / 2, zone.tileY + zone.height / 2);
        const name = MODULE_NAMES[zone.module] ? t(MODULE_NAMES[zone.module]) : "";

        const label = this.add.text(
            center.x,
            center.y,
            `🔒 ${t("city_module")} ${zone.module}${name ? `: ${name}` : ""}\n${t("city_zone_locked")}`,
            {
                fontFamily: "Arial, sans-serif",
                fontSize: "18px",
                fontStyle: "bold",
                color: "#dceeff",
                align: "center",
                stroke: "#061426",
                strokeThickness: 4
            }
        )
            .setOrigin(0.5)
            .setDepth(7)
            .setResolution(2);

        return { shade, label };
    }

    // Shows or hides zone overlays. `animate` fades newly opened zones out.
    applyUnlockedModules(modules, animate) {
        this.unlockedModules = new Set(modules.map(Number));

        this.zoneOverlays.forEach(({ shade, label }, module) => {
            const locked = !this.unlockedModules.has(module);
            const targets = [shade, label];

            this.tweens.killTweensOf(targets);

            if (locked) {
                targets.forEach(item => item.setVisible(true).setAlpha(1));
            } else if (animate && shade.visible) {
                this.tweens.add({
                    targets,
                    alpha: 0,
                    duration: UNLOCK_DURATION,
                    ease: "Sine.easeInOut",
                    onComplete: () => targets.forEach(item => item.setVisible(false))
                });
            } else {
                targets.forEach(item => item.setVisible(false));
            }
        });

        this.drawHover();
    }

    // True if the tile may be used (e.g. built on). Tiles outside every zone are open.
    isTileUnlocked(tileX, tileY) {
        const zone = zoneAt(this.zones, tileX, tileY);
        return !zone || this.unlockedModules.has(zone.module);
    }

    setBuildingTypes(types) {
        this.buildingTypes = new Map(types.map(type => [type.code, type]));
    }

    // Makes the drawn buildings match `buildings`: adds new ones (animated if
    // `animate`), moves changed ones, removes missing ones. `redrawAll` redraws
    // everything, e.g. after the catalogue changed.
    syncBuildings(buildings, animate, redrawAll = false) {
        const wanted = new Map(buildings.filter(isPlaced).map(b => [buildingKey(b), b]));

        this.buildingObjects.forEach((entry, key) => {
            const next = wanted.get(key);
            const moved = next && (next.tile_x !== entry.building.tile_x || next.tile_y !== entry.building.tile_y);
            if (!next || moved || redrawAll) this.removeBuildingObject(key);
        });

        wanted.forEach((building, key) => {
            if (!this.buildingObjects.has(key)) this.addBuildingObject(key, building, animate);
        });
    }

    addBuildingObject(key, building, animate) {
        const type = this.buildingTypes.get(building.building_code);
        if (!type) {
            this.reportProblem(`Unknown building type "${building.building_code}" (${key}): building not drawn.`);
            return;
        }

        // The backend decides what is placed; this only reports inconsistent data.
        const check = this.canPlace(type.code, building.tile_x, building.tile_y, { ignoreLimit: true });
        if (!check.ok) {
            this.reportProblem(`Building ${key} at ${building.tile_x},${building.tile_y}: ${check.reason}`);
        }

        const graphics = createBuildingObject(this, this.grid, type);
        const scale = graphics.scale;
        const bottom = buildingAnchor(this.grid, type, building.tile_x, building.tile_y);
        graphics.setPosition(bottom.x, bottom.y);
        graphics.setDepth(buildingDepth(type, building.tile_x, building.tile_y));

        footprintTiles(type, building.tile_x, building.tile_y)
            .forEach(tile => this.occupied.set(`${tile.tileX},${tile.tileY}`, key));

        this.buildingObjects.set(key, { building, type, graphics });

        if (animate) {
            // A04: the new building appears without reloading the page.
            graphics.setAlpha(0).setScale(scale * 0.6).setY(bottom.y - APPEAR_DROP);
            this.tweens.add({
                targets: graphics,
                alpha: 1,
                scale,
                y: bottom.y,
                duration: APPEAR_DURATION,
                ease: "Bounce.easeOut"
            });
            this.events.emit("building-appeared", building);
        }

        this.drawHover();
    }

    reportProblem(message) {
        if (this.reportedProblems.has(message)) return;
        this.reportedProblems.add(message);
        console.warn(message);
    }

    removeBuildingObject(key) {
        const entry = this.buildingObjects.get(key);
        if (!entry) return;

        this.tweens.killTweensOf(entry.graphics);
        entry.graphics.destroy();
        this.buildingObjects.delete(key);

        this.occupied.forEach((owner, tile) => {
            if (owner === key) this.occupied.delete(tile);
        });
    }

    // Whether a building of type `code` may be placed at (tileX, tileY).
    // Returns { ok: true } or { ok: false, reason } with reason one of
    // "unknown-type", "outside", "locked", "terrain" (road, water …), "occupied",
    // "limit". `ignoreKey`: the building being moved does not block itself.
    // Frontend check for the player only; the backend must check again.
    canPlace(code, tileX, tileY, { ignoreLimit = false, ignoreKey = null } = {}) {
        const type = this.buildingTypes.get(code);
        if (!type) return { ok: false, reason: "unknown-type" };

        for (const tile of footprintTiles(type, tileX, tileY)) {
            const inside = tile.tileX >= 0 && tile.tileY >= 0 &&
                tile.tileX < this.grid.width && tile.tileY < this.grid.height;
            if (!inside) return { ok: false, reason: "outside" };
            if (!this.isTileUnlocked(tile.tileX, tile.tileY)) return { ok: false, reason: "locked" };
            if (this.buildable && this.buildable[tile.tileY][tile.tileX].index < 1) return { ok: false, reason: "terrain" };

            const owner = this.occupied.get(`${tile.tileX},${tile.tileY}`);
            if (owner !== undefined && owner !== ignoreKey) return { ok: false, reason: "occupied" };
        }

        if (!ignoreLimit && Number.isInteger(type.max_count)) {
            const count = [...this.buildingObjects.values()].filter(entry => entry.type.code === code).length;
            if (count >= type.max_count) return { ok: false, reason: "limit" };
        }

        return { ok: true };
    }

    // Build mode: a see-through building follows the pointer, its footprint is
    // green (allowed) or red. A click on an allowed place calls
    //   onPlace({ tile_x, tile_y })
    // which saves the position on the server and then shows the building
    // (setBuildings). Build mode ends when the promise resolves. If it rejects, the
    // caller shows the error and the player can try again.
    // `movingKey`: buildingKey() of a placed building that is being moved.
    startPlacement(code, onPlace, { movingKey = null } = {}) {
        this.stopPlacement();

        const type = this.buildingTypes.get(code);
        if (!type) return false;

        const ghost = createBuildingObject(this, this.grid, type)
            .setAlpha(GHOST_ALPHA)
            .setDepth(PLACEMENT_DEPTH + 1)
            .setVisible(false);

        this.placement = { type, onPlace, movingKey, ghost, saving: false };
        this.gridLines.setAlpha(GRID_ALPHA_BUILDING);
        this.hover.setDepth(PLACEMENT_DEPTH);
        this.drawHover();
        return true;
    }

    stopPlacement() {
        if (!this.placement) return;

        this.placement.ghost.destroy();
        this.placement = null;
        this.gridLines.setAlpha(GRID_ALPHA);
        this.hover.setDepth(HOVER_DEPTH);
        this.drawHover();
    }

    // Where the building would stand: centred on the pointer, always inside the map.
    placementSpot() {
        const { type, movingKey } = this.placement;
        const start = (tile, size, max) => Math.min(Math.max(tile - Math.floor(size / 2), 0), max - size);
        const tileX = start(this.hoveredTile.tileX, type.width, this.grid.width);
        const tileY = start(this.hoveredTile.tileY, type.height, this.grid.height);
        const check = this.canPlace(type.code, tileX, tileY, { ignoreKey: movingKey, ignoreLimit: movingKey !== null });
        return { tileX, tileY, ok: check.ok };
    }

    async confirmPlacement() {
        const placement = this.placement;
        if (placement.saving || !this.hoveredTile) return;

        const { tileX, tileY, ok } = this.placementSpot();
        if (!ok) return;

        placement.saving = true; // a double click must not save twice
        try {
            await placement.onPlace({ tile_x: tileX, tile_y: tileY });
            if (this.placement === placement) this.stopPlacement();
        } catch (error) {
            console.warn("Building was not placed:", error);
        } finally {
            placement.saving = false;
        }
    }

    updateHover(pointer) {
        // No highlight while the map is being dragged; it comes back on release.
        if (this.cameraControls.isDragging()) {
            this.setHoveredTile(null);
            return;
        }

        const world = this.cameras.main.getWorldPoint(pointer.x, pointer.y);
        this.setHoveredTile(worldToTile(this.grid, world.x, world.y));
    }

    setHoveredTile(tile) {
        const same = tile && this.hoveredTile &&
            tile.tileX === this.hoveredTile.tileX &&
            tile.tileY === this.hoveredTile.tileY;
        if (same || (!tile && !this.hoveredTile)) return;

        this.hoveredTile = tile;
        this.drawHover();
    }

    drawHover() {
        if (!this.hover) return;

        this.hover.clear();
        const tile = this.hoveredTile;
        this.placement?.ghost.setVisible(Boolean(tile));
        if (!tile) return;

        if (this.placement) {
            this.drawPlacement();
            return;
        }

        const points = tileDiamond(this.grid, tile.tileX, tile.tileY);
        const color = this.isTileUnlocked(tile.tileX, tile.tileY) ? HOVER_COLOR : LOCKED_HOVER_COLOR;

        this.hover.fillStyle(color, 0.25);
        this.hover.fillPoints(points, true);
        this.hover.lineStyle(2, color, 0.9);
        this.hover.strokePoints(points, true);
    }

    drawPlacement() {
        const { type, ghost } = this.placement;
        const { tileX, tileY, ok } = this.placementSpot();
        const color = ok ? VALID_COLOR : LOCKED_HOVER_COLOR;

        footprintTiles(type, tileX, tileY).forEach(tile => {
            const points = tileDiamond(this.grid, tile.tileX, tile.tileY);
            this.hover.fillStyle(color, 0.45);
            this.hover.fillPoints(points, true);
            this.hover.lineStyle(1, color, 0.9);
            this.hover.strokePoints(points, true);
        });

        const anchor = buildingAnchor(this.grid, type, tileX, tileY);
        ghost.setPosition(anchor.x, anchor.y);
    }
}
