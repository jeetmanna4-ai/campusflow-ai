import express from "express";
import crypto from "crypto";
import { getDb } from "../db/database.js";
import { requireAuthApi, requireRoles } from "../middleware/auth.js";
import { logAudit } from "../services/auditService.js";
import { createNotification } from "../services/notificationService.js";

const router = express.Router();
router.use(requireAuthApi);

// ---------- CLUBS & LEADERS ----------

router.get("/clubs", (req, res) => {
    const db = getDb();
    const q = typeof req.query.q === "string" ? req.query.q.trim().toLowerCase() : "";
    const category = typeof req.query.category === "string" ? req.query.category.trim() : "";

    const clubs = db.prepare("SELECT * FROM clubs ORDER BY name ASC").all();
    const memberships = db.prepare("SELECT * FROM club_memberships WHERE user_id = ?").all(req.user.id);
    const membershipMap = new Map(memberships.map((m) => [m.club_id, m.status]));

    const memberCounts = new Map(
        db
            .prepare("SELECT club_id, COUNT(*) AS cnt FROM club_memberships WHERE status = 'Approved' GROUP BY club_id")
            .all()
            .map((r) => [r.club_id, r.cnt])
    );

    const events = db.prepare("SELECT * FROM club_events ORDER BY event_date ASC").all();

    const mapped = clubs
        .map((c) => ({
            ...c,
            approvedMembers: memberCounts.get(c.id) || 0,
            myMembershipStatus: membershipMap.get(c.id) || "None",
            events: events.filter((e) => e.club_id === c.id)
        }))
        .filter((c) => {
            if (category && category !== "All" && c.category !== category) return false;
            if (q) {
                const hay = `${c.name} ${c.category} ${c.description} ${c.president_name} ${c.faculty_coordinator}`.toLowerCase();
                if (!hay.includes(q)) return false;
            }
            return true;
        });

    res.json({
        success: true,
        categories: ["All", ...new Set(clubs.map((c) => c.category))],
        clubs: mapped
    });
});

router.post("/clubs/:id/join", (req, res) => {
    const db = getDb();
    const club = db.prepare("SELECT * FROM clubs WHERE id = ?").get(req.params.id);
    if (!club) {
        return res.status(404).json({ success: false, error: "Club not found." });
    }

    const existing = db.prepare("SELECT status FROM club_memberships WHERE club_id = ? AND user_id = ?").get(club.id, req.user.id);
    if (existing) {
        return res.status(409).json({ success: false, error: `Membership status is already: ${existing.status}.` });
    }

    db.prepare("INSERT INTO club_memberships (club_id, user_id, status, requested_at) VALUES (?, ?, 'Pending', ?)").run(
        club.id,
        req.user.id,
        new Date().toISOString()
    );

    if (club.leader_user_id) {
        createNotification({
            userId: club.leader_user_id,
            type: "club",
            title: `New Club Request: ${club.name}`,
            message: `${req.user.fullName} (${req.user.department}) requested to join ${club.name}.`,
            linkSection: "clubs"
        });
    }

    return res.status(201).json({ success: true, message: `Joining request sent to ${club.name}.` });
});

router.delete("/clubs/:id/join", (req, res) => {
    const db = getDb();
    const club = db.prepare("SELECT id, name FROM clubs WHERE id = ?").get(req.params.id);
    if (!club) {
        return res.status(404).json({ success: false, error: "Club not found." });
    }

    const existing = db
        .prepare("SELECT status FROM club_memberships WHERE club_id = ? AND user_id = ?")
        .get(club.id, req.user.id);
    if (!existing) {
        return res.status(404).json({ success: false, error: "No joining application found for this club." });
    }
    if (existing.status !== "Pending") {
        return res.status(409).json({
            success: false,
            error: `Cannot cancel because application status is already: ${existing.status}.`
        });
    }

    db.prepare("DELETE FROM club_memberships WHERE club_id = ? AND user_id = ? AND status = 'Pending'").run(
        club.id,
        req.user.id
    );

    logAudit({
        actorId: req.user.id,
        actorRole: req.user.role,
        action: "CLUB_JOIN_CANCELLED",
        entityType: "club_membership",
        entityId: `${club.id}:${req.user.id}`
    });

    return res.json({ success: true, message: `Joining application cancelled for ${club.name}.` });
});

router.get("/clubs/leader/requests", requireRoles("club_leader", "admin"), (_req, res) => {
    const db = getDb();
    const rows = db
        .prepare(`
            SELECT m.*, c.name AS club_name, u.full_name, u.student_id, u.department, u.semester, u.email
            FROM club_memberships m
            JOIN clubs c ON c.id = m.club_id
            JOIN users u ON u.id = m.user_id
            ORDER BY m.requested_at DESC
        `)
        .all();

    res.json({ success: true, requests: rows });
});

router.patch("/clubs/:clubId/members/:userId", requireRoles("club_leader", "admin"), (req, res) => {
    const { status } = req.body || {};
    if (!["Approved", "Rejected"].includes(status)) {
        return res.status(400).json({ success: false, error: "status must be Approved or Rejected." });
    }

    const db = getDb();
    const resUpd = db
        .prepare("UPDATE club_memberships SET status = ? WHERE club_id = ? AND user_id = ?")
        .run(status, req.params.clubId, req.params.userId);

    if (resUpd.changes === 0) {
        return res.status(404).json({ success: false, error: "Membership request not found." });
    }

    const club = db.prepare("SELECT name FROM clubs WHERE id = ?").get(req.params.clubId);
    createNotification({
        userId: req.params.userId,
        type: "club",
        title: `Club Membership ${status}`,
        message: `Your membership request for ${club?.name || "club"} was ${status.toLowerCase()}.`,
        linkSection: "clubs"
    });

    logAudit({
        actorId: req.user.id,
        actorRole: req.user.role,
        action: `CLUB_MEMBER_${status.toUpperCase()}`,
        entityType: "club_membership",
        entityId: `${req.params.clubId}:${req.params.userId}`
    });

    return res.json({ success: true, message: `Membership marked ${status}.` });
});

router.post("/clubs/:clubId/events", requireRoles("club_leader", "admin"), (req, res) => {
    const { title, eventDate, venue, description } = req.body || {};
    if (!title || !eventDate || !venue || !description) {
        return res.status(400).json({ success: false, error: "Title, event date, venue, and description are required." });
    }

    const db = getDb();
    const club = db.prepare("SELECT id, name FROM clubs WHERE id = ?").get(req.params.clubId);
    if (!club) {
        return res.status(404).json({ success: false, error: "Club not found." });
    }

    const id = `ce-${crypto.randomUUID().slice(0, 8)}`;
    db.prepare(`
        INSERT INTO club_events (id, club_id, title, event_date, venue, description, created_by, created_at)
        VALUES (?, ?, ?, ?, ?, ?, ?, ?)
    `).run(id, club.id, title.trim(), eventDate.trim(), venue.trim(), description.trim(), req.user.id, new Date().toISOString());

    const members = db
        .prepare("SELECT user_id FROM club_memberships WHERE club_id = ? AND status = 'Approved'")
        .all(club.id);
    for (const m of members) {
        createNotification({
            userId: m.user_id,
            type: "club",
            title: `${club.name}: ${title.trim()}`,
            message: `Event on ${eventDate.trim()} at ${venue.trim()}.`,
            linkSection: "clubs"
        });
    }

    return res.status(201).json({ success: true, message: "Club event published.", id });
});

// ---------- FACULTY DIRECTORY ----------

router.get("/faculty", (req, res) => {
    const db = getDb();
    const q = typeof req.query.q === "string" ? req.query.q.trim().toLowerCase() : "";
    const department = typeof req.query.department === "string" ? req.query.department.trim() : "";
    const branch = typeof req.query.branch === "string" ? req.query.branch.trim() : "";
    const designation = typeof req.query.designation === "string" ? req.query.designation.trim() : "";

    const rows = db.prepare("SELECT * FROM faculty_directory ORDER BY branch ASC, full_name ASC").all();
    const mapped = rows
        .map((f) => ({
            ...f,
            subjects: JSON.parse(f.subjects_json || "[]")
        }))
        .filter((f) => {
            if (department && department !== "All" && f.department !== department) return false;
            if (branch && branch !== "All" && f.branch !== branch) return false;
            if (designation && designation !== "All" && f.designation !== designation) return false;
            if (q) {
                const hay = `${f.full_name} ${f.designation} ${f.department} ${f.branch} ${f.subjects.join(" ")} ${f.expertise} ${f.work_responsibility || ""} ${f.brief_bio || ""} ${f.research_interests}`.toLowerCase();
                if (!hay.includes(q)) return false;
            }
            return true;
        });

    res.json({
        success: true,
        totalCount: rows.length,
        departments: ["All", ...new Set(rows.map((r) => r.department))],
        branches: ["All", ...new Set(rows.map((r) => r.branch))],
        designations: ["All", ...new Set(rows.map((r) => r.designation))],
        faculty: mapped
    });
});

router.get("/faculty/:id", (req, res) => {
    const db = getDb();
    const f = db.prepare("SELECT * FROM faculty_directory WHERE id = ?").get(req.params.id);
    if (!f) {
        return res.status(404).json({ success: false, error: "Faculty record not found." });
    }
    return res.json({
        success: true,
        faculty: { ...f, subjects: JSON.parse(f.subjects_json || "[]") }
    });
});

router.post("/faculty", requireRoles("faculty", "admin"), (req, res) => {
    const f = req.body || {};
    if (!f.fullName || !f.designation || !f.department || !f.branch) {
        return res.status(400).json({ success: false, error: "Full name, designation, department, and branch are required." });
    }

    const subjects = Array.isArray(f.subjects)
        ? f.subjects
        : String(f.subjects || "").split(",").map((s) => s.trim()).filter(Boolean);

    const db = getDb();
    const id = `fac-${crypto.randomUUID().slice(0, 8)}`;
    const now = new Date().toISOString();

    db.prepare(`
        INSERT INTO faculty_directory (
            id, full_name, designation, department, branch, subjects_json,
            qualifications, experience_years, expertise, work_responsibility, brief_bio,
            research_interests, office_location, consultation_hours, contact_info,
            data_source, updated_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'Authorized Staff Entry', ?)
    `).run(
        id,
        f.fullName.trim(),
        f.designation.trim(),
        f.department.trim(),
        f.branch.trim(),
        JSON.stringify(subjects),
        (f.qualifications || "Verified by Administration").trim(),
        Math.max(0, Number(f.experienceYears) || 5),
        (f.expertise || "Academic Instruction").trim(),
        (f.workResponsibility || "Teaches core engineering courses, guides student projects, and manages departmental labs.").trim(),
        (f.briefBio || `${f.designation.trim()} in ${f.department.trim()} teaching ${subjects.join(", ")}.`).trim(),
        (f.researchInterests || "").trim(),
        (f.officeLocation || "Faculty Wing").trim(),
        (f.consultationHours || "By Appointment").trim(),
        (f.contactInfo || "Departmental Desk").trim(),
        now
    );

    logAudit({ actorId: req.user.id, actorRole: req.user.role, action: "ADD_FACULTY", entityType: "faculty", entityId: id });
    return res.status(201).json({ success: true, message: "Faculty record saved.", id });
});

router.put("/faculty/:id", requireRoles("faculty", "admin"), (req, res) => {
    const db = getDb();
    const existing = db.prepare("SELECT * FROM faculty_directory WHERE id = ?").get(req.params.id);
    if (!existing) {
        return res.status(404).json({ success: false, error: "Faculty record not found." });
    }

    const f = req.body || {};
    const subjects = f.subjects !== undefined
        ? (Array.isArray(f.subjects) ? f.subjects : String(f.subjects).split(",").map((s) => s.trim()).filter(Boolean))
        : JSON.parse(existing.subjects_json || "[]");

    db.prepare(`
        UPDATE faculty_directory SET
            full_name = ?,
            designation = ?,
            department = ?,
            branch = ?,
            subjects_json = ?,
            qualifications = ?,
            experience_years = ?,
            expertise = ?,
            work_responsibility = ?,
            brief_bio = ?,
            research_interests = ?,
            office_location = ?,
            consultation_hours = ?,
            contact_info = ?,
            data_source = 'Authorized Staff Entry',
            updated_at = ?
        WHERE id = ?
    `).run(
        f.fullName?.trim() || existing.full_name,
        f.designation?.trim() || existing.designation,
        f.department?.trim() || existing.department,
        f.branch?.trim() || existing.branch,
        JSON.stringify(subjects),
        f.qualifications?.trim() ?? existing.qualifications,
        f.experienceYears !== undefined ? Math.max(0, Number(f.experienceYears) || 0) : (existing.experience_years ?? 5),
        f.expertise?.trim() ?? existing.expertise,
        f.workResponsibility?.trim() ?? existing.work_responsibility ?? "",
        f.briefBio?.trim() ?? existing.brief_bio ?? "",
        f.researchInterests?.trim() ?? existing.research_interests,
        f.officeLocation?.trim() ?? existing.office_location,
        f.consultationHours?.trim() ?? existing.consultation_hours,
        f.contactInfo?.trim() ?? existing.contact_info,
        new Date().toISOString(),
        existing.id
    );

    logAudit({ actorId: req.user.id, actorRole: req.user.role, action: "UPDATE_FACULTY", entityType: "faculty", entityId: existing.id });
    return res.json({ success: true, message: "Faculty profile updated." });
});

export default router;
