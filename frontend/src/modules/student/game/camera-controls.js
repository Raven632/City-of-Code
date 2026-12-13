// Camera controls for the city: drag with the mouse (or finger) to move,
// mouse wheel to zoom towards the pointer.
//
// No keyboard controls on purpose: the code editor sits next to the city and
// arrow keys there must not move the camera.

const MIN_ZOOM = 0.5;
const MAX_ZOOM = 2;
const ZOOM_STEP = 1.15;

// A press that moves less than this many screen pixels counts as a click,
// not a drag. Building placement will use clicks later.
export const DRAG_THRESHOLD = 6;

export function setupCameraControls(scene, bounds) {
    const camera = scene.cameras.main;
    const padding = 200;

    camera.setBounds(
        bounds.x - padding,
        bounds.y - padding,
        bounds.width + padding * 2,
        bounds.height + padding * 2
    );
    camera.centerOn(bounds.x + bounds.width / 2, bounds.y + bounds.height / 2);

    const drag = { active: false, startX: 0, startY: 0, moved: false };

    scene.input.on("pointerdown", pointer => {
        drag.active = true;
        drag.moved = false;
        drag.startX = pointer.x;
        drag.startY = pointer.y;
    });

    scene.input.on("pointermove", pointer => {
        if (!drag.active || !pointer.isDown) return;

        if (!drag.moved && Math.hypot(pointer.x - drag.startX, pointer.y - drag.startY) < DRAG_THRESHOLD) {
            return;
        }

        drag.moved = true;
        scene.game.canvas.style.cursor = "grabbing";

        camera.scrollX -= (pointer.x - pointer.prevPosition.x) / camera.zoom;
        camera.scrollY -= (pointer.y - pointer.prevPosition.y) / camera.zoom;
    });

    const endDrag = () => {
        drag.active = false;
        scene.game.canvas.style.cursor = "";
    };

    scene.input.on("pointerup", endDrag);
    scene.input.on("pointerupoutside", endDrag);

    scene.input.on("wheel", (pointer, _over, _deltaX, deltaY) => {
        const zoom = clamp(
            deltaY > 0 ? camera.zoom / ZOOM_STEP : camera.zoom * ZOOM_STEP,
            MIN_ZOOM,
            MAX_ZOOM
        );

        zoomAt(camera, zoom, pointer.x, pointer.y);
    });

    return {
        // True only while the button is held AND the pointer has moved past
        // the threshold. Must turn false on release, or the highlight freezes.
        isDragging: () => drag.active && drag.moved,

        // True if the last press was a drag. A click handler (building
        // placement, later) checks this on release to ignore drags.
        wasDrag: () => drag.moved
    };
}

// Zoom so the world point under the screen position (screenX, screenY) stays
// under it. The camera zooms around the centre of its viewport.
function zoomAt(camera, zoom, screenX, screenY) {
    const halfWidth = camera.width / 2;
    const halfHeight = camera.height / 2;

    const worldX = camera.scrollX + halfWidth + (screenX - halfWidth) / camera.zoom;
    const worldY = camera.scrollY + halfHeight + (screenY - halfHeight) / camera.zoom;

    camera.setZoom(zoom);
    camera.setScroll(
        worldX - halfWidth - (screenX - halfWidth) / zoom,
        worldY - halfHeight - (screenY - halfHeight) / zoom
    );
}

function clamp(value, min, max) {
    return Math.min(max, Math.max(min, value));
}
