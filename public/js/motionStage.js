/**
 * Ultra-lightweight motion & hero scene manager (zero background canvas loops or GPU thrashing).
 */

export function initAmbientMotionCanvas() {
    // Intentionally disabled continuous full-screen canvas loop to eliminate GPU/CPU heat and window flicker.
    const existing = document.getElementById("bgMotionCanvas");
    if (existing) existing.remove();
}

export function bind3DTiltEffects() {
    // Hover elevation is handled cleanly by lightweight CSS transitions without pointermove reflows.
}

const DEFAULT_REEL_SCENES = [
    {
        tag: "SCENE 01 / 04 • AFFILIATED TO RGPV",
        title: "JNCT College • Affiliated to RGPV, Bhopal",
        subtitle: "Interactive 3D campus navigation, live room directories & RGPV-aligned academic portal.",
        watermark: "AFFILIATED TO RGPV • BHOPAL (M.P.)",
        jump: "rooms"
    },
    {
        tag: "SCENE 02 / 04 • PLACEMENT & ALUMNI",
        title: "Placement & Alumni Cell Showcase",
        subtitle: "Explore recruiting drives, branch placement records, and connect with alumni mentors.",
        watermark: "JNCT PLACEMENT CELL • AFFILIATED TO RGPV",
        jump: "placement"
    },
    {
        tag: "SCENE 03 / 04 • RGPV & UNIVERSITY SYNC",
        title: "RGPV, JNCT & LNCT Live Notices & PYQs",
        subtitle: "Automatic portal circulars synced by Gemini AI plus dedicated RGPV previous year papers.",
        watermark: "AFFILIATED TO RGPV • LIVE NOTICES & PYQS",
        jump: "pyqs"
    },
    {
        tag: "SCENE 04 / 04 • SKILL ARENA",
        title: "6 Knowledgeable Engineering Games & Battles",
        subtitle: "Formula Matchmaker, Code Bug Hunter, Logic Lab, Big-O Estimator & verified credits.",
        watermark: "JNCT SKILL ARENA • AFFILIATED TO RGPV",
        jump: "quizzes"
    }
];

export function initVideoHeroReel({ containerId, intervalMs = 3000, randomizeOrder = false, onSceneClick }) {
    const root = document.getElementById(containerId);
    if (!root) return;

    const titleEl = root.querySelector("[data-reel-title]");
    const subEl = root.querySelector("[data-reel-sub]");
    const tagEl = root.querySelector("[data-reel-tag]");
    const watermarkEl = root.querySelector(".reel-rgpv-watermark");

    const scenes = randomizeOrder
        ? [...DEFAULT_REEL_SCENES].sort(() => Math.random() - 0.5)
        : DEFAULT_REEL_SCENES;

    let activeIdx = 0;

    function renderScene() {
        const sc = scenes[activeIdx];
        if (tagEl) tagEl.textContent = sc.tag;
        if (titleEl) titleEl.textContent = sc.title;
        if (subEl) subEl.textContent = sc.subtitle;
        if (watermarkEl && sc.watermark) watermarkEl.textContent = sc.watermark;
        root.dataset.sceneIndex = String(activeIdx);
    }

    if (typeof onSceneClick === "function") {
        root.style.cursor = "pointer";
        root.addEventListener("click", () => {
            onSceneClick(scenes[activeIdx].jump);
        });
    }

    renderScene();

    setInterval(() => {
        if (document.hidden || root.offsetParent === null) return;
        activeIdx = randomizeOrder && scenes.length > 1
            ? (activeIdx + 1 + Math.floor(Math.random() * (scenes.length - 1))) % scenes.length
            : (activeIdx + 1) % scenes.length;
        renderScene();
    }, intervalMs);
}
