import express from "express";
import { requireAuthApi } from "../middleware/auth.js";
import {
    analyzeNewsArticleWithGemini,
    ensureFreshNews,
    searchLiveTopicNews,
    syncAllNews,
    syncScopeNews
} from "../services/worldNewsService.js";

const router = express.Router();
router.use(requireAuthApi);

router.get("/", async (req, res, next) => {
    try {
        const scope = req.query.scope === "india" ? "india" : "world";
        const category = typeof req.query.category === "string" ? req.query.category.trim() : "All";
        const q = typeof req.query.q === "string" ? req.query.q.trim() : "";

        const data = await ensureFreshNews({ scope, category, q });
        res.json({ success: true, ...data });
    } catch (err) {
        next(err);
    }
});

router.post("/search", async (req, res, next) => {
    try {
        const query = req.body?.query || req.body?.q || "";
        const scope = req.body?.scope === "india" ? "india" : "world";
        const result = await searchLiveTopicNews({ query, scope });
        res.json({ success: true, ...result });
    } catch (err) {
        if (err.statusCode) {
            return res.status(err.statusCode).json({ success: false, error: err.message });
        }
        next(err);
    }
});

router.get("/search", async (req, res, next) => {
    try {
        const query = req.query.q || req.query.query || "";
        const scope = req.query.scope === "india" ? "india" : "world";
        const result = await searchLiveTopicNews({ query, scope });
        res.json({ success: true, ...result });
    } catch (err) {
        if (err.statusCode) {
            return res.status(err.statusCode).json({ success: false, error: err.message });
        }
        next(err);
    }
});

router.post("/sync", async (req, res, next) => {
    try {
        const requestedScope = req.body?.scope || "world";
        if (requestedScope === "all") {
            const both = await syncAllNews({ force: true });
            const preferred = req.body?.activeScope === "india" ? both.india : both.world;
            return res.json({ success: true, ...(preferred || {}) });
        }
        const scope = requestedScope === "india" ? "india" : "world";
        const data = await syncScopeNews(scope, { force: true });
        return res.json({ success: true, ...data });
    } catch (err) {
        next(err);
    }
});

router.post("/:id/analyze", async (req, res, next) => {
    try {
        const result = await analyzeNewsArticleWithGemini(req.params.id);
        res.json({ success: true, ...result });
    } catch (err) {
        if (err.statusCode) {
            return res.status(err.statusCode).json({ success: false, error: err.message });
        }
        next(err);
    }
});

export default router;
