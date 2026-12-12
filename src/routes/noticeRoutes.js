import express from "express";
import crypto from "crypto";
import { getDb } from "../db/database.js";
import { requireAuthApi, requireRoles } from "../middleware/auth.js";
import { logAudit } from "../services/auditService.js";
import { broadcastNotification } from "../services/notificationService.js";
import {
    analyzeAndGenerateRgpvPyqs,
    createRgpvPyqEntry,
    getRgpvPyqsAndSyncStatus,
    syncBatchRgpvPyqsWithGemini,
    syncRgpvLiveUpdates
} from "../services/rgpvSyncService.js";
import {
    generatePyqPdfViaGemini,
    getPyqPdfBinaryById,
    listRgpvPyqPdfs,
    saveUploadedPyqPdf
} from "../services/rgpvPdfService.js";

const router = express.Router();
router.use(requireAuthApi);

router.get("/", (req, res) => {
    const db = getDb();
    const q = typeof req.query.q === "string" ? req.query.q.trim().toLowerCase() : "";
    const category = typeof req.query.category === "string" ? req.query.category.trim() : "";
    const institution = typeof req.query.institution === "string" ? req.query.institution.trim() : "";
    const semester = typeof req.query.semester === "string" ? req.query.semester.trim() : "";
    const dateFrom = typeof req.query.dateFrom === "string" ? req.query.dateFrom.trim() : "";
    const bookmarkedOnly = req.query.bookmarkedOnly === "true";

    const rows = db
        .prepare("SELECT * FROM notices WHERE institution IN ('RGPV', 'JNCT', 'LNCT Group') ORDER BY is_pinned DESC, published_date DESC, created_at DESC")
        .all();
    const bookmarkRows = db.prepare("SELECT notice_id FROM notice_bookmarks WHERE user_id = ?").all(req.user.id);
    const bookmarkedSet = new Set(bookmarkRows.map((b) => b.notice_id));
    const latestSync = db.prepare("SELECT * FROM rgpv_sync_logs ORDER BY synced_at DESC LIMIT 1").get() || null;

    const filtered = rows
        .map((n) => ({
            ...n,
            isVerified: Boolean(n.is_verified),
            isPinned: Boolean(n.is_pinned),
            isBookmarked: bookmarkedSet.has(n.id)
        }))
        .filter((n) => {
            if (category && category !== "All" && n.category !== category) return false;
            if (institution && institution !== "All" && n.institution !== institution) return false;
            if (semester && semester !== "All" && n.semester !== semester && n.semester !== "All") return false;
            if (dateFrom && n.published_date < dateFrom) return false;
            if (bookmarkedOnly && !n.isBookmarked) return false;
            if (q) {
                const hay = `${n.title} ${n.category} ${n.institution} ${n.semester} ${n.source_label} ${n.department} ${n.body}`.toLowerCase();
                if (!hay.includes(q)) return false;
            }
            return true;
        });

    res.json({
        success: true,
        categories: ["All", ...new Set(rows.map((r) => r.category))],
        institutions: ["All", "RGPV", "JNCT", "LNCT Group"],
        semesters: ["All", ...new Set(rows.map((r) => r.semester))],
        notices: filtered,
        latestSync
    });
});

router.post("/live-sync", async (req, res, next) => {
    try {
        const syncResult = await syncRgpvLiveUpdates({
            triggerSource: `notices:${req.user.role}`,
            syncNotices: true,
            forcePyqRefresh: false
        });
        res.json({ success: true, syncResult });
    } catch (err) {
        next(err);
    }
});

router.get("/rgpv/pyqs", (req, res) => {
    const data = getRgpvPyqsAndSyncStatus({
        branch: req.query.branch || "All",
        semester: req.query.semester || "All",
        q: req.query.q || ""
    });
    res.json({ success: true, ...data });
});

router.post("/rgpv/pyqs/analyze", async (req, res, next) => {
    try {
        const { branch = "CSE", semester = "Semester 4", subjectCode = "", subjectName = "", forceRefresh = false } = req.body || {};
        const result = await analyzeAndGenerateRgpvPyqs({
            branch,
            semester,
            subjectCode,
            subjectName,
            forceRefresh: Boolean(forceRefresh)
        });
        res.json({ success: true, ...result });
    } catch (err) {
        next(err);
    }
});

router.post("/rgpv/pyqs/sync-gemini", async (req, res, next) => {
    try {
        const { branch = "All", semester = "All" } = req.body || {};
        const syncResult = await syncBatchRgpvPyqsWithGemini({ branch, semester });
        res.json({ success: true, syncResult });
    } catch (err) {
        next(err);
    }
});

router.post("/rgpv/pyqs", requireRoles("faculty", "admin"), (req, res) => {
    const { branch, semester, subjectCode, subjectName, examSessions, rgpvSchemeUrl, importantQuestions } = req.body || {};
    if (!branch || !semester || !subjectCode || !subjectName) {
        return res.status(400).json({ success: false, error: "Branch, semester, subject code, and subject name are required." });
    }
    const id = createRgpvPyqEntry({
        branch,
        semester,
        subjectCode,
        subjectName,
        examSessions,
        rgpvSchemeUrl,
        importantQuestions
    });
    logAudit({ actorId: req.user.id, actorRole: req.user.role, action: "ADD_RGPV_PYQ", entityType: "rgpv_pyqs", entityId: id });
    return res.status(201).json({ success: true, id, message: "RGPV PYQ paper added." });
});

router.delete("/rgpv/pyqs/:id", requireRoles("faculty", "admin"), (req, res) => {
    const db = getDb();
    const row = db.prepare("SELECT id FROM rgpv_pyqs WHERE id = ?").get(req.params.id);
    if (!row) return res.status(404).json({ success: false, error: "RGPV PYQ module not found." });
    db.prepare("DELETE FROM rgpv_pyqs WHERE id = ?").run(req.params.id);
    logAudit({ actorId: req.user.id, actorRole: req.user.role, action: "DELETE_RGPV_PYQ", entityType: "rgpv_pyqs", entityId: req.params.id });
    return res.json({ success: true, message: "RGPV PYQ paper deleted." });
});

router.get("/rgpv/pyqs/pdfs", (req, res) => {
    const data = listRgpvPyqPdfs({
        branch: req.query.branch || "All",
        semester: req.query.semester || "All",
        year: req.query.year || "All",
        q: req.query.q || ""
    });
    res.json({ success: true, ...data });
});

router.post("/rgpv/pyqs/pdfs/generate", requireRoles("faculty", "admin"), async (req, res, next) => {
    try {
        const { branch = "CSE", semester = "Semester 4", subjectCode = "", subjectName = "", examYear = 2024 } = req.body || {};
        if (!String(subjectCode).trim() && !String(subjectName).trim()) {
            return res.status(400).json({ success: false, error: "Subject Code or Subject Name is required." });
        }
        const result = await generatePyqPdfViaGemini({
            branch,
            semester,
            subjectCode,
            subjectName,
            examYear,
            uploadedBy: req.user.fullName
        });
        logAudit({ actorId: req.user.id, actorRole: req.user.role, action: "GENERATE_RGPV_PYQ_PDF", entityType: "rgpv_pyq_pdfs", entityId: result.pdfRecord?.id });
        return res.status(201).json({ success: true, ...result });
    } catch (err) {
        return next(err);
    }
});

router.post("/rgpv/pyqs/pdfs/upload", requireRoles("faculty", "admin"), (req, res) => {
    try {
        const b = req.body || {};
        const pdfRecord = saveUploadedPyqPdf({
            branch: b.branch,
            semester: b.semester,
            subjectCode: b.subjectCode,
            subjectName: b.subjectName,
            examYear: b.examYear,
            examSession: b.examSession,
            title: b.title,
            fileBase64: b.fileBase64,
            uploadedBy: req.user.fullName
        });
        logAudit({ actorId: req.user.id, actorRole: req.user.role, action: "UPLOAD_RGPV_PYQ_PDF", entityType: "rgpv_pyq_pdfs", entityId: pdfRecord?.id });
        return res.status(201).json({ success: true, message: "PYQ PDF uploaded to archive.", pdfRecord });
    } catch (err) {
        return res.status(400).json({ success: false, error: err.message });
    }
});

router.get("/rgpv/pyqs/pdfs/:id/download", (req, res) => {
    const includeAnswers = req.query.solutions === "1" || req.query.solutions === "true";
    const inline = req.query.inline === "1" || req.query.inline === "true";
    const file = getPyqPdfBinaryById(req.params.id, { includeAnswers });
    if (!file) {
        return res.status(404).json({ success: false, error: "Question paper PDF not found." });
    }

    res.setHeader("Content-Type", "application/pdf");
    res.setHeader("Content-Disposition", `${inline ? "inline" : "attachment"}; filename="${file.filename}"`);
    res.setHeader("Cache-Control", "no-store");
    return res.send(file.buffer);
});

router.delete("/rgpv/pyqs/pdfs/:id", requireRoles("faculty", "admin"), (req, res) => {
    const db = getDb();
    const row = db.prepare("SELECT id FROM rgpv_pyq_pdfs WHERE id = ?").get(req.params.id);
    if (!row) return res.status(404).json({ success: false, error: "PDF record not found." });
    db.prepare("DELETE FROM rgpv_pyq_pdfs WHERE id = ?").run(req.params.id);
    return res.json({ success: true, message: "PYQ PDF removed." });
});

router.get("/:id", (req, res) => {
    const db = getDb();
    const row = db.prepare("SELECT * FROM notices WHERE id = ?").get(req.params.id);
    if (!row) {
        return res.status(404).json({ success: false, error: "Notice not found." });
    }
    const bookmarked = Boolean(
        db.prepare("SELECT 1 FROM notice_bookmarks WHERE user_id = ? AND notice_id = ?").get(req.user.id, row.id)
    );
    return res.json({
        success: true,
        notice: {
            ...row,
            isVerified: Boolean(row.is_verified),
            isPinned: Boolean(row.is_pinned),
            isBookmarked: bookmarked
        }
    });
});

router.post("/:id/bookmark", (req, res) => {
    const db = getDb();
    const notice = db.prepare("SELECT id FROM notices WHERE id = ?").get(req.params.id);
    if (!notice) {
        return res.status(404).json({ success: false, error: "Notice not found." });
    }

    const existing = db
        .prepare("SELECT 1 FROM notice_bookmarks WHERE user_id = ? AND notice_id = ?")
        .get(req.user.id, notice.id);

    if (existing) {
        db.prepare("DELETE FROM notice_bookmarks WHERE user_id = ? AND notice_id = ?").run(req.user.id, notice.id);
        return res.json({ success: true, bookmarked: false });
    }

    db.prepare("INSERT INTO notice_bookmarks (user_id, notice_id, created_at) VALUES (?, ?, ?)").run(
        req.user.id,
        notice.id,
        new Date().toISOString()
    );
    return res.json({ success: true, bookmarked: true });
});

router.post("/", requireRoles("faculty", "admin"), (req, res) => {
    const {
        title,
        category,
        institution = "Campus",
        semester = "All",
        priority = "High",
        sourceLabel,
        sourceUrl = "",
        department,
        body,
        isPinned = false
    } = req.body || {};

    if (!title || !category || !body) {
        return res.status(400).json({ success: false, error: "Title, category, and body are required." });
    }

    const db = getDb();
    const id = `not-${crypto.randomUUID().slice(0, 8)}`;
    const now = new Date().toISOString();
    const publishedDate = now.slice(0, 10);

    db.prepare(`
        INSERT INTO notices (
            id, title, category, institution, semester, priority, source_label, source_url,
            is_verified, is_pinned, published_date, department, body, created_by, created_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, 1, ?, ?, ?, ?, ?, ?)
    `).run(
        id,
        title.trim(),
        category.trim(),
        String(institution).trim(),
        String(semester).trim(),
        String(priority).trim(),
        (sourceLabel || `Verified by ${req.user.fullName}`).trim(),
        sourceUrl.trim(),
        isPinned ? 1 : 0,
        publishedDate,
        (department || req.user.department || "Administration").trim(),
        body.trim(),
        req.user.id,
        now
    );

    broadcastNotification({
        roles: ["student", "faculty", "club_leader", "librarian"],
        category: "notice",
        entityId: id,
        type: "notice",
        title: `[${String(institution).trim()}] ${category.trim()} Notice`,
        message: title.trim(),
        linkSection: "notices"
    });

    logAudit({ actorId: req.user.id, actorRole: req.user.role, action: "PUBLISH_NOTICE", entityType: "notice", entityId: id });
    return res.status(201).json({ success: true, message: "Notice published and broadcast to student alerts.", id });
});

router.put("/:id", requireRoles("faculty", "admin"), (req, res) => {
    const db = getDb();
    const existing = db.prepare("SELECT * FROM notices WHERE id = ?").get(req.params.id);
    if (!existing) {
        return res.status(404).json({ success: false, error: "Notice not found." });
    }
    const b = req.body || {};
    db.prepare(`
        UPDATE notices SET
            title = ?,
            category = ?,
            institution = ?,
            semester = ?,
            priority = ?,
            source_label = ?,
            source_url = ?,
            department = ?,
            body = ?,
            is_pinned = ?
        WHERE id = ?
    `).run(
        typeof b.title === "string" && b.title.trim() ? b.title.trim() : existing.title,
        typeof b.category === "string" && b.category.trim() ? b.category.trim() : existing.category,
        typeof b.institution === "string" && b.institution.trim() ? b.institution.trim() : existing.institution,
        typeof b.semester === "string" && b.semester.trim() ? b.semester.trim() : existing.semester,
        typeof b.priority === "string" && b.priority.trim() ? b.priority.trim() : existing.priority,
        typeof b.sourceLabel === "string" && b.sourceLabel.trim() ? b.sourceLabel.trim() : existing.source_label,
        typeof b.sourceUrl === "string" ? b.sourceUrl.trim() : existing.source_url,
        typeof b.department === "string" && b.department.trim() ? b.department.trim() : existing.department,
        typeof b.body === "string" && b.body.trim() ? b.body.trim() : existing.body,
        b.isPinned !== undefined ? (b.isPinned ? 1 : 0) : existing.is_pinned,
        existing.id
    );
    logAudit({ actorId: req.user.id, actorRole: req.user.role, action: "UPDATE_NOTICE", entityType: "notice", entityId: existing.id });
    return res.json({ success: true, message: "Notice updated." });
});

router.delete("/:id", requireRoles("admin", "faculty"), (req, res) => {
    const db = getDb();
    const existing = db.prepare("SELECT id, created_by FROM notices WHERE id = ?").get(req.params.id);
    if (!existing) {
        return res.status(404).json({ success: false, error: "Notice not found." });
    }
    if (req.user.role !== "admin" && existing.created_by !== req.user.id) {
        return res.status(403).json({ success: false, error: "Only administrators or the publishing faculty member can delete this notice." });
    }
    db.prepare("DELETE FROM notices WHERE id = ?").run(req.params.id);
    logAudit({ actorId: req.user.id, actorRole: req.user.role, action: "DELETE_NOTICE", entityType: "notice", entityId: req.params.id });
    return res.json({ success: true, message: "Notice deleted." });
});

export default router;
