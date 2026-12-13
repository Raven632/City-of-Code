// Die persistente Stadt (Phaser 3): eine Karte für alle 20 Missionen.
// Intern ein quadratisches Raster (tile_x, tile_y), dargestellt in 2.5D-Isometrie.
// Gesperrte Bezirke sind abgedunkelt (A08), neue Gebäude erscheinen ohne Neuladen (A04).
import Phaser from "phaser";
import { createTextures, buildingTexture, iso, TW, TH } from "./textures.js";
import { BUILDINGS } from "./buildings.js";
import { checkPlacement, occupiedCells, largestFreeSquare } from "./cityMap.js";

const WALKABLE_GROUND = new Set(["plaza"]);
const WALKABLE = new Set(["road", "bridge", "path", "pier"]);
const SEA = new Set(["water", "water_deep"]);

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
        this.fog = new Map();               // zone -> images
        this.zoneLabels = new Map();
        this.signals = [];
        this.futureNeed = 0;
    }

    create() {
        createTextures(this);
        this.cameras.main.setBackgroundColor("#1f2f3d");
        this.worldLayer = this.add.layer();
        this.tooltip = this.add.text(0, 0, "", {
            fontFamily: "Segoe UI, system-ui, sans-serif", fontSize: "13px", color: "#e6e8ec",
            backgroundColor: "#12151bee", padding: { x: 7, y: 4 }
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
            return SEA.has(ground(x, y)) || Boolean(map.at("Water", x, y));
        };

        for (let y = 0; y < height; y++) {
            for (let x = 0; x < width; x++) {
                const p = iso(x, y);
                const variant = hash(x, y) % 3;
                const water = map.at("Water", x, y);
                const road = map.at("Roads", x, y);
                const path = map.at("Paths", x, y);
                let type = ground(x, y) || "water_deep";
                if (water === "water") type = "water";
                if (road) type = road;
                if (path) type = path;
                if (!this.textures.exists(`g_${type}_0`)) type = "grass";

                this.addFlat(`g_${type}_${variant}`, p, -100000 + x + y);

                if (type === "road") {
                    const rx = map.at("Roads", x - 1, y) === "road" || map.at("Roads", x + 1, y) === "road";
                    const ry = map.at("Roads", x, y - 1) === "road" || map.at("Roads", x, y + 1) === "road";
                    if (rx !== ry) this.addFlat(rx ? "road_mark_x" : "road_mark_y", p, -90000 + x + y);
                }

                // 2.5D-Kante der Insel / des Flussufers
                if (!isWater(x, y) && !map.at("Cliffs", x, y)) {
                    if (isWater(x, y + 1)) this.addFlat("edge_left", p, -95000 + x + y);
                    if (isWater(x + 1, y)) this.addFlat("edge_right", p, -95000 + x + y);
                }

                if (SEA.has(type) && hash(y, x) % 23 === 0) this.addSparkle(p);

                // Objekte mit Tiefe
                if (map.at("Cliffs", x, y)) this.addObject("cliff", p, 0.5, (TH / 2) / (TH + 20), x, y, { offsetY: TH / 2 });
                if (water === "waterfall") this.addWaterfall(p, x, y);

                const nature = map.at("Nature", x, y);
                if (nature === "flowers") this.addFlat("flowers", p, -80000 + x + y);
                else if (nature === "tree_pine" || nature === "tree_round") {
                    const key = nature;
                    this.addTree(key, p, x, y);
                } else if (nature === "boulder") this.addObject("boulder", p, 0.5, 0.8, x, y);

                const deco = map.at("Decorations", x, y);
                if (deco === "lamp") this.addLamp(p, x, y);
                else if (deco === "bench") this.addObject("bench", p, 0.5, 0.75, x, y);
                else if (deco === "fountain") this.addFountain(p, x, y);
            }
        }

        // Raster für den Baumodus
        this.gridImages = [];
        for (let y = 0; y < height; y++) {
            for (let x = 0; x < width; x++) {
                if (!map.isBuildable(x, y)) continue;
                const img = this.addFlat("cell_outline", iso(x, y), -70000 + x + y);
                img.setVisible(false);
                img.cell = [x, y];
                this.gridImages.push(img);
            }
        }

        this.ghostCells = [];
        this.ghostImage = null;
        this.setupCamera();
        this.buildFog();
        this.time.addEvent({ delay: 1600, loop: true, callback: () => this.blinkAlarms() });
    }

    addFlat(key, p, depth) {
        const img = this.add.image(p.x, p.y, key).setOrigin(0.5, 0).setScale(0.5).setDepth(depth);
        this.worldLayer.add(img);
        return img;
    }

    addObject(key, p, ox, oy, x, y, { offsetY = TH / 2 } = {}) {
        const img = this.add.image(p.x, p.y + offsetY, key).setOrigin(ox, oy).setScale(0.5).setDepth(depthOf(x, y));
        this.worldLayer.add(img);
        return img;
    }

    addTree(key, p, x, y) {
        const dx = (hash(x, y) % 9) - 4;
        const img = this.add.image(p.x + dx, p.y + TH / 2 + 4, key).setOrigin(0.5, 0.92).setScale(0.5).setDepth(depthOf(x, y));
        this.worldLayer.add(img);
        // leichtes Wiegen im Wind
        if (hash(x, y) % 4 === 0) {
            this.tweens.add({ targets: img, angle: { from: -1.2, to: 1.2 }, duration: 2200 + hash(y, x) % 900, yoyo: true, repeat: -1, ease: "Sine.easeInOut" });
        }
    }

    addSparkle(p) {
        const img = this.add.image(p.x + (Math.random() - 0.5) * 20, p.y + TH / 2, "sparkle").setScale(0.5).setAlpha(0).setDepth(-85000);
        this.worldLayer.add(img);
        this.tweens.add({ targets: img, alpha: { from: 0, to: 0.5 }, duration: 1400, yoyo: true, repeat: -1, delay: Math.random() * 3000, hold: 300 });
    }

    addWaterfall(p, x, y) {
        const img = this.add.image(p.x, p.y, "waterfall").setOrigin(0.5, 0).setScale(0.5).setDepth(depthOf(x, y));
        this.worldLayer.add(img);
        const foam = this.add.image(p.x, p.y + TH + 12, "foam").setScale(0.5).setDepth(depthOf(x, y) + 1);
        this.worldLayer.add(foam);
        this.tweens.add({ targets: foam, scaleX: 0.62, alpha: 0.6, duration: 700, yoyo: true, repeat: -1 });
        this.tweens.add({ targets: img, alpha: 0.85, duration: 500, yoyo: true, repeat: -1 });
    }

    addFountain(p, x, y) {
        this.addObject("fountain", p, 0.5, (TH / 2 + 6) / (TH + 16), x, y);
        const emitter = this.add.particles(p.x, p.y + TH / 2 - 6, "drop", {
            speedY: { min: -60, max: -40 }, speedX: { min: -18, max: 18 }, gravityY: 120,
            lifespan: 700, quantity: 1, frequency: 60, scale: { start: 0.5, end: 0.2 }, alpha: { start: 0.9, end: 0 }
        });
        emitter.setDepth(depthOf(x, y) + 2);
        this.worldLayer.add(emitter);
    }

    addLamp(p, x, y) {
        const img = this.addObject("lamp", p, 0.5, 0.94, x, y);
        const glow = this.add.image(p.x, p.y + TH / 2 - 14, "glow").setScale(0.6).setAlpha(0).setDepth(91000).setBlendMode(Phaser.BlendModes.ADD);
        this.worldLayer.add(glow);
        this.lamps.push({ x, y, img, glow, on: false });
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

    fitCamera() {
        if (!this.worldBounds) return;
        const { left, right, top, bottom } = this.worldBounds;
        const cam = this.cameras.main;
        const zoom = Math.min(cam.width / (right - left), cam.height / (bottom - top)) * 0.98;
        cam.setZoom(Phaser.Math.Clamp(zoom, 0.25, 1.4));
        cam.centerOn((left + right) / 2, (top + bottom) / 2);
    }

    // Rechts liegt das Codefenster über der Karte: Ziel in die Mitte des sichtbaren Bereichs rücken
    setViewInset(right = 0) {
        this.viewInset = right;
    }

    focusTile(x, y, zoom = 0.85, duration = 900) {
        const p = iso(x, y);
        const cam = this.cameras.main;
        const shift = (this.viewInset || 0) / 2 / zoom;
        cam.pan(p.x + shift, p.y + TH / 2, duration, "Sine.easeInOut");
        cam.zoomTo(zoom, duration, "Sine.easeInOut");
    }

    focusZone(number, duration = 900) {
        const zone = this.map?.zones[number];
        if (!zone) return;
        const span = zone.span + 4;
        const cam = this.cameras.main;
        const zoom = Phaser.Math.Clamp(Math.min(cam.width, cam.height * 2) / (span * TW), 0.45, 1.2);
        this.focusTile(zone.cx, zone.cy, zoom, duration);
    }

    // ------------------------------------------------------------------
    // Bezirke (A08)
    // ------------------------------------------------------------------

    buildFog() {
        const map = this.map;
        for (let y = 0; y < map.height; y++) {
            for (let x = 0; x < map.width; x++) {
                const z = map.zoneOf(x, y);
                if (!z || z === 1) continue;
                const img = this.add.image(iso(x, y).x, iso(x, y).y, "fog").setOrigin(0.5, 0).setScale(0.5).setAlpha(0.66).setDepth(150000);
                this.worldLayer.add(img);
                if (!this.fog.has(z)) this.fog.set(z, []);
                this.fog.get(z).push(img);
            }
        }
        for (const [z, zone] of Object.entries(map.zones)) {
            if (Number(z) === 1) continue;
            const p = iso(zone.cx, zone.cy);
            const name = map.props[`zone_${z}_name`] || `Bezirk ${z}`;
            const label = this.add.text(p.x, p.y, "", {
                fontFamily: "Segoe UI, system-ui, sans-serif", fontSize: "13px", color: "#c9ced6",
                align: "center", backgroundColor: "#0c0e12d9", padding: { x: 10, y: 6 }
            }).setOrigin(0.5).setDepth(150001).setResolution(2);
            label.zoneName = name;
            this.worldLayer.add(label);
            this.zoneLabels.set(Number(z), label);
        }
    }

    updateZones(unlocked, animate) {
        for (const [z, images] of this.fog) {
            const open = unlocked.includes(z);
            const label = this.zoneLabels.get(z);
            if (open && images.opened) continue;
            if (open) {
                images.opened = true;
                const zone = this.map.zones[z];
                images.forEach(img => {
                    if (!animate) return img.setVisible(false);
                    const d = Math.hypot(img.x - iso(zone.cx, zone.cy).x, img.y - iso(zone.cx, zone.cy).y);
                    this.tweens.add({ targets: img, alpha: 0, duration: 600, delay: d * 2.2, onComplete: () => img.setVisible(false) });
                });
                if (label) {
                    if (animate) this.tweens.add({ targets: label, alpha: 0, scale: 1.4, duration: 900, onComplete: () => label.setVisible(false) });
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
        this.refreshGrid();
    }

    addBuilding(b, animate) {
        const size = this.catalog[b.code] || { width: 1, height: 1 };
        const tex = buildingTexture(this, b.code, size.width, size.height);
        const p = iso(b.x, b.y);
        const image = this.add.image(p.x, p.y, tex.key).setOrigin(tex.originX, tex.originY).setScale(0.5)
            .setDepth(depthOf(b.x, b.y, size.width, size.height));
        this.worldLayer.add(image);
        const entry = { image, extras: [], x: b.x, y: b.y, b, size };
        this.buildingSprites.set(b.id, entry);

        if (b.code === "ortsschild") {
            const label = this.add.text(p.x, p.y + 1, this.state.user.city_name || "City of Code", {
                fontFamily: "system-ui, Segoe UI, sans-serif", fontSize: "11px", fontStyle: "bold", color: "#1b3d1f"
            }).setOrigin(0.5).setResolution(3).setDepth(image.depth + 1);
            label.setScale(Math.min(1, 28 / Math.max(28, label.width)));
            this.worldLayer.add(label);
            entry.extras.push(label);
        }
        if (b.code === "rathaus") {
            const top = { x: p.x + (size.width - size.height) * TW / 4, y: p.y + (size.width + size.height) * TH / 4 - BUILDINGS.rathaus.height - 52 };
            const flag = this.add.image(top.x + 1, top.y, "flagcloth").setOrigin(0, 0).setScale(0.5).setDepth(image.depth + 1);
            this.worldLayer.add(flag);
            this.tweens.add({ targets: flag, scaleX: 0.42, duration: 600, yoyo: true, repeat: -1, ease: "Sine.easeInOut" });
            entry.extras.push(flag);
        }
        if (b.code === "fabrik") {
            const c = { x: p.x + (size.width - size.height) * TW / 4 - 20, y: p.y + 40 - BUILDINGS.fabrik.height - 30 };
            const smoke = this.add.particles(c.x, c.y, "puff", {
                speedY: { min: -22, max: -12 }, speedX: { min: 4, max: 12 }, lifespan: 2600, frequency: 500,
                scale: { start: 0.25, end: 0.8 }, alpha: { start: 0.55, end: 0 }
            }).setDepth(image.depth + 2);
            this.worldLayer.add(smoke);
            entry.extras.push(smoke);
        }
        if (b.code === "feuerwehr" || b.code === "notrufzentrale") {
            const a = { x: p.x + (size.width - size.height) * TW / 4, y: p.y + (size.width + size.height) * TH / 4 - (BUILDINGS[b.code].height + 8) };
            const light = this.add.image(a.x, a.y, "alarm").setScale(0.5).setAlpha(0).setDepth(image.depth + 1);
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
        image.setScale(0.5, 0.05).setAlpha(0.3);
        this.tweens.add({ targets: image, scaleY: 0.5, alpha: 1, duration: 650, ease: "Back.easeOut" });
        const dust = this.add.particles(center.x, center.y, "puff", {
            speed: { min: 30, max: 90 }, angle: { min: 180, max: 360 }, lifespan: 900,
            scale: { start: 0.4, end: 1 }, alpha: { start: 0.7, end: 0 }, emitting: false
        }).setDepth(image.depth + 5);
        dust.explode(14);
        const sparks = this.add.particles(center.x, center.y - 30, "spark", {
            speed: { min: 60, max: 160 }, lifespan: 900, gravityY: 160, scale: { start: 0.6, end: 0 },
            tint: [0xc9ced6, 0x93abd9, 0xc4a052], emitting: false
        }).setDepth(image.depth + 6);
        sparks.explode(26);
        this.time.delayedCall(1500, () => { dust.destroy(); sparks.destroy(); });
    }

    floatText(x, y, text, color = "#ffffff") {
        const p = iso(x, y);
        const label = this.add.text(p.x, p.y, text, {
            fontFamily: "Segoe UI, system-ui, sans-serif", fontSize: "15px", color,
            stroke: "#0c0e12", strokeThickness: 4
        }).setOrigin(0.5).setDepth(160000).setResolution(2);
        this.tweens.add({ targets: label, y: p.y - 60, alpha: 0, duration: 1800, ease: "Sine.easeOut", onComplete: () => label.destroy() });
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
        const sprite = this.add.image(p.x, p.y + TH / 2, `citizen_${this.citizens.length % 6}`).setOrigin(0.5, 0.95).setScale(0.5);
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
        lamp.img.setTexture(on ? "lamp_on" : "lamp");
        const alpha = on ? (this.night ? 0.95 : 0.25) : 0;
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
                    const s = this.add.image(p.x + TW / 4, p.y + TH / 4, "signal").setOrigin(0.5, 1).setScale(0.5).setDepth(depthOf(x, y) + 1);
                    this.worldLayer.add(s);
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
                this.signals.forEach((s, i) => { s.setScale(0.5, 0); this.tweens.add({ targets: s, scaleY: 0.5, delay: i * 60, duration: 300, ease: "Back.easeOut" }); });
                break;
            case "lamps":
                this.nightShift(5, true);
                break;
            default:
                if (at) this.coinBurst(at.x + 1, at.y + 1, "spark");
        }
    }

    surveyMarkers(x, y) {
        const offsets = [[-1, -1], [4, -1], [-1, 4], [4, 4], [1.5, -1], [-1, 1.5]];
        offsets.forEach(([dx, dy], i) => {
            const tx = x + dx;
            const ty = y + dy;
            if (!this.map.inside(Math.round(tx), Math.round(ty))) return;
            const p = iso(tx, ty);
            const stake = this.add.image(p.x, p.y + TH / 2, "stake").setOrigin(0.5, 1).setScale(0.5, 0).setDepth(depthOf(tx, ty));
            this.worldLayer.add(stake);
            this.tweens.add({ targets: stake, scaleY: 0.5, delay: i * 150, duration: 300, ease: "Back.easeOut" });
        });
    }

    dropCrates(x, y) {
        for (let i = 0; i < 5; i++) {
            const tx = x - 0.6 + (i % 3) * 0.5;
            const ty = y + 3.2 + Math.floor(i / 3) * 0.4;
            const p = iso(tx, ty);
            const crate = this.add.image(p.x, p.y - 80, "crate").setScale(0.5).setDepth(depthOf(tx, ty));
            this.worldLayer.add(crate);
            this.tweens.add({ targets: crate, y: p.y, delay: i * 140, duration: 500, ease: "Bounce.easeOut" });
        }
    }

    coinBurst(x, y, texture = "coin") {
        const p = iso(x, y);
        const burst = this.add.particles(p.x, p.y - 30, texture, {
            speed: { min: 80, max: 180 }, angle: { min: 220, max: 320 }, gravityY: 260, lifespan: 1200,
            scale: { start: 0.7, end: 0.3 }, emitting: false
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
        this.lamps.forEach(l => this.tweens.add({ targets: l.glow, alpha: l.on ? (on ? 0.95 : 0.25) : 0, duration: 700 }));
    }

    // Finale: Kameraflug über die eigene Stadt
    flyover(onDone) {
        const placed = this.state.buildings.filter(b => b.x != null);
        const stops = [1, 2, 3, 4].map(z => this.map.zones[z]).filter(Boolean);
        const uni = placed.find(b => b.code === "universitaet");
        const cam = this.cameras.main;
        let delay = 0;
        stops.forEach(zone => {
            this.time.delayedCall(delay, () => this.focusTile(zone.cx, zone.cy, 0.9, 1800));
            delay += 2300;
        });
        this.time.delayedCall(delay, () => {
            if (uni) this.focusTile(uni.x + 3, uni.y + 3, 1.2, 2000);
            else this.fitCamera();
        });
        this.time.delayedCall(delay + 2600, () => { cam.zoomTo(cam.zoom * 0.7, 1500); onDone?.(); });
    }

    // ------------------------------------------------------------------
    // Baumodus: Raster, Ghost, Platzieren und Verschieben
    // ------------------------------------------------------------------

    occupied(ignoreId = null) {
        return occupiedCells(this.state?.buildings || [], this.catalog || {}, ignoreId);
    }

    refreshGrid() {
        if (!this.gridImages) return;
        const show = Boolean(this.placing) || this.editMode;
        const unlocked = this.state?.unlocked_zones || [1];
        const occupied = this.occupied(this.placing?.building?.id);
        for (const img of this.gridImages) {
            const [x, y] = img.cell;
            img.setVisible(show && unlocked.includes(this.map.zoneOf(x, y)) && !occupied.has(`${x},${y}`));
        }
    }

    setEditMode(on) {
        this.editMode = on;
        if (!on) this.cancelPlacement(false);
        this.refreshGrid();
    }

    setFutureNeed(size) {
        this.futureNeed = size;
    }

    // item: { building, w, h, requiresAccess, name, confirm: async (x, y) => boolean, cancel: () => void }
    startPlacement(item) {
        this.cancelPlacement(false);
        this.placing = { ...item, busy: false, last: null, valid: null };
        const tex = buildingTexture(this, item.building.code, item.w, item.h);
        this.ghostImage = this.add.image(0, 0, tex.key).setOrigin(tex.originX, tex.originY).setScale(0.5).setAlpha(0.72).setDepth(170000);
        this.worldLayer.add(this.ghostImage);
        this.ghostCells = [];
        for (let i = 0; i < item.w * item.h; i++) {
            const cell = this.add.image(0, 0, "cell_fill").setOrigin(0.5, 0).setScale(0.5).setAlpha(0.5).setDepth(169999);
            this.worldLayer.add(cell);
            this.ghostCells.push(cell);
        }
        // Mit dem Moving-Gebäude: Original halbtransparent
        const original = this.buildingSprites.get(item.building.id);
        if (original) original.image.setAlpha(0.25);
        this.refreshGrid();

        // Startposition: alte Position oder Kameramitte
        const cam = this.cameras.main;
        const center = this.tileAt(cam.midPoint.x, cam.midPoint.y);
        const start = item.building.x != null ? { x: item.building.x, y: item.building.y } : { x: center.x - Math.floor((item.w - 1) / 2), y: center.y - Math.floor((item.h - 1) / 2) };
        this.moveGhost(start.x, start.y);
    }

    cancelPlacement(notify = true) {
        if (!this.placing) return;
        const item = this.placing;
        this.placing = null;
        this.ghostImage?.destroy();
        this.ghostCells.forEach(c => c.destroy());
        this.ghostCells = [];
        const original = this.buildingSprites.get(item.building.id);
        if (original) original.image.setAlpha(1);
        this.refreshGrid();
        this.emit("placement-hint", null);
        if (notify) item.cancel?.();
    }

    tileAt(wx, wy) {
        const a = wx / (TW / 2);
        const b = wy / (TH / 2);
        return { x: Math.floor((a + b) / 2), y: Math.floor((b - a) / 2) };
    }

    evaluate(x, y) {
        const item = this.placing;
        const occupied = this.occupied(item.building.id);
        const unlocked = this.state.unlocked_zones || [1];
        const check = checkPlacement(this.map, { x, y, w: item.w, h: item.h, requiresAccess: item.requiresAccess }, unlocked, occupied, this.lang);
        if (!check.ok) return { ...check, color: 0xc96a6a };

        // Gelb: gültig, aber die letzte große freie Fläche würde für spätere Gebäude zu klein
        if (this.futureNeed > Math.max(item.w, item.h)) {
            const before = largestFreeSquare(this.map, unlocked, occupied);
            if (before >= this.futureNeed) {
                const after = new Map(occupied);
                for (let dy = 0; dy < item.h; dy++) for (let dx = 0; dx < item.w; dx++) after.set(`${x + dx},${y + dy}`, true);
                if (largestFreeSquare(this.map, unlocked, after) < this.futureNeed) {
                    return {
                        ok: true, warn: true, color: 0xc4a052,
                        reason: this.lang === "en"
                            ? "This large free area could be useful for bigger buildings later."
                            : "Diese große freie Fläche könnte später für größere Gebäude nützlich sein."
                    };
                }
            }
        }
        return { ok: true, color: 0x6fae84 };
    }

    moveGhost(x, y) {
        const item = this.placing;
        if (!item) return;
        if (item.last && item.last.x === x && item.last.y === y) return;
        item.last = { x, y };
        const result = this.evaluate(x, y);
        item.valid = result;
        const p = iso(x, y);
        this.ghostImage.setPosition(p.x, p.y);
        this.ghostImage.setTint(result.ok ? 0xffffff : 0xd9a0a0);
        let i = 0;
        for (let dy = 0; dy < item.h; dy++) {
            for (let dx = 0; dx < item.w; dx++) {
                const cp = iso(x + dx, y + dy);
                this.ghostCells[i++].setPosition(cp.x, cp.y).setTint(result.color);
            }
        }
        this.emit("placement-hint", result);
    }

    async confirmPlacement() {
        const item = this.placing;
        if (!item || item.busy || !item.last) return;
        if (!item.valid?.ok) {
            this.cameras.main.shake(120, 0.002);
            return;
        }
        item.busy = true;
        const ok = await item.confirm(item.last.x, item.last.y);
        if (this.placing === item) {
            item.busy = false;
            if (ok) this.cancelPlacement(false);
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
    // Eingabe: Ziehen = Kamera, Mausrad = Zoom, Klick = platzieren / auswählen
    // ------------------------------------------------------------------

    setupInput() {
        const cam = () => this.cameras.main;
        let dragging = false;

        this.input.on("pointerdown", pointer => {
            dragging = false;
            this.downAt = { x: pointer.x, y: pointer.y };
        });

        this.input.on("pointermove", pointer => {
            if (pointer.isDown && this.downAt) {
                const moved = Math.hypot(pointer.x - this.downAt.x, pointer.y - this.downAt.y);
                if (moved > 6) dragging = true;
                if (dragging) {
                    cam().scrollX -= (pointer.x - pointer.prevPosition.x) / cam().zoom;
                    cam().scrollY -= (pointer.y - pointer.prevPosition.y) / cam().zoom;
                }
            }
            if (!this.map) return;
            const tile = this.tileAt(pointer.worldX, pointer.worldY);
            if (this.placing) {
                this.moveGhost(tile.x - Math.floor((this.placing.w - 1) / 2), tile.y - Math.floor((this.placing.h - 1) / 2));
                this.tooltip.setVisible(false);
                return;
            }
            const entry = this.buildingAt(tile.x, tile.y);
            if (entry && !pointer.isDown) {
                const look = BUILDINGS[entry.b.code];
                const name = look ? (look.name[this.lang] || look.name.de) : entry.b.code;
                const count = this.state.buildings.filter(b => b.code === entry.b.code).length;
                this.tooltip.setText(`${name}${count > 1 ? ` #${entry.b.instance_number}` : ""}${this.editMode ? (this.lang === "en" ? " · click to move" : " · Klicken zum Verschieben") : ""}`);
                this.tooltip.setPosition(pointer.worldX + 14 / cam().zoom, pointer.worldY + 10 / cam().zoom).setScale(1 / cam().zoom).setVisible(true);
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
            if (wasDrag || !this.map) return;
            if (pointer.rightButtonReleased?.()) {
                this.cancelPlacement();
                return;
            }
            if (this.placing) {
                this.confirmPlacement();
                return;
            }
            if (this.editMode) {
                const tile = this.tileAt(pointer.worldX, pointer.worldY);
                const entry = this.buildingAt(tile.x, tile.y);
                if (entry) this.emit("pick-building", entry.b);
            }
        });

        this.input.on("wheel", (pointer, objects, dx, dy) => {
            const c = cam();
            const before = c.getWorldPoint(pointer.x, pointer.y);
            const zoom = Phaser.Math.Clamp(c.zoom * (dy > 0 ? 0.9 : 1.1), 0.25, 2.2);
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
        // Beschriftungen der Bezirke bleiben bei jedem Zoom gleich groß und lesbar
        const zoom = this.cameras.main.zoom;
        if (zoom !== this.lastZoom) {
            this.lastZoom = zoom;
            for (const label of this.zoneLabels.values()) label.setScale(1 / zoom);
        }
    }

    zoomBy(factor) {
        const c = this.cameras.main;
        c.zoomTo(Phaser.Math.Clamp(c.zoom * factor, 0.25, 2.2), 200);
    }
}
