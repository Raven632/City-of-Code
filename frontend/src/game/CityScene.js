// Die persistente Stadt (Phaser 3): eine Karte für alle 20 Missionen.
// Intern ein quadratisches Raster (tile_x, tile_y), dargestellt in 2.5D-Isometrie.
// Optik: Stadtmodell auf dem Architektentisch bei Tageslicht. Gesperrte Bezirke liegen unter einem hellen
// Schleier (A08), neue Gebäude erscheinen ohne Neuladen (A04).
// Die Leinwand rendert in Geräteauflösung (devicePixelRatio, höchstens 2). Kamera-Zoom = logischer Zoom × dpr,
// alle Zoomwerte in den öffentlichen Methoden (focusTile, zoomBy, ...) sind logisch wie bisher.
import Phaser from "phaser";
import { createTextures, buildingTexture, footprintTexture, iso, mix, hazeKey, HAZE_COLOR, TW, TH, S, R } from "./textures.js";
import { describeGround, buildGroundAtlas, buildWaterField, triangulateCells, GROUND_ORIGIN_Y, WATER_PX } from "./ground.js";
import { BUILDINGS } from "./buildings.js";
import { occupiedCells } from "./cityMap.js";
import { createPlacementSession } from "./placementRules.js";

const WALKABLE_GROUND = new Set(["plaza"]);
const WALKABLE = new Set(["road", "bridge", "path", "pier"]);
const SEA = new Set(["water", "water_deep"]);
const ZOOM_MIN = 0.25;
const ZOOM_MAX = 2.2;
const PS = 2 / R;            // Partikel: Texturen sind R-fach aufgelöst, Größen waren für R = 2 gedacht

export const TABLE_COLOR = "#e6e2da";     // Tisch / Karton um das Modell
const HAZE_DEPTH = -90000;                // Schleier: über Boden, Grundstückslinien und Inselkanten, unter allen Objekten
// Farben beim Platzieren: grün = Standort gut oder geht, gelb = erlaubt, aber ungünstig, rot = nicht erlaubt
export const SPOT_COLORS = { good: 0x3f9a62, ok: 0x3f9a62, poor: 0xc99a2e, bad: 0xc4534f };
const COVER_COLOR = 0x3f9a62;             // dezente Markierung der Zellen, auf die das Gebäude passt
const UNLOCK_MS = 900;                    // Überblendung beim Freischalten eines Bezirks

const hash = (x, y) => Math.abs((x * 73856093) ^ (y * 19349663)) % 1000;
const depthOf = (x, y, w = 1, h = 1) => (x + y + w + h - 1) * TH / 2;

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
        this.haze = new Map();              // zone -> { gfx, opened }
        this.zoneDim = new Map();           // zone -> { objects[], opened } (Objekte gesperrter Bezirke mit Schleier-Textur)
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

    // Wechsel der Pixeldichte (z. B. Fenster auf anderen Bildschirm gezogen): Bildausschnitt bleibt gleich
    setPixelRatio(dpr) {
        if (!dpr || dpr === this.dpr) return;
        const cam = this.cameras?.main;
        if (cam) {
            const center = { x: cam.midPoint.x, y: cam.midPoint.y };
            cam.setZoom(cam.zoom * dpr / this.dpr);
            cam.centerOn(center.x, center.y);
        }
        this.dpr = dpr;
        this.lastZoom = null;
    }

    create() {
        createTextures(this);
        this.cameras.main.setBackgroundColor(TABLE_COLOR);
        this.worldLayer = this.add.layer();
        this.tooltip = this.add.text(0, 0, "", {
            fontFamily: "Segoe UI, system-ui, sans-serif", fontSize: "13px", color: "#e6e8ec",
            backgroundColor: "#1b1f26ee", padding: { x: 8, y: 4 }
        }).setDepth(200000).setVisible(false).setResolution(2);

        this.setupInput();
        this.events.emit("scene-ready");
        this.game.events.emit("city-ready", this);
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

        // Bezirke, deren Objekte mit Schleier-Textur starten (beim Freischalten in updateZones überblendet)
        for (const z of Object.keys(map.zones).map(Number)) {
            if (z > 1) this.zoneDim.set(z, { objects: [], opened: false });
        }

        // Boden: eine Atlas-Textur, je Kachel ein Ausschnitt (Bordsteine, Uferlinie, Grundstücksgrenzen eingezeichnet)
        const groundInfo = describeGround(map);
        const atlas = buildGroundAtlas(this, groundInfo.specs);

        // Wasser: ein weich gezeichnetes Tiefenfeld als EIN Bild unter der Insel (Rasterraum -> Isometrie:
        // Container staucht senkrecht auf die Hälfte, das Bild darin ist um 45° gedreht)
        const water = buildWaterField(this, map, groundInfo.depth, groundInfo.kind);
        const waterImage = this.add.image(0, 0, water).setOrigin(0, 0).setRotation(Math.PI / 4).setScale(TW / 2 * Math.SQRT2 / WATER_PX);
        const waterPlane = this.add.container(0, 0, [waterImage]).setScale(1, 0.5).setDepth(-150000);
        this.worldLayer.add(waterPlane);

        for (const tile of groundInfo.tiles) {
            // unter einem Felsblock liegt dessen Deckfläche genau auf der Kachel: Boden dort nicht zeichnen,
            // sonst schaut der extrudierte Kachelrand als feine Linie hinter der Felskante hervor
            if (map.at("Cliffs", tile.x, tile.y)) continue;
            const p = iso(tile.x, tile.y);
            const img = this.add.image(p.x, p.y, atlas, tile.key).setOrigin(0.5, GROUND_ORIGIN_Y).setScale(S).setDepth(-100000 + tile.x + tile.y);
            this.worldLayer.add(img);
        }

        for (let y = 0; y < height; y++) {
            for (let x = 0; x < width; x++) {
                const p = iso(x, y);
                const water = map.at("Water", x, y);

                // 2.5D-Kante der Insel / des Flussufers (Karton mit heller Uferlinie).
                // Brücken bekommen keine Inselkante, sondern ein dünnes Deck mit Schatten auf dem Wasser.
                if (!isWater(x, y) && !map.at("Cliffs", x, y)) {
                    const bridge = map.at("Roads", x, y) === "bridge";
                    if (isWater(x, y + 1)) this.addFlat(bridge ? "deck_left" : "edge_left", p, -95000 + x + y);
                    if (isWater(x + 1, y)) this.addFlat(bridge ? "deck_right" : "edge_right", p, -95000 + x + y);
                }

                // Objekte mit Tiefe (in gesperrten Bezirken deckend, aber mit aufgehellter Schleier-Textur)
                const dim = obj => this.dimInZone(obj, x, y);
                if (map.at("Cliffs", x, y)) dim(this.addObject("cliff", p, 0.5, (TH / 2) / (TH + 20), x, y, { offsetY: TH / 2 }));
                if (water === "waterfall") this.addWaterfall(p, x, y);

                const nature = map.at("Nature", x, y);
                if (nature === "flowers") dim(this.addFlat("flowers", p, -80000 + x + y));
                else if (nature === "tree_pine" || nature === "tree_round") dim(this.addTree(nature, p, x, y));
                else if (nature === "boulder") dim(this.addObject("boulder", p, 0.5, 0.8, x, y));

                const deco = map.at("Decorations", x, y);
                if (deco === "lamp") dim(this.addLamp(p, x, y));
                else if (deco === "bench") dim(this.addObject("bench", p, 0.5, 0.75, x, y));
                else if (deco === "fountain") this.addFountain(p, x, y);
            }
        }

        // Raster nur im Baumodus. Beim Platzieren zeigen Umriss und eine leichte Fläche, wohin das Gebäude passt
        // (einmal je Platzierung berechnet, siehe refreshGrid)
        this.gridImages = [];
        for (let y = 0; y < height; y++) {
            for (let x = 0; x < width; x++) {
                if (!map.isBuildable(x, y)) continue;
                const img = this.addFlat("cell_outline", iso(x, y), -70000 + x + y);
                img.setVisible(false);
                img.cell = [x, y];
                img.fill = this.addFlat("cell_fill", iso(x, y), -70000 + x + y - 0.5).setTint(COVER_COLOR).setAlpha(0.16).setVisible(false);
                this.gridImages.push(img);
            }
        }

        this.ghostFootprint = null;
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
        this.worldLayer.add(g);
    }

    addFlat(key, p, depth) {
        const img = this.add.image(p.x, p.y, key).setOrigin(0.5, 0).setScale(S).setDepth(depth);
        this.worldLayer.add(img);
        return img;
    }

    addObject(key, p, ox, oy, x, y, { offsetY = TH / 2 } = {}) {
        const img = this.add.image(p.x, p.y + offsetY, key).setOrigin(ox, oy).setScale(S).setDepth(depthOf(x, y));
        this.worldLayer.add(img);
        return img;
    }

    addTree(key, p, x, y) {
        const dx = (hash(x, y) % 9) - 4;
        const img = this.add.image(p.x + dx, p.y + TH / 2 + 4, key).setOrigin(0.5, 0.92).setScale(S * (0.92 + (hash(y, x) % 5) * 0.04)).setDepth(depthOf(x, y));
        this.worldLayer.add(img);
        return img;
    }

    // Objekt in einem gesperrten Bezirk: bleibt deckend, zeigt aber die aufgehellte Textur "<key>_hz"
    // (keine Transparenz, sonst wirken Felsen und Bäume wie Glas)
    dimInZone(obj, x, y) {
        let zone = this.map.zoneOf(x, y);
        // Felsblock außerhalb jedes Bezirks (im Wasser), der an gesperrte Felsen grenzt: wie diese behandeln
        if (zone === 0 && this.map.at("Cliffs", x, y)) {
            for (let dy = -1; dy <= 1 && zone === 0; dy++) {
                for (let dx = -1; dx <= 1; dx++) {
                    const z = this.map.zoneOf(x + dx, y + dy);
                    if (z > 1 && this.map.at("Cliffs", x + dx, y + dy)) { zone = z; break; }
                }
            }
        }
        const dim = this.zoneDim.get(zone);
        if (!obj || !dim || dim.opened || obj.type !== "Image") return obj;
        const key = hazeKey(obj.texture.key);
        if (!this.textures.exists(key)) return obj;
        obj.setTexture(key);
        obj.hazed = true;
        dim.objects.push(obj);
        return obj;
    }

    // Deckkraft = Pulsieren (Wasserfall) × Einblenden (Freischalten)
    applyAlpha(obj) {
        obj.setAlpha((obj.pulse ?? 1) * (obj.fade ?? 1));
    }

    // Schleier-Textur durch die normale ersetzen. Animiert: normale Textur liegt oben und blendet von 0 auf 1,
    // darunter bleibt bis zum Ende eine deckende Kopie mit Schleier-Textur.
    unhaze(obj, animate) {
        if (!obj.active || !obj.hazed) return;
        const hazed = obj.texture.key;
        obj.hazed = false;
        obj.setTexture(hazed.replace(/_hz$/, ""));
        if (!animate) return;
        const under = this.add.image(obj.x, obj.y, hazed).setOrigin(obj.originX, obj.originY)
            .setScale(obj.scaleX, obj.scaleY).setRotation(obj.rotation).setDepth(obj.depth - 0.01);
        this.worldLayer.add(under);
        obj.fade = 0;
        this.applyAlpha(obj);
        this.tweens.addCounter({
            from: 0, to: 1, duration: UNLOCK_MS, ease: "Sine.easeInOut",
            onUpdate: t => { obj.fade = t.getValue(); if (obj.active) this.applyAlpha(obj); },
            onComplete: () => { obj.fade = 1; if (obj.active) this.applyAlpha(obj); under.destroy(); }
        });
    }

    addWaterfall(p, x, y) {
        const img = this.add.image(p.x, p.y, "waterfall").setOrigin(0.5, 0).setScale(S).setDepth(depthOf(x, y));
        this.worldLayer.add(img);
        const foam = this.add.image(p.x, p.y + TH + 12, "foam").setScale(S).setDepth(depthOf(x, y) + 1);
        this.worldLayer.add(foam);
        this.dimInZone(img, x, y);
        this.dimInZone(foam, x, y);
        // ruhiges Pulsieren, Deckkraft nur zwischen 0.85 und 1
        this.tweens.add({ targets: foam, scaleX: S * 1.24, duration: 700, yoyo: true, repeat: -1 });
        const pulse = (obj, duration) => this.tweens.addCounter({
            from: 1, to: 0.85, duration, yoyo: true, repeat: -1,
            onUpdate: t => { obj.pulse = t.getValue(); this.applyAlpha(obj); }
        });
        pulse(foam, 700);
        pulse(img, 500);
    }

    addFountain(p, x, y) {
        const basin = this.addObject("fountain", p, 0.5, (TH / 2 + 6) / (TH + 16), x, y);
        const emitter = this.add.particles(p.x, p.y + TH / 2 - 6, "drop", {
            speedY: { min: -60, max: -40 }, speedX: { min: -18, max: 18 }, gravityY: 120,
            lifespan: 700, quantity: 1, frequency: 60, scale: { start: 0.5 * PS, end: 0.2 * PS }, alpha: { start: 0.9, end: 0 }
        });
        emitter.setDepth(depthOf(x, y) + 2);
        this.worldLayer.add(emitter);
        this.dimInZone(basin, x, y);
    }

    addLamp(p, x, y) {
        const img = this.addObject("lamp", p, 0.5, 0.94, x, y);
        // Lichtkegel nur nachts (Tageslicht: nur der Mast)
        const glow = this.add.image(p.x, p.y + TH / 2 - 14, "glow").setScale(0.6 * PS).setAlpha(0).setVisible(false).setDepth(91000).setBlendMode(Phaser.BlendModes.ADD);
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

    // Rechts liegt das Codefenster über der Karte (Breite in CSS-Pixeln): Ziel in die Mitte des sichtbaren Bereichs rücken
    setViewInset(right = 0) {
        this.viewInset = right;
    }

    focusTile(x, y, zoom = 0.85, duration = 900) {
        const p = iso(x, y);
        const cam = this.cameras.main;
        zoom = this.clampZoom(zoom);
        duration = this.motion(duration);   // reduced motion
        const shift = (this.viewInset || 0) / 2 / zoom;      // CSS-Pixel / logischer Zoom = Welteinheiten
        cam.pan(p.x + shift, p.y + TH / 2, duration, "Sine.easeInOut");
        cam.zoomTo(zoom * this.dpr, duration, "Sine.easeInOut");
    }

    focusZone(number, duration = 900) {
        const zone = this.map?.zones[number];
        if (!zone) return;
        const span = zone.span + 4;
        const cam = this.cameras.main;
        const zoom = Phaser.Math.Clamp(Math.min(cam.width, cam.height * 2) / this.dpr / (span * TW), 0.45, 1.2);
        this.focusTile(zone.cx, zone.cy, zoom, duration);
    }

    // ------------------------------------------------------------------
    // Bezirke (A08)
    // ------------------------------------------------------------------

    // Gesperrte Bezirke: heller Schleier auf Bodenhöhe (über Boden und Grundstückslinien, unter allen Objekten).
    // Eine triangulierte Fläche je Bezirk (Löcher wie der Platz bleiben frei): jede Stelle genau einmal gefüllt.
    // Bäume, Felsen, Laternen usw. im Bezirk zeigen eine aufgehellte, deckende Textur (dimInZone).
    buildFog() {
        const map = this.map;
        const cells = new Map();
        for (let y = 0; y < map.height; y++) {
            for (let x = 0; x < map.width; x++) {
                const z = map.zoneOf(x, y);
                if (!z || z === 1) continue;
                if (!cells.has(z)) cells.set(z, new Set());
                cells.get(z).add(`${x},${y}`);
            }
        }
        // Straßen- und Wegstücke ohne Bezirk (z. B. die kurzen Stummel am Platz), die direkt an einen
        // gesperrten Bezirk grenzen, liegen mit unter dessen Schleier: sonst endet der Schleier mitten auf der Straße.
        // Platz und Grünring bleiben frei.
        for (let y = 0; y < map.height; y++) {
            for (let x = 0; x < map.width; x++) {
                if (map.zoneOf(x, y) !== 0 || !(map.at("Roads", x, y) || map.at("Paths", x, y))) continue;
                for (const [dx, dy] of [[0, -1], [1, 0], [0, 1], [-1, 0]]) {
                    const z = map.inside(x + dx, y + dy) ? map.zoneOf(x + dx, y + dy) : 0;
                    if (z > 1 && cells.has(z)) { cells.get(z).add(`${x},${y}`); break; }
                }
            }
        }
        for (const [z, set] of cells) {
            const gfx = this.add.graphics().setDepth(HAZE_DEPTH);
            gfx.fillStyle(HAZE_COLOR, 0.62);
            for (const t of triangulateCells(set)) gfx.fillTriangle(t[0], t[1], t[2], t[3], t[4], t[5]);
            this.worldLayer.add(gfx);
            this.haze.set(z, { gfx, opened: false });
        }
        for (const [z, zone] of Object.entries(map.zones)) {
            if (Number(z) === 1) continue;
            const p = iso(zone.cx, zone.cy);
            const name = map.props[`zone_${z}_name`] || `Bezirk ${z}`;
            const label = this.add.text(p.x, p.y, "", {
                fontFamily: "Segoe UI, system-ui, sans-serif", fontSize: "13px", color: "#4a505a",
                align: "center", backgroundColor: "#f7f5f0", padding: { x: 10, y: 6 }, lineSpacing: 2
            }).setOrigin(0.5).setDepth(150001).setResolution(2);
            label.zoneName = name;
            this.worldLayer.add(label);
            this.zoneLabels.set(Number(z), label);
        }
    }

    updateZones(unlocked, animate) {
        animate = animate && !this.reducedMotion;   // reduced motion: Bezirk sofort offen
        for (const [z, haze] of this.haze) {
            const open = unlocked.includes(z);
            const label = this.zoneLabels.get(z);
            if (open && haze.opened) continue;
            if (open) {
                haze.opened = true;
                if (animate) this.tweens.add({ targets: haze.gfx, alpha: 0, duration: UNLOCK_MS, ease: "Sine.easeInOut", onComplete: () => haze.gfx.setVisible(false) });
                else haze.gfx.setVisible(false);
                this.undimZone(z, animate);
                if (label) {
                    if (animate) this.tweens.add({ targets: label, alpha: 0, duration: 700, onComplete: () => label.setVisible(false) });
                    else label.setVisible(false);
                }
            } else if (label) {
                const chapter = ["", "I", "II", "III", "IV"][z];
                label.setText(this.lang === "en"
                    ? `${label.zoneName}\nChapter ${chapter} · locked`
                    : `${label.zoneName}\nKapitel ${chapter} · gesperrt`);
            }
        }
    }

    // Objekte eines freigeschalteten Bezirks in normaler Textur zeigen (gleiche Überblendung wie der Schleier)
    undimZone(z, animate) {
        const dim = this.zoneDim.get(z);
        if (!dim || dim.opened) return;
        dim.opened = true;
        dim.objects.forEach(obj => this.unhaze(obj, animate));
        dim.objects = [];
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

    addBuilding(b, animate) {
        const size = this.catalog[b.code] || { width: 1, height: 1 };
        const tex = buildingTexture(this, b.code, size.width, size.height);
        const p = iso(b.x, b.y);
        const image = this.add.image(p.x, p.y, tex.key).setOrigin(tex.originX, tex.originY).setScale(S)
            .setDepth(depthOf(b.x, b.y, size.width, size.height));
        this.worldLayer.add(image);
        const entry = { image, extras: [], x: b.x, y: b.y, b, size };
        this.buildingSprites.set(b.id, entry);

        if (b.code === "ortsschild") {
            // mittig auf dem Schild (Tafel reicht von p.y - 14 bis p.y - 1)
            const label = this.add.text(p.x, p.y - 7.5, this.state.user.city_name || "City of Code", {
                fontFamily: "system-ui, Segoe UI, sans-serif", fontSize: "11px", fontStyle: "bold", color: "#3e4d36"
            }).setOrigin(0.5).setResolution(3).setDepth(image.depth + 1);
            label.setScale(Math.min(1, 28 / Math.max(28, label.width)));
            this.worldLayer.add(label);
            entry.extras.push(label);
        }
        if (b.code === "rathaus") {
            const top = { x: p.x + (size.width - size.height) * TW / 4, y: p.y + (size.width + size.height) * TH / 4 - BUILDINGS.rathaus.height - 52 };
            const flag = this.add.image(top.x + 1, top.y, "flagcloth").setOrigin(0, 0).setScale(S).setDepth(image.depth + 1);
            this.worldLayer.add(flag);
            this.tweens.add({ targets: flag, scaleX: S * 0.84, duration: 600, yoyo: true, repeat: -1, ease: "Sine.easeInOut" });
            entry.extras.push(flag);
        }
        if (b.code === "fabrik") {
            const c = { x: p.x + (size.width - size.height) * TW / 4 - 20, y: p.y + 40 - BUILDINGS.fabrik.height - 30 };
            const smoke = this.add.particles(c.x, c.y, "puff", {
                speedY: { min: -22, max: -12 }, speedX: { min: 4, max: 12 }, lifespan: 2600, frequency: 500,
                scale: { start: 0.25 * PS, end: 0.8 * PS }, alpha: { start: 0.55, end: 0 }
            }).setDepth(image.depth + 2);
            this.worldLayer.add(smoke);
            entry.extras.push(smoke);
        }
        if (b.code === "feuerwehr" || b.code === "notrufzentrale") {
            const a = { x: p.x + (size.width - size.height) * TW / 4, y: p.y + (size.width + size.height) * TH / 4 - (BUILDINGS[b.code].height + 8) };
            const light = this.add.image(a.x, a.y, "alarm").setScale(S).setAlpha(0).setDepth(image.depth + 1);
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
        entry.extras.forEach(e => e.destroy());
        this.buildingSprites.delete(id);
    }

    constructionEffect(entry) {
        const { image, size, x, y } = entry;
        const center = iso(x + size.width / 2, y + size.height / 2);
        // reduced motion: kein Hochwachsen und kein Staub, nur kurz einblenden
        if (this.reducedMotion) {
            image.setAlpha(0.3);
            this.tweens.add({ targets: image, alpha: 1, duration: 300 });
            return;
        }
        image.setScale(S, S * 0.1).setAlpha(0.3);
        this.tweens.add({ targets: image, scaleY: S, alpha: 1, duration: 650, ease: "Back.easeOut" });
        this.cardDust(center.x, center.y, image.depth + 5, entry.b.code);
    }

    // Leiser Baustaub: neutrale Staubwolke am Boden und ein paar Kartonschnipsel in Karton-, Wand- und
    // Dachfarbe des Gebäudes (normale Mischung, kein Leuchten)
    cardDust(x, y, depth, code) {
        if (this.reducedMotion) return;     // reduced motion
        const look = BUILDINGS[code];
        const colors = [0xf3f1ec, 0xe2ddd3];
        if (look) colors.push(mix(look.wall, 0xf3f1ec, 0.4), mix(look.roof, 0xf3f1ec, 0.16));
        const dust = this.add.particles(x, y, "puff", {
            speed: { min: 14, max: 42 }, angle: { min: 160, max: 380 }, lifespan: 1100,
            scale: { start: 0.5 * PS, end: 1.2 * PS }, alpha: { start: 0.55, end: 0 }, emitting: false
        }).setDepth(depth);
        dust.explode(10);
        const chips = this.add.particles(x, y - 18, "chip", {
            speed: { min: 40, max: 90 }, angle: { min: 200, max: 340 }, gravityY: 220, lifespan: 800,
            rotate: { min: 0, max: 360 }, scale: { start: 0.8 * PS, end: 0.6 * PS }, alpha: { start: 1, end: 0 },
            tint: colors, emitting: false
        }).setDepth(depth + 1);
        chips.explode(9);
        this.worldLayer.add([dust, chips]);
        this.time.delayedCall(1500, () => { dust.destroy(); chips.destroy(); });
    }

    floatText(x, y, text, color = "#ffffff") {
        const p = iso(x, y);
        const label = this.add.text(p.x, p.y, text, {
            fontFamily: "Segoe UI, system-ui, sans-serif", fontSize: "15px", color,
            stroke: "#3a4048", strokeThickness: 4
        }).setOrigin(0.5).setDepth(160000).setResolution(2);
        // reduced motion: Text bleibt stehen und blendet nur aus
        this.tweens.add({ targets: label, y: this.reducedMotion ? p.y : p.y - 60, alpha: 0, duration: 1800, ease: "Sine.easeOut", onComplete: () => label.destroy() });
    }

    // ------------------------------------------------------------------
    // Stadtleben: Bürger, Laternen, Ampeln (keine Fahrzeuge in V1)
    // ------------------------------------------------------------------

    updateAmbience(state, firstTime = false) {
        const done = state.levels.filter(l => l.status === "completed").map(l => l.number);
        const completed = done.length;
        const has = n => done.includes(n);

        // Bürgerzahl wächst mit dem Fortschritt (Production Master, Ambiente-Stufen)
        let target = 0;
        if (completed >= 3) target = 4;
        if (completed >= 4) target = 6;
        if (completed >= 6) target = 12;
        if (completed >= 10) target = 18;
        if (completed >= 11) target = 28;
        if (completed >= 14) target = 34;
        if (completed >= 19) target = 44;
        if (completed >= 20) target = 52;
        while (this.citizens.length < target) this.spawnCitizen();

        // Laternen: ab Level 5 (Energieversorgung) an. Beim Abschluss von Level 5 schaltet sie
        // die Reaktion "power" nacheinander ein, deshalb hier nur beim ersten Laden.
        if (firstTime) this.lamps.forEach(lamp => this.setLamp(lamp, has(5), false));

        // Ampeln an Kreuzungen ab Level 10
        if (has(10) && !this.signals.length) this.placeSignals();
    }

    walkable(x, y) {
        const map = this.map;
        if (!map.inside(x, y)) return false;
        return WALKABLE.has(map.at("Roads", x, y)) || WALKABLE.has(map.at("Paths", x, y)) || WALKABLE_GROUND.has(map.at("Ground", x, y));
    }

    spawnCitizen() {
        const map = this.map;
        const spawns = [];
        for (let y = 0; y < map.height; y++) {
            for (let x = 0; x < map.width; x++) {
                if (map.at("Spawnpoints", x, y)) spawns.push([x, y]);
            }
        }
        let start = spawns[this.citizens.length % Math.max(1, spawns.length)];
        if (!start || !this.walkable(...start)) {
            const cells = [];
            for (let y = 0; y < map.height; y++) for (let x = 0; x < map.width; x++) if (this.walkable(x, y)) cells.push([x, y]);
            if (!cells.length) return;
            start = cells[Math.floor(Math.random() * cells.length)];
        }
        const p = iso(...start);
        const sprite = this.add.image(p.x, p.y + TH / 2, `citizen_${this.citizens.length % 6}`).setOrigin(0.5, 0.95).setScale(S);
        this.worldLayer.add(sprite);
        const citizen = { sprite, x: start[0], y: start[1], prev: null };
        this.citizens.push(citizen);
        sprite.setAlpha(0);
        this.tweens.add({ targets: sprite, alpha: 1, duration: 500 });
        this.walk(citizen);
    }

    walk(citizen) {
        const options = [[1, 0], [-1, 0], [0, 1], [0, -1]]
            .map(([dx, dy]) => [citizen.x + dx, citizen.y + dy])
            .filter(([x, y]) => this.walkable(x, y) && !(citizen.prev && citizen.prev[0] === x && citizen.prev[1] === y));
        const next = options.length ? options[Math.floor(Math.random() * options.length)] : citizen.prev;
        if (!next) return;
        citizen.prev = [citizen.x, citizen.y];
        citizen.x = next[0];
        citizen.y = next[1];
        const p = iso(next[0], next[1]);
        const jitter = (Math.random() - 0.5) * 14;
        this.tweens.add({
            targets: citizen.sprite, x: p.x + jitter, y: p.y + TH / 2 + jitter / 3,
            duration: 900 + Math.random() * 500,
            delay: Math.random() < 0.15 ? 1200 : 0,
            onUpdate: () => citizen.sprite.setDepth(citizen.sprite.y + 2),
            onComplete: () => this.walk(citizen)
        });
    }

    setLamp(lamp, on, animate = true) {
        if (lamp.on === on) return;
        lamp.on = on;
        const key = on ? "lamp_on" : "lamp";
        lamp.img.setTexture(lamp.img.hazed ? hazeKey(key) : key);
        const alpha = on && this.night ? 0.95 : 0;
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
                    const s = this.add.image(p.x + TW / 4, p.y + TH / 4, "signal").setOrigin(0.5, 1).setScale(S).setDepth(depthOf(x, y) + 1);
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
            const stake = this.add.image(p.x, p.y + TH / 2, "stake").setOrigin(0.5, 1).setScale(S, 0).setDepth(depthOf(tx, ty));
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
            const crate = this.add.image(p.x, p.y - 80, "crate").setScale(S).setDepth(depthOf(tx, ty));
            this.worldLayer.add(crate);
            if (this.reducedMotion) { crate.y = p.y; continue; }   // reduced motion: Kisten stehen gleich am Boden
            this.tweens.add({ targets: crate, y: p.y, delay: i * 140, duration: 500, ease: "Bounce.easeOut" });
        }
    }

    coinBurst(x, y, texture = "coin") {
        if (this.reducedMotion) return;     // reduced motion: Münzen zählt die Kopfzeile
        const p = iso(x, y);
        const burst = this.add.particles(p.x, p.y - 30, texture, {
            speed: { min: 80, max: 180 }, angle: { min: 220, max: 320 }, gravityY: 260, lifespan: 1200,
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
            const alpha = l.on && on ? 0.95 : 0;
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
        const show = Boolean(this.placing) || this.editMode;
        const unlocked = this.state?.unlocked_zones || [1];
        const occupied = cover ? null : this.occupied();
        for (const img of this.gridImages) {
            const [x, y] = img.cell;
            const key = `${x},${y}`;
            if (cover) {
                const on = cover.has(key);
                img.setVisible(on).setTint(COVER_COLOR).setAlpha(0.55);
                img.fill.setVisible(on);
            } else {
                img.setVisible(show && unlocked.includes(this.map.zoneOf(x, y)) && !occupied.has(key)).clearTint().setAlpha(1);
                img.fill.setVisible(false);
            }
        }
    }

    setEditMode(on) {
        this.editMode = on;
        this.pressed = null;
        if (!on) this.cancelPlacement(false);
        this.refreshGrid();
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
        const tex = buildingTexture(this, item.building.code, item.w, item.h);
        // gestrichelter Umriss des geplanten Gebäudes (Signatur) unter dem halbtransparenten Gebäude
        const fill = footprintTexture(this, item.w, item.h, "fill");
        const line = footprintTexture(this, item.w, item.h, "line");
        this.ghostFootprint = this.add.image(0, 0, fill.key).setOrigin(fill.originX, fill.originY).setScale(S).setDepth(169999);
        this.ghostOutline = this.add.image(0, 0, line.key).setOrigin(line.originX, line.originY).setScale(S).setDepth(170001);
        this.ghostImage = this.add.image(0, 0, tex.key).setOrigin(tex.originX, tex.originY).setScale(S).setAlpha(0.62).setDepth(170000);
        this.worldLayer.add([this.ghostFootprint, this.ghostImage, this.ghostOutline]);
        // Mit dem Moving-Gebäude: Original halbtransparent
        const original = this.buildingSprites.get(item.building.id);
        if (original) original.image.setAlpha(0.25);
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

    // Ghost außerhalb der Ansicht (und keine Kamerafahrt unterwegs): Kamera hinfahren
    keepGhostInView() {
        const item = this.placing;
        if (!item?.last) return;
        const cam = this.cameras.main;
        const c = iso(item.last.x + item.w / 2, item.last.y + item.h / 2);
        const pan = cam.panEffect;
        if (pan?.isRunning) {
            const d = pan.destination;
            const half = { x: cam.worldView.width / 2, y: cam.worldView.height / 2 };
            if (Math.abs(c.x - d.x) < half.x * 0.8 && Math.abs(c.y - d.y) < half.y * 0.8) return;
        } else {
            const view = cam.worldView;
            const mx = view.width * 0.12, my = view.height * 0.12;
            if (c.x > view.x + mx && c.x < view.right - mx && c.y > view.y + my && c.y < view.bottom - my) return;
        }
        cam.pan(c.x, c.y, this.motion(400), "Sine.easeInOut", true);   // reduced motion
    }

    cancelPlacement(notify = true, reason = null) {
        if (!this.placing) return;
        const item = this.placing;
        this.placing = null;
        this.ghostImage?.destroy();
        this.ghostFootprint?.destroy();
        this.ghostOutline?.destroy();
        this.ghostImage = null;
        this.ghostFootprint = null;
        this.ghostOutline = null;
        const original = this.buildingSprites.get(item.building.id);
        if (original) original.image.setAlpha(1);
        this.input.setDefaultCursor("default");
        this.refreshGrid();
        this.emit("placement-hint", null);
        if (notify) item.cancel?.(reason);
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
            targets: [this.ghostImage, this.ghostFootprint, this.ghostOutline].filter(Boolean),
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
        this.ghostImage.setPosition(p.x, p.y);
        this.ghostImage.setTint(result.ok ? 0xffffff : 0xe3a5a2);
        this.ghostFootprint.setPosition(p.x, p.y).setTint(result.color);
        this.ghostOutline.setPosition(p.x, p.y).setTint(result.color);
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

    update() {
        // Beschriftungen der Bezirke bleiben bei jedem Zoom gleich groß und lesbar (CSS-Größe)
        const zoom = this.cameras.main.zoom;
        if (zoom !== this.lastZoom) {
            this.lastZoom = zoom;
            for (const label of this.zoneLabels.values()) label.setScale(this.dpr / zoom);
        }
    }

    zoomBy(factor) {
        const c = this.cameras.main;
        c.zoomTo(this.clampZoom(c.zoom / this.dpr * factor) * this.dpr, 200);
    }
}
