const JNCT_PLACE_QUERY = "Jai Narain College of Technology, Bhopal";
const JNCT_COORDS = "23.3194362,77.4131328";

export function initJnctLocationMap() {
    const iframe = document.getElementById("jnctMapIframe");
    const zoomLabel = document.getElementById("jnctZoomLabel");
    const mapModeBtn = document.getElementById("jnctMapModeBtn");
    const satModeBtn = document.getElementById("jnctSatModeBtn");
    const zoomInBtn = document.getElementById("jnctZoomInBtn");
    const zoomOutBtn = document.getElementById("jnctZoomOutBtn");
    const resetBtn = document.getElementById("jnctResetBtn");

    if (!iframe) return { ensureLoaded() {} };

    const locState = {
        zoom: 17,
        layer: "m", // 'm' = Standard Road Map, 'k' = Satellite Imagery
        loaded: false
    };

    function buildEmbedUrl() {
        const params = new URLSearchParams({
            q: JNCT_PLACE_QUERY,
            ll: JNCT_COORDS,
            t: locState.layer,
            z: String(locState.zoom),
            ie: "UTF8",
            iwloc: "A",
            output: "embed"
        });
        return `https://maps.google.com/maps?${params.toString()}`;
    }

    function syncControls() {
        if (zoomLabel) {
            zoomLabel.textContent = `Zoom Level ${locState.zoom}`;
        }
        if (mapModeBtn && satModeBtn) {
            mapModeBtn.className = locState.layer === "m" ? "btn btn-primary btn-sm" : "btn btn-ghost btn-sm";
            satModeBtn.className = locState.layer === "k" ? "btn btn-primary btn-sm" : "btn btn-ghost btn-sm";
        }
    }

    function refreshIframe() {
        locState.loaded = true;
        iframe.src = buildEmbedUrl();
        syncControls();
    }

    mapModeBtn?.addEventListener("click", () => {
        locState.layer = "m";
        refreshIframe();
    });

    satModeBtn?.addEventListener("click", () => {
        locState.layer = "k";
        refreshIframe();
    });

    zoomInBtn?.addEventListener("click", () => {
        locState.zoom = Math.min(20, locState.zoom + 1);
        refreshIframe();
    });

    zoomOutBtn?.addEventListener("click", () => {
        locState.zoom = Math.max(11, locState.zoom - 1);
        refreshIframe();
    });

    resetBtn?.addEventListener("click", () => {
        locState.zoom = 17;
        refreshIframe();
    });

    syncControls();

    return {
        ensureLoaded() {
            if (!locState.loaded) {
                refreshIframe();
            }
        }
    };
}
