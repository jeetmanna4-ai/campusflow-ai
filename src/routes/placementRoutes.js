import express from "express";
import { getDb } from "../db/database.js";
import { requireAuthApi, requireRoles } from "../middleware/auth.js";
import { logAudit } from "../services/auditService.js";
import { createNotification } from "../services/notificationService.js";
import {
    createAlumniMember,
    createPlacementRecord,
    getPlacementAndAlumniData
} from "../services/placementService.js";

const router = express.Router();
router.use(requireAuthApi);

router.get("/", (req, res) => {
    const data = getPlacementAndAlumniData({
        q: req.query.q || "",
        branch: req.query.branch || "All",
        year: req.query.year || "All",
        driveType: req.query.driveType || "All",
        mentorshipOnly: req.query.mentorshipOnly === "true"
    });
    res.json({ success: true, ...data });
});

router.post("/records", requireRoles("faculty", "admin"), (req, res) => {
    const { studentName, companyName, roleTitle, branch } = req.body || {};
    if (!studentName || !companyName || !roleTitle || !branch) {
        return res.status(400).json({ success: false, error: "Student name, branch, company, and role are required." });
    }
    const id = createPlacementRecord(req.body);
    logAudit({ actorId: req.user.id, actorRole: req.user.role, action: "ADD_PLACEMENT_RECORD", entityType: "placement_records", entityId: id });
    res.status(201).json({ success: true, id, message: "Placement record added to JNCT Placement Cell." });
});

router.delete("/records/:id", requireRoles("faculty", "admin"), (req, res) => {
    const db = getDb();
    const row = db.prepare("SELECT id FROM placement_records WHERE id = ?").get(req.params.id);
    if (!row) return res.status(404).json({ success: false, error: "Placement record not found." });
    db.prepare("DELETE FROM placement_records WHERE id = ?").run(req.params.id);
    logAudit({ actorId: req.user.id, actorRole: req.user.role, action: "DELETE_PLACEMENT_RECORD", entityType: "placement_records", entityId: req.params.id });
    res.json({ success: true, message: "Placement record deleted." });
});

router.post("/alumni", requireRoles("faculty", "admin"), (req, res) => {
    const { fullName, graduationYear, branch, currentCompany, designation } = req.body || {};
    if (!fullName || !graduationYear || !branch || !currentCompany || !designation) {
        return res.status(400).json({ success: false, error: "Name, graduation year, branch, company, and designation are required." });
    }
    const id = createAlumniMember(req.body);
    logAudit({ actorId: req.user.id, actorRole: req.user.role, action: "ADD_ALUMNI_MEMBER", entityType: "alumni_members", entityId: id });
    res.status(201).json({ success: true, id, message: "Alumni member added to JNCT Alumni Network." });
});

router.delete("/alumni/:id", requireRoles("faculty", "admin"), (req, res) => {
    const db = getDb();
    const row = db.prepare("SELECT id FROM alumni_members WHERE id = ?").get(req.params.id);
    if (!row) return res.status(404).json({ success: false, error: "Alumni profile not found." });
    db.prepare("DELETE FROM alumni_members WHERE id = ?").run(req.params.id);
    logAudit({ actorId: req.user.id, actorRole: req.user.role, action: "DELETE_ALUMNI_MEMBER", entityType: "alumni_members", entityId: req.params.id });
    res.json({ success: true, message: "Alumni member removed." });
});

router.post("/alumni/:id/request-mentorship", (req, res) => {
    const db = getDb();
    const alumni = db.prepare("SELECT * FROM alumni_members WHERE id = ?").get(req.params.id);
    if (!alumni) return res.status(404).json({ success: false, error: "Alumni mentor not found." });

    const topic = String(req.body?.topic || "Career & Interview Guidance").trim();
    createNotification({
        userId: req.user.id,
        category: "academic",
        entityId: alumni.id,
        type: "mentorship",
        title: `Alumni Mentorship Request Sent: ${alumni.full_name}`,
        message: `Your request regarding "${topic}" with ${alumni.full_name} (${alumni.current_company}) has been logged with the JNCT Alumni Cell.`,
        linkSection: "placement"
    });
    logAudit({ actorId: req.user.id, actorRole: req.user.role, action: "REQUEST_ALUMNI_MENTORSHIP", entityType: "alumni_members", entityId: alumni.id, details: { topic } });
    res.json({ success: true, message: `Mentorship request registered for ${alumni.full_name} via JNCT Alumni Cell.` });
});

export default router;
