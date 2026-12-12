/**
 * Lightweight 3D motion engine, ambient particle canvas, and cinematic video-reel hero loop.
 */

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

    const particles = Array.from({ length: 42 }, (_, i) => ({
        x: Math.random(),
        y: Math.random(),
        z: 0.3 + Math.random() * 0.7,
        vx: (Math.random() - 0.5) * 0.00022,
        vy: (Math.random() - 0.5) * 0.00018,
        r: 1.4 + (i % 3) * 1.1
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

        const dotColor = isDark ? "56, 189, 248" : "29, 78, 216";
        const lineColor = isDark ? "34, 211, 238" : "2, 132, 199";

        for (let i = 0; i < particles.length; i += 1) {
            const p = particles[i];
            p.x += p.vx * (0.6 + p.z);
            p.y += p.vy * (0.6 + p.z);
            if (p.x < 0) p.x = 1;
            if (p.x > 1) p.x = 0;
            if (p.y < 0) p.y = 1;
            if (p.y > 1) p.y = 0;

            const px = p.x * w;
            const py = p.y * h;

            for (let j = i + 1; j < particles.length; j += 1) {
                const q = particles[j];
                const dx = px - q.x * w;
                const dy = py - q.y * h;
                const dist = Math.hypot(dx, dy);
                if (dist < 145) {
                    const alpha = (1 - dist / 145) * (isDark ? 0.16 : 0.09);
                    ctx.strokeStyle = `rgba(${lineColor}, ${alpha.toFixed(3)})`;
                    ctx.lineWidth = 1;
                    ctx.beginPath();
                    ctx.moveTo(px, py);
                    ctx.lineTo(q.x * w, q.y * h);
                    ctx.stroke();
                }
            }

            ctx.fillStyle = `rgba(${dotColor}, ${(isDark ? 0.34 : 0.22) * p.z})`;
            ctx.beginPath();
            ctx.arc(px, py, p.r * p.z, 0, Math.PI * 2);
            ctx.fill();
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

    document.addEventListener("pointermove", (e) => {
        const card = e.target.closest?.(".card-3d-hover, .video-reel-stage, .jnct-hero-campus-card");
        if (!card) return;
        const rect = card.getBoundingClientRect();
        if (!rect.width || !rect.height) return;
        const x = (e.clientX - rect.left) / rect.width - 0.5;
        const y = (e.clientY - rect.top) / rect.height - 0.5;
        const rx = (-y * 5.2).toFixed(2);
        const ry = (x * 5.8).toFixed(2);
        card.style.transform = `perspective(1050px) rotateX(${rx}deg) rotateY(${ry}deg) translateY(-4px)`;
    });

    document.addEventListener("pointerout", (e) => {
        const card = e.target.closest?.(".card-3d-hover, .video-reel-stage, .jnct-hero-campus-card");
        if (card && !card.contains(e.relatedTarget)) {
            card.style.transform = "";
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
