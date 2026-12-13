// Artwork for buildings. Every image in assets/buildings/ is picked up
// automatically: the file name is the building type's asset_key
// (e.g. rathaus.png). Types without an image are drawn as a coloured block.
// Requirements for the images: assets/buildings/README.md
const files = import.meta.glob("./assets/buildings/*.{png,webp}", {
    eager: true,
    query: "?url",
    import: "default"
});

// [{ key, url }] for the scene's preload().
export const BUILDING_IMAGES = Object.entries(files).map(([path, url]) => ({
    key: textureKey(path.split("/").pop().replace(/\.\w+$/, "")),
    url
}));

// URL of a building's image, or null if there is none yet.
export function buildingImageUrl(assetKey) {
    return BUILDING_IMAGES.find(image => image.key === textureKey(assetKey))?.url ?? null;
}

export function textureKey(assetKey) {
    return `building-${assetKey}`;
}
