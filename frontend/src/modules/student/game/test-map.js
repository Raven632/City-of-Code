// TEMPORARY test map, used until the real Tiled maps exist.
//
// It is built in exactly the format Tiled exports (JSON, orientation
// "isometric"), so the real map can replace it without changing the scene:
// load the exported .tmj/.json instead of TEST_MAP and the tileset image
// instead of drawTestTileset().
//
// Tileset "test-terrain": one row of 64x32 diamond tiles.
//   gid 1 grass · 2 grass (darker) · 3 road · 4 water · 5 sand
//
// Zones (object layer "zones", see zones.js): the four quarters of the map,
// split by the two main roads. Module 1 top, 2 right, 3 left, 4 bottom.
//
// Layer "Buildable": a tile there means "may be built on" (here: all grass).

export const TILE_WIDTH = 64;
export const TILE_HEIGHT = 32;

const MAP_WIDTH = 40;
const MAP_HEIGHT = 40;

const TILE = { grass: 1, grassDark: 2, road: 3, water: 4, sand: 5 };

const TERRAIN_COLORS = [
    0x5d9c4c, // grass
    0x4f8a41, // grass (darker)
    0x8a8f99, // road
    0x2f78b7, // water
    0xd8c58a  // sand
];

export const TEST_TILESET = {
    name: "test-terrain",
    textureKey: "test-terrain"
};

function chooseTile(x, y) {
    // Small lake with a sand shore.
    const lake = Math.hypot(x - 29, y - 10);
    if (lake < 4) return TILE.water;
    if (lake < 5.2) return TILE.sand;

    // Two main roads crossing in the middle.
    if (x === 19 || x === 20 || y === 19 || y === 20) return TILE.road;

    // Deterministic "random" grass pattern, so every load looks the same.
    return (x * 7 + y * 13) % 5 === 0 ? TILE.grassDark : TILE.grass;
}

const BUILDABLE = [TILE.grass, TILE.grassDark];

function buildGround() {
    const data = [];

    for (let y = 0; y < MAP_HEIGHT; y++) {
        for (let x = 0; x < MAP_WIDTH; x++) {
            data.push(chooseTile(x, y));
        }
    }

    return data;
}

// A zone rectangle as Tiled stores it on an isometric map (tile-height units).
function zone(id, module, tileX, tileY, width, height) {
    return {
        id,
        name: `module-${module}`,
        type: "",
        rotation: 0,
        visible: true,
        x: tileX * TILE_HEIGHT,
        y: tileY * TILE_HEIGHT,
        width: width * TILE_HEIGHT,
        height: height * TILE_HEIGHT,
        properties: [{ name: "module", type: "int", value: module }]
    };
}

const ground = buildGround();

export const TEST_MAP = {
    type: "map",
    version: "1.10",
    orientation: "isometric",
    renderorder: "right-down",
    infinite: false,
    width: MAP_WIDTH,
    height: MAP_HEIGHT,
    tilewidth: TILE_WIDTH,
    tileheight: TILE_HEIGHT,
    nextlayerid: 4,
    nextobjectid: 5,
    layers: [
        {
            id: 1,
            name: "ground",
            type: "tilelayer",
            x: 0,
            y: 0,
            width: MAP_WIDTH,
            height: MAP_HEIGHT,
            opacity: 1,
            visible: true,
            data: ground
        },
        {
            id: 3,
            name: "Buildable",
            type: "tilelayer",
            x: 0,
            y: 0,
            width: MAP_WIDTH,
            height: MAP_HEIGHT,
            opacity: 1,
            visible: false,
            data: ground.map(tile => BUILDABLE.includes(tile) ? tile : 0)
        },
        {
            id: 2,
            name: "zones",
            type: "objectgroup",
            x: 0,
            y: 0,
            opacity: 1,
            visible: true,
            draworder: "topdown",
            objects: [
                zone(1, 1, 0, 0, 19, 19),
                zone(2, 2, 21, 0, 19, 19),
                zone(3, 3, 0, 21, 19, 19),
                zone(4, 4, 21, 21, 19, 19)
            ]
        }
    ],
    tilesets: [
        {
            firstgid: 1,
            name: TEST_TILESET.name,
            image: "test-terrain.png",
            imagewidth: TILE_WIDTH * TERRAIN_COLORS.length,
            imageheight: TILE_HEIGHT,
            tilewidth: TILE_WIDTH,
            tileheight: TILE_HEIGHT,
            tilecount: TERRAIN_COLORS.length,
            columns: TERRAIN_COLORS.length,
            margin: 0,
            spacing: 0
        }
    ]
};

// Draws the test tileset into a canvas (instead of loading a PNG).
export function drawTestTileset() {
    const canvas = document.createElement("canvas");
    canvas.width = TILE_WIDTH * TERRAIN_COLORS.length;
    canvas.height = TILE_HEIGHT;

    const context = canvas.getContext("2d");

    TERRAIN_COLORS.forEach((color, index) => {
        const left = index * TILE_WIDTH;

        // The diamond is drawn half a pixel larger than the tile on every
        // side, so neighbouring tiles overlap and no seams show between them.
        context.beginPath();
        context.moveTo(left + TILE_WIDTH / 2, -0.5);
        context.lineTo(left + TILE_WIDTH + 0.5, TILE_HEIGHT / 2);
        context.lineTo(left + TILE_WIDTH / 2, TILE_HEIGHT + 0.5);
        context.lineTo(left - 0.5, TILE_HEIGHT / 2);
        context.closePath();

        context.fillStyle = `#${color.toString(16).padStart(6, "0")}`;
        context.fill();
    });

    return canvas;
}
