/**
 * Lightweight Interactive Campus Schematic Map (JNCT College).
 * Provides dedicated +, -, Reset, and Fullscreen zoom controls plus clickable block details
 * without loading heavy campus building images.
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
    const blockNameEl = document.getElementById("satBlockName");
    const blockCatEl = document.getElementById("satBlockCategory");
    const blockDescEl = document.getElementById("satBlockDesc");

    if (!viewport || !world) {
        return { load() {} };
    }

    function applyTransform() {
        world.style.transform = `scale(${viewState.zoom})`;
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

    const blocks = world.querySelectorAll("[data-campus-block]");
    blocks.forEach((btn) => {
        btn.addEventListener("click", () => {
            blocks.forEach((b) => b.classList.remove("selected"));
            btn.classList.add("selected");
            if (blockNameEl) blockNameEl.textContent = btn.dataset.campusBlock || "Campus Zone";
            if (blockCatEl) blockCatEl.textContent = btn.dataset.cat || "Campus";
            if (blockDescEl) blockDescEl.textContent = btn.dataset.desc || "";
        });
    });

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
