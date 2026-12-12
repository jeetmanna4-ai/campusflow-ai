/**
 * Lightweight 3D motion engine, ambient particle canvas, and cinematic video-reel hero loop.
 */

const GOOGLE_RGB = [
    "66, 133, 244",   // Blue
    "234, 67, 53",    // Red
    "251, 188, 5",    // Yellow
    "52, 168, 83"     // Green
];

const CUBE_VERTS = [
    [-1, -1, -1], [1, -1, -1], [1, 1, -1], [-1, 1, -1],
    [-1, -1, 1],  [1, -1, 1],  [1, 1, 1],  [-1, 1, 1]
];
const CUBE_EDGES = [
    [0, 1], [1, 2], [2, 3], [3, 0],
    [4, 5], [5, 6], [6, 7], [7, 4],
    [0, 4], [1, 5], [2, 6], [3, 7]
];

const OCTA_VERTS = [
    [0, -1.35, 0], [1.1, 0, 0], [0, 0, 1.1],
    [-1.1, 0, 0], [0, 0, -1.1], [0, 1.35, 0]
];
const OCTA_EDGES = [
    [0, 1], [0, 2], [0, 3], [0, 4],
    [5, 1], [5, 2], [5, 3], [5, 4],
    [1, 2], [2, 3], [3, 4], [4, 1]
];

function rotatePoint3D(pt, ax, ay, az) {
    let [x, y, z] = pt;
    const cx = Math.cos(ax), sx = Math.sin(ax);
    const cy = Math.cos(ay), sy = Math.sin(ay);
    const cz = Math.cos(az), sz = Math.sin(az);

    const y1 = y * cx - z * sx;
    const z1 = y * sx + z * cx;
    const x2 = x * cy + z1 * sy;
    const z2 = -x * sy + z1 * cy;
    const x3 = x2 * cz - y1 * sz;
    const y3 = x2 * sz + y1 * cz;
    return [x3, y3, z2];
}

export function initAmbientMotionCanvas() {
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    if (document.getElementById("bgMotionCanvas")) return;

    const canvas = document.createElement("canvas");
    canvas.id = "bgMotionCanvas";
    canvas.setAttribute("aria-hidden", "true");
    document.body.prepend(canvas);

    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    let w = 0;
    let h = 0;
    let rafId = null;
    let pointerOffsetX = 0;
    let pointerOffsetY = 0;
    let targetOffsetX = 0;
    let targetOffsetY = 0;

    window.addEventListener("pointermove", (e) => {
        if (!w || !h) return;
        targetOffsetX = (e.clientX / w - 0.5) * 28;
        targetOffsetY = (e.clientY / h - 0.5) * 20;
    }, { passive: true });

    const particles = Array.from({ length: 40 }, (_, i) => ({
        x: Math.random(),
        y: Math.random(),
        z: 0.35 + Math.random() * 0.85,
        vx: (Math.random() - 0.5) * 0.00024,
        vy: (Math.random() - 0.5) * 0.0002,
        r: 1.5 + (i % 3) * 1.15,
        rgb: GOOGLE_RGB[i % GOOGLE_RGB.length]
    }));

    const shapes3d = Array.from({ length: 8 }, (_, i) => ({
        x: 0.08 + (i / 8) * 0.84 + (Math.random() - 0.5) * 0.08,
        y: 0.12 + ((i * 37) % 76) / 100,
        z: 0.55 + (i % 4) * 0.18,
        vx: (Math.random() - 0.5) * 0.00014,
        vy: -0.00008 - Math.random() * 0.00012,
        ax: Math.random() * Math.PI * 2,
        ay: Math.random() * Math.PI * 2,
        az: Math.random() * Math.PI * 2,
        rax: 0.003 + Math.random() * 0.004,
        ray: 0.004 + Math.random() * 0.005,
        raz: 0.002 + Math.random() * 0.003,
        size: 16 + (i % 3) * 8,
        isOcta: i % 2 === 1,
        rgb: GOOGLE_RGB[i % GOOGLE_RGB.length]
    }));

    function resize() {
        const dpr = Math.min(window.devicePixelRatio || 1, 1.5);
        w = window.innerWidth;
        h = window.innerHeight;
        canvas.width = Math.floor(w * dpr);
        canvas.height = Math.floor(h * dpr);
        ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    }

    resize();
    window.addEventListener("resize", resize);

    function draw() {
        const isDark = document.documentElement.getAttribute("data-theme") === "dark";
        ctx.clearRect(0, 0, w, h);

        pointerOffsetX += (targetOffsetX - pointerOffsetX) * 0.05;
        pointerOffsetY += (targetOffsetY - pointerOffsetY) * 0.05;

        // 1. 3D floating depth particles & network connections
        for (let i = 0; i < particles.length; i += 1) {
            const p = particles[i];
            p.x += p.vx * (0.65 + p.z);
            p.y += p.vy * (0.65 + p.z);
            if (p.x < 0) p.x = 1;
            if (p.x > 1) p.x = 0;
            if (p.y < 0) p.y = 1;
            if (p.y > 1) p.y = 0;

            const px = p.x * w + pointerOffsetX * p.z;
            const py = p.y * h + pointerOffsetY * p.z;

            for (let j = i + 1; j < particles.length; j += 1) {
                const q = particles[j];
                const qx = q.x * w + pointerOffsetX * q.z;
                const qy = q.y * h + pointerOffsetY * q.z;
                const dist = Math.hypot(px - qx, py - qy);
                if (dist < 140) {
                    const alpha = (1 - dist / 140) * (isDark ? 0.16 : 0.11);
                    ctx.strokeStyle = `rgba(${p.rgb}, ${alpha.toFixed(3)})`;
                    ctx.lineWidth = 0.9;
                    ctx.beginPath();
                    ctx.moveTo(px, py);
                    ctx.lineTo(qx, qy);
                    ctx.stroke();
                }
            }

            ctx.fillStyle = `rgba(${p.rgb}, ${((isDark ? 0.34 : 0.24) * p.z).toFixed(3)})`;
            ctx.beginPath();
            ctx.arc(px, py, p.r * p.z, 0, Math.PI * 2);
            ctx.fill();
        }

        // 2. Real-time rotating 3D polyhedra (wireframe cubes & octahedra)
        const fov = 260;
        for (const s of shapes3d) {
            s.x += s.vx;
            s.y += s.vy;
            if (s.x < -0.05) s.x = 1.05;
            if (s.x > 1.05) s.x = -0.05;
            if (s.y < -0.06) s.y = 1.06;
            if (s.y > 1.06) s.y = -0.06;

            s.ax += s.rax;
            s.ay += s.ray;
            s.az += s.raz;

            const cx = s.x * w + pointerOffsetX * 1.35 * s.z;
            const cy = s.y * h + pointerOffsetY * 1.35 * s.z;
            const verts = s.isOcta ? OCTA_VERTS : CUBE_VERTS;
            const edges = s.isOcta ? OCTA_EDGES : CUBE_EDGES;

            const projected = verts.map((pt) => {
                const [rx, ry, rz] = rotatePoint3D(pt, s.ax, s.ay, s.az);
                const scale = fov / (fov + rz * s.size + 140);
                return [
                    cx + rx * s.size * s.z * scale * 1.5,
                    cy + ry * s.size * s.z * scale * 1.5
                ];
            });

            const strokeAlpha = (isDark ? 0.24 : 0.18) * s.z;
            ctx.strokeStyle = `rgba(${s.rgb}, ${strokeAlpha.toFixed(3)})`;
            ctx.lineWidth = 1.25;
            ctx.beginPath();
            for (const [a, b] of edges) {
                ctx.moveTo(projected[a][0], projected[a][1]);
                ctx.lineTo(projected[b][0], projected[b][1]);
            }
            ctx.stroke();
        }

        rafId = requestAnimationFrame(draw);
    }

    rafId = requestAnimationFrame(draw);

    document.addEventListener("visibilitychange", () => {
        if (document.hidden && rafId) {
            cancelAnimationFrame(rafId);
            rafId = null;
        } else if (!document.hidden && !rafId) {
            rafId = requestAnimationFrame(draw);
        }
    });
}

export function bind3DTiltEffects() {
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;

    const SELECTOR = ".card-3d-hover, .video-reel-stage, .jnct-hero-campus-card, .hero-welcome";
    let activeCard = null;

    document.addEventListener("pointermove", (e) => {
        const card = e.target.closest?.(SELECTOR);
        if (!card) return;
        if (card.closest(".sat-viewport") || card.closest(".campus-3d-viewport")) return;

        if (activeCard && activeCard !== card) {
            activeCard.style.transform = "";
        }
        activeCard = card;

        const rect = card.getBoundingClientRect();
        if (!rect.width || !rect.height) return;
        const nx = (e.clientX - rect.left) / rect.width;
        const ny = (e.clientY - rect.top) / rect.height;
        const x = nx - 0.5;
        const y = ny - 0.5;
        const rx = (-y * 7.2).toFixed(2);
        const ry = (x * 8.2).toFixed(2);
        card.style.setProperty("--mx", `${(nx * 100).toFixed(1)}%`);
        card.style.setProperty("--my", `${(ny * 100).toFixed(1)}%`);
        card.style.transform = `perspective(1000px) rotateX(${rx}deg) rotateY(${ry}deg) translate3d(0, -6px, 10px) scale3d(1.01, 1.01, 1.01)`;
    }, { passive: true });

    document.addEventListener("pointerout", (e) => {
        const card = e.target.closest?.(SELECTOR);
        if (card && !card.contains(e.relatedTarget)) {
            card.style.transform = "";
            if (activeCard === card) activeCard = null;
        }
    });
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
        root.classList.remove("reel-scene-swap");
        void root.offsetWidth;
        root.classList.add("reel-scene-swap");
    }

    if (typeof onSceneClick === "function") {
        root.style.cursor = "pointer";
        root.addEventListener("click", () => {
            onSceneClick(scenes[activeIdx].jump);
        });
    }

    renderScene();

    setInterval(() => {
        if (document.hidden) return;
        activeIdx = randomizeOrder && scenes.length > 1
            ? (activeIdx + 1 + Math.floor(Math.random() * (scenes.length - 1))) % scenes.length
            : (activeIdx + 1) % scenes.length;
        renderScene();
    }, intervalMs);
}
