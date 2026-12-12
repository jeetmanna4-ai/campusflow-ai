/**
 * Lightweight 3D motion engine, ambient particle canvas, and cinematic video-reel hero loop.
 */

const MONOCHROME_LIGHT_RGB = [
    "24, 24, 27",
    "63, 63, 70",
    "82, 82, 91",
    "113, 113, 122"
];
const MONOCHROME_DARK_RGB = [
    "244, 244, 245",
    "212, 212, 216",
    "161, 161, 170",
    "113, 113, 122"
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

    const ctx = canvas.getContext("2d", { alpha: true });
    if (!ctx) return;

    let w = 0;
    let h = 0;
    let timerId = null;
    let rafId = null;
    let isRunning = false;
    let lastInteractionAt = performance.now();
    let pointerOffsetX = 0;
    let pointerOffsetY = 0;
    let targetOffsetX = 0;
    let targetOffsetY = 0;

    const FRAME_MS = 62;      // ~16 FPS cap keeps laptop CPU/GPU cool
    const IDLE_PAUSE_MS = 6000; // Pause background canvas animation when user is idle

    const particles = Array.from({ length: 20 }, (_, i) => ({
        x: Math.random(),
        y: Math.random(),
        z: 0.35 + Math.random() * 0.85,
        vx: (Math.random() - 0.5) * 0.00055,
        vy: (Math.random() - 0.5) * 0.00045,
        r: 1.5 + (i % 3) * 1.1,
        shadeIdx: i % MONOCHROME_LIGHT_RGB.length
    }));

    const shapes3d = Array.from({ length: 5 }, (_, i) => ({
        x: 0.1 + (i / 5) * 0.8 + (Math.random() - 0.5) * 0.08,
        y: 0.14 + ((i * 37) % 72) / 100,
        z: 0.6 + (i % 3) * 0.18,
        vx: (Math.random() - 0.5) * 0.00032,
        vy: -0.00018 - Math.random() * 0.0002,
        ax: Math.random() * Math.PI * 2,
        ay: Math.random() * Math.PI * 2,
        az: Math.random() * Math.PI * 2,
        rax: 0.008 + Math.random() * 0.008,
        ray: 0.01 + Math.random() * 0.01,
        raz: 0.005 + Math.random() * 0.006,
        size: 16 + (i % 3) * 7,
        isOcta: i % 2 === 1,
        shadeIdx: i % MONOCHROME_LIGHT_RGB.length,
        proj: Array.from({ length: 8 }, () => [0, 0])
    }));

    function resize() {
        w = window.innerWidth;
        h = window.innerHeight;
        canvas.width = w;
        canvas.height = h;
    }

    resize();
    window.addEventListener("resize", () => {
        resize();
        wakeUp();
    }, { passive: true });

    function drawFrame() {
        const isDark = document.documentElement.getAttribute("data-theme") === "dark";
        ctx.clearRect(0, 0, w, h);

        pointerOffsetX += (targetOffsetX - pointerOffsetX) * 0.09;
        pointerOffsetY += (targetOffsetY - pointerOffsetY) * 0.09;

        const palette = isDark ? MONOCHROME_DARK_RGB : MONOCHROME_LIGHT_RGB;
        const maxDistSq = 135 * 135;

        // 1. Lightweight 3D depth particles & connections
        for (let i = 0; i < particles.length; i += 1) {
            const p = particles[i];
            const rgb = palette[p.shadeIdx];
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
                const dx = px - qx;
                const dy = py - qy;
                const distSq = dx * dx + dy * dy;
                if (distSq < maxDistSq) {
                    const alpha = (1 - distSq / maxDistSq) * (isDark ? 0.14 : 0.10);
                    ctx.strokeStyle = `rgba(${rgb}, ${alpha.toFixed(2)})`;
                    ctx.lineWidth = 0.9;
                    ctx.beginPath();
                    ctx.moveTo(px, py);
                    ctx.lineTo(qx, qy);
                    ctx.stroke();
                }
            }

            ctx.fillStyle = `rgba(${rgb}, ${((isDark ? 0.30 : 0.22) * p.z).toFixed(2)})`;
            ctx.beginPath();
            ctx.arc(px, py, p.r * p.z, 0, Math.PI * 2);
            ctx.fill();
        }

        // 2. Rotating 3D wireframe cubes & octahedra (zero per-frame array allocations)
        const fov = 260;
        for (let idx = 0; idx < shapes3d.length; idx += 1) {
            const s = shapes3d[idx];
            const rgb = palette[s.shadeIdx];
            s.x += s.vx;
            s.y += s.vy;
            if (s.x < -0.05) s.x = 1.05;
            if (s.x > 1.05) s.x = -0.05;
            if (s.y < -0.06) s.y = 1.06;
            if (s.y > 1.06) s.y = -0.06;

            s.ax += s.rax;
            s.ay += s.ray;
            s.az += s.raz;

            const cx = s.x * w + pointerOffsetX * 1.3 * s.z;
            const cy = s.y * h + pointerOffsetY * 1.3 * s.z;
            const verts = s.isOcta ? OCTA_VERTS : CUBE_VERTS;
            const edges = s.isOcta ? OCTA_EDGES : CUBE_EDGES;

            for (let v = 0; v < verts.length; v += 1) {
                const [rx, ry, rz] = rotatePoint3D(verts[v], s.ax, s.ay, s.az);
                const scale = fov / (fov + rz * s.size + 140);
                s.proj[v][0] = cx + rx * s.size * s.z * scale * 1.5;
                s.proj[v][1] = cy + ry * s.size * s.z * scale * 1.5;
            }

            const strokeAlpha = (isDark ? 0.20 : 0.16) * s.z;
            ctx.strokeStyle = `rgba(${rgb}, ${strokeAlpha.toFixed(2)})`;
            ctx.lineWidth = 1.2;
            ctx.beginPath();
            for (let e = 0; e < edges.length; e += 1) {
                const a = s.proj[edges[e][0]];
                const b = s.proj[edges[e][1]];
                ctx.moveTo(a[0], a[1]);
                ctx.lineTo(b[0], b[1]);
            }
            ctx.stroke();
        }
    }

    function stopLoop() {
        isRunning = false;
        if (timerId) {
            clearTimeout(timerId);
            timerId = null;
        }
        if (rafId) {
            cancelAnimationFrame(rafId);
            rafId = null;
        }
    }

    function scheduleNext() {
        if (!isRunning || document.hidden) return;
        if (performance.now() - lastInteractionAt > IDLE_PAUSE_MS) {
            stopLoop();
            return;
        }
        timerId = setTimeout(() => {
            timerId = null;
            if (!isRunning || document.hidden) return;
            rafId = requestAnimationFrame(() => {
                rafId = null;
                drawFrame();
                scheduleNext();
            });
        }, FRAME_MS);
    }

    function wakeUp() {
        lastInteractionAt = performance.now();
        if (document.hidden || isRunning) return;
        isRunning = true;
        rafId = requestAnimationFrame(() => {
            rafId = null;
            drawFrame();
            scheduleNext();
        });
    }

    window.addEventListener("pointermove", (e) => {
        if (w && h) {
            targetOffsetX = (e.clientX / w - 0.5) * 24;
            targetOffsetY = (e.clientY / h - 0.5) * 18;
        }
        wakeUp();
    }, { passive: true });
    window.addEventListener("scroll", wakeUp, { passive: true });
    window.addEventListener("keydown", wakeUp, { passive: true });
    window.addEventListener("click", wakeUp, { passive: true });

    document.addEventListener("visibilitychange", () => {
        if (document.hidden) {
            stopLoop();
        } else {
            wakeUp();
        }
    });

    // Draw initial crisp 3D frame and gently animate during initial window
    drawFrame();
    wakeUp();
}

export function bind3DTiltEffects() {
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    if (!window.matchMedia("(pointer: fine)").matches) return;

    const SELECTOR = ".card-3d-hover, .video-reel-stage, .jnct-hero-campus-card, .hero-welcome";
    let activeCard = null;
    let pendingEvent = null;
    let tiltRafId = null;

    function applyTilt() {
        tiltRafId = null;
        const e = pendingEvent;
        pendingEvent = null;
        if (!e) return;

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
        const rx = (-y * 6.4).toFixed(2);
        const ry = (x * 7.2).toFixed(2);
        card.style.setProperty("--mx", `${(nx * 100).toFixed(1)}%`);
        card.style.setProperty("--my", `${(ny * 100).toFixed(1)}%`);
        card.style.transform = `perspective(1000px) rotateX(${rx}deg) rotateY(${ry}deg) translate3d(0, -5px, 8px)`;
    }

    document.addEventListener("pointermove", (e) => {
        pendingEvent = e;
        if (!tiltRafId) {
            tiltRafId = requestAnimationFrame(applyTilt);
        }
    }, { passive: true });

    document.addEventListener("pointerout", (e) => {
        const card = e.target.closest?.(SELECTOR);
        if (card && !card.contains(e.relatedTarget)) {
            card.style.transform = "";
            if (activeCard === card) activeCard = null;
        }
    }, { passive: true });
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
        if (document.hidden || root.offsetParent === null) return;
        activeIdx = randomizeOrder && scenes.length > 1
            ? (activeIdx + 1 + Math.floor(Math.random() * (scenes.length - 1))) % scenes.length
            : (activeIdx + 1) % scenes.length;
        renderScene();
    }, intervalMs);
}
