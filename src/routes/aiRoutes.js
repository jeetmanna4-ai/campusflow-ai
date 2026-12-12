import express from "express";
import crypto from "crypto";
import { ENV } from "../config/env.js";
import { getDb } from "../db/database.js";
import { requireAuthApi } from "../middleware/auth.js";
import { createRateLimiter } from "../middleware/rateLimiter.js";
import { generateAssistantReply, summarizeCampusNotice } from "../services/geminiService.js";

const router = express.Router();
const aiLimiter = createRateLimiter({ windowMs: 60_000, max: 25, keyPrefix: "ai" });

router.use(requireAuthApi);
router.use(aiLimiter);

async function handleChatRequest(req, res) {
    try {
        const { prompt, history } = req.body || {};

        if (typeof prompt !== "string" || !prompt.trim()) {
            return res.status(400).json({
                success: false,
                error: "Please enter a valid prompt."
            });
        }

        if (prompt.trim().length > 2000) {
            return res.status(400).json({
                success: false,
                error: "Prompt is too long (maximum 2000 characters)."
            });
        }

        console.log(`Gemini chat request from ${req.user.email} (${req.user.role}) via ${ENV.GEMINI_MODEL}`);

        const answer = await generateAssistantReply({
            prompt,
            history,
            user: req.user
        });

        try {
            const db = getDb();
            const now = Date.now();
            const userIso = new Date(now).toISOString();
            const modelIso = new Date(now + 1).toISOString();
            const ins = db.prepare(
                "INSERT INTO ai_chat_messages (id, user_id, role, content, created_at) VALUES (?, ?, ?, ?, ?)"
            );
            ins.run(`aic-${crypto.randomUUID().slice(0, 10)}`, req.user.id, "user", prompt.trim(), userIso);
            ins.run(`aic-${crypto.randomUUID().slice(0, 10)}`, req.user.id, "model", answer, modelIso);
        } catch (persistErr) {
            console.warn("AI chat history save skipped:", persistErr.message);
        }

        return res.json({
            success: true,
            answer
        });
    } catch (error) {
        console.error("GEMINI CHAT ERROR:", error.message);
        return res.status(502).json({
            success: false,
            error: error.message || "Unable to reach Gemini AI right now."
        });
    }
}

router.get("/ai/history", (req, res) => {
    const db = getDb();
    const rows = db
        .prepare(`
            SELECT id, role, content, created_at
            FROM ai_chat_messages
            WHERE user_id = ?
            ORDER BY created_at DESC, rowid DESC
            LIMIT 60
        `)
        .all(req.user.id);
    return res.json({
        success: true,
        messages: rows.reverse()
    });
});

router.delete("/ai/history", (req, res) => {
    const db = getDb();
    db.prepare("DELETE FROM ai_chat_messages WHERE user_id = ?").run(req.user.id);
    return res.json({ success: true, cleared: true });
});

router.post("/ask", handleChatRequest);
router.post("/ai/chat", handleChatRequest);

router.post("/ai/summarize-notice", async (req, res) => {
    try {
        const { noticeId, title, body, category, sourceLabel, publishedDate } = req.body || {};

        let targetNotice = null;
        if (typeof noticeId === "string" && noticeId.trim()) {
            const db = getDb();
            targetNotice = db.prepare("SELECT * FROM notices WHERE id = ?").get(noticeId.trim()) || null;
        }

        if (!targetNotice && typeof body === "string" && body.trim()) {
            targetNotice = {
                title: typeof title === "string" && title.trim() ? title.trim() : "Campus Notice",
                category: typeof category === "string" ? category.trim() : "General",
                source_label: typeof sourceLabel === "string" ? sourceLabel.trim() : "Uploaded Notice",
                published_date: typeof publishedDate === "string" ? publishedDate.trim() : "Unspecified",
                body: body.trim()
            };
        }

        if (!targetNotice) {
            return res.status(400).json({
                success: false,
                error: "Please provide a valid noticeId or notice text to summarize."
            });
        }

        const summary = await summarizeCampusNotice(targetNotice);
        return res.json({
            success: true,
            noticeId: targetNotice.id || null,
            summary
        });
    } catch (error) {
        console.error("GEMINI SUMMARY ERROR:", error.message);
        return res.status(502).json({
            success: false,
            error: error.message || "Failed to summarize notice with Gemini AI."
        });
    }
});

export default router;
