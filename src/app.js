import express from "express";
import path from "path";
import { ENV } from "./config/env.js";
import { getDb } from "./db/database.js";
import { seedDatabase } from "./db/seed.js";
import { requireAuthPage } from "./middleware/auth.js";
import { globalErrorHandler, notFoundApiHandler } from "./middleware/errorHandler.js";
import { getSessionFromRequest } from "./services/authService.js";
import healthRoutes from "./routes/healthRoutes.js";
import authRoutes from "./routes/authRoutes.js";
import campusRoutes from "./routes/campusRoutes.js";
import roomRoutes from "./routes/roomRoutes.js";
import libraryRoutes from "./routes/libraryRoutes.js";
import noticeRoutes from "./routes/noticeRoutes.js";
import communityRoutes from "./routes/communityRoutes.js";
import quizRoutes from "./routes/quizRoutes.js";
import clubFacultyRoutes from "./routes/clubFacultyRoutes.js";
import placementRoutes from "./routes/placementRoutes.js";
import newsRoutes from "./routes/newsRoutes.js";
import adminRoutes from "./routes/adminRoutes.js";
import aiRoutes from "./routes/aiRoutes.js";
import { ensurePlacementSeeded } from "./services/placementService.js";
import { ensureRgpvPyqsSeeded } from "./services/rgpvSyncService.js";

export function createApp() {
    // Initialize SQLite database & seed catalog records if empty
    const db = getDb();
    seedDatabase(db);
    ensurePlacementSeeded();
    ensureRgpvPyqsSeeded();

    const app = express();
    const publicDir = path.join(ENV.ROOT_DIR, "public");

    app.set("trust proxy", 1);
    app.disable("x-powered-by");

    app.use((req, res, next) => {
        res.setHeader("X-Content-Type-Options", "nosniff");
        res.setHeader("X-Frame-Options", "SAMEORIGIN");
        res.setHeader("Referrer-Policy", "strict-origin-when-cross-origin");
        const isHttps = req.secure || req.get("x-forwarded-proto") === "https";
        if (isHttps) {
            res.setHeader("Strict-Transport-Security", "max-age=31536000; includeSubDomains");
        }

        const origin = req.headers.origin;
        res.setHeader("Vary", "Origin");
        const isAllowedCors =
            Boolean(origin) &&
            (ENV.CORS_ORIGINS.includes(origin) || ENV.CORS_ORIGINS.includes("*"));
        if (isAllowedCors) {
            res.setHeader("Access-Control-Allow-Origin", origin);
            res.setHeader("Access-Control-Allow-Credentials", "true");
            res.setHeader("Access-Control-Allow-Methods", "GET,POST,PUT,PATCH,DELETE,OPTIONS");
            res.setHeader("Access-Control-Allow-Headers", "Content-Type, Authorization");
            if (req.method === "OPTIONS") {
                return res.sendStatus(204);
            }
        }

        if (ENV.FORCE_HTTPS && !isHttps && req.path !== "/api/health") {
            return res.redirect(301, `https://${req.get("host")}${req.originalUrl}`);
        }
        return next();
    });

    app.use(express.json({ limit: "4mb" }));

    // Protected and entry HTML routes (mounted before static middleware)
    app.get(["/", "/index.html"], (req, res) => {
        const session = getSessionFromRequest(req);
        if (session) {
            return res.redirect("/dashboard");
        }
        res.setHeader("Cache-Control", "no-store");
        return res.sendFile(path.join(publicDir, "index.html"));
    });

    app.get(["/dashboard", "/dashboard.html"], requireAuthPage, (_req, res) => {
        res.setHeader("Cache-Control", "no-store");
        return res.sendFile(path.join(publicDir, "dashboard.html"));
    });

    // Static assets (CSS, JS)
    app.use(express.static(publicDir, { index: false }));

    // Modular REST API routes
    app.use("/api", healthRoutes);
    app.use("/api/auth", authRoutes);
    app.use("/api/campus", campusRoutes);
    app.use("/api/rooms", roomRoutes);
    app.use("/api/library", libraryRoutes);
    app.use("/api/notices", noticeRoutes);
    app.use("/api/community", communityRoutes);
    app.use("/api/quizzes", quizRoutes);
    app.use("/api/placement", placementRoutes);
    app.use("/api/news", newsRoutes);
    app.use("/api", clubFacultyRoutes);
    app.use("/api/admin", adminRoutes);
    app.use("/api", aiRoutes);

    // 404 & central error handler
    app.use("/api", notFoundApiHandler);
    app.use(globalErrorHandler);

    return app;
}
