import express from "express";
import crypto from "crypto";
import { getDb } from "../db/database.js";
import { requireAuthApi, requireRoles } from "../middleware/auth.js";
import { logAudit } from "../services/auditService.js";
import { createNotification } from "../services/notificationService.js";

const router = express.Router();
router.use(requireAuthApi);

router.get("/posts", (req, res) => {
    const db = getDb();
    const q = typeof req.query.q === "string" ? req.query.q.trim().toLowerCase() : "";
    const scope = typeof req.query.scope === "string" ? req.query.scope.trim() : "";
    const branch = typeof req.query.branch === "string" ? req.query.branch.trim() : "";
    const subject = typeof req.query.subject === "string" ? req.query.subject.trim() : "";
    const postType = typeof req.query.postType === "string" ? req.query.postType.trim() : "";
    const bookmarkedOnly = req.query.bookmarkedOnly === "true";

    const posts = db
        .prepare(`
            SELECT p.*,
                   COALESCE(u.full_name, p.author_label, 'Campus Member') AS author_name,
                   COALESCE(u.department, 'Campus') AS author_dept,
                   COALESCE(u.semester, 'All') AS author_semester,
                   COALESCE(u.role, 'system') AS author_role
            FROM community_posts p
            LEFT JOIN users u ON u.id = p.author_id
            WHERE p.is_hidden = 0
            ORDER BY p.created_at DESC
        `)
        .all();

    const likeCounts = new Map(
        db.prepare("SELECT post_id, COUNT(*) AS cnt FROM community_likes GROUP BY post_id").all().map((r) => [r.post_id, r.cnt])
    );
    const myLikes = new Set(
        db.prepare("SELECT post_id FROM community_likes WHERE user_id = ?").all(req.user.id).map((r) => r.post_id)
    );
    const myBookmarks = new Set(
        db.prepare("SELECT post_id FROM community_bookmarks WHERE user_id = ?").all(req.user.id).map((r) => r.post_id)
    );

    const allComments = db
        .prepare(`
            SELECT c.*,
                   COALESCE(u.full_name, c.author_label, 'Campus Member') AS author_name,
                   COALESCE(u.department, 'Campus') AS author_dept,
                   COALESCE(u.role, 'system') AS author_role
            FROM community_comments c
            LEFT JOIN users u ON u.id = c.author_id
            WHERE c.is_hidden = 0
            ORDER BY c.created_at ASC
        `)
        .all();

    const commentsByPost = new Map();
    for (const c of allComments) {
        if (!commentsByPost.has(c.post_id)) commentsByPost.set(c.post_id, []);
        commentsByPost.get(c.post_id).push(c);
    }

    const enriched = posts
        .map((p) => {
            let tags = [];
            try {
                tags = JSON.parse(p.tags_json || "[]");
            } catch {
                tags = [];
            }
            return {
                ...p,
                tags,
                likesCount: likeCounts.get(p.id) || 0,
                isLiked: myLikes.has(p.id),
                isBookmarked: myBookmarks.has(p.id),
                comments: commentsByPost.get(p.id) || []
            };
        })
        .filter((p) => {
            if (scope && scope !== "All" && p.group_scope !== scope) return false;
            if (branch && branch !== "All" && p.branch !== branch && p.branch !== "All") return false;
            if (subject && subject !== "All" && p.subject !== subject) return false;
            if (postType && postType !== "All" && p.post_type !== postType) return false;
            if (bookmarkedOnly && !p.isBookmarked) return false;
            if (q) {
                const hay = `${p.title} ${p.body} ${p.tags.join(" ")} ${p.author_name} ${p.branch}`.toLowerCase();
                if (!hay.includes(q)) return false;
            }
            return true;
        });

    res.json({ success: true, posts: enriched });
});

router.post("/posts", (req, res) => {
    const { title, body, groupScope = "Campus Life", branch = "All", semester = "All", subject = "General", postType = "Discussion", tags = "", resourceUrl = "" } = req.body || {};

    if (!title || String(title).trim().length < 4 || !body || String(body).trim().length < 10) {
        return res.status(400).json({
            success: false,
            error: "Post title (min 4 chars) and content (min 10 chars) are required."
        });
    }

    const tagArr = Array.isArray(tags)
        ? tags.map((t) => String(t).trim()).filter(Boolean)
        : String(tags).split(",").map((t) => t.trim()).filter(Boolean);

    const db = getDb();
    const id = `post-${crypto.randomUUID().slice(0, 8)}`;
    const now = new Date().toISOString();

    db.prepare(`
        INSERT INTO community_posts (
            id, author_id, group_scope, branch, semester, subject, post_type, title, body,
            tags_json, resource_url, created_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `).run(
        id,
        req.user.id,
        String(groupScope).trim(),
        String(branch).trim(),
        String(semester).trim(),
        String(subject).trim(),
        String(postType).trim(),
        String(title).trim().slice(0, 160),
        String(body).trim().slice(0, 2500),
        JSON.stringify(tagArr.slice(0, 8)),
        String(resourceUrl || "").trim().slice(0, 300),
        now
    );

    return res.status(201).json({ success: true, message: "Post published to community.", id });
});

router.post("/posts/:id/like", (req, res) => {
    const db = getDb();
    const exists = db.prepare("SELECT 1 FROM community_likes WHERE user_id = ? AND post_id = ?").get(req.user.id, req.params.id);
    if (exists) {
        db.prepare("DELETE FROM community_likes WHERE user_id = ? AND post_id = ?").run(req.user.id, req.params.id);
        return res.json({ success: true, liked: false });
    }
    db.prepare("INSERT INTO community_likes (user_id, post_id) VALUES (?, ?)").run(req.user.id, req.params.id);
    return res.json({ success: true, liked: true });
});

router.post("/posts/:id/bookmark", (req, res) => {
    const db = getDb();
    const exists = db.prepare("SELECT 1 FROM community_bookmarks WHERE user_id = ? AND post_id = ?").get(req.user.id, req.params.id);
    if (exists) {
        db.prepare("DELETE FROM community_bookmarks WHERE user_id = ? AND post_id = ?").run(req.user.id, req.params.id);
        return res.json({ success: true, bookmarked: false });
    }
    db.prepare("INSERT INTO community_bookmarks (user_id, post_id) VALUES (?, ?)").run(req.user.id, req.params.id);
    return res.json({ success: true, bookmarked: true });
});

router.post("/posts/:id/comments", (req, res) => {
    const { body } = req.body || {};
    if (typeof body !== "string" || body.trim().length < 2) {
        return res.status(400).json({ success: false, error: "Reply cannot be empty." });
    }

    const db = getDb();
    const post = db.prepare("SELECT id, author_id, title FROM community_posts WHERE id = ? AND is_hidden = 0").get(req.params.id);
    if (!post) {
        return res.status(404).json({ success: false, error: "Post not found." });
    }

    const id = `cmt-${crypto.randomUUID().slice(0, 8)}`;
    db.prepare("INSERT INTO community_comments (id, post_id, author_id, body, created_at) VALUES (?, ?, ?, ?, ?)").run(
        id,
        post.id,
        req.user.id,
        body.trim().slice(0, 1000),
        new Date().toISOString()
    );

    if (post.author_id && post.author_id !== req.user.id) {
        createNotification({
            userId: post.author_id,
            category: "community",
            entityId: post.id,
            type: "reply",
            title: "New Community Reply",
            message: `${req.user.fullName} replied on "${post.title}".`,
            linkSection: "community"
        });
    }

    return res.status(201).json({ success: true, message: "Reply posted.", id });
});

router.post("/posts/:id/report", (req, res) => {
    const { reason = "Inappropriate or spam content" } = req.body || {};
    const db = getDb();
    const post = db.prepare("SELECT id FROM community_posts WHERE id = ?").get(req.params.id);
    if (!post) {
        return res.status(404).json({ success: false, error: "Post not found." });
    }

    db.prepare("UPDATE community_posts SET is_flagged = 1, flag_reason = ? WHERE id = ?").run(
        String(reason).trim().slice(0, 200),
        post.id
    );
    logAudit({ actorId: req.user.id, actorRole: req.user.role, action: "REPORT_POST", entityType: "community_post", entityId: post.id, details: { reason } });

    return res.json({ success: true, message: "Post flagged for administrator moderation review." });
});

router.patch("/posts/:id/moderate", requireRoles("admin", "faculty"), (req, res) => {
    const { action } = req.body || {};
    if (!["hide", "restore", "dismiss_flag"].includes(action)) {
        return res.status(400).json({ success: false, error: "Invalid moderation action." });
    }

    const db = getDb();
    if (action === "hide") {
        db.prepare("UPDATE community_posts SET is_hidden = 1 WHERE id = ?").run(req.params.id);
    } else if (action === "restore") {
        db.prepare("UPDATE community_posts SET is_hidden = 0, is_flagged = 0 WHERE id = ?").run(req.params.id);
    } else {
        db.prepare("UPDATE community_posts SET is_flagged = 0, flag_reason = '' WHERE id = ?").run(req.params.id);
    }

    logAudit({ actorId: req.user.id, actorRole: req.user.role, action: `MODERATE_${action.toUpperCase()}`, entityType: "community_post", entityId: req.params.id });
    return res.json({ success: true, message: `Moderation action '${action}' applied.` });
});

export default router;
