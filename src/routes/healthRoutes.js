import express from "express";
import { ENV } from "../config/env.js";

const router = express.Router();

router.get("/health", (_req, res) => {
    res.json({
        status: "online",
        project: "CampusFlow AI",
        gemini: "configured",
        model: ENV.GEMINI_MODEL
    });
});

export default router;
