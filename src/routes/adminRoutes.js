import express from "express";
import crypto from "crypto";
import { getDb } from "../db/database.js";
import { requireAuthApi, requireRoles } from "../middleware/auth.js";
import { listAuditLogs, logAudit } from "../services/auditService.js";
import { sanitizeUser } from "../services/authService.js";

const router = express.Router();
router.use(requireAuthApi);

router.get("/overview", requireRoles("admin", "faculty"), (req, res) => {
    const db = getDb();
    const isAdmin = req.user.role === "admin";

    const users = isAdmin
        ? db.prepare("SELECT * FROM users ORDER BY created_at DESC").all().map(sanitizeUser)
        : [];
    const flaggedPosts = db
        .prepare(`
            SELECT p.*, COALESCE(u.full_name, p.author_label, 'Campus Member') AS author_name
            FROM community_posts p
            LEFT JOIN users u ON u.id = p.author_id
            WHERE p.is_flagged = 1 OR p.is_hidden = 1
            ORDER BY p.created_at DESC
        `)
        .all();

    const mcqCount = db.prepare("SELECT COUNT(*) AS cnt FROM mcq_questions").get().cnt;
    const mcqs = db.prepare("SELECT id, branch_category, difficulty, question_text, is_daily FROM mcq_questions ORDER BY created_at DESC LIMIT 30").all();

    res.json({
        success: true,
        users,
        flaggedPosts,
        mcqCount,
        mcqs,
        auditLogs: isAdmin ? listAuditLogs(40) : []
    });
});

router.patch("/users/:id", requireRoles("admin"), (req, res) => {
    const { role, isActive } = req.body || {};
    const validRoles = ["student", "faculty", "club_leader", "librarian", "admin"];

    const db = getDb();
    const target = db.prepare("SELECT * FROM users WHERE id = ?").get(req.params.id);
    if (!target) {
        return res.status(404).json({ success: false, error: "User not found." });
    }

    if (role !== undefined && !validRoles.includes(role)) {
        return res.status(400).json({ success: false, error: "Invalid role specified." });
    }

    const nextRole = role ?? target.role;
    const nextActive = isActive !== undefined ? (isActive ? 1 : 0) : target.is_active;

    db.prepare("UPDATE users SET role = ?, is_active = ?, updated_at = ? WHERE id = ?").run(
        nextRole,
        nextActive,
        new Date().toISOString(),
        target.id
    );

    logAudit({
        actorId: req.user.id,
        actorRole: req.user.role,
        action: "ADMIN_UPDATE_USER",
        entityType: "user",
        entityId: target.id,
        details: { role: nextRole, isActive: Boolean(nextActive) }
    });

    return res.json({ success: true, message: "User permissions updated." });
});

router.post("/mcqs", requireRoles("admin", "faculty"), (req, res) => {
    const {
        branchCategory,
        difficulty,
        questionType = "mcq",
        topic = "Core Fundamentals",
        semester = "All",
        branch = "All",
        questionText,
        options = [],
        correctIndex = 0,
        acceptableAnswers = [],
        explanation = "",
        isDaily = false
    } = req.body || {};

    const isTextType = ["one_word", "numerical"].includes(questionType);
    if (!branchCategory || !difficulty || !questionText) {
        return res.status(400).json({ success: false, error: "Subject category, difficulty, and question text are required." });
    }
    if (!isTextType && (!Array.isArray(options) || options.length < 2)) {
        return res.status(400).json({ success: false, error: "MCQ questions require at least 2 options." });
    }
    if (isTextType && (!Array.isArray(acceptableAnswers) || acceptableAnswers.length === 0)) {
        return res.status(400).json({ success: false, error: "One-word or numerical questions require acceptableAnswers." });
    }

    const idx = Number(correctIndex);
    if (!isTextType && (!Number.isInteger(idx) || idx < 0 || idx >= options.length)) {
        return res.status(400).json({ success: false, error: "correctIndex out of bounds for supplied options." });
    }

    const db = getDb();
    const id = `mcq-${crypto.randomUUID().slice(0, 8)}`;
    db.prepare(`
        INSERT INTO mcq_questions (
            id, branch_category, difficulty, question_type, topic, semester, branch,
            question_text, options_json, correct_index, acceptable_answers_json,
            explanation, is_daily, created_by, created_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `).run(
        id,
        branchCategory.trim(),
        difficulty.trim(),
        questionType.trim(),
        String(topic).trim(),
        String(semester).trim(),
        String(branch).trim(),
        questionText.trim(),
        JSON.stringify(options.map((o) => String(o).trim())),
        isTextType ? 0 : idx,
        JSON.stringify(acceptableAnswers.map((a) => String(a).trim()).filter(Boolean)),
        String(explanation).trim(),
        isDaily ? 1 : 0,
        req.user.id,
        new Date().toISOString()
    );

    logAudit({ actorId: req.user.id, actorRole: req.user.role, action: "ADD_MCQ_QUESTION", entityType: "mcq_question", entityId: id });
    return res.status(201).json({ success: true, message: "Question added to verified question bank.", id });
});

router.delete("/mcqs/:id", requireRoles("admin"), (req, res) => {
    const db = getDb();
    db.prepare("DELETE FROM mcq_questions WHERE id = ?").run(req.params.id);
    logAudit({ actorId: req.user.id, actorRole: req.user.role, action: "DELETE_MCQ_QUESTION", entityType: "mcq_question", entityId: req.params.id });
    return res.json({ success: true, message: "Question removed." });
});

router.get("/export/:type", requireRoles("admin", "librarian", "faculty"), (req, res) => {
    const db = getDb();
    const type = req.params.type;

    const toCsv = (rows) => {
        if (!rows.length) return "";
        const headers = Object.keys(rows[0]);
        const escapeCell = (val) => `"${String(val ?? "").replace(/"/g, '""')}"`;
        return [headers.join(","), ...rows.map((r) => headers.map((h) => escapeCell(r[h])).join(","))].join("\n");
    };

    let rows = [];
    if (type === "rooms") {
        rows = db.prepare("SELECT code, name, block, floor, room_type, capacity, status, occupancy_count, data_source, updated_at FROM campus_rooms").all();
    } else if (type === "library") {
        rows = db.prepare("SELECT book_code, title, author, isbn, subject, branch, total_copies, available_copies, block, floor, shelf_no, rack_no FROM library_books").all();
    } else if (type === "users" && req.user.role === "admin") {
        rows = db.prepare("SELECT id, role, full_name, email, student_id, department, semester, is_active, created_at FROM users").all();
    } else if (type === "audit" && req.user.role === "admin") {
        rows = db.prepare("SELECT id, actor_id, actor_role, action, entity_type, entity_id, created_at FROM audit_logs ORDER BY created_at DESC LIMIT 200").all();
    } else {
        return res.status(400).json({ success: false, error: "Unsupported or unauthorized CSV export type." });
    }

    res.setHeader("Content-Type", "text/csv; charset=utf-8");
    res.setHeader("Content-Disposition", `attachment; filename="campusflow-${type}.csv"`);
    return res.send(toCsv(rows));
});

router.get("/notifications/history", requireRoles("admin"), (req, res) => {
    const db = getDb();
    const limit = Math.min(200, Math.max(1, Number(req.query.limit) || 100));
    const statusFilter = typeof req.query.status === "string" ? req.query.status.trim() : "";
    const rows = statusFilter
        ? db
            .prepare(`
                SELECT n.id, n.user_id, u.full_name, u.student_id, n.category, n.entity_id,
                       n.type, n.status, n.title, n.is_read, n.read_at, n.responded_at, n.created_at
                FROM notifications n
                LEFT JOIN users u ON u.id = n.user_id
                WHERE n.status = ?
                ORDER BY n.created_at DESC
                LIMIT ?
            `)
            .all(statusFilter, limit)
        : db
            .prepare(`
                SELECT n.id, n.user_id, u.full_name, u.student_id, n.category, n.entity_id,
                       n.type, n.status, n.title, n.is_read, n.read_at, n.responded_at, n.created_at
                FROM notifications n
                LEFT JOIN users u ON u.id = n.user_id
                ORDER BY n.created_at DESC
                LIMIT ?
            `)
            .all(limit);
    return res.json({ success: true, records: rows });
});

export default router;
