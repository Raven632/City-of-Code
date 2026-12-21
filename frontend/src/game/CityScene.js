// Die persistente Stadt (Phaser 3): eine Karte für alle 20 Missionen.
// Intern ein quadratisches Raster (tile_x, tile_y), dargestellt in 2.5D-Isometrie.
// Optik: Stadtmodell auf dem Architektentisch bei Tageslicht. Gesperrte Bezirke stehen als weißes, unbemaltes
// Modell da und bekommen beim Freischalten Farbe (A08), neue Gebäude erscheinen ohne Neuladen (A04).
// Die Leinwand rendert in Geräteauflösung (devicePixelRatio, höchstens 2). Kamera-Zoom = logischer Zoom × dpr,
// alle Zoomwerte in den öffentlichen Methoden (focusTile, zoomBy, ...) sind logisch wie bisher.
import Phaser from "phaser";
import { createTextures, buildingTexture, buildingAnchors, footprintTexture, waterfallTexture, signPanel, iso, mix, modelTexture, MODEL_WHITE, TW, TH, S, R, SPRITE_ORIGIN, SPRITES, SIGN, RB, WATERFALL_FRAMES, CAR_DIR_KEYS, BIKE_VARIANTS } from "./textures.js";
import { describeGround, buildGroundAtlas, buildWaterField, triangulateCells, outlineCells, GROUND_ORIGIN_Y, WATER_PX } from "./ground.js";
import { BUILDINGS } from "./buildings.js";
import { occupiedCells, nearestZoneGrid } from "./cityMap.js";
import { createPlacementSession } from "./placementRules.js";
import { createTraffic, lifeFor, vehicleDepth, pedestrianDepth, ROAD, PATH } from "./traffic.js";

const SEA = new Set(["water", "water_deep"]);
const ZOOM_MIN = 0.25;
const ZOOM_MAX = 2.2;
const PS = 2 / R;            // Partikel: Texturen sind R-fach aufgelöst, Größen waren für R = 2 gedacht

export const TABLE_COLOR = "#e4e3df";     // Tisch / Karton um das Modell
const ZONE_EDGE_DEPTH = -90000;           // Rand gesperrter Bezirke: über Boden und Inselkanten, unter allen Objekten
const ZONE_WATER_DEPTH = -149000;         // blasseres Wasser gesperrter Bezirke: direkt über dem Wasserbild
// Farben beim Platzieren: grün = Standort gut oder geht, gelb = erlaubt, aber ungünstig, rot = nicht erlaubt
export const SPOT_COLORS = { good: 0x3f9a62, ok: 0x3f9a62, poor: 0xc99a2e, bad: 0xc4534f };
const COVER_COLOR = 0x3f9a62;             // dezente Markierung der Zellen, auf die das Gebäude passt
// Freischalten: jedes Teil blendet FADE_MS vom Modell in Farbe über, von der Mitte des Bezirks aus um bis zu
// SWEEP_MS versetzt (eine einzige Zählerschleife für den ganzen Bezirk)
const FADE_MS = 800;
const SWEEP_MS = 350;
const UNLOCK_MS = FADE_MS + SWEEP_MS;
const GHOST_ALPHA = 0.74;                 // Platzieren: Modell des Gebäudes über der farbigen Fläche
const GHOST_ALPHA_BAD = 0.66;
const GHOST_LIFT = 0.3;                   // Ghost-Modell etwas heller als gesperrte Bezirke, kühl getönt, mit Kante
const GHOST_TOP = 170000;                 // ungültiger Platz: Ghost und rote Fläche über allem (sonst verdeckt der Nachbar)
const DRAG_EDGE = 40;                     // Ziehen auf dem Handy: Randstreifen unter der Bauleiste (CSS-Pixel) ...
const DRAG_EDGE_SPEED = 0.2;              // ... in dem die Karte nachfährt (CSS-Pixel je ms bei vollem Tempo)
const LABEL_RES = 3;                      // Auflösung der Bezirksschilder (Leinwand)
const LABEL_DEPTH = GHOST_TOP + 5;        // Bezirksschilder auch über einem ungültigen Ghost lesbar
const CITIZEN_SCALE = 0.75;               // Bürger und Radfahrer etwa 1,75 m (siehe textures.js)
const LIFE_FADE = UNLOCK_MS / 1000;       // neue Fahrzeuge blenden so lange ein (s)
const WALK_BOB = 0.3;                     // Gehen: kaum sichtbares Wippen (Welt-Pixel), kein Hüpfen
// Gebäudekörper sortieren minimal vor ihrem Feld-Tiefenwert: Bäume und Laternen direkt rechts oder vor dem Gebäude
// (gleicher Tiefenwert) stehen dann sicher davor
const BUILDING_BIAS = -1;
// Schrift der Karte wie in der Oberfläche (IBM Plex Sans, lokal gebündelt), Ersatz nur bis sie geladen ist
const MAP_FONT = "'IBM Plex Sans', system-ui, -apple-system, 'Segoe UI', sans-serif";

const hash = (x, y) => Math.abs((x * 73856093) ^ (y * 19349663)) % 1000;
const whenIdle = fn => (typeof requestIdleCallback === "function" ? requestIdleCallback(fn, { timeout: 2000 }) : setTimeout(fn, 200));
const depthOf = (x, y, w = 1, h = 1) => (x + y + w + h - 1) * TH / 2;
// Prüfpunkte auf dem Scheinwerferfleck (längs, quer in Feldern; der Fleck ist etwa 0.4 × 0.15 Felder groß)
const BEAM_SAMPLES = [[0, 0], [0.13, 0], [-0.13, 0], [0, 0.05], [0, -0.05]];

// Bezirk je Feld für das Modell gesperrter Bezirke: Felder der Bezirke ab 2, dazu Straßen- und Wegstummel ohne
// Bezirk, die direkt an einen solchen Bezirk grenzen (sonst endet das Modell mitten auf der Straße), Felsblöcke
// ohne Bezirk (im Wasser), deren nächster Bezirk (höchstens 2 Felder) gesperrt sein kann, und Land ohne Bezirk
// (Platz und Grünring der Neuen Mitte): gehört zum nächsten Bezirk und bekommt mit ihm Farbe.
function modelZoneGrid(map, nearest) {
    const { width, height } = map;
    const area = new Int32Array(width * height);
    const zoneAt = (x, y) => (map.inside(x, y) ? map.zoneOf(x, y) : 0);
    for (let y = 0; y < height; y++) {
        for (let x = 0; x < width; x++) {
            const z = map.zoneOf(x, y);
            if (z > 1) { area[y * width + x] = z; continue; }
            if (z !== 0) continue;
            const ground = map.at("Ground", x, y);
            if (!SEA.has(ground) && !map.at("Water", x, y) && !map.at("Cliffs", x, y)) {
                const near = nearest[y * width + x];
                if (near > 1) area[y * width + x] = near;
                continue;
            }
            if (map.at("Roads", x, y) || map.at("Paths", x, y)) {
                for (const [dx, dy] of [[0, -1], [1, 0], [0, 1], [-1, 0]]) {
                    if (zoneAt(x + dx, y + dy) > 1) { area[y * width + x] = zoneAt(x + dx, y + dy); break; }
                }
            } else if (map.at("Cliffs", x, y)) {
                let best = null;
                for (let dy = -2; dy <= 2; dy++) {
                    for (let dx = -2; dx <= 2; dx++) {
                        const z = zoneAt(x + dx, y + dy), d = dx * dx + dy * dy;
                        if (z && (!best || d < best.d)) best = { z, d };
                    }
                }
                if (best && best.z > 1) area[y * width + x] = best.z;
            }
        }
    }
    return area;
}

export class CityScene extends Phaser.Scene {
    constructor() {
        super("city");
        this.map = null;
        this.state = null;
        this.lang = "de";
        this.buildingSprites = new Map();   // id -> { image, extras[] }
        this.placing = null;
        this.editMode = false;
        this.handlers = {};
        this.citizens = [];
        this.lamps = [];
        this.zoneLabels = new Map();
        this.signals = [];
        this.futureNeed = 0;
        this.dpr = 1;
        this.haze = new Map();              // zone -> { parts[], opened } (Rand und blasseres Wasser gesperrter Bezirke)
        this.zoneDim = new Map();           // zone -> { objects[], opened } (Boden und Objekte gesperrter Bezirke als Modell)
        this.carZones = new Set();          // Bezirke, in denen schon Autos parken
        this.cars = [];                     // geparkte Autos (Bilder)
        this.vehicles = [];                 // fahrende Autos und Räder: { agent, sprite, beam, fade }
        this.traffic = null;                // traffic.js: Spuren, Gehwege, Simulation
        this.reducedMotion = false;         // reduced motion: setzt cityGame.js (core/motion.js)
    }

    // reduced motion: Dauer einer Kamerafahrt oder großen Bewegung, 0 = sofort
    motion(ms) {
        return this.reducedMotion ? 0 : ms;
    }

    // Kamera-Zoom in logischen Einheiten (wie bei dpr 1)
    get zoom() {
        return this.cameras.main.zoom / this.dpr;
    }

    // Wechsel der Pixeldichte (Leistungsmodus, Browser-Zoom, anderer Bildschirm): Bildausschnitt bleibt gleich.
    // cityGame.js ruft das NACH der Größenänderung der Leinwand auf und gibt die alte Mitte mit; mitten in der
    // Größenänderung stimmt cam.midPoint nicht mehr (Phaser behält scrollX/Y, die Mitte verschiebt sich).
    setPixelRatio(dpr, center = null) {
        if (!dpr || dpr === this.dpr) return;
        const cam = this.cameras?.main;
        if (cam) {
            const mid = center || { x: cam.midPoint.x, y: cam.midPoint.y };
            cam.setZoom(cam.zoom * dpr / this.dpr);
            cam.centerOn(mid.x, mid.y);
        }
        this.dpr = dpr;
        this.lastZoom = null;
    }

    create() {
        createTextures(this);
        this.cameras.main.setBackgroundColor(TABLE_COLOR);
        // Zwei Ebenen: alles Flache am Boden (Tisch, Wasser, Kacheln, Uferkanten, Grundstücke, Raster) wird nur beim
        // Hinzufügen sortiert; die Welt darüber (Bäume, Gebäude, Bürger, ...) wird laufend nach Tiefe sortiert.
        this.groundLayer = this.add.layer().setDepth(-1);
        this.worldLayer = this.add.layer();
        this.tooltip = this.add.text(0, 0, "", {
            fontFamily: MAP_FONT, fontSize: "13px", color: "#e6e8ec",
            backgroundColor: "#1b1f26ee", padding: { x: 8, y: 4 }
        }).setDepth(200000).setVisible(false).setResolution(2);
        this.events.once(Phaser.Scenes.Events.DESTROY, () => { this.dead = true; });
        this.loadFonts();

        this.setupInput();
        this.events.emit("scene-ready");
        this.game.events.emit("city-ready", this);
    }

    // Kartenschrift laden; bis dahin zeichnen Schilder mit der Ersatzschrift und werden danach neu gezeichnet
    loadFonts() {
        this.fontsReady = false;
        const fonts = document.fonts;
        if (!fonts?.load) { this.fontsReady = true; return; }
        Promise.all(["400 11px", "600 13px"].map(f => fonts.load(`${f} 'IBM Plex Sans'`))).catch(() => null).then(() => {
            if (this.dead) return;
            this.fontsReady = true;
            // Bezirksschilder neu zeichnen
            for (const [z, label] of this.zoneLabels) {
                if (!label.labelKey || !this.textures.exists(label.labelKey)) continue;
                this.textures.remove(label.labelKey);
                label.setTexture(this.zoneLabelTexture(z, label.zoneName, label.labelSub));
            }
            this.lastZoom = null;
            // Ortsschild neu setzen (Breite hängt an der Schrift)
            for (const entry of [...this.buildingSprites.values()]) {
                if (entry.b.code === "ortsschild") { this.removeBuilding(entry.b.id); this.addBuilding(entry.b, false); }
            }
        });
    }

    on(name, handler) {
        this.handlers[name] = handler;
    }

    emit(name, ...args) {
        this.handlers[name]?.(...args);
    }

    // ------------------------------------------------------------------
    // Karte aufbauen
    // ------------------------------------------------------------------

    setMap(map) {
        this.map = map;
        const { width, height } = map;
        const ground = (x, y) => map.at("Ground", x, y);
        const isWater = (x, y) => {
            if (!map.inside(x, y)) return true;
            if (map.at("Roads", x, y) === "bridge") return false;
            return SEA.has(ground(x, y)) || Boolean(map.at("Water", x, y));
        };

        this.drawTable();

        // Bezirke, deren Boden und Objekte als weißes Modell starten (beim Freischalten in updateZones überblendet)
        for (const z of Object.keys(map.zones).map(Number)) {
            if (z > 1) this.zoneDim.set(z, { objects: [], hidden: [], opened: false });
        }
        this.areaOf = nearestZoneGrid(map);
        this.modelArea = modelZoneGrid(map, this.areaOf);

        // Boden: eine Atlas-Textur, je Kachel ein Ausschnitt (Bordsteine, Uferlinie, Grundstücksgrenzen eingezeichnet).
        // Kacheln gesperrter Bezirke zeigen denselben Ausschnitt aus der Modell-Variante des Atlas.
        const groundInfo = describeGround(map);
        this.groundKind = groundInfo.kind;
        // Verkehr und Passanten: Fahrspuren, Gehwege und Querungen aus derselben Bodenbeschreibung. Jetzt nur die
        // Parkplätze; die Netze baut needTraffic nach dem ersten Bild im Leerlauf, sobald es Stadtleben gibt.
        this.traffic = createTraffic(map, { areaOf: this.areaOf, ground: groundInfo, seed: 1, lazy: true });
        const atlas = buildGroundAtlas(this, groundInfo.specs);

        // Wasser: ein weich gezeichnetes Tiefenfeld als EIN Bild unter der Insel (Rasterraum -> Isometrie:
        // Container staucht senkrecht auf die Hälfte, das Bild darin ist um 45° gedreht)
        const water = buildWaterField(this, map, groundInfo.depth, groundInfo.kind);
        const waterImage = this.add.image(0, 0, water).setOrigin(0, 0).setRotation(Math.PI / 4).setScale(TW / 2 * Math.SQRT2 / WATER_PX);
        const waterPlane = this.add.container(0, 0, [waterImage]).setScale(1, 0.5).setDepth(-150000);
        this.groundLayer.add(waterPlane);

        for (const tile of groundInfo.tiles) {
            // unter einem Felsblock liegt dessen Deckfläche genau auf der Kachel: Boden dort nicht zeichnen,
            // sonst schaut der extrudierte Kachelrand als feine Linie hinter der Felskante hervor
            if (map.at("Cliffs", tile.x, tile.y)) continue;
            const p = iso(tile.x, tile.y);
            const img = this.add.image(p.x, p.y, atlas, tile.key).setOrigin(0.5, GROUND_ORIGIN_Y).setScale(S).setDepth(-100000 + tile.x + tile.y);
            this.groundLayer.add(img);
            this.dimInZone(img, tile.x, tile.y);
        }

        for (let y = 0; y < height; y++) {
            for (let x = 0; x < width; x++) {
                const p = iso(x, y);
                const water = map.at("Water", x, y);
                // Objekte mit Tiefe und Uferkanten (in gesperrten Bezirken als Modell)
                const dim = obj => this.dimInZone(obj, x, y);

                // 2.5D-Kante der Insel / des Flussufers (Karton mit heller Uferlinie).
                // Brücken bekommen keine Inselkante, sondern ein dünnes Deck mit Schatten auf dem Wasser.
                if (!isWater(x, y) && !map.at("Cliffs", x, y)) {
                    const bridge = map.at("Roads", x, y) === "bridge";
                    // Ufer je nach Oberfläche: Kaimauer an Straßen und Wegen, Sandufer, sonst Naturufer mit Grasnarbe
                    const kind = groundInfo.kind(x, y);
                    const bank = ["road", "path", "plaza", "pier"].includes(kind) ? "quay" : kind === "sand" ? "sand" : "grass";
                    if (isWater(x, y + 1)) dim(this.addFlat(bridge ? "deck_left" : `edge_left_${bank}`, p, -95000 + x + y, this.groundLayer));
                    if (isWater(x + 1, y)) dim(this.addFlat(bridge ? "deck_right" : `edge_right_${bank}`, p, -95000 + x + y, this.groundLayer));
                }

                // Felsblock: Variante per Hash, die meisten ohne Moos (sonst ein sichtbares Punktraster an der Küste)
                if (map.at("Cliffs", x, y)) dim(this.addObject(`cliff_${[0, 1, 0, 0, 2, 0, 3, 0][hash(x * 5 + 1, y * 3 + 7) % 8]}`, p, 0.5, (TH / 2) / (TH + 20), x, y, { offsetY: TH / 2 }));
                // Wasserfall: ein Bild je zusammenhängendem Stück (an seiner hinteren Ecke)
                if (water === "waterfall" && map.at("Water", x - 1, y) !== "waterfall" && map.at("Water", x, y - 1) !== "waterfall") this.addWaterfall(x, y);

                const nature = map.at("Nature", x, y);
                if (nature === "flowers") dim(this.addFlat("flowers", p, -80000 + x + y, this.groundLayer));
                else if (nature === "tree_pine" || nature === "tree_round") dim(this.addTree(nature, p, x, y));
                else if (nature === "boulder") dim(this.addSprite("boulder", p.x, p.y + TH / 2, depthOf(x, y)));

                const deco = map.at("Decorations", x, y);
                if (deco === "lamp") dim(this.addLamp(p, x, y));
                else if (deco === "bench") dim(this.addSprite("bench", p.x, p.y + TH / 2, depthOf(x, y)));
                else if (deco === "fountain") this.addFountain(p, x, y);

                // zusätzliche Vegetation (nur Optik): Büsche, Grasbüschel, ab und zu ein kleiner Baum
                if (!nature && !deco && !map.at("Cliffs", x, y) && !map.isBuildable(x, y)) this.addScatter(groundInfo.kind(x, y), p, x, y, dim);
            }
        }
        this.addPlotStakes(map);

        // Raster nur im Baumodus. Beim Platzieren zeigen Umriss und eine leichte Fläche, wohin das Gebäude passt
        // (einmal je Platzierung berechnet, siehe refreshGrid)
        this.gridImages = [];
        for (let y = 0; y < height; y++) {
            for (let x = 0; x < width; x++) {
                if (!map.isBuildable(x, y)) continue;
                const img = this.addFlat("cell_outline", iso(x, y), -70000 + x + y, this.groundLayer);
                img.setVisible(false);
                img.cell = [x, y];
                img.fill = this.addFlat("cell_fill", iso(x, y), -70000 + x + y - 0.5, this.groundLayer).setTint(COVER_COLOR).setAlpha(0.16).setVisible(false);
                this.gridImages.push(img);
            }
        }

        this.ghostFootprint = null;
        this.ghostFootprintTop = null;
        this.ghostOutline = null;
        this.ghostImage = null;
        this.setupCamera();
        this.buildFog();
        this.time.addEvent({ delay: 1600, loop: true, callback: () => this.blinkAlarms() });
    }

    // Grundplatte des Modells auf dem Tisch: Seitenflächen aus Karton und ein weicher Schatten
    drawTable() {
        const { width, height } = this.map;
        const top = iso(0, 0), right = iso(width, 0), bottom = iso(width, height), left = iso(0, height);
        const slab = 18;
        const g = this.add.graphics().setDepth(-200000);
        const quad = (points, color, alpha) => {
            g.fillStyle(color, alpha);
            g.fillPoints(points.map(([x, y]) => new Phaser.Math.Vector2(x, y)), true);
        };
        const outline = [[top.x, top.y], [right.x, right.y], [right.x, right.y + slab], [bottom.x, bottom.y + slab], [left.x, left.y + slab], [left.x, left.y]];
        // weicher Schatten nach rechts unten: mehrere leicht versetzte Bänder mit wenig Deckkraft.
        // Nur die Streifen außerhalb der Platte (Kanten, die dem Versatz zugewandt sind, verschoben):
        // keine Fläche unter der Karte, also kein unnötiges Überzeichnen.
        const n = outline.length;
        for (let i = 4; i >= 1; i--) {
            const d = i * 9;
            const tx = d * 0.9, ty = d * 0.6;
            for (let k = 0; k < n; k++) {
                const [ax, ay] = outline[k], [bx, by] = outline[(k + 1) % n];
                // Außennormale einer im Uhrzeigersinn umlaufenen Kante (y nach unten): (by - ay, ax - bx)
                if ((by - ay) * tx + (ax - bx) * ty <= 0) continue;
                quad([[ax, ay], [bx, by], [bx + tx, by + ty], [ax + tx, ay + ty]], 0x6b6458, 0.035);
            }
        }
        quad([[left.x, left.y], [bottom.x, bottom.y], [bottom.x, bottom.y + slab], [left.x, left.y + slab]], 0xd9d3c7, 1);
        quad([[bottom.x, bottom.y], [right.x, right.y], [right.x, right.y + slab], [bottom.x, bottom.y + slab]], 0xc6bfb2, 1);
        g.lineStyle(1, 0xffffff, 0.6);
        g.lineBetween(left.x, left.y, bottom.x, bottom.y);
        g.lineBetween(bottom.x, bottom.y, right.x, right.y);
        this.groundLayer.add(g);
    }

    // Bild aus dem Kleinteile-Atlas (Ausschnitt = Name)
    sprite(x, y, key) {
        return this.add.image(x, y, SPRITES, key);
    }

    addFlat(key, p, depth, layer = this.worldLayer) {
        const img = this.sprite(p.x, p.y, key).setOrigin(0.5, 0).setScale(S).setDepth(depth);
        layer.add(img);
        return img;
    }

    addObject(key, p, ox, oy, x, y, { offsetY = TH / 2 } = {}) {
        const img = this.sprite(p.x, p.y + offsetY, key).setOrigin(ox, oy).setScale(S).setDepth(depthOf(x, y));
        this.worldLayer.add(img);
        return img;
    }

    // Bild mit Fußpunkt aus SPRITE_ORIGIN (Bäume, Büsche, Laternen, ...)
    addSprite(key, x, y, depth, scale = 1) {
        const o = SPRITE_ORIGIN[key] || [0.5, 0.9];
        const img = this.sprite(x, y, key).setOrigin(o[0], o[1]).setScale(S * scale).setDepth(depth);
        this.worldLayer.add(img);
        return img;
    }

    addTree(kind, p, x, y) {
        const h = hash(x, y);
        const key = kind === "tree_pine"
            ? (h % 3 ? "tree_pine_a" : "tree_pine_b")
            : ["tree_round_a", "tree_round_b", "tree_round_c", "tree_birch", "tree_round_a", "tree_round_c"][h % 6];
        const dx = (h % 11) - 5, dy = ((h >> 3) % 5) - 2;
        return this.addSprite(key, p.x + dx, p.y + TH / 2 + dy, depthOf(x, y) + dy * 0.1, 0.9 + (hash(y, x) % 5) * 0.05);
    }

    // Streu-Vegetation auf Rasen, Wiese und Sand (deterministisch je Feld)
    addScatter(kind, p, x, y, dim) {
        const h = hash(x * 3 + 11, y * 7 + 5) % 100;
        const j = hash(y + 3, x + 17);
        const ox = (j % 23) - 11, oy = ((j >> 4) % 9) - 4;
        if (kind === "grass" || kind === "meadow") {
            if (h < 9) dim(this.addSprite(["bush_a", "bush_b", "bush_c"][j % 3], p.x + ox, p.y + TH / 2 + oy, depthOf(x, y) + oy * 0.1));
            else if (h < 12) dim(this.addSprite("tree_round_b", p.x + ox, p.y + TH / 2 + oy, depthOf(x, y) + oy * 0.1, 0.75));
            else if (h < 30) dim(this.addSprite("tuft", p.x + ox, p.y + TH / 2 + oy, depthOf(x, y) - 2));
        } else if (kind === "sand" && h < 12) {
            dim(this.addSprite("tuft", p.x + ox, p.y + TH / 2 + oy, depthOf(x, y) - 2, 0.8));
        }
    }

    // Vermessungspflöcke an den Außenecken der Baugrundstücke (verschwinden unter Gebäuden)
    addPlotStakes(map) {
        this.stakes = [];
        const lot = (x, y) => map.inside(x, y) && map.isBuildable(x, y);
        for (let y = 0; y < map.height; y++) {
            for (let x = 0; x < map.width; x++) {
                if (!lot(x, y)) continue;
                const corners = [];
                if (!lot(x - 1, y) && !lot(x, y - 1)) corners.push([x + 0.12, y + 0.12]);
                if (!lot(x + 1, y) && !lot(x, y - 1)) corners.push([x + 0.88, y + 0.12]);
                if (!lot(x - 1, y) && !lot(x, y + 1)) corners.push([x + 0.12, y + 0.88]);
                if (!lot(x + 1, y) && !lot(x, y + 1)) corners.push([x + 0.88, y + 0.88]);
                for (const [cx, cy] of corners) {
                    const q = iso(cx, cy);
                    const img = this.addSprite("stake_plot", q.x, q.y, (cx + cy) * TH / 2);
                    this.dimInZone(img, x, y);
                    this.stakes.push({ img, x, y });
                }
            }
        }
    }

    // Geparkte Autos am Bordstein (Maßstab), aus den Kartendaten und immer gleich (Plätze: traffic.js, parkingSpots).
    // Nur in offenen Bezirken; beim Freischalten kommen die Autos des Bezirks dazu. Die Fahrspur daneben rückt dort
    // zur Mitte, fahrende Autos und Räder kommen nie hindurch.
    addParkedCars(zone, animate = false) {
        if (this.carZones.has(zone)) return;
        this.carZones.add(zone);
        for (const spot of this.traffic.parkedSpots(zone)) this.addParkedCar(spot, hash(spot.x, spot.y) % 4, animate);
    }

    addParkedCar(spot, color, animate) {
        const q = iso(spot.cx, spot.cy);
        const key = `car_${color}_${spot.dir}`;
        const o = SPRITE_ORIGIN[key];
        // Tiefe wie früher (Platz lag etwas weiter von der Bordsteinkante): x + y + 1.2
        const img = this.sprite(q.x, q.y, key).setOrigin(o[0], o[1]).setScale(1 / RB).setDepth((spot.x + spot.y + 1.2) * TH / 2);
        this.worldLayer.add(img);
        this.cars.push(img);
        if (animate) {
            img.setAlpha(0);
            this.tweens.add({ targets: img, alpha: 1, duration: UNLOCK_MS, ease: "Sine.easeInOut" });
        }
        return img;
    }

    // Boden oder Objekt in einem gesperrten Bezirk: zeigt die Modell-Variante seiner Textur ("<key>_model",
    // gleicher Ausschnitt). Deckend, keine Transparenz: sonst wirken Felsen und Bäume wie Glas.
    dimInZone(obj, x, y) {
        if (!obj || obj.type !== "Image" || !this.map.inside(x, y)) return obj;
        const dim = this.zoneDim.get(this.modelArea[y * this.map.width + x]);
        if (!dim || dim.opened) return obj;
        obj.setTexture(modelTexture(this, obj.texture.key), obj.frame.name);
        obj.model = true;
        dim.objects.push(obj);
        return obj;
    }

    // Etwas, das es im Modell nicht gibt (Wasserspiel des Brunnens): unsichtbar, bis der Bezirk offen ist
    hideInZone(obj, x, y) {
        const dim = this.map.inside(x, y) && this.zoneDim.get(this.modelArea[y * this.map.width + x]);
        if (!dim || dim.opened) return obj;
        obj.setVisible(false);
        dim.hidden.push(obj);
        return obj;
    }

    // Laterne in einem gesperrten Bezirk (weißes Modell): nachts kein Licht, bis der Bezirk offen ist
    lampGlow(lamp) {
        return lamp.on && this.night && !lamp.img.model ? 0.95 : 0;
    }

    // Deckkraft = Pulsieren (Wasserfall) × Einblenden (Freischalten)
    applyAlpha(obj) {
        obj.setAlpha((obj.pulse ?? 1) * (obj.fade ?? 1));
    }

    // Modell-Textur durch die farbige ersetzen
    paint(obj) {
        if (!obj.active || !obj.model) return false;
        obj.model = false;
        obj.setTexture(obj.texture.key.replace(/_model$/, ""), obj.frame.name);
        return true;
    }

    // Wasserfall über das ganze zusammenhängende Stück ab (x, y): eine deckende Wasserwand mit Schaum, die Strähnen
    // laufen über einige Ausschnitte nach unten (ein Zeitgeber, kein Pulsieren der Deckkraft)
    addWaterfall(x, y) {
        const map = this.map;
        let w = 1, h = 1;
        while (map.at("Water", x + w, y) === "waterfall") w++;
        while (map.at("Water", x, y + h) === "waterfall") h++;
        const tex = waterfallTexture(this, w, h);
        const p = iso(x, y);
        const img = this.add.image(p.x, p.y, tex.key, "f0").setOrigin(tex.originX, tex.originY).setScale(tex.scale).setDepth(depthOf(x, y, w, h));
        this.worldLayer.add(img);
        this.dimInZone(img, x, y);
        let frame = 0;
        this.time.addEvent({ delay: 140, loop: true, callback: () => { frame = (frame + 1) % WATERFALL_FRAMES; if (img.active) img.setFrame(`f${frame}`, false, false); } });
    }

    addFountain(p, x, y) {
        const basin = this.addObject("fountain", p, 0.5, (TH / 2 + 6) / (TH + 16), x, y);
        const emitter = this.add.particles(p.x, p.y + TH / 2 - 6, SPRITES, {
            frame: "drop",
            speedY: { min: -60, max: -40 }, speedX: { min: -18, max: 18 }, gravityY: 120,
            lifespan: 700, quantity: 1, frequency: 60, scale: { start: 0.5 * PS, end: 0.2 * PS }, alpha: { start: 0.9, end: 0 }
        });
        emitter.setDepth(depthOf(x, y) + 2);
        this.worldLayer.add(emitter);
        this.dimInZone(basin, x, y);
        this.hideInZone(emitter, x, y);
    }

    addLamp(p, x, y) {
        const img = this.addSprite("lamp", p.x, p.y + TH / 2, depthOf(x, y));
        // Lichtkegel nur nachts (Tageslicht: nur der Mast)
        const glow = this.sprite(p.x + 4, p.y + TH / 2 - 18, "glow").setScale(0.6 * PS).setAlpha(0).setVisible(false).setDepth(91000).setBlendMode(Phaser.BlendModes.ADD);
        this.worldLayer.add(glow);
        this.lamps.push({ x, y, img, glow, on: false });
        return img;
    }

    setupCamera() {
        const { width, height } = this.map;
        const left = -height * TW / 2 - TW;
        const right = width * TW / 2 + TW;
        const top = -TH * 3;
        const bottom = (width + height) * TH / 2 + TH * 3;
        this.worldBounds = { left, right, top, bottom };
        const cam = this.cameras.main;
        cam.setBounds(left - 400, top - 300, right - left + 800, bottom - top + 600);
        this.fitCamera();
    }

    // Zoom begrenzen; Werte sind logisch (unabhängig von der Pixeldichte)
    clampZoom(zoom) {
        return Phaser.Math.Clamp(zoom, ZOOM_MIN, ZOOM_MAX);
    }

    fitCamera() {
        if (!this.worldBounds) return;
        const { left, right, top, bottom } = this.worldBounds;
        const cam = this.cameras.main;
        // cam.width/height sind Gerätepixel -> durch dpr teilen
        const zoom = Math.min(cam.width / (right - left), cam.height / (bottom - top)) / this.dpr * 0.98;
        cam.setZoom(Phaser.Math.Clamp(zoom, ZOOM_MIN, 1.4) * this.dpr);
        cam.centerOn((left + right) / 2, (top + bottom) / 2);
    }

    // Rechts liegt das Codefenster über der Karte, auf dem Handy oben die Bauleiste (CSS-Pixel):
    // Ziel in die Mitte des sichtbaren Bereichs rücken
    setViewInset(right = 0, top = 0) {
        this.viewInset = right;
        this.viewInsetTop = top;
    }

    // Verschiebung der Kameramitte gegenüber der Mitte des sichtbaren Bereichs (Welteinheiten bei logischem Zoom)
    insetShift(zoom) {
        return { x: (this.viewInset || 0) / 2 / zoom, y: -(this.viewInsetTop || 0) / 2 / zoom };
    }

    // Flächen über der Karte (Bauleiste, Zielkarte, Codefenster): Funktion, die ihre DOMRects liefert
    setHudRects(fn) {
        this.hudRects = fn;
    }

    // Ein Bezirksschild unter einer dieser Flächen oder am Rand der Karte wird ausgeblendet statt angeschnitten.
    // Die Textur hat ringsum 8 px Rand, der Abstand zur Fläche ist damit schon drin.
    coverLabels() {
        if (!this.hudRects || !this.zoneLabels.size) return;
        const cam = this.cameras.main, canvas = this.game.canvas.getBoundingClientRect();
        if (!canvas.width || !cam.width) return;
        const k = cam.zoom * canvas.width / cam.width;     // Welteinheiten -> CSS-Pixel
        const view = cam.worldView, rects = this.hudRects();
        for (const label of this.zoneLabels.values()) {
            if (label.opened || !label.visible) continue;
            const b = label.getBounds();
            const left = canvas.left + (b.x - view.x) * k, top = canvas.top + (b.y - view.y) * k;
            const right = left + b.width * k, bottom = top + b.height * k;
            const covered = top < canvas.top || left < canvas.left || right > canvas.right || bottom > canvas.bottom
                || rects.some(r => r.width && left < r.right && right > r.left && top < r.bottom && bottom > r.top);
            if (covered === !!label.covered) continue;
            label.covered = covered;
            this.tweens.killTweensOf(label);
            this.tweens.add({ targets: label, alpha: covered ? 0 : 1, duration: 160, ease: "Cubic.easeOut" });
        }
    }

    focusTile(x, y, zoom = 0.85, duration = 900) {
        const p = iso(x, y);
        const cam = this.cameras.main;
        zoom = this.clampZoom(zoom);
        duration = this.motion(duration);   // reduced motion
        const shift = this.insetShift(zoom);      // CSS-Pixel / logischer Zoom = Welteinheiten
        cam.pan(p.x + shift.x, p.y + TH / 2 + shift.y, duration, "Sine.easeInOut");
        cam.zoomTo(zoom * this.dpr, duration, "Sine.easeInOut");
    }

    focusZone(number, duration = 900) {
        const zone = this.map?.zones[number];
        if (!zone) return;
        const span = zone.span + 4;
        const cam = this.cameras.main;
        const height = cam.height - (this.viewInsetTop || 0) * this.dpr;      // ohne die Bauleiste oben (Handy)
        const zoom = Phaser.Math.Clamp(Math.min(cam.width, height * 2) / this.dpr / (span * TW), 0.45, 1.2);
        this.focusTile(zone.cx, zone.cy, zoom, duration);
    }

    // ------------------------------------------------------------------
    // Bezirke (A08)
    // ------------------------------------------------------------------

    // Gesperrte Bezirke stehen als weißes Modell da: Boden und Objekte zeigen ihre Modell-Textur (dimInZone).
    // Dazu je Bezirk eine Grafik mit dem Rand (weiße Kante mit einem Hauch Schatten, trennt auch zwei gesperrte
    // Bezirke) und eine mit blasserem Wasser über dem Wasserbild: Wasser bleibt Wasser, nur heller.
    buildFog() {
        const map = this.map;
        const cells = new Map();
        const water = new Map();
        for (let y = 0; y < map.height; y++) {
            for (let x = 0; x < map.width; x++) {
                const z = this.modelArea[y * map.width + x];
                // Felsblöcke ohne Bezirk (im Wasser) gehören zum Modell, aber nicht in den Umriss
                if (!z || (map.zoneOf(x, y) === 0 && map.at("Cliffs", x, y))) continue;
                if (!cells.has(z)) { cells.set(z, new Set()); water.set(z, new Set()); }
                cells.get(z).add(`${x},${y}`);
                if (this.groundKind(x, y) === "water") water.get(z).add(`${x},${y}`);
            }
        }
        for (const [z, set] of cells) {
            const edge = this.add.graphics().setDepth(ZONE_EDGE_DEPTH);
            for (const loop of outlineCells(set)) {
                const pts = loop.map(([x, y]) => iso(x, y));
                edge.lineStyle(3, 0x2a3350, 0.06);
                edge.strokePoints(pts.map(q => ({ x: q.x + 1.2, y: q.y + 1.6 })), true, true);
                edge.lineStyle(1.6, 0xffffff, 0.9);
                edge.strokePoints(pts, true, true);
            }
            const pale = this.add.graphics().setDepth(ZONE_WATER_DEPTH);
            pale.fillStyle(MODEL_WHITE, 0.42);
            if (water.get(z).size) for (const t of triangulateCells(water.get(z))) pale.fillTriangle(t[0], t[1], t[2], t[3], t[4], t[5]);
            this.groundLayer.add([pale, edge]);
            this.haze.set(z, { parts: [pale, edge], opened: false });
        }
        for (const [z, zone] of Object.entries(map.zones)) {
            if (Number(z) === 1) continue;
            // Schild über dem Baufeld, das der Mitte des Bezirks am nächsten liegt (nicht mitten auf dem Platz)
            let best = null;
            for (let y = 0; y < map.height; y++) {
                for (let x = 0; x < map.width; x++) {
                    if (map.zoneOf(x, y) !== Number(z) || !map.isBuildable(x, y)) continue;
                    const d = Math.hypot(x + 0.5 - zone.cx, y + 0.5 - zone.cy);
                    if (!best || d < best.d) best = { x, y, d };
                }
            }
            const at = best && best.d > 1.5 ? best : { x: zone.cx, y: zone.cy };
            const p = iso(at.x + 0.5, at.y + 0.5);
            const label = this.add.image(p.x, p.y + TH / 2, "__WHITE").setOrigin(0.5, 1).setDepth(LABEL_DEPTH);
            label.number = Number(z);
            this.worldLayer.add(label);
            this.zoneLabels.set(Number(z), label);
        }
    }

    // Schild eines gesperrten Bezirks als Leinwand (Schloss, Name, Kapitel), feste CSS-Größe bei jedem Zoom
    zoneLabelTexture(z, name, sub) {
        const key = `zone_label_${z}_${this.lang}`;
        if (this.textures.exists(key)) return key;
        const res = LABEL_RES;
        const measure = document.createElement("canvas").getContext("2d");
        const titleFont = `600 13px ${MAP_FONT}`;
        const subFont = `400 11px ${MAP_FONT}`;
        measure.font = titleFont;
        const tw = measure.measureText(name).width;
        measure.font = subFont;
        const sw = measure.measureText(sub).width;
        const w = Math.ceil(Math.max(tw, sw) + 44), h = 42, pad = 8;
        const tex = this.textures.createCanvas(key, (w + pad * 2) * res, (h + pad * 2 + 6) * res);
        const ctx = tex.getContext();
        ctx.scale(res, res);
        // Karte mit weichem Schatten und kleiner Spitze nach unten
        ctx.shadowColor = "rgba(42,51,80,0.22)";
        ctx.shadowBlur = 8;
        ctx.shadowOffsetY = 2;
        ctx.fillStyle = "#fbfaf7";
        ctx.beginPath();
        if (ctx.roundRect) ctx.roundRect(pad, pad, w, h, 7); else ctx.rect(pad, pad, w, h);
        ctx.moveTo(pad + w / 2 - 6, pad + h);
        ctx.lineTo(pad + w / 2, pad + h + 6);
        ctx.lineTo(pad + w / 2 + 6, pad + h);
        ctx.fill();
        ctx.shadowColor = "transparent";
        // Schloss
        const lx = pad + 14, ly = pad + h / 2;
        ctx.strokeStyle = "#7a808a";
        ctx.lineWidth = 1.5;
        ctx.beginPath(); ctx.arc(lx, ly - 2.5, 3.6, Math.PI, 0); ctx.stroke();
        ctx.fillStyle = "#7a808a";
        if (ctx.roundRect) { ctx.beginPath(); ctx.roundRect(lx - 5.5, ly - 2.5, 11, 8.5, 1.5); ctx.fill(); } else ctx.fillRect(lx - 5.5, ly - 2.5, 11, 8.5);
        ctx.fillStyle = "#fbfaf7";
        ctx.fillRect(lx - 0.7, ly + 0.2, 1.4, 3);
        ctx.fillStyle = "#353a42";
        ctx.font = titleFont;
        ctx.textBaseline = "alphabetic";
        ctx.fillText(name, pad + 28, pad + 18);
        ctx.fillStyle = "#6c727c";
        ctx.font = subFont;
        ctx.fillText(sub, pad + 28, pad + 33);
        tex.refresh();
        return key;
    }

    updateZones(unlocked, animate) {
        animate = animate && !this.reducedMotion;   // reduced motion: Bezirk sofort offen
        this.traffic.setUnlocked(unlocked);
        for (const z of unlocked) this.addParkedCars(z, animate);
        for (const [z, haze] of this.haze) {
            const open = unlocked.includes(z);
            const label = this.zoneLabels.get(z);
            if (open && haze.opened) continue;
            if (open) {
                haze.opened = true;
                if (animate) this.tweens.add({ targets: haze.parts, alpha: 0, duration: UNLOCK_MS, ease: "Sine.easeInOut", onComplete: () => haze.parts.forEach(g => g.setVisible(false)) });
                else haze.parts.forEach(g => g.setVisible(false));
                this.undimZone(z, animate);
                if (label) {
                    label.opened = true;
                    this.tweens.killTweensOf(label);
                    if (animate) this.tweens.add({ targets: label, alpha: 0, duration: 700, onComplete: () => label.setVisible(false) });
                    else label.setVisible(false);
                }
            } else if (label) {
                const chapter = ["", "I", "II", "III", "IV"][z];
                const en = this.lang === "en";
                label.zoneName = this.map.zoneName(z, this.lang) || `${en ? "District" : "Bezirk"} ${z}`;
                label.labelSub = en ? `Chapter ${chapter} · locked` : `Kapitel ${chapter} · gesperrt`;
                label.labelKey = this.zoneLabelTexture(z, label.zoneName, label.labelSub);
                label.setTexture(label.labelKey);
                this.lastZoom = null;
            }
        }
    }

    // Boden und Objekte eines freigeschalteten Bezirks bekommen Farbe. Animiert: die farbige Textur liegt oben und
    // blendet von 0 auf 1, darunter bleibt bis zum Ende eine Modell-Kopie. Von der Mitte des Bezirks nach außen
    // versetzt; EIN Zähler für den ganzen Bezirk statt eines Tweens je Teil.
    undimZone(z, animate) {
        const dim = this.zoneDim.get(z);
        if (!dim || dim.opened) return;
        dim.opened = true;
        const objects = dim.objects;
        dim.objects = [];
        dim.hidden.forEach(obj => obj.active && obj.setVisible(true));
        dim.hidden = [];
        // Laternen des Bezirks: nachts jetzt mit Licht
        const relight = () => this.lamps.forEach(l => {
            if (!l.img.model && l.on && this.night && !l.glow.visible) { l.glow.setVisible(true); this.tweens.add({ targets: l.glow, alpha: this.lampGlow(l), duration: 400 }); }
        });
        if (!animate) {
            objects.forEach(obj => this.paint(obj));
            relight();
            return;
        }
        const zone = this.map.zones[z];
        const c = zone ? iso(zone.cx, zone.cy) : { x: 0, y: 0 };
        const fades = [];
        let far = 1;
        for (const obj of objects) {
            if (!obj.active || !obj.model) continue;
            const under = this.add.image(obj.x, obj.y, obj.texture.key, obj.frame.name).setOrigin(obj.originX, obj.originY)
                .setScale(obj.scaleX, obj.scaleY).setRotation(obj.rotation).setDepth(obj.depth - 0.01).setVisible(obj.visible);
            (obj.displayList && obj.displayList !== this.sys.displayList ? obj.displayList : this.worldLayer).add(under);
            this.paint(obj);
            obj.fade = 0;
            this.applyAlpha(obj);
            const d = Math.hypot(obj.x - c.x, (obj.y - c.y) * 2);
            far = Math.max(far, d);
            fades.push({ obj, under, d, t: -1 });
        }
        const ease = Phaser.Math.Easing.Sine.InOut;
        const step = now => {
            for (const f of fades) {
                const t = Phaser.Math.Clamp((now - f.d / far * SWEEP_MS) / FADE_MS, 0, 1);
                if (t === f.t) continue;
                f.t = t;
                if (!f.obj.active) continue;
                f.obj.fade = ease(t);
                this.applyAlpha(f.obj);
            }
        };
        this.tweens.addCounter({
            from: 0, to: UNLOCK_MS, duration: UNLOCK_MS,
            onUpdate: tw => step(tw.getValue()),
            onComplete: () => {
                step(UNLOCK_MS);
                fades.forEach(f => f.under.destroy());
            }
        });
        relight();
    }

    // ------------------------------------------------------------------
    // Spielstand anzeigen
    // ------------------------------------------------------------------

    setState(state, { animateNew = false, lang = this.lang } = {}) {
        const firstTime = !this.state;
        this.state = state;
        this.lang = lang;
        if (!this.map) return;
        this.catalog = state.catalog;

        const seen = new Set();
        for (const b of state.buildings) {
            if (b.x == null) continue;
            seen.add(b.id);
            const existing = this.buildingSprites.get(b.id);
            if (existing && existing.x === b.x && existing.y === b.y) continue;
            if (existing) this.removeBuilding(b.id);
            this.addBuilding(b, animateNew && !firstTime && !existing);
        }
        for (const id of [...this.buildingSprites.keys()]) {
            if (!seen.has(id)) this.removeBuilding(id);
        }

        this.updateZones(state.unlocked_zones || [1], !firstTime);
        this.prebakeGhosts(state.buildings.filter(b => b.x == null));
        // Vermessungspflöcke unter Gebäuden ausblenden
        const occupied = this.occupied();
        for (const stake of this.stakes || []) stake.img.setVisible(!occupied.has(`${stake.x},${stake.y}`));
        this.updateAmbience(state, firstTime);
        // Spielstand hat sich während des Platzierens geändert: gültige Plätze neu berechnen
        if (this.placing) {
            this.placing.session = this.buildSession(this.placing);
            const last = this.placing.last;
            this.placing.last = null;
            if (last) this.moveGhost(last.x, last.y);
        }
        this.refreshGrid();
    }

    // Ortstafel für den Ortsnamen: Schrift 8 (mindestens 7) Welt-Pixel, Tafel wächst bis 1,5 Felder, sonst zwei
    // Zeilen; was dann noch zu lang ist, endet mit "…"
    signLayout(name = this.state?.user?.city_name || "City of Code") {
        if (this.signFor?.name === name && this.signFor.ready === this.fontsReady) return this.signFor;
        const ctx = (this.measureCtx ||= document.createElement("canvas").getContext("2d"));
        const font = size => `600 ${size}px ${MAP_FONT}`;
        const widthOf = (text, size) => { ctx.font = font(size); return ctx.measureText(text).width; };
        const inner = SIGN.maxWidth - 10;
        const fit = (text, size) => {
            if (widthOf(text, size) <= inner) return text;
            let cut = text;
            while (cut.length > 1 && widthOf(`${cut.trimEnd()}…`, size) > inner) cut = cut.slice(0, -1);
            return `${cut.trimEnd()}…`;
        };
        let size = 8, lines = [name];
        if (widthOf(name, 8) > inner) {
            size = 7;
            if (widthOf(name, 7) > inner) {
                // zwei Zeilen: an dem Leerzeichen trennen, das die längere Zeile am kürzesten macht
                const words = name.split(" ");
                let best = null;
                for (let i = 1; i < words.length; i++) {
                    const a = words.slice(0, i).join(" "), b = words.slice(i).join(" ");
                    const w = Math.max(widthOf(a, 7), widthOf(b, 7));
                    if (!best || w < best.w) best = { w, lines: [a, b] };
                }
                lines = (best ? best.lines : [name]).map(line => fit(line, 7));
            }
        }
        const textWidth = Math.max(...lines.map(line => widthOf(line, size)));
        const panel = signPanel({ width: Math.ceil(textWidth + 10), height: lines.length > 1 ? 23 : SIGN.height });
        this.signFor = { name, ready: this.fontsReady, size, lines, panel };
        return this.signFor;
    }

    addBuilding(b, animate) {
        const size = this.catalog[b.code] || { width: 1, height: 1 };
        const sign = b.code === "ortsschild" ? this.signLayout() : null;
        const opts = { sign: sign?.panel };
        // Grundstück, Schlag- und Kontaktschatten flach am Boden; Mauern und Dach werden mit der Welt sortiert.
        // So deckt ein Gebäude nur mit echten Mauern, nie mit seinem Hof einen Baum oder eine Laterne daneben ab.
        const base = buildingTexture(this, b.code, size.width, size.height, { ...opts, part: "ground" });
        const tex = buildingTexture(this, b.code, size.width, size.height, { ...opts, part: "body" });
        const p = iso(b.x, b.y);
        const ground = this.add.image(p.x, p.y, base.key).setOrigin(base.originX, base.originY).setScale(base.scale)
            .setDepth(-75000 + b.x + b.y);
        this.groundLayer.add(ground);
        const image = this.add.image(p.x, p.y, tex.key).setOrigin(tex.originX, tex.originY).setScale(tex.scale)
            .setDepth(depthOf(b.x, b.y, size.width, size.height) + BUILDING_BIAS);
        this.worldLayer.add(image);
        const entry = { image, ground, extras: [], x: b.x, y: b.y, b, size, scale: tex.scale };
        this.buildingSprites.set(b.id, entry);

        if (sign) {
            // mittig auf der Ortstafel (Mitte der Tafel: TH/2 - z über der oberen Ecke)
            const label = this.add.text(p.x, p.y + TH / 2 - sign.panel.z + 0.3, sign.lines.join("\n"), {
                fontFamily: MAP_FONT, fontSize: `${sign.size}px`, fontStyle: "600", color: "#24272b", align: "center", lineSpacing: -1
            }).setOrigin(0.5).setResolution(5).setDepth(image.depth + 0.01);
            this.worldLayer.add(label);
            entry.extras.push(label);
        }
        const anchors = buildingAnchors(b.code, size.width, size.height);
        if (b.code === "rathaus" && anchors.flag) {
            const flag = this.sprite(p.x + anchors.flag.x + 0.5, p.y + anchors.flag.y + 0.5, "flagcloth").setOrigin(0, 0).setScale(S).setDepth(image.depth + 0.02);
            this.worldLayer.add(flag);
            this.tweens.add({ targets: flag, scaleX: S * 0.84, duration: 600, yoyo: true, repeat: -1, ease: "Sine.easeInOut" });
            entry.extras.push(flag);
        }
        if (b.code === "fabrik" && anchors.smoke) {
            const smoke = this.add.particles(p.x + anchors.smoke.x, p.y + anchors.smoke.y, SPRITES, {
                frame: "puff", speedY: { min: -22, max: -12 }, speedX: { min: 4, max: 12 }, lifespan: 2600, frequency: 500,
                scale: { start: 0.25 * PS, end: 0.8 * PS }, alpha: { start: 0.55, end: 0 }
            }).setDepth(image.depth + 0.03);
            this.worldLayer.add(smoke);
            entry.extras.push(smoke);
        }
        if ((b.code === "feuerwehr" || b.code === "notrufzentrale") && anchors.alarm) {
            const light = this.sprite(p.x + anchors.alarm.x, p.y + anchors.alarm.y, "alarm").setScale(S).setAlpha(0).setDepth(image.depth + 0.02);
            this.worldLayer.add(light);
            entry.extras.push(light);
            entry.alarm = light;
        }

        if (animate) this.constructionEffect(entry);
        return entry;
    }

    removeBuilding(id) {
        const entry = this.buildingSprites.get(id);
        if (!entry) return;
        entry.image.destroy();
        entry.ground?.destroy();
        entry.originMark?.destroy();
        entry.extras.forEach(e => e.destroy());
        this.buildingSprites.delete(id);
    }

    constructionEffect(entry) {
        const { image, size, x, y } = entry;
        const center = iso(x + size.width / 2, y + size.height / 2);
        const sc = entry.scale || S;
        // reduced motion: kein Hochwachsen und kein Staub, nur kurz einblenden
        if (this.reducedMotion) {
            image.setAlpha(0.3);
            this.tweens.add({ targets: image, alpha: 1, duration: 300 });
            if (entry.ground) {
                entry.ground.setAlpha(0.3);
                this.tweens.add({ targets: entry.ground, alpha: 1, duration: 300 });
            }
            return;
        }
        image.setScale(sc, sc * 0.1).setAlpha(0.3);
        this.tweens.add({ targets: image, scaleY: sc, alpha: 1, duration: 650, ease: "Back.easeOut" });
        if (entry.ground) {
            entry.ground.setAlpha(0);
            this.tweens.add({ targets: entry.ground, alpha: 1, duration: 450, ease: "Sine.easeOut" });
        }
        this.cardDust(center.x, center.y, image.depth + 5, entry.b.code);
    }

    // Leiser Baustaub: neutrale Staubwolke am Boden und ein paar Kartonschnipsel in Karton-, Wand- und
    // Dachfarbe des Gebäudes (normale Mischung, kein Leuchten)
    cardDust(x, y, depth, code) {
        if (this.reducedMotion) return;     // reduced motion
        const look = BUILDINGS[code];
        const colors = [0xf3f1ec, 0xe2ddd3];
        if (look) colors.push(mix(look.wall, 0xf3f1ec, 0.4), mix(look.roof, 0xf3f1ec, 0.16));
        const dust = this.add.particles(x, y, SPRITES, {
            frame: "puff", speed: { min: 14, max: 42 }, angle: { min: 160, max: 380 }, lifespan: 1100,
            scale: { start: 0.5 * PS, end: 1.2 * PS }, alpha: { start: 0.55, end: 0 }, emitting: false
        }).setDepth(depth);
        dust.explode(10);
        const chips = this.add.particles(x, y - 18, SPRITES, {
            frame: "chip", speed: { min: 40, max: 90 }, angle: { min: 200, max: 340 }, gravityY: 220, lifespan: 800,
            rotate: { min: 0, max: 360 }, scale: { start: 0.8 * PS, end: 0.6 * PS }, alpha: { start: 1, end: 0 },
            tint: colors, emitting: false
        }).setDepth(depth + 1);
        chips.explode(9);
        this.worldLayer.add([dust, chips]);
        this.time.delayedCall(1500, () => { dust.destroy(); chips.destroy(); });
    }

    // ------------------------------------------------------------------
    // Stadtleben: Bürger, Autos, Räder (traffic.js), Laternen, Ampeln
    // ------------------------------------------------------------------

    updateAmbience(state, firstTime = false) {
        const done = state.levels.filter(l => l.status === "completed").map(l => l.number);
        const completed = done.length;
        const has = n => done.includes(n);

        // Bürger, Autos und Räder wachsen mit dem Fortschritt (Tabelle LIFE in traffic.js)
        this.life = lifeFor(completed, (state.unlocked_zones || [1]).length);
        this.syncLife(!firstTime);

        // Laternen: ab Level 5 (Energieversorgung) an. Beim Abschluss von Level 5 schaltet sie
        // die Reaktion "power" nacheinander ein, deshalb hier nur beim ersten Laden.
        if (firstTime) this.lamps.forEach(lamp => this.setLamp(lamp, has(5), false));

        // Ampeln an Kreuzungen ab Level 10
        if (has(10) && !this.signals.length) this.placeSignals();
    }

    // Stadtleben bis zu den Mengen aus this.life. Spuren und Gehwege (traffic.js) entstehen erst, wenn es Leben gibt,
    // und dann im Leerlauf nach dem ersten Bild (needTraffic); bis dahin wartet alles außer den geparkten Autos.
    syncLife(animate) {
        const life = this.life;
        if (!life || !this.traffic) return;
        this.updateTraffic(life, animate);
        if (!this.needTraffic(life)) return;
        while (this.citizens.length < life.citizens) if (!this.spawnCitizen()) break;
    }

    // true, wenn die Netze stehen; sonst (bei Bedarf) im Leerlauf bauen und dann syncLife (neue blenden ein)
    needTraffic(life) {
        const traffic = this.traffic;
        if (traffic.ready) return true;
        if (this.trafficPending || !(life.cars || life.bikes || life.citizens)) return false;
        this.trafficPending = true;
        whenIdle(() => {
            if (!this.sys?.isActive() || this.traffic !== traffic) return;
            traffic.build();
            this.syncLife(true);
        });
        return false;
    }

    // Fahrzeuge bis zur Zahl aus der Tabelle; neue starten im Bezirk mit dem wenigsten Verkehr (also im gerade
    // geöffneten) und blenden ein. Reduced motion: keine fahrenden Fahrzeuge, ein paar Autos mehr parken.
    updateTraffic(life, animate) {
        if (this.reducedMotion) {
            // reduced motion: dafür parken ein paar Autos mehr (weitere Plätze, Abstand zwei Felder statt drei),
            // sofort da wie alles beim Freischalten. Bezirk 1 hat nur zwei solche Plätze (Missionen 1, 2, 3: 1, 2, 2).
            const extra = this.extraParked ||= [];
            for (const z of this.traffic.unlocked) {
                if (extra.length >= life.cars) break;
                const taken = Object.values(this.traffic.parked).flat().concat(extra);
                for (const spot of this.traffic.parkingSpotsFor(z, life.cars - extra.length, taken, 2)) {
                    extra.push(spot);
                    this.addParkedCar(spot, (extra.length + 1) % 4, false);
                }
            }
            return;
        }
        if (!this.needTraffic(life)) return;
        const count = kind => this.vehicles.filter(v => v.agent.kind === kind).length;
        for (let i = count("car"); i < life.cars; i++) if (!this.addVehicle("car", { color: i % 4 }, animate)) break;
        for (let i = count("bike"); i < life.bikes; i++) {
            // jedes zweite Rad auf Wegen, Platz und Steg (wenn es dort offene Wege gibt), sonst auf der Straße
            const layer = i % 2 ? PATH : ROAD;
            if (!this.addVehicle("bike", { layer, color: i % BIKE_VARIANTS }, animate) && (layer === ROAD || !this.addVehicle("bike", { layer: ROAD, color: i % BIKE_VARIANTS }, animate))) break;
        }
    }

    addVehicle(kind, opts, animate) {
        const agent = this.traffic.spawnVehicle(kind, opts);
        if (!agent) return null;
        let sprite;
        if (kind === "car") {
            const key = `car_${opts.color % 4}_${CAR_DIR_KEYS[agent.dir]}`;
            const o = SPRITE_ORIGIN[key];
            sprite = this.sprite(0, 0, key).setOrigin(o[0], o[1]).setScale(1 / RB);
        } else {
            const o = SPRITE_ORIGIN.bike;
            sprite = this.sprite(0, 0, `bike_${opts.color % BIKE_VARIANTS}_${agent.dir}`).setOrigin(o[0], o[1]).setScale(S * CITIZEN_SCALE);
        }
        this.worldLayer.add(sprite);
        const entry = { agent, sprite, kind, color: opts.color % 4, dir: agent.dir, beam: null, fade: animate ? 0 : 1 };
        sprite.setAlpha(entry.fade);
        this.vehicles.push(entry);
        this.syncVehicle(entry, 0);
        return entry;
    }

    // Passant: Gehweg, Weg, Platz, Steg oder Brücke eines offenen Bezirks; reduced motion: geht sehr langsam
    spawnCitizen() {
        const n = this.citizens.length;
        const ped = this.traffic?.spawnPedestrian({ color: n % 6, slow: this.reducedMotion, spawn: n % 2 === 0 });
        if (!ped) return null;
        const o = SPRITE_ORIGIN.citizen;
        const sprite = this.sprite(0, 0, `citizen_${n % 6}`).setOrigin(o[0], o[1]).setScale(S * CITIZEN_SCALE);
        this.worldLayer.add(sprite);
        const citizen = { sprite, ped, x: Math.floor(ped.x), y: Math.floor(ped.y), fade: 0 };
        sprite.setAlpha(0);
        this.citizens.push(citizen);
        this.syncCitizen(citizen, 0);
        return citizen;
    }

    // Ein Bild der Welt neu einsortieren, ohne die ganze Welt neu zu sortieren: nur mit den Nachbarn in der Liste
    // tauschen (bewegte Dinge ändern ihre Tiefe nur wenig). Tiefe wie bei allem anderen: (x + y) * TH / 2.
    placeDepth(obj, depth) {
        if (obj._depth === depth) return;
        obj._depth = depth;
        const list = this.worldLayer.list;
        let i = obj.listIndex;
        if (list[i] !== obj) i = list.indexOf(obj);
        if (i < 0) return;
        let j = i;
        while (j > 0 && list[j - 1]._depth > depth) { list[j] = list[j - 1]; j--; }
        if (j === i) while (j < list.length - 1 && list[j + 1]._depth < depth) { list[j] = list[j + 1]; j++; }
        list[j] = obj;
        obj.listIndex = j;
    }

    syncVehicle(entry, dt) {
        const { agent, sprite } = entry;
        sprite.x = (agent.x - agent.y) * TW / 2;
        sprite.y = (agent.x + agent.y) * TH / 2;
        if (agent.dir !== entry.dir) {
            entry.dir = agent.dir;
            sprite.setFrame(entry.kind === "car" ? `car_${entry.color}_${CAR_DIR_KEYS[agent.dir]}` : `bike_${entry.color}_${agent.dir}`, false, false);
        }
        if (entry.fade < 1) {
            entry.fade = Math.min(1, entry.fade + dt / LIFE_FADE);
            sprite.setAlpha(entry.fade);
        }
        this.placeDepth(sprite, vehicleDepth(this.traffic, agent, dt) * TH / 2);
        // Scheinwerfer nur nachts und nur bei Autos: warmer Fleck vor dem Auto über dem Nachtschleier. Er liegt über
        // der ganzen Welt: wo ein Gebäude davor steht, blendet er aus (beamCover), sonst leuchtet er auf dessen Mauer.
        if (entry.kind !== "car") return;
        const night = this.nightOverlay ? this.nightOverlay.alpha / 0.55 : 0;
        if (night > 0.02) {
            if (!entry.beam) {
                entry.beam = this.sprite(0, 0, "beam_x").setDepth(91000).setBlendMode(Phaser.BlendModes.ADD);
                this.worldLayer.add(entry.beam);
            }
            const fx = agent.x + agent.tx * 0.42, fy = agent.y + agent.ty * 0.42;
            entry.beam.setVisible(true).setFrame(agent.dir % 2 ? "beam_y" : "beam_x", false, false);
            entry.beam.x = (fx - fy) * TW / 2;
            entry.beam.y = (fx + fy) * TH / 2;
            const open = 1 - this.beamCover(fx, fy, agent.tx, agent.ty);
            entry.beamOpen = entry.beamOpen === undefined || !(dt > 0) ? open : entry.beamOpen + (open - entry.beamOpen) * Math.min(1, dt / 0.15);
            entry.beam.setAlpha(0.5 * night * entry.fade * entry.beamOpen);
        } else if (entry.beam?.visible) entry.beam.setVisible(false);
    }

    // Anteil (0..1) des Lichtflecks bei (fx, fy), den Gebäude davor verdecken: fünf Punkte auf dem Fleck (Mitte, längs
    // und quer), je Punkt die Gebäude mit größerer Tiefe, deren Bild dort deckend ist (Alpha-Maske der Textur)
    beamCover(fx, fy, tx, ty) {
        if (!this.buildingSprites.size) return 0;
        let covered = 0;
        for (const [a, b] of BEAM_SAMPLES) {
            const gx = fx + tx * a - ty * b, gy = fy + ty * a + tx * b;
            const sx = (gx - gy) * TW / 2, sy = (gx + gy) * TH / 2, depth = (gx + gy) * TH / 2;
            for (const e of this.buildingSprites.values()) {
                // nur Gebäude, die im Bild davor liegen (Grundstück reicht weiter nach +x bzw. +y als der Punkt)
                if (e.x + e.size.width <= gx || e.y + e.size.height <= gy || e.image.depth <= depth) continue;
                if (this.opaqueAt(e.image, sx, sy)) { covered++; break; }
            }
        }
        return covered / BEAM_SAMPLES.length;
    }

    // Ist ein Bild an der Weltposition (sx, sy) deckend? Alpha-Maske je Textur in Welt-Pixeln, einmal gelesen.
    opaqueAt(img, sx, sy) {
        const w = img.displayWidth, h = img.displayHeight;
        const u = (sx - img.x) / w + img.originX, v = (sy - img.y) / h + img.originY;
        if (!(u >= 0 && u < 1 && v >= 0 && v < 1)) return false;
        const mask = this.alphaMask(img.texture.key);
        if (!mask) return false;
        const frame = img.frame;
        const px = Math.floor((frame.cutX + u * frame.cutWidth) / mask.step), py = Math.floor((frame.cutY + v * frame.cutHeight) / mask.step);
        return mask.data[py * mask.w + px] > 96;
    }

    alphaMask(key) {
        const masks = this.alphaMasks ||= new Map();
        if (masks.has(key)) return masks.get(key);
        let mask = null;
        const src = this.textures.get(key)?.getSourceImage();
        if (src && src.getContext) {
            const step = RB, w = Math.ceil(src.width / step), h = Math.ceil(src.height / step);
            const pixels = src.getContext("2d").getImageData(0, 0, src.width, src.height).data;
            const data = new Uint8Array(w * h);
            for (let y = 0; y < h; y++) {
                for (let x = 0; x < w; x++) {
                    const sx = Math.min(src.width - 1, x * step + (step >> 1)), sy = Math.min(src.height - 1, y * step + (step >> 1));
                    data[y * w + x] = pixels[(sy * src.width + sx) * 4 + 3];
                }
            }
            mask = { w, h, step, data };
        }
        masks.set(key, mask);
        return mask;
    }

    syncCitizen(citizen, dt) {
        const { ped, sprite } = citizen;
        const bob = ped.moving && !this.reducedMotion ? -WALK_BOB * Math.sin(ped.phase) ** 2 : 0;
        sprite.x = (ped.x - ped.y) * TW / 2;
        sprite.y = (ped.x + ped.y) * TH / 2 + bob;
        citizen.x = Math.floor(ped.x);
        citizen.y = Math.floor(ped.y);
        if (citizen.fade < 1) {
            citizen.fade = Math.min(1, citizen.fade + dt / 0.5);
            sprite.setAlpha(citizen.fade);
        }
        this.placeDepth(sprite, pedestrianDepth(this.traffic, ped, dt) * TH / 2);
    }

    // Ein Schritt Stadtleben (aus update); dt in ms. Nicht bei verborgener Seite (dann steht auch Phaser).
    stepLife(delta) {
        if (!this.traffic || (typeof document !== "undefined" && document.hidden)) return;
        const dt = Math.min(delta || 16, 100) / 1000;
        this.traffic.step(dt);
        for (const entry of this.vehicles) this.syncVehicle(entry, dt);
        for (const citizen of this.citizens) this.syncCitizen(citizen, dt);
    }

    setLamp(lamp, on, animate = true) {
        if (lamp.on === on) return;
        lamp.on = on;
        lamp.img.setTexture(lamp.img.texture.key, on ? "lamp_on" : "lamp");
        const alpha = this.lampGlow(lamp);
        // eine laufende Überblendung (z. B. aus setNight) darf eine ausgeschaltete Laterne nicht wieder aufhellen
        this.tweens.killTweensOf(lamp.glow);
        if (alpha) lamp.glow.setVisible(true);
        if (animate) this.tweens.add({ targets: lamp.glow, alpha, duration: 400 });
        else lamp.glow.setAlpha(alpha);
    }

    placeSignals() {
        const map = this.map;
        for (let y = 1; y < map.height - 1; y++) {
            for (let x = 1; x < map.width - 1; x++) {
                if (map.at("Roads", x, y) !== "road") continue;
                const n = [[1, 0], [-1, 0], [0, 1], [0, -1]].filter(([dx, dy]) => map.at("Roads", x + dx, y + dy) === "road").length;
                if (n >= 3 && hash(x, y) % 2 === 0) {
                    const p = iso(x, y);
                    const s = this.sprite(p.x + TW / 4, p.y + TH / 4, "signal").setOrigin(0.5, 1).setScale(S).setDepth(depthOf(x, y) + 1);
                    this.worldLayer.add(s);
                    this.dimInZone(s, x, y);
                    this.signals.push(s);
                }
            }
        }
    }

    blinkAlarms() {
        for (const entry of this.buildingSprites.values()) {
            if (!entry.alarm) continue;
            if (this.alarmUntil && this.time.now < this.alarmUntil) {
                this.tweens.add({ targets: entry.alarm, alpha: { from: 1, to: 0.1 }, duration: 380, yoyo: true, repeat: 1 });
            } else if (entry.b.code === "notrufzentrale") {
                this.tweens.add({ targets: entry.alarm, alpha: { from: 0.7, to: 0 }, duration: 700 });
            }
        }
    }

    // ------------------------------------------------------------------
    // Reaktionen der Welt (PAYOFF)
    // ------------------------------------------------------------------

    reaction(key, levelNumber) {
        const placed = this.state.buildings.filter(b => b.level === levelNumber && b.x != null);
        const main = placed[placed.length - 1];
        if (main) {
            const size = this.catalog[main.code];
            this.focusTile(main.x + size.width / 2, main.y + size.height / 2, 1.05, 800);
        }
        const at = main ? { x: main.x, y: main.y } : null;

        switch (key) {
            case "survey":
                if (at) this.surveyMarkers(at.x, at.y);
                break;
            case "citizens":
                for (let i = 0; i < 4; i++) this.time.delayedCall(i * 250, () => this.spawnCitizen());
                break;
            case "materials":
                if (at) this.dropCrates(at.x, at.y);
                break;
            case "power":
                this.lamps.forEach((lamp, i) => this.time.delayedCall(i * 60, () => this.setLamp(lamp, true)));
                break;
            case "budget":
                if (at) this.coinBurst(at.x + 1, at.y + 1);
                break;
            case "alarm":
                this.alarmUntil = this.time.now + 6000;
                this.blinkAlarms();
                break;
            case "signals":
                if (!this.signals.length) this.placeSignals();
                if (!this.reducedMotion) this.signals.forEach((s, i) => { s.setScale(S, 0); this.tweens.add({ targets: s, scaleY: S, delay: i * 60, duration: 300, ease: "Back.easeOut" }); });   // reduced motion
                break;
            case "lamps":
                this.nightShift(5, true);
                break;
            default:
                if (at) {
                    const p = iso(at.x + 1, at.y + 1);
                    this.cardDust(p.x, p.y, 160000, main.code);
                }
        }
    }

    surveyMarkers(x, y) {
        const offsets = [[-1, -1], [4, -1], [-1, 4], [4, 4], [1.5, -1], [-1, 1.5]];
        offsets.forEach(([dx, dy], i) => {
            const tx = x + dx;
            const ty = y + dy;
            if (!this.map.inside(Math.round(tx), Math.round(ty))) return;
            const p = iso(tx, ty);
            const stake = this.sprite(p.x, p.y + TH / 2, "stake").setOrigin(0.5, 1).setScale(S, 0).setDepth(depthOf(tx, ty));
            this.worldLayer.add(stake);
            if (this.reducedMotion) return stake.setScale(S);   // reduced motion: Pflöcke stehen gleich
            this.tweens.add({ targets: stake, scaleY: S, delay: i * 150, duration: 300, ease: "Back.easeOut" });
        });
    }

    dropCrates(x, y) {
        for (let i = 0; i < 5; i++) {
            const tx = x - 0.6 + (i % 3) * 0.5;
            const ty = y + 3.2 + Math.floor(i / 3) * 0.4;
            const p = iso(tx, ty);
            const crate = this.sprite(p.x, p.y - 80, "crate").setScale(S).setDepth(depthOf(tx, ty));
            this.worldLayer.add(crate);
            if (this.reducedMotion) { crate.y = p.y; continue; }   // reduced motion: Kisten stehen gleich am Boden
            this.tweens.add({ targets: crate, y: p.y, delay: i * 140, duration: 500, ease: "Bounce.easeOut" });
        }
    }

    coinBurst(x, y, texture = "coin") {
        if (this.reducedMotion) return;     // reduced motion: Münzen zählt die Kopfzeile
        const p = iso(x, y);
        const burst = this.add.particles(p.x, p.y - 30, SPRITES, {
            frame: texture, speed: { min: 80, max: 180 }, angle: { min: 220, max: 320 }, gravityY: 260, lifespan: 1200,
            scale: { start: 0.7 * PS, end: 0.3 * PS }, emitting: false
        }).setDepth(160000);
        burst.explode(20);
        this.time.delayedCall(1500, () => burst.destroy());
    }

    // Level 13: Nacht, dann gehen Laternen einzeln an
    nightShift(count, auto = false) {
        this.setNight(true);
        const lamps = this.nightShiftLamps(count);
        this.lamps.forEach(l => this.setLamp(l, false, false));
        if (auto) lamps.forEach((lamp, i) => this.time.delayedCall(500 + i * 450, () => this.setLamp(lamp, true)));
        if (auto) this.time.delayedCall(500 + count * 450 + 1800, () => {
            this.lamps.forEach(l => this.setLamp(l, true));
            this.time.delayedCall(1200, () => this.setNight(false));
        });
        return lamps;
    }

    nightShiftLamps(count) {
        const zone = this.map.zones[3] || this.map.zones[1];
        const sorted = [...this.lamps].sort((a, b) => Math.hypot(a.x - zone.cx, a.y - zone.cy) - Math.hypot(b.x - zone.cx, b.y - zone.cy));
        const chosen = sorted.slice(0, count).sort((a, b) => (a.x + a.y) - (b.x + b.y));
        if (chosen[0]) this.focusTile(chosen[Math.floor(chosen.length / 2)].x, chosen[Math.floor(chosen.length / 2)].y, 1.0, 700);
        return chosen;
    }

    lightLamp(index) {
        const lamps = this.nightLamps || [];
        if (lamps[index]) this.setLamp(lamps[index], true);
    }

    startNightShift(count) {
        this.nightLamps = this.nightShift(count, false);
    }

    endNightShift() {
        this.time.delayedCall(1500, () => {
            const lit = this.state?.levels.some(l => l.number === 5 && l.status === "completed");
            this.lamps.forEach(l => this.setLamp(l, lit));
            this.setNight(false);
        });
    }

    setNight(on) {
        this.night = on;
        if (!this.nightOverlay) {
            this.nightOverlay = this.add.rectangle(0, 0, 10, 10, 0x070a12, 1).setOrigin(0).setScrollFactor(0).setDepth(90000).setAlpha(0);
        }
        const cam = this.cameras.main;
        // groß genug für jede Zoomstufe (scrollFactor 0, Zoom wirkt trotzdem)
        this.nightOverlay.setPosition(-cam.width * 5, -cam.height * 5).setSize(cam.width * 11, cam.height * 11);
        this.tweens.add({ targets: this.nightOverlay, alpha: on ? 0.55 : 0, duration: 700 });
        this.lamps.forEach(l => {
            const alpha = this.lampGlow(l);
            if (alpha) l.glow.setVisible(true);
            this.tweens.add({ targets: l.glow, alpha, duration: 700 });
        });
    }

    // Finale: Kameraflug über die eigene Stadt. Gibt skip() zurück: springt ans Ende (Esc, Klick, Tippen).
    flyover(onDone) {
        const placed = this.state.buildings.filter(b => b.x != null);
        const stops = [1, 2, 3, 4].map(z => this.map.zones[z]).filter(Boolean);
        const uni = placed.find(b => b.code === "universitaet");
        const cam = this.cameras.main;
        const timers = [];
        let done = false;
        const finish = () => {
            if (done) return;
            done = true;
            timers.forEach(timer => timer.remove(false));
            onDone?.();
        };
        // überspringen: laufende Fahrt anhalten, ganze Stadt zeigen
        const skip = () => {
            if (done) return;
            cam.panEffect.reset();
            cam.zoomEffect.reset();
            this.fitCamera();
            finish();
        };
        // reduced motion: kein Flug, nur ein kurzer ruhiger Überblick über die ganze Stadt
        if (this.reducedMotion) {
            this.fitCamera();
            timers.push(this.time.delayedCall(1500, finish));
            return { skip };
        }
        let delay = 0;
        stops.forEach(zone => {
            timers.push(this.time.delayedCall(delay, () => this.focusTile(zone.cx, zone.cy, 0.9, 1800)));
            delay += 2300;
        });
        timers.push(this.time.delayedCall(delay, () => {
            if (uni) this.focusTile(uni.x + 3, uni.y + 3, 1.2, 2000);
            else this.fitCamera();
        }));
        timers.push(this.time.delayedCall(delay + 2600, () => { cam.zoomTo(cam.zoom * 0.7, 1500); finish(); }));
        return { skip };
    }

    // ------------------------------------------------------------------
    // Baumodus: Raster, Ghost, Platzieren und Verschieben
    // ------------------------------------------------------------------

    occupied(ignoreId = null) {
        return occupiedCells(this.state?.buildings || [], this.catalog || {}, ignoreId);
    }

    // Baumodus: nur Zellen, auf die das Gebäude passt (gültige Plätze, einmal je Sitzung berechnet).
    // Bearbeiten ohne Gebäude in der Hand: alle freien Bauflächen der offenen Bezirke.
    refreshGrid() {
        if (!this.gridImages) return;
        const cover = this.placing?.session?.cover;
        this.drawCover(cover);
        const show = Boolean(this.placing) || this.editMode;
        const unlocked = this.state?.unlocked_zones || [1];
        const occupied = cover ? null : this.occupied();
        for (const img of this.gridImages) {
            const [x, y] = img.cell;
            const key = `${x},${y}`;
            if (cover) {
                // die passenden Zellen zeigt drawCover als EINE Fläche mit Umriss
                img.setVisible(false);
                img.fill.setVisible(false);
            } else {
                img.setVisible(show && unlocked.includes(this.map.zoneOf(x, y)) && !occupied.has(key)).clearTint().setAlpha(1);
                img.fill.setVisible(false);
            }
        }
    }

    // Zellen, auf die das Gebäude passt: eine zusammenhängende, leicht grüne Fläche mit ruhigem Umriss
    drawCover(cover) {
        if (cover && this.coverFor === cover) return;
        this.coverFor = cover;
        this.coverGfx?.destroy();
        this.coverGfx = null;
        if (!cover || !cover.size) return;
        const g = this.add.graphics().setDepth(-69500);
        g.fillStyle(COVER_COLOR, 0.2);
        for (const t of triangulateCells(cover)) g.fillTriangle(t[0], t[1], t[2], t[3], t[4], t[5]);
        // feines Raster innerhalb der Fläche
        g.lineStyle(1, 0xffffff, 0.18);
        for (const key of cover) {
            const [x, y] = key.split(",").map(Number);
            if (cover.has(`${x + 1},${y}`)) { const a = iso(x + 1, y), b = iso(x + 1, y + 1); g.lineBetween(a.x, a.y, b.x, b.y); }
            if (cover.has(`${x},${y + 1}`)) { const a = iso(x, y + 1), b = iso(x + 1, y + 1); g.lineBetween(a.x, a.y, b.x, b.y); }
        }
        for (const loop of outlineCells(cover)) {
            g.lineStyle(1.6, COVER_COLOR, 0.9);
            g.strokePoints(loop.map(([x, y]) => iso(x, y)), true, true);
        }
        this.groundLayer.add(g);
        this.coverGfx = g;
    }

    setEditMode(on) {
        this.editMode = on;
        this.pressed = null;
        if (!on) this.cancelPlacement(false);
        else this.prebakeGhosts((this.state?.buildings || []).filter(b => b.x != null));
        this.refreshGrid();
    }

    // Ghost-Modelle vorab backen, wenn der Browser nichts zu tun hat (eines je Leerlauf): Aufnehmen und
    // "Platzieren" zeigen den Ghost dann ohne Ruckler (großes Gebäude: bis etwa 100 ms Zeichnen)
    prebakeGhosts(buildings) {
        const queue = this.ghostQueue || (this.ghostQueue = []);
        const busy = queue.length > 0;
        for (const b of buildings) {
            const size = this.catalog?.[b.code];
            if (size && !queue.some(q => q.code === b.code)) queue.push({ code: b.code, w: size.width, h: size.height });
        }
        if (busy) return;
        const next = () => {
            if (!this.sys?.isActive()) return;
            const item = queue.shift();
            if (!item) return;
            buildingTexture(this, item.code, item.w, item.h, this.ghostOptions(item.code));
            if (queue.length) whenIdle(next);
        };
        if (queue.length) whenIdle(next);
    }

    ghostOptions(code) {
        return { ghost: true, model: GHOST_LIFT, sign: code === "ortsschild" ? this.signLayout().panel : null };
    }

    setFutureNeed(size) {
        this.futureNeed = size;
    }

    // Gültige Plätze und Bewertungen für das Gebäude in der Hand (einmal je Platzierung)
    buildSession(item) {
        return createPlacementSession(this.map, {
            code: item.building.code, id: item.building.id, w: item.w, h: item.h, requiresAccess: item.requiresAccess
        }, {
            buildings: this.state?.buildings || [], catalog: this.catalog || {},
            unlockedZones: this.state?.unlocked_zones || [1], futureNeed: this.futureNeed, lang: this.lang
        });
    }

    // item: { building, w, h, requiresAccess, confirm: async (x, y) => boolean, cancel: (reason?) => void,
    //         drag?: true (Gebäude wird mit gedrückter Taste gezogen), grab?: { dx, dy } (Griffpunkt im Footprint) }
    startPlacement(item) {
        this.cancelPlacement(false);
        this.placing = { ...item, busy: false, last: null, valid: null };
        this.placing.session = this.buildSession(this.placing);
        // Geplantes Gebäude als helles, halbtransparentes Modell (nie wie schon gebaut); die Farbe des Standorts
        // tragen nur Fläche und gestrichelter Umriss darunter
        const tex = buildingTexture(this, item.building.code, item.w, item.h, this.ghostOptions(item.building.code));
        const fill = footprintTexture(this, item.w, item.h, "fill");
        const line = footprintTexture(this, item.w, item.h, "line");
        // Gültiger Platz: Fläche liegt am Boden, das Gebäude wird wie echte Gebäude sortiert (Nachbarn davor verdecken
        // es), die gestrichelte Kante schimmert oben durch. Ungültiger Platz: Ghost, Fläche und Kante über allem
        // (moveGhost), damit klar bleibt, was wohin gezogen wird.
        this.ghostFootprint = this.add.image(0, 0, fill.key).setOrigin(fill.originX, fill.originY).setScale(S).setDepth(-69000);
        this.ghostOutline = this.add.image(0, 0, line.key).setOrigin(line.originX, line.originY).setScale(S).setDepth(-68500);
        this.groundLayer.add([this.ghostFootprint, this.ghostOutline]);
        this.ghostFootprintTop = this.add.image(0, 0, fill.key).setOrigin(fill.originX, fill.originY).setScale(S).setDepth(GHOST_TOP - 2).setVisible(false);
        this.ghostOutlineTop = this.add.image(0, 0, line.key).setOrigin(line.originX, line.originY).setScale(S).setDepth(GHOST_TOP + 1).setAlpha(0.16);
        this.ghostImage = this.add.image(0, 0, tex.key).setOrigin(tex.originX, tex.originY).setScale(tex.scale).setAlpha(GHOST_ALPHA).setDepth(GHOST_TOP);
        this.worldLayer.add([this.ghostFootprintTop, this.ghostImage, this.ghostOutlineTop]);
        // Verschieben: am alten Platz bleibt nur das Grundstück (blass) mit gestricheltem Umriss, Gebäude und
        // Beiwerk sind ausgeblendet. So gibt es nur EINE Ghost-Sprache (das Modell am Ziel).
        const original = this.buildingSprites.get(item.building.id);
        if (original) this.liftOriginal(original, true);
        this.tooltip.setVisible(false);
        this.refreshGrid();

        // Startposition: beim Verschieben die alte Position. Ein neues Gebäude beginnt auf dem empfohlenen
        // Platz (gültig, bestbewertet, nahe der Ansicht, im Bezirk des Kapitels), nie auf einem roten Feld;
        // Enter platziert dann sofort.
        let start;
        if (item.building.x != null) {
            start = { x: item.building.x, y: item.building.y };
        } else {
            const spot = this.placing.session.best(this.preferPoint(item.preferZone), item.preferZone ?? null);
            const center = this.viewCenterTile();
            start = spot ? { x: spot.x, y: spot.y } : { x: center.x - Math.floor((item.w - 1) / 2), y: center.y - Math.floor((item.h - 1) / 2) };
        }
        this.moveGhost(start.x, start.y);
        if (item.building.x == null) this.keepGhostInView();
    }

    // Mitte der Ansicht als Feld; läuft gerade eine Kamerafahrt, zählt ihr Ziel
    viewCenterTile() {
        const cam = this.cameras.main;
        const pan = cam.panEffect;
        const mid = pan?.isRunning ? pan.destination : cam.midPoint;
        return this.tileAt(mid.x, mid.y);
    }

    // Bezugspunkt für den empfohlenen Platz: Mitte der Ansicht, wenn sie in einem offenen Bezirk liegt,
    // sonst die Mitte des bevorzugten (oder des neuesten offenen) Bezirks
    preferPoint(preferZone = null) {
        let prefer = this.viewCenterTile();
        const unlocked = this.state?.unlocked_zones || [1];
        if (!unlocked.includes(this.map.zoneOf(prefer.x, prefer.y))) {
            const zone = this.map.zones[preferZone] || this.map.zones[Math.max(...unlocked)];
            if (zone) prefer = { x: zone.cx, y: zone.cy };
        }
        return prefer;
    }

    // Ghost außerhalb des sichtbaren Bereichs (ohne Codefenster und Bauleiste): Kamera hinfahren.
    // Läuft schon eine Kamerafahrt, zählt ihr Ziel.
    keepGhostInView() {
        const item = this.placing;
        if (!item?.last) return;
        const cam = this.cameras.main;
        const c = iso(item.last.x + item.w / 2, item.last.y + item.h / 2);
        const zoom = cam.zoom / this.dpr;
        const shift = this.insetShift(zoom);
        const half = {
            x: (cam.worldView.width - (this.viewInset || 0) / zoom) / 2,
            y: (cam.worldView.height - (this.viewInsetTop || 0) / zoom) / 2
        };
        const pan = cam.panEffect;
        const mid = pan?.isRunning ? pan.destination : cam.midPoint;
        const inner = pan?.isRunning ? 0.8 : 0.76;      // ohne Fahrt: 12 % Rand
        if (half.x > 0 && half.y > 0 && Math.abs(c.x - (mid.x - shift.x)) < half.x * inner
            && Math.abs(c.y - (mid.y - shift.y)) < half.y * inner) return;
        cam.pan(c.x + shift.x, c.y + shift.y, this.motion(400), "Sine.easeInOut", true);   // reduced motion
    }

    cancelPlacement(notify = true, reason = null) {
        if (!this.placing) return;
        const item = this.placing;
        this.placing = null;
        this.ghostImage?.destroy();
        this.ghostFootprint?.destroy();
        this.ghostOutline?.destroy();
        this.ghostOutlineTop?.destroy();
        this.ghostFootprintTop?.destroy();
        this.ghostOutlineTop = null;
        this.ghostFootprintTop = null;
        this.ghostImage = null;
        this.ghostFootprint = null;
        this.ghostOutline = null;
        this.coverFor = undefined;
        const original = this.buildingSprites.get(item.building.id);
        if (original) this.liftOriginal(original, false);
        this.input.setDefaultCursor("default");
        this.refreshGrid();
        this.emit("placement-hint", null);
        if (notify) item.cancel?.(reason);
    }

    // Gebäude beim Verschieben am alten Platz ausblenden (lifted) bzw. wieder zeigen
    liftOriginal(entry, lifted) {
        entry.image.setVisible(!lifted);
        entry.extras.forEach(e => e.setVisible?.(!lifted));
        entry.ground?.setAlpha(lifted ? 0.45 : 1);
        entry.originMark?.destroy();
        entry.originMark = null;
        if (!lifted) return;
        const line = footprintTexture(this, entry.size.width, entry.size.height, "line");
        const p = iso(entry.b.x, entry.b.y);
        entry.originMark = this.add.image(p.x, p.y, line.key).setOrigin(line.originX, line.originY).setScale(S)
            .setDepth(-68400).setTint(0x6b7280).setAlpha(0.55);
        this.groundLayer.add(entry.originMark);
    }

    // Ungültig abgelegt: Ghost gleitet zurück an den alten Platz, danach ist das Gebäude wieder da
    snapBack(reason = null) {
        const item = this.placing;
        if (!item) return;
        item.busy = true;
        const b = item.building;
        if (b.x == null) {
            this.cancelPlacement(true, reason);
            return;
        }
        const p = iso(b.x, b.y);
        this.tweens.add({
            targets: [this.ghostImage, this.ghostFootprint, this.ghostOutline, this.ghostOutlineTop, this.ghostFootprintTop].filter(Boolean),
            x: p.x, y: p.y, duration: 180, ease: "Sine.easeOut",
            onComplete: () => { if (this.placing === item) this.cancelPlacement(true, reason); }
        });
    }

    tileAt(wx, wy) {
        const a = wx / (TW / 2);
        const b = wy / (TH / 2);
        return { x: Math.floor((a + b) / 2), y: Math.floor((b - a) / 2) };
    }

    // Anker (linke obere Ecke) zu einer Zelle unter dem Zeiger: Gebäude mittig oder am Griffpunkt
    anchorFor(tile, item = this.placing) {
        if (item.grab) return { x: tile.x - item.grab.dx, y: tile.y - item.grab.dy };
        return { x: tile.x - Math.floor((item.w - 1) / 2), y: tile.y - Math.floor((item.h - 1) / 2) };
    }

    // Bewertung einer Position: harte Regeln (rot) und Standort (grün / gelb), siehe placementRules.js
    evaluate(x, y) {
        const item = this.placing;
        if (!item.session) item.session = this.buildSession(item);
        const result = item.session.rate(x, y);
        return { ...result, warn: result.level === "poor", color: SPOT_COLORS[result.level] };
    }

    moveGhost(x, y) {
        const item = this.placing;
        if (!item) return;
        // nicht weiter als bis zum Kartenrand
        x = Phaser.Math.Clamp(x, -item.w + 1, this.map.width - 1);
        y = Phaser.Math.Clamp(y, -item.h + 1, this.map.height - 1);
        if (item.last && item.last.x === x && item.last.y === y) return;
        item.last = { x, y };
        const result = this.evaluate(x, y);
        item.valid = result;
        const p = iso(x, y);
        // gültig: wie ein echtes Gebäude sortiert; ungültig (rot, z. B. auf einem anderen Gebäude): über allem
        const onTop = !result.ok;
        this.ghostImage.setPosition(p.x, p.y).setDepth(onTop ? GHOST_TOP : depthOf(x, y, item.w, item.h) + 0.5);
        // Modell bleibt hell; ungültig etwas durchscheinender (Signal ist die rote Fläche)
        this.ghostImage.setAlpha(result.ok ? GHOST_ALPHA : GHOST_ALPHA_BAD);
        this.ghostFootprint.setPosition(p.x, p.y).setTint(result.color).setVisible(!onTop);
        this.ghostFootprintTop.setPosition(p.x, p.y).setTint(result.color).setVisible(onTop);
        // Kante dunkler als die Fläche, damit die gestrichelte Signatur auf der Fläche lesbar bleibt
        const edge = mix(result.color, 0x16241b, 0.38);
        this.ghostOutline.setPosition(p.x, p.y).setTint(edge);
        // gestrichelte Kante auch über Nachbargebäuden (gültig: nur angedeutet)
        this.ghostOutlineTop.setPosition(p.x, p.y).setTint(edge).setAlpha(onTop ? 0.85 : 0.16);
        this.emit("placement-hint", { ...result, x, y, code: item.building.code, building: item.building });
    }

    // Pfeiltasten: Ghost um ein Feld verschieben, Kamera folgt, wenn er den Rand der Ansicht erreicht
    nudgeGhost(dx, dy) {
        const item = this.placing;
        if (!item || item.busy) return;
        const from = item.last || { x: 0, y: 0 };
        this.moveGhost(from.x + dx, from.y + dy);
        const c = iso(item.last.x + item.w / 2, item.last.y + item.h / 2);
        const view = this.cameras.main.worldView;
        const mx = view.width * 0.18, my = view.height * 0.18;
        if (c.x < view.x + mx || c.x > view.right - mx || c.y < view.y + my || c.y > view.bottom - my) {
            this.cameras.main.pan(c.x, c.y, this.motion(250), "Sine.easeOut");   // reduced motion
        }
    }

    // "Automatisch platzieren": bester bewerteter Platz nahe der Kameramitte, im passenden Bezirk wenn möglich
    async autoPlace(preferZone = null) {
        const item = this.placing;
        if (!item || item.busy) return null;
        const spot = item.session.best(this.preferPoint(preferZone), preferZone);
        if (!spot) return null;
        this.moveGhost(spot.x, spot.y);
        await this.confirmPlacement();
        return spot;
    }

    async confirmPlacement() {
        const item = this.placing;
        if (!item || item.busy || !item.last) return;
        if (!item.valid?.ok) {
            if (item.drag) this.snapBack(item.valid?.reason);
            else this.cameras.main.shake(120, 0.002);
            return;
        }
        item.busy = true;
        const ok = await item.confirm(item.last.x, item.last.y);
        if (this.placing === item) {
            item.busy = false;
            if (ok) this.cancelPlacement(false);
            else if (item.drag) this.snapBack(null);
        }
    }

    buildingAt(x, y) {
        for (const entry of this.buildingSprites.values()) {
            const { b, size } = entry;
            if (x >= b.x && y >= b.y && x < b.x + size.width && y < b.y + size.height) return entry;
        }
        return null;
    }

    // ------------------------------------------------------------------
    // Eingabe: Ziehen = Kamera, Mausrad = Zoom, Klick = platzieren / auswählen.
    // Im Bearbeiten-Modus zieht man ein Gebäude direkt an einen neuen Platz.
    // Zeiger-Ereignisse von Phaser, also Maus, Stift und Touch gleich.
    // ------------------------------------------------------------------

    setupInput() {
        const cam = () => this.cameras.main;
        let dragging = false;

        this.input.on("pointerdown", pointer => {
            dragging = false;
            this.downAt = { x: pointer.x, y: pointer.y };
            this.pressed = null;
            // Bearbeiten: Gebäude unter dem Zeiger merken, beim Ziehen wird es angehoben
            if (this.editMode && !this.placing && this.map && !pointer.rightButtonDown?.()) {
                const tile = this.tileAt(pointer.worldX, pointer.worldY);
                const entry = this.buildingAt(tile.x, tile.y);
                if (entry) this.pressed = { entry, grab: { dx: tile.x - entry.b.x, dy: tile.y - entry.b.y } };
            }
        });

        this.input.on("pointermove", pointer => {
            if (pointer.isDown && this.downAt) {
                const moved = Math.hypot(pointer.x - this.downAt.x, pointer.y - this.downAt.y);
                if (moved > 6 * this.dpr && !dragging) {
                    dragging = true;
                    if (this.pressed && !this.placing) {
                        // Gebäude anheben: Platzieren mit Griffpunkt, bis die Taste losgelassen wird
                        this.emit("drag-building", this.pressed.entry.b, this.pressed.grab);
                        this.pressed = null;
                    }
                }
                if (dragging && !this.placing?.drag) {
                    cam().scrollX -= (pointer.x - pointer.prevPosition.x) / cam().zoom;
                    cam().scrollY -= (pointer.y - pointer.prevPosition.y) / cam().zoom;
                }
            }
            if (!this.map) return;
            const tile = this.tileAt(pointer.worldX, pointer.worldY);
            if (this.placing) {
                if (!this.placing.busy) {
                    const a = this.anchorFor(tile);
                    this.moveGhost(a.x, a.y);
                }
                this.input.setDefaultCursor(this.placing.drag ? "grabbing" : "default");
                this.tooltip.setVisible(false);
                return;
            }
            const entry = this.buildingAt(tile.x, tile.y);
            if (entry && !pointer.isDown) {
                const look = BUILDINGS[entry.b.code];
                const name = look ? (look.name[this.lang] || look.name.de) : entry.b.code;
                const count = this.state.buildings.filter(b => b.code === entry.b.code).length;
                this.tooltip.setText(`${name}${count > 1 ? ` #${entry.b.instance_number}` : ""}${this.editMode ? (this.lang === "en" ? " · drag to move" : " · ziehen zum Verschieben") : ""}`);
                const k = this.dpr / cam().zoom;     // Tooltip in CSS-Größe, unabhängig von Zoom und Pixeldichte
                this.tooltip.setPosition(pointer.worldX + 14 * k, pointer.worldY + 10 * k).setScale(k).setVisible(true);
                this.input.setDefaultCursor(this.editMode ? "grab" : "default");
            } else {
                this.tooltip.setVisible(false);
                this.input.setDefaultCursor("default");
            }
        });

        this.input.on("pointerup", pointer => {
            const wasDrag = dragging;
            dragging = false;
            this.downAt = null;
            const pressed = this.pressed;
            this.pressed = null;
            if (!this.map) return;
            // gezogenes Gebäude ablegen (ungültig: zurück an den alten Platz)
            if (this.placing?.drag) {
                this.confirmPlacement();
                return;
            }
            if (wasDrag) return;
            if (pointer.rightButtonReleased?.()) {
                this.cancelPlacement();
                return;
            }
            if (this.placing) {
                if (this.placing.busy) return;
                // Touch: erstes Tippen zeigt den Platz mit Bewertung, zweites Tippen auf dieselbe Stelle baut
                const a = this.anchorFor(this.tileAt(pointer.worldX, pointer.worldY));
                const last = this.placing.last;
                if (!last || last.x !== a.x || last.y !== a.y) {
                    this.moveGhost(a.x, a.y);
                    if (pointer.wasTouch) return;
                }
                this.confirmPlacement();
                return;
            }
            if (this.editMode && pressed) this.emit("pick-building", pressed.entry.b);
        });

        // losgelassen außerhalb der Karte: gezogenes Gebäude zurück
        this.input.on("pointerupoutside", () => {
            dragging = false;
            this.downAt = null;
            this.pressed = null;
            if (this.placing?.drag && !this.placing.busy) this.snapBack(null);
        });

        this.input.on("wheel", (pointer, objects, dx, dy) => {
            const c = cam();
            const before = c.getWorldPoint(pointer.x, pointer.y);
            const zoom = this.clampZoom(c.zoom / this.dpr * (dy > 0 ? 0.9 : 1.1)) * this.dpr;
            c.setZoom(zoom);
            c.preRender();
            const after = c.getWorldPoint(pointer.x, pointer.y);
            c.scrollX += before.x - after.x;
            c.scrollY += before.y - after.y;
        });

        this.input.mouse?.disableContextMenu();

        this.scale.on("resize", () => {
            const c = this.cameras.main;
            if (this.nightOverlay) this.nightOverlay.setPosition(-c.width * 5, -c.height * 5).setSize(c.width * 11, c.height * 11);
        });
    }

    update(time, delta) {
        this.dragEdgeScroll(delta);
        this.stepLife(delta);
        // Beschriftungen der Bezirke bleiben bei jedem Zoom gleich groß und lesbar (CSS-Größe)
        const zoom = this.cameras.main.zoom;
        if (zoom !== this.lastZoom) {
            this.lastZoom = zoom;
            for (const label of this.zoneLabels.values()) label.setScale(this.dpr / zoom / LABEL_RES);
        }
        if (time - (this.lastCoverCheck || 0) > 100) {
            this.lastCoverCheck = time;
            this.coverLabels();
        }
    }

    // Gebäude ziehen auf dem Handy: oben liegt die Bauleiste über der Karte (viewInsetTop), und über ihr nimmt
    // Phaser keine Fingerbewegung an (der Ghost bliebe am Rand stehen). Steht der Finger am Rand der Leiste oder
    // darüber, fährt die Karte nach unten nach und der Ghost wandert mit; Loslassen legt ihn dort ab.
    dragEdgeScroll(delta) {
        const item = this.placing, top = this.viewInsetTop || 0;
        if (!item?.drag || item.busy || !top || !this.map) return;
        const pointer = this.input.activePointer;
        if (!pointer?.isDown) return;
        const edge = top + DRAG_EDGE;
        const y = pointer.y / this.dpr;            // CSS-Pixel ab Oberkante der Karte
        if (y >= edge) return;
        const cam = this.cameras.main;
        const speed = Math.min(1, (edge - y) / DRAG_EDGE) * DRAG_EDGE_SPEED;   // CSS-Pixel je ms
        cam.scrollY -= speed * Math.min(delta || 16, 50) * this.dpr / cam.zoom;
        pointer.updateWorldPoint(cam);
        const a = this.anchorFor(this.tileAt(pointer.worldX, pointer.worldY));
        this.moveGhost(a.x, a.y);
    }

    zoomBy(factor) {
        const c = this.cameras.main;
        c.zoomTo(this.clampZoom(c.zoom / this.dpr * factor) * this.dpr, 200);
    }
}
