// Isometric grid math (diamond tiles, like Tiled's "Isometric" orientation).
//
// Tile (0, 0) is the top corner of the map. tile_x grows towards the bottom
// right, tile_y towards the bottom left. These are the same tile_x / tile_y
// values the backend stores for a BuildingInstance.
//
// `grid` describes the map: { width, height } in tiles, { tileWidth,
// tileHeight } in pixels and { originX, originY }, the world position of the
// top corner of tile (0, 0).

// World position of a grid corner. Corner (x, y) is the top corner of tile (x, y).
export function cornerToWorld(grid, x, y) {
    return {
        x: grid.originX + (x - y) * grid.tileWidth / 2,
        y: grid.originY + (x + y) * grid.tileHeight / 2
    };
}

// World position of the centre of a tile.
export function tileCenter(grid, tileX, tileY) {
    return cornerToWorld(grid, tileX + 0.5, tileY + 0.5);
}

// Tile under a world position, or null if the position is outside the map.
export function worldToTile(grid, worldX, worldY) {
    const dx = (worldX - grid.originX) / (grid.tileWidth / 2);
    const dy = (worldY - grid.originY) / (grid.tileHeight / 2);

    const tileX = Math.floor((dx + dy) / 2);
    const tileY = Math.floor((dy - dx) / 2);

    if (tileX < 0 || tileY < 0 || tileX >= grid.width || tileY >= grid.height) return null;
    return { tileX, tileY };
}

// The four corners of a tile (top, right, bottom, left) as a flat point list.
export function tileDiamond(grid, tileX, tileY) {
    return [
        cornerToWorld(grid, tileX, tileY),
        cornerToWorld(grid, tileX + 1, tileY),
        cornerToWorld(grid, tileX + 1, tileY + 1),
        cornerToWorld(grid, tileX, tileY + 1)
    ];
}

// Bounding box of the whole map in world pixels.
export function mapBounds(grid) {
    const top = cornerToWorld(grid, 0, 0);
    const right = cornerToWorld(grid, grid.width, 0);
    const bottom = cornerToWorld(grid, grid.width, grid.height);
    const left = cornerToWorld(grid, 0, grid.height);

    return {
        x: left.x,
        y: top.y,
        width: right.x - left.x,
        height: bottom.y - top.y
    };
}
