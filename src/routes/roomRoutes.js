import express from "express";
import crypto from "crypto";
import { getDb } from "../db/database.js";
import { requireAuthApi, requireRoles } from "../middleware/auth.js";
import { logAudit } from "../services/auditService.js";

const router = express.Router();

const VALID_STATUSES = ["Available", "Occupied", "Scheduled", "Information Unavailable"];
const VALID_SOURCES = ["Institutional Timetable", "Staff Update", "Occupancy Sensor Feed", "Information Unavailable"];

function parseJsonArr(val) {
    try {
        const parsed = JSON.parse(val || "[]");
        return Array.isArray(parsed) ? parsed : [];
    } catch {
        return [];
    }
}

function mapBuilding(row, roomCounts) {
    const counts = roomCounts.get(row.id) || { total: 0, available: 0, occupied: 0, scheduled: 0 };
    return {
        id: row.id,
        code: row.code,
        name: row.name,
        category: row.category,
        department: row.department || "General Campus",
        officeInfo: row.office_info || "Ground Floor Reception",
        floorsCount: row.floors_count,
        gridX: row.grid_x,
        gridY: row.grid_y,
        width: row.width,
        depth: row.depth,
        height: row.height,
        description: row.description,
        facilities: parseJsonArr(row.facilities_json),
        accessibility: row.accessibility,
        isVerifiedLayout: Boolean(row.is_verified_layout),
        updatedAt: row.updated_at,
        roomCounts: counts
    };
}

function mapRoom(row, attendanceByRoom = new Map()) {
    const status = row.status === "Data Unavailable" ? "Information Unavailable" : row.status;
    const liveStatus = row.live_occupancy_status === "Data Unavailable" ? "Information Unavailable" : (row.live_occupancy_status || "Information Unavailable");
    const attPresent = attendanceByRoom.get(row.code);

    return {
        id: row.id,
        buildingId: row.building_id || "",
        code: row.code,
        name: row.name,
        block: row.block,
        floor: row.floor,
        roomType: row.room_type,
        department: row.department || "General",
        purpose: row.purpose || `${row.room_type} — ${row.department || "Campus"}`,
        operatingHours: row.operating_hours || "Information not yet updated",
        verificationStatus: row.verification_status || "Estimated",
        capacity: row.capacity,
        status,
        timetableStatus: row.timetable_status || "Timetable Pending",
        liveOccupancyStatus: liveStatus,
        occupancyCount: row.occupancy_count,
        attendancePresentCount: attPresent !== undefined ? attPresent : null,
        dataSource: row.data_source === "Awaiting Live Feed" ? "Information Unavailable" : row.data_source,
        currentSchedule: row.current_schedule,
        nextAvailableSlot: row.next_available_slot,
        equipment: parseJsonArr(row.equipment_json),
        facilities: parseJsonArr(row.facilities_json),
        updatedBy: row.updated_by,
        updatedAt: row.updated_at
    };
}

router.get("/", requireAuthApi, (req, res) => {
    const db = getDb();
    const q = typeof req.query.q === "string" ? req.query.q.trim().toLowerCase() : "";
    const block = typeof req.query.block === "string" ? req.query.block.trim() : "";
    const buildingId = typeof req.query.buildingId === "string" ? req.query.buildingId.trim() : "";
    const floor = typeof req.query.floor === "string" ? req.query.floor.trim() : "";
    const status = typeof req.query.status === "string" ? req.query.status.trim() : "";
    const roomType = typeof req.query.roomType === "string" ? req.query.roomType.trim() : "";

    const today = new Date().toISOString().slice(0, 10);
    const attRows = db
        .prepare(`
            SELECT cs.room_code, COUNT(DISTINCT ca.user_id) AS present_cnt
            FROM class_sessions cs
            JOIN class_attendance ca ON ca.session_id = cs.id
            WHERE ca.attendance_date = ? AND ca.status = 'Present'
            GROUP BY cs.room_code
        `)
        .all(today);
    const attendanceByRoom = new Map(attRows.map((a) => [a.room_code, Number(a.present_cnt || 0)]));

    const allRooms = db.prepare("SELECT * FROM campus_rooms ORDER BY block, floor, code").all().map((r) => mapRoom(r, attendanceByRoom));
    const allBuildingRows = db.prepare("SELECT * FROM campus_buildings ORDER BY code ASC").all();

    const roomCounts = new Map();
    for (const r of allRooms) {
        if (!roomCounts.has(r.buildingId)) {
            roomCounts.set(r.buildingId, { total: 0, available: 0, occupied: 0, scheduled: 0 });
        }
        const c = roomCounts.get(r.buildingId);
        c.total += 1;
        if (r.status === "Available") c.available += 1;
        if (r.status === "Occupied") c.occupied += 1;
        if (r.status === "Scheduled") c.scheduled += 1;
    }

    const buildings = allBuildingRows.map((b) => mapBuilding(b, roomCounts));

    const filtered = allRooms.filter((r) => {
        if (buildingId && buildingId !== "All" && r.buildingId !== buildingId) return false;
        if (block && block !== "All" && r.block !== block) return false;
        if (floor && floor !== "All" && r.floor !== floor) return false;
        if (status && status !== "All" && r.status !== status) return false;
        if (roomType && roomType !== "All" && r.roomType !== roomType) return false;
        if (q) {
            const hay = `${r.code} ${r.name} ${r.block} ${r.floor} ${r.roomType} ${r.department} ${r.currentSchedule} ${r.equipment.join(" ")} ${r.facilities.join(" ")}`.toLowerCase();
            if (!hay.includes(q)) return false;
        }
        return true;
    });

    const summary = {
        total: allRooms.length,
        available: allRooms.filter((r) => r.status === "Available").length,
        occupied: allRooms.filter((r) => r.status === "Occupied").length,
        scheduled: allRooms.filter((r) => r.status === "Scheduled").length,
        unavailable: allRooms.filter((r) => r.status === "Information Unavailable").length
    };

    res.json({
        success: true,
        transparencyNotice:
            "Editable campus satellite map ready for verified JNCT/LNCT coordinates and authorized imagery. Timetable status and live occupancy are tracked separately without invented counts.",
        buildings,
        blocks: ["All", ...new Set(allRooms.map((r) => r.block))],
        floors: ["All", ...new Set(allRooms.map((r) => r.floor))],
        roomTypes: ["All", ...new Set(allRooms.map((r) => r.roomType))],
        statuses: ["All", ...VALID_STATUSES],
        summary,
        rooms: filtered
    });
});

router.post("/", requireAuthApi, requireRoles("admin", "faculty"), (req, res) => {
    const b = req.body || {};
    if (!b.buildingId || !b.code || !b.name || !b.floor || !b.roomType) {
        return res.status(400).json({ success: false, error: "buildingId, code, name, floor, and roomType are required." });
    }

    const db = getDb();
    const building = db.prepare("SELECT * FROM campus_buildings WHERE id = ?").get(b.buildingId);
    if (!building) {
        return res.status(404).json({ success: false, error: "Selected building not found." });
    }

    const id = `rm-${crypto.randomUUID().slice(0, 8)}`;
    const status = VALID_STATUSES.includes(b.status) ? b.status : "Information Unavailable";
    const equip = Array.isArray(b.equipment)
        ? b.equipment
        : String(b.equipment || "").split(",").map((s) => s.trim()).filter(Boolean);
    const facs = Array.isArray(b.facilities)
        ? b.facilities
        : String(b.facilities || "").split(",").map((s) => s.trim()).filter(Boolean);
    const now = new Date().toISOString();

    db.prepare(`
        INSERT INTO campus_rooms (
            id, building_id, code, name, block, floor, room_type, department, capacity, status,
            timetable_status, live_occupancy_status, occupancy_count, data_source,
            current_schedule, next_available_slot, equipment_json, facilities_json,
            map_x, map_y, updated_by, updated_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, NULL, ?, ?, ?, ?, ?, 50, 50, ?, ?)
    `).run(
        id,
        building.id,
        b.code.trim().toUpperCase(),
        b.name.trim(),
        building.name,
        b.floor.trim(),
        b.roomType.trim(),
        (b.department || building.department || "General").trim(),
        Math.max(1, Number(b.capacity) || 40),
        status,
        (b.timetableStatus || (status === "Scheduled" ? "Scheduled Activity" : "Timetable Pending")).trim(),
        status === "Occupied" || status === "Available" ? status : "Information Unavailable",
        "Staff Update",
        (b.currentSchedule || "Awaiting timetable entry").trim(),
        (b.nextAvailableSlot || "Check departmental schedule").trim(),
        JSON.stringify(equip),
        JSON.stringify(facs),
        req.user.fullName,
        now
    );

    logAudit({ actorId: req.user.id, actorRole: req.user.role, action: "ADD_CAMPUS_ROOM", entityType: "campus_room", entityId: id });
    return res.status(201).json({ success: true, message: `Added room ${b.code.trim().toUpperCase()}.`, id });
});

router.patch("/:id", requireAuthApi, requireRoles("faculty", "admin"), (req, res) => {
    const db = getDb();
    const room = db.prepare("SELECT * FROM campus_rooms WHERE id = ?").get(req.params.id);
    if (!room) {
        return res.status(404).json({ success: false, error: "Room not found." });
    }

    const {
        status,
        occupancyCount,
        capacity,
        operatingHours,
        purpose,
        verificationStatus,
        timetableStatus,
        liveOccupancyStatus,
        currentSchedule,
        nextAvailableSlot,
        dataSource
    } = req.body || {};

    if (status !== undefined && !VALID_STATUSES.includes(status)) {
        return res.status(400).json({ success: false, error: `Invalid status. Allowed: ${VALID_STATUSES.join(", ")}` });
    }

    const nextCapacity = capacity !== undefined && Number(capacity) > 0 ? Math.trunc(Number(capacity)) : room.capacity;

    let cleanOccupancy = room.occupancy_count;
    if (occupancyCount !== undefined) {
        if (occupancyCount === null || occupancyCount === "") {
            cleanOccupancy = null;
        } else {
            const parsed = Number(occupancyCount);
            if (!Number.isInteger(parsed) || parsed < 0 || parsed > nextCapacity * 2) {
                return res.status(400).json({ success: false, error: "Occupancy count must be a valid non-negative integer." });
            }
            cleanOccupancy = parsed;
        }
    }

    const nextStatus = status ?? room.status;
    const nextLiveStatus = liveOccupancyStatus && VALID_STATUSES.includes(liveOccupancyStatus)
        ? liveOccupancyStatus
        : nextStatus === "Occupied" || nextStatus === "Available"
            ? nextStatus
            : "Information Unavailable";
    const cleanSource = VALID_SOURCES.includes(dataSource) ? dataSource : "Staff Update";
    const now = new Date().toISOString();

    db.prepare(`
        UPDATE campus_rooms SET
            status = ?,
            capacity = ?,
            operating_hours = ?,
            purpose = ?,
            verification_status = ?,
            timetable_status = ?,
            live_occupancy_status = ?,
            occupancy_count = ?,
            current_schedule = ?,
            next_available_slot = ?,
            data_source = ?,
            updated_by = ?,
            updated_at = ?
        WHERE id = ?
    `).run(
        nextStatus,
        nextCapacity,
        typeof operatingHours === "string" && operatingHours.trim() ? operatingHours.trim() : room.operating_hours,
        typeof purpose === "string" && purpose.trim() ? purpose.trim() : room.purpose,
        typeof verificationStatus === "string" && verificationStatus.trim() ? verificationStatus.trim() : "Verified",
        typeof timetableStatus === "string" && timetableStatus.trim() ? timetableStatus.trim() : room.timetable_status,
        nextLiveStatus,
        cleanOccupancy,
        typeof currentSchedule === "string" ? currentSchedule.trim() : room.current_schedule,
        typeof nextAvailableSlot === "string" ? nextAvailableSlot.trim() : room.next_available_slot,
        cleanSource,
        req.user.fullName,
        now,
        room.id
    );

    const updated = mapRoom(db.prepare("SELECT * FROM campus_rooms WHERE id = ?").get(room.id));
    logAudit({
        actorId: req.user.id,
        actorRole: req.user.role,
        action: "UPDATE_ROOM_STATUS",
        entityType: "campus_room",
        entityId: room.id,
        details: { code: room.code, status: updated.status, occupancyCount: updated.occupancyCount, dataSource: cleanSource }
    });

    return res.json({
        success: true,
        message: `Updated ${updated.code} (${updated.status}).`,
        room: updated
    });
});

router.post("/buildings", requireAuthApi, requireRoles("admin"), (req, res) => {
    const b = req.body || {};
    if (!b.code || !b.name || !b.category) {
        return res.status(400).json({ success: false, error: "Building code, name, and category are required." });
    }

    const db = getDb();
    const id = `bld-${crypto.randomUUID().slice(0, 8)}`;
    const facs = Array.isArray(b.facilities)
        ? b.facilities
        : String(b.facilities || "").split(",").map((s) => s.trim()).filter(Boolean);
    const now = new Date().toISOString();

    db.prepare(`
        INSERT INTO campus_buildings (
            id, code, name, category, department, office_info, floors_count, grid_x, grid_y,
            width, depth, height, description, facilities_json, accessibility, is_verified_layout, updated_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 40, ?, ?, ?, ?, ?)
    `).run(
        id,
        b.code.trim().toUpperCase(),
        b.name.trim(),
        b.category.trim(),
        (b.department || "General Campus").trim(),
        (b.officeInfo || "Ground Floor Reception").trim(),
        Math.max(1, Math.min(12, Number(b.floorsCount) || 2)),
        Math.max(2, Math.min(88, Number(b.gridX) || 10)),
        Math.max(2, Math.min(86, Number(b.gridY) || 10)),
        Math.max(70, Math.min(260, Number(b.width) || 125)),
        Math.max(46, Math.min(150, Number(b.depth) || 72)),
        (b.description || "Campus building block.").trim(),
        JSON.stringify(facs),
        (b.accessibility || "Accessible entrance").trim(),
        b.isVerifiedLayout ? 1 : 0,
        now
    );

    logAudit({ actorId: req.user.id, actorRole: req.user.role, action: "ADD_BUILDING", entityType: "campus_building", entityId: id });
    return res.status(201).json({ success: true, message: `Added building ${b.code.trim().toUpperCase()}.`, id });
});

router.put("/buildings/:id", requireAuthApi, requireRoles("admin"), (req, res) => {
    const db = getDb();
    const bld = db.prepare("SELECT * FROM campus_buildings WHERE id = ?").get(req.params.id);
    if (!bld) {
        return res.status(404).json({ success: false, error: "Building not found." });
    }

    const { name, category, department, officeInfo, description, gridX, gridY, width, depth, floorsCount, isVerifiedLayout } = req.body || {};
    const now = new Date().toISOString();

    db.prepare(`
        UPDATE campus_buildings SET
            name = ?,
            category = ?,
            department = ?,
            office_info = ?,
            description = ?,
            grid_x = ?,
            grid_y = ?,
            width = ?,
            depth = ?,
            floors_count = ?,
            is_verified_layout = ?,
            updated_at = ?
        WHERE id = ?
    `).run(
        typeof name === "string" && name.trim() ? name.trim() : bld.name,
        typeof category === "string" && category.trim() ? category.trim() : bld.category,
        typeof department === "string" && department.trim() ? department.trim() : bld.department,
        typeof officeInfo === "string" && officeInfo.trim() ? officeInfo.trim() : bld.office_info,
        typeof description === "string" && description.trim() ? description.trim() : bld.description,
        gridX !== undefined ? Math.max(2, Math.min(88, Number(gridX) || bld.grid_x)) : bld.grid_x,
        gridY !== undefined ? Math.max(2, Math.min(88, Number(gridY) || bld.grid_y)) : bld.grid_y,
        width !== undefined ? Math.max(70, Math.min(260, Number(width) || bld.width)) : bld.width,
        depth !== undefined ? Math.max(46, Math.min(150, Number(depth) || bld.depth)) : bld.depth,
        floorsCount !== undefined ? Math.max(1, Math.min(12, Number(floorsCount) || bld.floors_count)) : bld.floors_count,
        isVerifiedLayout !== undefined ? (isVerifiedLayout ? 1 : 0) : bld.is_verified_layout,
        now,
        bld.id
    );

    logAudit({ actorId: req.user.id, actorRole: req.user.role, action: "UPDATE_BUILDING_LAYOUT", entityType: "campus_building", entityId: bld.id });
    return res.json({ success: true, message: `Updated layout & boundaries for ${bld.code}.` });
});

/**
 * Modular campus layout import: lets authorized administrators upload verified building boundary coordinates.
 */
router.post("/buildings/import", requireAuthApi, requireRoles("admin"), (req, res) => {
    const { buildings } = req.body || {};
    if (!Array.isArray(buildings) || buildings.length === 0) {
        return res.status(400).json({ success: false, error: "Provide a non-empty buildings array." });
    }

    const db = getDb();
    const now = new Date().toISOString();
    const updStmt = db.prepare(`
        UPDATE campus_buildings SET
            grid_x = COALESCE(?, grid_x),
            grid_y = COALESCE(?, grid_y),
            width = COALESCE(?, width),
            depth = COALESCE(?, depth),
            is_verified_layout = 1,
            updated_at = ?
        WHERE code = ?
    `);

    let updatedCount = 0;
    for (const item of buildings) {
        if (!item?.code) continue;
        const r = updStmt.run(
            item.gridX !== undefined ? Number(item.gridX) : null,
            item.gridY !== undefined ? Number(item.gridY) : null,
            item.width !== undefined ? Number(item.width) : null,
            item.depth !== undefined ? Number(item.depth) : null,
            now,
            String(item.code).trim().toUpperCase()
        );
        updatedCount += r.changes;
    }

    logAudit({ actorId: req.user.id, actorRole: req.user.role, action: "IMPORT_CAMPUS_LAYOUT", entityType: "campus_building", details: { updatedCount } });
    return res.json({ success: true, message: `Updated ${updatedCount} verified building boundaries.` });
});

router.post("/sensor-ingest", requireAuthApi, requireRoles("admin"), (req, res) => {
    const { roomCode, occupancyCount, status, source = "Occupancy Sensor Feed" } = req.body || {};
    if (!roomCode || !VALID_STATUSES.includes(status)) {
        return res.status(400).json({ success: false, error: "roomCode and valid status are required." });
    }

    const db = getDb();
    const room = db.prepare("SELECT * FROM campus_rooms WHERE code = ?").get(String(roomCode).trim());
    if (!room) {
        return res.status(404).json({ success: false, error: "Room code not found." });
    }

    const countVal = occupancyCount === null || occupancyCount === undefined ? null : Math.max(0, Math.floor(Number(occupancyCount)));
    const now = new Date().toISOString();

    db.prepare(`
        UPDATE campus_rooms SET
            status = ?,
            live_occupancy_status = ?,
            occupancy_count = ?,
            data_source = ?,
            updated_by = 'Authorized Sensor Feed',
            updated_at = ?
        WHERE id = ?
    `).run(status, status, countVal, VALID_SOURCES.includes(source) ? source : "Occupancy Sensor Feed", now, room.id);

    const updated = mapRoom(db.prepare("SELECT * FROM campus_rooms WHERE id = ?").get(room.id));
    return res.json({ success: true, room: updated });
});

export default router;
