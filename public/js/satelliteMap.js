/**
 * Fixed 3D Campus Building Viewer (JNCT College).
 * Keeps the transparent 3D JNCT building completely still in one locked 3D position
 * with dedicated +, -, Reset, and Fullscreen zoom controls (no hover tilt or drag movement).
 */
export function initSatelliteCampusExplorer() {
    const viewState = {
        zoom: 1
    };

    const stageCard = document.getElementById("satStageCard");
    const viewport = document.getElementById("satViewport");
    const world = document.getElementById("satWorld");
    const zoomLabel = document.getElementById("satZoomLabel");
    const fullscreenBtn = document.getElementById("satFullscreenBtn");

    if (!viewport || !world) {
        return { load() {} };
    }

    function applyTransform() {
        world.style.transform = `perspective(1200px) rotateX(6deg) rotateY(0deg) scale(${viewState.zoom})`;
        if (zoomLabel) {
            zoomLabel.textContent = `${Math.round(viewState.zoom * 100)}% Zoom`;
        }
    }

    function zoomBy(step) {
        viewState.zoom = Math.max(0.7, Math.min(2.1, +(viewState.zoom + step).toFixed(2)));
        applyTransform();
    }

    function resetView() {
        viewState.zoom = 1;
        applyTransform();
    }

    document.getElementById("satZoomIn")?.addEventListener("click", () => zoomBy(0.16));
    document.getElementById("satZoomOut")?.addEventListener("click", () => zoomBy(-0.16));
    document.getElementById("satResetBtn")?.addEventListener("click", resetView);

    fullscreenBtn?.addEventListener("click", async () => {
        const isNativeFull = document.fullscreenElement === stageCard;
        if (isNativeFull) {
            await document.exitFullscreen().catch(() => {});
            stageCard.classList.remove("sat-fullscreen-active");
            return;
        }
        if (stageCard.classList.contains("sat-fullscreen-active")) {
            stageCard.classList.remove("sat-fullscreen-active");
            return;
        }
        if (stageCard.requestFullscreen) {
            try {
                await stageCard.requestFullscreen();
                stageCard.classList.add("sat-fullscreen-active");
                return;
            } catch {
                // Fall back to CSS fullscreen
            }
        }
        stageCard.classList.add("sat-fullscreen-active");
    });

    document.addEventListener("fullscreenchange", () => {
        if (document.fullscreenElement !== stageCard) {
            stageCard.classList.remove("sat-fullscreen-active");
        }
    });

    viewport.addEventListener("keydown", (e) => {
        if (e.key === "+" || e.key === "=") {
            e.preventDefault();
            zoomBy(0.16);
        } else if (e.key === "-" || e.key === "_") {
            e.preventDefault();
            zoomBy(-0.16);
        } else if (e.key === "0") {
            e.preventDefault();
            resetView();
        }
    });

    applyTransform();
    return {
        load() {
            applyTransform();
        }
    };
}
