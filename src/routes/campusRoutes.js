import express from "express";
import crypto from "crypto";
import { ENV } from "../config/env.js";
import { getDb } from "../db/database.js";
import { requireAuthApi, requireRoles } from "../middleware/auth.js";
import { logAudit } from "../services/auditService.js";
import {
    clearAllNotifications,
    getNotificationSnapshot,
    markEntityNotificationsRead,
    markInformationalNotificationsSeen,
    markNotificationRead,
    registerSseClient,
    respondToNotification
} from "../services/notificationService.js";

const router = express.Router();
router.use(requireAuthApi);

router.get("/overview", (req, res) => {
    const db = getDb();

    const roomsCount = db.prepare("SELECT COUNT(*) AS cnt FROM campus_rooms").get().cnt;
    const availableRooms = db.prepare("SELECT COUNT(*) AS cnt FROM campus_rooms WHERE status = 'Available'").get().cnt;
    const noticesCount = db.prepare("SELECT COUNT(*) AS cnt FROM notices").get().cnt;
    const booksCount = db.prepare("SELECT COUNT(*) AS cnt FROM library_books").get().cnt;
    const postsCount = db.prepare("SELECT COUNT(*) AS cnt FROM community_posts WHERE is_hidden = 0").get().cnt;
    const clubsCount = db.prepare("SELECT COUNT(*) AS cnt FROM clubs").get().cnt;

    const recentNotices = db
        .prepare("SELECT id, title, category, institution, source_label, published_date, is_pinned FROM notices ORDER BY is_pinned DESC, published_date DESC LIMIT 4")
        .all();

    const myLoans = db
        .prepare(`
            SELECT l.id, l.status, l.due_date, b.title, b.book_code, b.block, b.floor, b.shelf_no, b.rack_no
            FROM book_loans l
            JOIN library_books b ON b.id = l.book_id
            WHERE l.user_id = ? AND l.status IN ('Requested', 'Issued')
            ORDER BY l.requested_at DESC
            LIMIT 4
        `)
        .all(req.user.id);

    const pendingChallenges = db
        .prepare(`
            SELECT c.id, c.branch_category, c.difficulty, c.total_marks, c.status, u.full_name AS challenger_name
            FROM quiz_challenges c
            JOIN users u ON u.id = c.challenger_id
            WHERE (c.opponent_id = ? OR c.challenger_id = ?) AND c.status IN ('Pending', 'Active')
            ORDER BY c.created_at DESC
            LIMIT 4
        `)
        .all(req.user.id, req.user.id);

    const recentPosts = db
        .prepare(`
            SELECT p.id, p.title, p.post_type, p.group_scope, p.branch, p.created_at,
                   COALESCE(u.full_name, p.author_label, 'Campus Knowledge Base') AS author_name
            FROM community_posts p
            LEFT JOIN users u ON u.id = p.author_id
            WHERE p.is_hidden = 0
            ORDER BY p.created_at DESC
            LIMIT 4
        `)
        .all();

    const upcomingEvents = db
        .prepare(`
            SELECT e.id, e.title, e.event_date, e.venue, c.name AS club_name
            FROM club_events e
            JOIN clubs c ON c.id = e.club_id
            ORDER BY e.event_date ASC
            LIMIT 4
        `)
        .all();

    const notifSnapshot = getNotificationSnapshot(req.user.id);
    const memoryRow = db
        .prepare("SELECT memory_json, updated_at FROM user_memory_state WHERE user_id = ?")
        .get(req.user.id);
    let userMemory = {};
    if (memoryRow?.memory_json) {
        try {
            userMemory = JSON.parse(memoryRow.memory_json);
        } catch {
            userMemory = {};
        }
    }

    res.json({
        success: true,
        statusNotice:
            "CampusFlow AI displays verified institutional records where connected and clearly marks fields awaiting live college or university synchronization.",
        user: req.user,
        student: req.user,
        memory: userMemory,
        memoryUpdatedAt: memoryRow?.updated_at || null,
        stats: {
            roomsCount,
            availableRooms,
            noticesCount,
            booksCount,
            postsCount,
            clubsCount,
            unreadNotifications: notifSnapshot.unreadCount,
            unreadByCategory: notifSnapshot.unreadByCategory
        },
        recentNotices,
        myLoans,
        pendingChallenges,
        recentPosts,
        upcomingEvents,
        notifications: notifSnapshot.notifications
    });
});

const SEARCH_SYNONYM_MAP = {
    rgbg: ["rgpv", "exam", "pyq", "scheme", "syllabus", "university", "btech"],
    rgpv: ["rgpv", "exam", "pyq", "scheme", "syllabus", "semester", "notice"],
    ncert: ["physics", "chemistry", "mathematics", "math", "basic", "fundamentals", "engineering", "book"],
    math: ["mathematics", "calculus", "linear", "discrete", "probability", "bt-102", "bt-202"],
    maths: ["mathematics", "calculus", "linear", "discrete", "bt-102", "bt-202"],
    physics: ["applied physics", "physics", "optics", "quantum", "mechanics"],
    chem: ["chemistry", "engineering chemistry", "organic", "polymers"],
    code: ["coding", "programming", "dsa", "algorithms", "c++", "java", "python", "codeforge"],
    coding: ["codeforge", "dsa", "algorithms", "programming", "python", "java", "c++"],
    dsa: ["data structures", "algorithms", "codeforge", "coding", "cs-303", "cs-402"],
    ai: ["artificial intelligence", "machine learning", "neuralcraft", "python", "deep learning", "aiml"],
    ml: ["machine learning", "artificial intelligence", "neuralcraft", "python", "data science"],
    robot: ["robotics", "autonomous", "iot", "electronics", "esp32", "ece"],
    iot: ["robotics", "electronics", "voltspark", "embedded", "ece", "sensor"],
    cyber: ["cybersecurity", "cybershield", "security", "ctf", "networking", "linux"],
    hack: ["cybersecurity", "cybershield", "security", "ctf", "ethical hacking"],
    web: ["web", "html", "css", "javascript", "react", "pixelforge", "design"],
    ui: ["design", "pixelforge", "ui/ux", "figma", "frontend"],
    ux: ["design", "pixelforge", "ui/ux", "figma"],
    music: ["cultural", "aarohan", "dance", "singing", "auditorium"],
    dance: ["cultural", "aarohan", "music", "auditorium"],
    photo: ["photography", "lenscraft", "filmmaking", "media"],
    sport: ["sports", "apex", "cricket", "football", "badminton", "ground"],
    game: ["gaming", "esports", "nexus", "gamedev", "unity", "chess"],
    startup: ["e-cell", "innovation", "entrepreneurship", "pitch", "placement"],
    job: ["placement", "training", "t&p", "career", "e-cell", "interview"],
    placement: ["placement", "training", "t&p", "e-cell", "career", "interview"],
    debate: ["literary", "voxpop", "mun", "speaking", "writing"],
    social: ["nss", "sevaconnect", "volunteer", "community"],
    block: ["block", "cse", "it", "ece", "mechanical", "civil", "academic", "library", "hostel"],
    room: ["classroom", "lab", "auditorium", "seminar", "hall", "library", "block"],
    food: ["canteen", "cafeteria", "food court", "mess", "hostel"],
    canteen: ["cafeteria", "food court", "canteen", "snacks", "lunch"]
};

function expandQueryTokens(q) {
    const rawTokens = String(q || "")
        .toLowerCase()
        .split(/[^a-z0-9]+/)
        .filter((t) => t.length >= 2);
    const expanded = new Set(rawTokens);
    for (const tok of rawTokens) {
        for (const [key, syns] of Object.entries(SEARCH_SYNONYM_MAP)) {
            if (tok === key || tok.includes(key) || key.includes(tok)) {
                syns.forEach((s) => expanded.add(s));
            }
        }
    }
    return [...expanded];
}

function scoreTextMatch(haystack, rawQuery, tokens, userDept = "") {
    const text = String(haystack || "").toLowerCase();
    if (!text) return 0;
    let score = 0;
    const ql = rawQuery.toLowerCase();
    if (ql && text.includes(ql)) score += 10;
    for (const tok of tokens) {
        if (text.includes(tok)) score += tok.length >= 4 ? 4 : 2;
    }
    if (userDept && text.includes(String(userDept).toLowerCase())) {
        score += 1;
    }
    return score;
}

function pickRelated(rows, existingIds, toText, rawQuery, tokens, userDept, limit = 3) {
    return rows
        .filter((r) => !existingIds.has(r.id))
        .map((r) => ({ row: r, score: scoreTextMatch(toText(r), rawQuery, tokens, userDept) }))
        .sort((a, b) => b.score - a.score)
        .slice(0, limit)
        .filter((x, idx) => x.score > 0 || idx === 0)
        .map((x) => x.row);
}

router.get("/search", (req, res) => {
    const q = typeof req.query.q === "string" ? req.query.q.trim() : "";
    if (!q) {
        return res.json({
            success: true,
            results: { rooms: [], notices: [], books: [], posts: [], clubs: [], faculty: [], pyqs: [] },
            suggestions: { clubs: [], books: [], rooms: [], notices: [], posts: [], pyqs: [] }
        });
    }

    const db = getDb();
    const like = `%${q}%`;
    const userDept = req.user?.department || "";
    const tokens = expandQueryTokens(q);

    const rooms = db
        .prepare("SELECT id, code, name, block, floor, room_type, department, status FROM campus_rooms WHERE code LIKE ? OR name LIKE ? OR block LIKE ? OR department LIKE ? OR room_type LIKE ? LIMIT 5")
        .all(like, like, like, like, like);
    const notices = db
        .prepare("SELECT id, title, category, institution, department, published_date FROM notices WHERE title LIKE ? OR body LIKE ? OR category LIKE ? OR institution LIKE ? OR department LIKE ? LIMIT 5")
        .all(like, like, like, like, like);
    const books = db
        .prepare("SELECT id, book_code, title, author, subject, branch, shelf_no, rack_no FROM library_books WHERE title LIKE ? OR author LIKE ? OR subject LIKE ? OR branch LIKE ? OR book_code LIKE ? LIMIT 5")
        .all(like, like, like, like, like);
    const posts = db
        .prepare("SELECT id, title, post_type, group_scope, branch, subject FROM community_posts WHERE is_hidden = 0 AND (title LIKE ? OR body LIKE ? OR subject LIKE ? OR branch LIKE ?) LIMIT 5")
        .all(like, like, like, like);
    const clubs = db
        .prepare("SELECT id, name, category, description FROM clubs WHERE name LIKE ? OR category LIKE ? OR description LIKE ? OR objectives LIKE ? OR activities LIKE ? LIMIT 5")
        .all(like, like, like, like, like);
    const faculty = db
        .prepare("SELECT id, full_name, designation, department, branch FROM faculty_directory WHERE full_name LIKE ? OR department LIKE ? OR branch LIKE ? OR subjects_json LIKE ? OR expertise LIKE ? LIMIT 5")
        .all(like, like, like, like, like);
    const pyqs = db
        .prepare("SELECT id, branch, semester, subject_code, subject_name, exam_sessions FROM rgpv_pyqs WHERE branch LIKE ? OR semester LIKE ? OR subject_code LIKE ? OR subject_name LIKE ? OR unit_topics_json LIKE ? LIMIT 5")
        .all(like, like, like, like, like);

    const totalExact = rooms.length + notices.length + books.length + posts.length + clubs.length + faculty.length + pyqs.length;
    const suggestions = { clubs: [], books: [], rooms: [], notices: [], posts: [], pyqs: [] };

    if (clubs.length === 0 || totalExact < 3) {
        const allClubs = db.prepare("SELECT id, name, category, description, objectives, activities FROM clubs").all();
        suggestions.clubs = pickRelated(
            allClubs,
            new Set(clubs.map((c) => c.id)),
            (c) => `${c.name} ${c.category} ${c.description} ${c.objectives} ${c.activities}`,
            q,
            tokens,
            userDept,
            clubs.length === 0 ? 3 : 2
        );
    }

    if (books.length === 0 || totalExact < 3) {
        const allBooks = db.prepare("SELECT id, book_code, title, author, subject, branch, shelf_no, rack_no FROM library_books").all();
        suggestions.books = pickRelated(
            allBooks,
            new Set(books.map((b) => b.id)),
            (b) => `${b.title} ${b.author} ${b.subject} ${b.branch} ${b.book_code}`,
            q,
            tokens,
            userDept,
            books.length === 0 ? 3 : 2
        );
    }

    if (totalExact === 0 || (pyqs.length === 0 && tokens.some((t) => ["rgpv", "exam", "pyq", "syllabus", "scheme", "paper", "semester"].includes(t)))) {
        const allPyqs = db.prepare("SELECT id, branch, semester, subject_code, subject_name, exam_sessions, unit_topics_json FROM rgpv_pyqs LIMIT 60").all();
        suggestions.pyqs = pickRelated(
            allPyqs,
            new Set(pyqs.map((p) => p.id)),
            (p) => `rgpv pyq ${p.branch} ${p.semester} ${p.subject_code} ${p.subject_name} ${p.unit_topics_json}`,
            q,
            tokens,
            userDept,
            2
        );
    }

    if (totalExact === 0) {
        const allRooms = db.prepare("SELECT id, code, name, block, floor, room_type, department, status FROM campus_rooms LIMIT 60").all();
        const allNotices = db.prepare("SELECT id, title, category, institution, department, body FROM notices LIMIT 30").all();
        const allPosts = db.prepare("SELECT id, title, post_type, group_scope, branch, subject, body FROM community_posts WHERE is_hidden = 0 LIMIT 30").all();

        suggestions.rooms = pickRelated(
            allRooms,
            new Set(rooms.map((r) => r.id)),
            (r) => `${r.code} ${r.name} ${r.block} ${r.room_type} ${r.department}`,
            q,
            tokens,
            userDept,
            2
        );
        suggestions.notices = pickRelated(
            allNotices,
            new Set(notices.map((n) => n.id)),
            (n) => `${n.title} ${n.category} ${n.institution} ${n.department} ${n.body}`,
            q,
            tokens,
            userDept,
            2
        );
        suggestions.posts = pickRelated(
            allPosts,
            new Set(posts.map((p) => p.id)),
            (p) => `${p.title} ${p.subject} ${p.branch} ${p.group_scope} ${p.body}`,
            q,
            tokens,
            userDept,
            2
        );
    }

    res.json({
        success: true,
        query: q,
        results: { rooms, notices, books, posts, clubs, faculty, pyqs },
        suggestions
    });
});

router.get("/notifications/stream", (req, res) => {
    res.writeHead(200, {
        "Content-Type": "text/event-stream",
        "Cache-Control": "no-cache, no-transform",
        Connection: ENV.IS_SERVERLESS ? "close" : "keep-alive",
        "X-Accel-Buffering": "no"
    });
    res.flushHeaders?.();

    if (ENV.IS_SERVERLESS) {
        const snapshot = getNotificationSnapshot(req.user.id);
        res.write(`retry: 30000\nevent: notifications\ndata: ${JSON.stringify({ ...snapshot, serverless: true })}\n\n`);
        return res.end();
    }

    const unsubscribe = registerSseClient(req.user.id, res);
    req.on("close", unsubscribe);
});

router.get("/notifications", (req, res) => {
    const snapshot = getNotificationSnapshot(req.user.id);
    res.json({
        success: true,
        ...snapshot
    });
});

router.post("/notifications/read-by-entity", (req, res) => {
    const category = typeof req.body?.category === "string" ? req.body.category.trim() : "";
    const entityId = typeof req.body?.entityId === "string" ? req.body.entityId.trim() : null;
    if (!category) {
        return res.status(400).json({ success: false, error: "category is required." });
    }
    const snapshot = markEntityNotificationsRead(req.user.id, { category, entityId });
    return res.json({ success: true, ...snapshot });
});

router.post("/notifications/mark-seen", (req, res) => {
    const snapshot = markInformationalNotificationsSeen(req.user.id);
    return res.json({ success: true, ...snapshot });
});

router.post("/notifications/:id/read", (req, res) => {
    const snapshot = markNotificationRead(req.user.id, req.params.id);
    res.json({ success: true, ...snapshot });
});

router.delete("/notifications", (req, res) => {
    const snapshot = clearAllNotifications(req.user.id);
    return res.json({ success: true, message: "All notifications cleared.", ...snapshot });
});

router.post("/notifications/clear-all", (req, res) => {
    const snapshot = clearAllNotifications(req.user.id);
    return res.json({ success: true, message: "All notifications cleared.", ...snapshot });
});

router.post("/notifications/:id/respond", (req, res) => {
    const action = typeof req.body?.action === "string" ? req.body.action.trim().toLowerCase() : "";
    try {
        const result = respondToNotification(req.user, req.params.id, action);
        return res.json({
            success: true,
            decision: result.decision,
            challengeId: result.challengeId,
            snapshot: result.snapshot,
            ...result.snapshot
        });
    } catch (err) {
        return res.status(err.statusCode || 400).json({
            success: false,
            error: err.message || "Unable to respond to notification."
        });
    }
});

// ---------- JNCT CANTEEN & FOOD COURT APIs ----------

const VALID_CANTEEN_STATUSES = ["Available", "Sold Out", "Not Available"];

function parsePriceAmount(priceAmount, priceLabel) {
    const n = Number(priceAmount);
    if (Number.isFinite(n) && n > 0) return +n.toFixed(2);
    const m = String(priceLabel || "").match(/\d+(?:\.\d{1,2})?/);
    return m ? +Number(m[0]).toFixed(2) : 0;
}

function resolveAvailabilityStatus(rawStatus, rawIsAvail) {
    if (typeof rawStatus === "string" && VALID_CANTEEN_STATUSES.includes(rawStatus.trim())) {
        return rawStatus.trim();
    }
    if (rawIsAvail === false || rawIsAvail === 0) return "Not Available";
    return "Available";
}

function enrichCanteenItem(i) {
    const priceAmount = parsePriceAmount(i.price_amount, i.price_label);
    const deposit30 = priceAmount > 0 ? +(priceAmount * 0.3).toFixed(2) : 0;
    const balance70 = priceAmount > 0 ? +(priceAmount - deposit30).toFixed(2) : 0;
    const availabilityStatus = resolveAvailabilityStatus(i.availability_status, i.is_available);
    return {
        ...i,
        priceAmount,
        price_label: i.price_label && i.price_label !== "Information not yet updated"
            ? i.price_label
            : priceAmount > 0
                ? `Rs. ${priceAmount}`
                : "Information not yet updated",
        deposit30Amount: deposit30,
        balance70Amount: balance70,
        availabilityStatus,
        foodType: i.food_type || "Veg",
        prepTime: i.prep_time || "10-15 mins",
        servingSize: i.serving_size || "1 Serving",
        ingredients: i.ingredients || "",
        calories: i.calories || "",
        spiceLevel: i.spice_level || "Mild",
        imageUrl: i.image_url || "",
        isDailySpecial: Boolean(i.is_daily_special),
        isAvailable: availabilityStatus === "Available"
    };
}

router.get("/canteen", (req, res) => {
    const db = getDb();
    const info = db.prepare("SELECT * FROM canteen_info WHERE id = 'main-canteen'").get() || {
        id: "main-canteen",
        canteen_name: "JNCT Canteen & Food Court",
        opening_hours: "Information not yet updated",
        closing_hours: "Information not yet updated",
        contact_info: "Information not yet updated",
        location_note: "Cafeteria / Food Court (South Campus Center)",
        verification_status: "Information not yet updated"
    };
    const items = db.prepare("SELECT * FROM canteen_menu ORDER BY is_daily_special DESC, meal_category ASC, item_name ASC").all();
    const myOrders = db
        .prepare("SELECT * FROM canteen_preorders WHERE user_id = ? ORDER BY created_at DESC LIMIT 25")
        .all(req.user.id);

    res.json({
        success: true,
        info,
        items: items.map(enrichCanteenItem),
        myOrders,
        categories: ["Snacks", "Breakfast", "Lunch", "Dinner", "Beverages"],
        availabilityStatuses: VALID_CANTEEN_STATUSES,
        days: ["Daily", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"]
    });
});

router.put("/canteen/info", requireRoles("admin", "faculty"), (req, res) => {
    const { openingHours, closingHours, contactInfo, locationNote, verificationStatus = "Verified" } = req.body || {};
    const db = getDb();
    const now = new Date().toISOString();
    db.prepare(`
        UPDATE canteen_info SET
            opening_hours = ?,
            closing_hours = ?,
            contact_info = ?,
            location_note = ?,
            verification_status = ?,
            updated_by = ?,
            updated_at = ?
        WHERE id = 'main-canteen'
    `).run(
        String(openingHours || "Information not yet updated").trim(),
        String(closingHours || "Information not yet updated").trim(),
        String(contactInfo || "Information not yet updated").trim(),
        String(locationNote || "Cafeteria / Food Court (South Campus Center)").trim(),
        String(verificationStatus).trim(),
        req.user.fullName,
        now
    );
    logAudit({ actorId: req.user.id, actorRole: req.user.role, action: "UPDATE_CANTEEN_INFO", entityType: "canteen_info", entityId: "main-canteen" });
    return res.json({ success: true, message: "Canteen hours and contact details updated." });
});

router.post("/canteen/items", requireRoles("admin", "faculty"), (req, res) => {
    const {
        mealCategory = "Snacks",
        itemName,
        priceLabel = "",
        priceAmount = 0,
        dayOfWeek = "Daily",
        isDailySpecial = false,
        isAvailable = true,
        availabilityStatus,
        foodType = "Veg",
        prepTime = "10-15 mins",
        servingSize = "1 Plate / Serving",
        ingredients = "",
        calories = "",
        spiceLevel = "Mild",
        imageUrl = "",
        description = "",
        verificationStatus = "Verified"
    } = req.body || {};

    if (!itemName || String(itemName).trim().length < 2) {
        return res.status(400).json({ success: false, error: "Food item name is required." });
    }
    const resolvedPrice = parsePriceAmount(priceAmount, priceLabel);
    const resolvedPriceLabel = String(priceLabel || "").trim() || (resolvedPrice > 0 ? `Rs. ${resolvedPrice}` : "Information not yet updated");
    const resolvedStatus = resolveAvailabilityStatus(availabilityStatus, isAvailable);
    const db = getDb();
    const id = `cm-${crypto.randomUUID().slice(0, 8)}`;
    const now = new Date().toISOString();
    db.prepare(`
        INSERT INTO canteen_menu (
            id, meal_category, item_name, price_label, price_amount, day_of_week,
            is_daily_special, is_available, availability_status, food_type, prep_time,
            serving_size, ingredients, calories, spice_level, image_url,
            description, verification_status, updated_by, updated_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `).run(
        id,
        String(mealCategory).trim(),
        String(itemName).trim(),
        resolvedPriceLabel,
        resolvedPrice,
        String(dayOfWeek).trim(),
        isDailySpecial ? 1 : 0,
        resolvedStatus === "Available" ? 1 : 0,
        resolvedStatus,
        String(foodType).trim(),
        String(prepTime).trim(),
        String(servingSize).trim(),
        String(ingredients).trim(),
        String(calories).trim(),
        String(spiceLevel).trim(),
        String(imageUrl).trim(),
        String(description).trim(),
        String(verificationStatus).trim(),
        req.user.fullName,
        now
    );
    logAudit({ actorId: req.user.id, actorRole: req.user.role, action: "ADD_CANTEEN_ITEM", entityType: "canteen_menu", entityId: id });
    return res.status(201).json({ success: true, id, message: "Canteen menu item added." });
});

router.patch("/canteen/items/:id", requireRoles("admin", "faculty"), (req, res) => {
    const db = getDb();
    const item = db.prepare("SELECT * FROM canteen_menu WHERE id = ?").get(req.params.id);
    if (!item) return res.status(404).json({ success: false, error: "Menu item not found." });

    const b = req.body || {};
    const now = new Date().toISOString();
    const nextPriceAmount =
        b.priceAmount !== undefined || typeof b.priceLabel === "string"
            ? parsePriceAmount(b.priceAmount, b.priceLabel ?? item.price_label)
            : item.price_amount;
    const nextPriceLabel =
        typeof b.priceLabel === "string" && b.priceLabel.trim()
            ? b.priceLabel.trim()
            : nextPriceAmount > 0
                ? `Rs. ${nextPriceAmount}`
                : item.price_label;
    const nextStatus =
        b.availabilityStatus !== undefined || b.isAvailable !== undefined
            ? resolveAvailabilityStatus(b.availabilityStatus, b.isAvailable)
            : resolveAvailabilityStatus(item.availability_status, item.is_available);

    db.prepare(`
        UPDATE canteen_menu SET
            meal_category = ?,
            item_name = ?,
            price_label = ?,
            price_amount = ?,
            day_of_week = ?,
            is_daily_special = ?,
            is_available = ?,
            availability_status = ?,
            food_type = ?,
            prep_time = ?,
            serving_size = ?,
            ingredients = ?,
            calories = ?,
            spice_level = ?,
            image_url = ?,
            description = ?,
            verification_status = ?,
            updated_by = ?,
            updated_at = ?
        WHERE id = ?
    `).run(
        typeof b.mealCategory === "string" && b.mealCategory.trim() ? b.mealCategory.trim() : item.meal_category,
        typeof b.itemName === "string" && b.itemName.trim() ? b.itemName.trim() : item.item_name,
        nextPriceLabel,
        nextPriceAmount,
        typeof b.dayOfWeek === "string" && b.dayOfWeek.trim() ? b.dayOfWeek.trim() : item.day_of_week,
        b.isDailySpecial !== undefined ? (b.isDailySpecial ? 1 : 0) : item.is_daily_special,
        nextStatus === "Available" ? 1 : 0,
        nextStatus,
        typeof b.foodType === "string" && b.foodType.trim() ? b.foodType.trim() : item.food_type || "Veg",
        typeof b.prepTime === "string" && b.prepTime.trim() ? b.prepTime.trim() : item.prep_time || "10-15 mins",
        typeof b.servingSize === "string" && b.servingSize.trim() ? b.servingSize.trim() : item.serving_size || "1 Serving",
        typeof b.ingredients === "string" ? b.ingredients.trim() : item.ingredients || "",
        typeof b.calories === "string" ? b.calories.trim() : item.calories || "",
        typeof b.spiceLevel === "string" && b.spiceLevel.trim() ? b.spiceLevel.trim() : item.spice_level || "Mild",
        typeof b.imageUrl === "string" ? b.imageUrl.trim() : item.image_url || "",
        typeof b.description === "string" ? b.description.trim() : item.description,
        typeof b.verificationStatus === "string" && b.verificationStatus.trim() ? b.verificationStatus.trim() : "Verified",
        req.user.fullName,
        now,
        item.id
    );
    logAudit({ actorId: req.user.id, actorRole: req.user.role, action: "UPDATE_CANTEEN_ITEM", entityType: "canteen_menu", entityId: item.id });
    return res.json({ success: true, message: `Menu item updated (${nextStatus}).` });
});

router.get("/canteen/orders", (req, res) => {
    const db = getDb();
    const isStaff = ["admin", "faculty"].includes(req.user.role);
    const scopeAll = isStaff && req.query.scope === "all";
    const orders = scopeAll
        ? db
            .prepare(`
                SELECT o.*, u.full_name AS student_name, u.student_id, u.department
                FROM canteen_preorders o
                JOIN users u ON u.id = o.user_id
                ORDER BY o.created_at DESC
                LIMIT 60
            `)
            .all()
        : db
            .prepare("SELECT * FROM canteen_preorders WHERE user_id = ? ORDER BY created_at DESC LIMIT 30")
            .all(req.user.id);
    return res.json({ success: true, orders });
});

router.post("/canteen/preorders", (req, res) => {
    const { itemId, quantity = 1, pickupSlot = "Immediate (15 mins)", paymentMethod = "UPI (Campus Pay)", notes = "" } = req.body || {};
    if (!itemId) {
        return res.status(400).json({ success: false, error: "itemId is required." });
    }
    const qty = Math.floor(Number(quantity) || 0);
    if (qty < 1 || qty > 10) {
        return res.status(400).json({ success: false, error: "Quantity must be between 1 and 10." });
    }

    const db = getDb();
    const rawItem = db.prepare("SELECT * FROM canteen_menu WHERE id = ?").get(itemId);
    if (!rawItem) {
        return res.status(404).json({ success: false, error: "Food item not found." });
    }
    const item = enrichCanteenItem(rawItem);
    if (item.availabilityStatus !== "Available") {
        return res.status(409).json({
            success: false,
            error: `Cannot pre-order "${item.item_name}" because its status is ${item.availabilityStatus}.`
        });
    }
    if (item.priceAmount <= 0) {
        return res.status(400).json({
            success: false,
            error: "Price is not yet set for this item."
        });
    }

    const totalAmount = +(item.priceAmount * qty).toFixed(2);
    const depositPaid = +(totalAmount * 0.3).toFixed(2);
    const balanceDue = +(totalAmount - depositPaid).toFixed(2);
    const orderId = `PRE-${crypto.randomUUID().slice(0, 6).toUpperCase()}`;
    const paymentRef = `PAY30-${crypto.randomUUID().slice(0, 8).toUpperCase()}`;
    const now = new Date().toISOString();

    db.prepare(`
        INSERT INTO canteen_preorders (
            id, user_id, item_id, item_name, quantity, unit_price, total_amount,
            deposit_percent, deposit_paid, balance_due, pickup_slot, payment_method,
            payment_reference, order_status, notes, created_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?, 30, ?, ?, ?, ?, ?, 'Confirmed (30% Paid)', ?, ?)
    `).run(
        orderId,
        req.user.id,
        item.id,
        item.item_name,
        qty,
        item.priceAmount,
        totalAmount,
        depositPaid,
        balanceDue,
        String(pickupSlot || "Immediate (15 mins)").trim().slice(0, 60),
        String(paymentMethod || "UPI (Campus Pay)").trim().slice(0, 40),
        paymentRef,
        String(notes || "").trim().slice(0, 200),
        now
    );

    logAudit({ actorId: req.user.id, actorRole: req.user.role, action: "CANTEEN_PREORDER", entityType: "canteen_preorder", entityId: orderId });
    return res.status(201).json({
        success: true,
        message: `Pre-order ${orderId} confirmed! Paid 30% advance (Rs. ${depositPaid}); remaining Rs. ${balanceDue} due at pickup.`,
        order: db.prepare("SELECT * FROM canteen_preorders WHERE id = ?").get(orderId)
    });
});

router.patch("/canteen/orders/:id", (req, res) => {
    const { orderStatus } = req.body || {};
    const db = getDb();
    const order = db.prepare("SELECT * FROM canteen_preorders WHERE id = ?").get(req.params.id);
    if (!order) return res.status(404).json({ success: false, error: "Pre-order not found." });

    const isStaff = ["admin", "faculty"].includes(req.user.role);
    if (!isStaff && order.user_id !== req.user.id) {
        return res.status(403).json({ success: false, error: "You cannot modify another student's pre-order." });
    }
    if (!isStaff && orderStatus !== "Cancelled") {
        return res.status(403).json({ success: false, error: "Students can only cancel their own pre-order." });
    }
    const allowed = ["Confirmed (30% Paid)", "Ready for Pickup", "Completed (100% Paid)", "Cancelled"];
    if (!allowed.includes(orderStatus)) {
        return res.status(400).json({ success: false, error: "Invalid order status." });
    }

    db.prepare("UPDATE canteen_preorders SET order_status = ? WHERE id = ?").run(orderStatus, order.id);
    return res.json({ success: true, message: `Order ${order.id} updated to ${orderStatus}.` });
});

router.delete("/canteen/items/:id", requireRoles("admin"), (req, res) => {
    const db = getDb();
    db.prepare("DELETE FROM canteen_menu WHERE id = ?").run(req.params.id);
    logAudit({ actorId: req.user.id, actorRole: req.user.role, action: "DELETE_CANTEEN_ITEM", entityType: "canteen_menu", entityId: req.params.id });
    return res.json({ success: true, message: "Menu item deleted." });
});

// ---------- WEEKLY CAMPUS TIMETABLE APIs (Monday - Saturday) ----------

const TIMETABLE_DAYS = ["Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];
const TIMETABLE_CATEGORIES = ["Breakfast", "Academic", "Lunch", "Evening", "Dinner"];

router.get("/timetable", (req, res) => {
    const db = getDb();
    const day = typeof req.query.day === "string" && TIMETABLE_DAYS.includes(req.query.day) ? req.query.day : "";
    const course = typeof req.query.course === "string" ? req.query.course.trim() : "";
    const branch = typeof req.query.branch === "string" ? req.query.branch.trim() : "";
    const section = typeof req.query.section === "string" ? req.query.section.trim() : "";

    const where = [];
    const params = [];
    if (day) {
        where.push("day_of_week = ?");
        params.push(day);
    }
    if (course) {
        where.push("lower(course) = lower(?)");
        params.push(course);
    }
    if (branch) {
        where.push("lower(branch) = lower(?)");
        params.push(branch);
    }
    if (section) {
        where.push("lower(section) = lower(?)");
        params.push(section);
    }

    const sql = `SELECT * FROM weekly_timetable ${where.length ? `WHERE ${where.join(" AND ")}` : ""} ORDER BY day_of_week ASC, start_time ASC, id ASC`;
    const entries = db.prepare(sql).all(...params);
    const uploadedClasses = db
        .prepare("SELECT DISTINCT course, branch, section FROM weekly_timetable WHERE course != '' AND branch != '' AND section != '' ORDER BY course, branch, section")
        .all();

    res.json({
        success: true,
        days: TIMETABLE_DAYS,
        categories: TIMETABLE_CATEGORIES,
        entries,
        uploadedClasses
    });
});

router.post("/timetable", requireRoles("admin", "faculty"), (req, res) => {
    const b = req.body || {};
    if (!TIMETABLE_DAYS.includes(b.dayOfWeek) || !TIMETABLE_CATEGORIES.includes(b.category) || !b.title) {
        return res.status(400).json({ success: false, error: "Valid dayOfWeek (Mon-Sat), category, and title are required." });
    }
    const courseVal = String(b.course || "B.Tech").trim();
    const branchVal = String(b.branch || b.department || "CSE").trim();
    const sectionVal = String(b.section || "A").trim().toUpperCase();

    const db = getDb();
    const id = `tt-${crypto.randomUUID().slice(0, 8)}`;
    const now = new Date().toISOString();
    db.prepare(`
        INSERT INTO weekly_timetable (
            id, day_of_week, category, course, branch, section, start_time, end_time, title, subject_name,
            faculty_name, room_code, department, details, verification_status, updated_by, updated_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `).run(
        id,
        b.dayOfWeek,
        b.category,
        courseVal,
        branchVal,
        sectionVal,
        String(b.startTime || "Information not yet updated").trim(),
        String(b.endTime || "Information not yet updated").trim(),
        String(b.title).trim(),
        String(b.subjectName || "Information not yet updated").trim(),
        String(b.facultyName || "Information not yet updated").trim(),
        String(b.roomCode || "Information not yet updated").trim(),
        branchVal,
        String(b.details || "").trim(),
        String(b.verificationStatus || "Verified").trim(),
        req.user.fullName,
        now
    );
    logAudit({ actorId: req.user.id, actorRole: req.user.role, action: "ADD_TIMETABLE_ENTRY", entityType: "weekly_timetable", entityId: id });
    return res.status(201).json({ success: true, id, message: `Timetable slot added for ${courseVal} ${branchVal} Sec-${sectionVal}.` });
});

router.put("/timetable/:id", requireRoles("admin", "faculty"), (req, res) => {
    const db = getDb();
    const row = db.prepare("SELECT * FROM weekly_timetable WHERE id = ?").get(req.params.id);
    if (!row) return res.status(404).json({ success: false, error: "Timetable entry not found." });
    const b = req.body || {};
    const now = new Date().toISOString();
    const nextBranch = typeof b.branch === "string" && b.branch.trim()
        ? b.branch.trim()
        : typeof b.department === "string" && b.department.trim()
            ? b.department.trim()
            : row.branch || row.department;

    db.prepare(`
        UPDATE weekly_timetable SET
            day_of_week = ?,
            category = ?,
            course = ?,
            branch = ?,
            section = ?,
            start_time = ?,
            end_time = ?,
            title = ?,
            subject_name = ?,
            faculty_name = ?,
            room_code = ?,
            department = ?,
            details = ?,
            verification_status = ?,
            updated_by = ?,
            updated_at = ?
        WHERE id = ?
    `).run(
        TIMETABLE_DAYS.includes(b.dayOfWeek) ? b.dayOfWeek : row.day_of_week,
        TIMETABLE_CATEGORIES.includes(b.category) ? b.category : row.category,
        typeof b.course === "string" && b.course.trim() ? b.course.trim() : row.course,
        nextBranch,
        typeof b.section === "string" && b.section.trim() ? b.section.trim().toUpperCase() : row.section,
        typeof b.startTime === "string" ? b.startTime.trim() : row.start_time,
        typeof b.endTime === "string" ? b.endTime.trim() : row.end_time,
        typeof b.title === "string" && b.title.trim() ? b.title.trim() : row.title,
        typeof b.subjectName === "string" ? b.subjectName.trim() : row.subject_name,
        typeof b.facultyName === "string" ? b.facultyName.trim() : row.faculty_name,
        typeof b.roomCode === "string" ? b.roomCode.trim() : row.room_code,
        nextBranch,
        typeof b.details === "string" ? b.details.trim() : row.details,
        typeof b.verificationStatus === "string" && b.verificationStatus.trim() ? b.verificationStatus.trim() : "Verified",
        req.user.fullName,
        now,
        row.id
    );
    logAudit({ actorId: req.user.id, actorRole: req.user.role, action: "UPDATE_TIMETABLE_ENTRY", entityType: "weekly_timetable", entityId: row.id });
    return res.json({ success: true, message: "Timetable slot updated." });
});

router.delete("/timetable/:id", requireRoles("admin", "faculty"), (req, res) => {
    const db = getDb();
    db.prepare("DELETE FROM weekly_timetable WHERE id = ?").run(req.params.id);
    logAudit({ actorId: req.user.id, actorRole: req.user.role, action: "DELETE_TIMETABLE_ENTRY", entityType: "weekly_timetable", entityId: req.params.id });
    return res.json({ success: true, message: "Timetable slot deleted." });
});

// ---------- PER-ACCOUNT PERSISTENT MEMORY STORAGE ----------

const ALLOWED_MEMORY_KEYS = new Set([
    "theme",
    "activeSection",
    "timetableDay",
    "timetableFilter",
    "canteenFilters",
    "noticeFilter",
    "communityFilter",
    "libraryFilters",
    "quizFilters",
    "mapState",
    "savedNotes",
    "bookmarks",
    "preferences"
]);

function readUserMemory(db, userId) {
    const row = db
        .prepare("SELECT memory_json, updated_at FROM user_memory_state WHERE user_id = ?")
        .get(userId);
    if (!row) return { memory: {}, updatedAt: null };
    try {
        const parsed = JSON.parse(row.memory_json);
        return {
            memory: parsed && typeof parsed === "object" && !Array.isArray(parsed) ? parsed : {},
            updatedAt: row.updated_at || null
        };
    } catch {
        return { memory: {}, updatedAt: row.updated_at || null };
    }
}

router.get("/memory", (req, res) => {
    const db = getDb();
    const { memory, updatedAt } = readUserMemory(db, req.user.id);
    return res.json({ success: true, memory, updatedAt });
});

function handleSaveMemory(req, res) {
    const patch = req.body && typeof req.body === "object" && !Array.isArray(req.body) ? req.body : null;
    if (!patch) {
        return res.status(400).json({ success: false, error: "Memory payload must be a JSON object." });
    }

    const db = getDb();
    const { memory: existing } = readUserMemory(db, req.user.id);
    const merged = req.method === "PUT" ? {} : { ...existing };

    for (const [k, v] of Object.entries(patch)) {
        if (!ALLOWED_MEMORY_KEYS.has(k)) continue;
        if (v === undefined) continue;
        if (v === null) {
            delete merged[k];
        } else {
            merged[k] = v;
        }
    }

    const serialized = JSON.stringify(merged);
    if (serialized.length > 65536) {
        return res.status(413).json({ success: false, error: "Account memory storage limit (64KB) exceeded." });
    }

    const now = new Date().toISOString();
    db.prepare(`
        INSERT INTO user_memory_state (user_id, memory_json, updated_at)
        VALUES (?, ?, ?)
        ON CONFLICT(user_id) DO UPDATE SET
            memory_json = excluded.memory_json,
            updated_at = excluded.updated_at
    `).run(req.user.id, serialized, now);

    return res.json({ success: true, memory: merged, updatedAt: now });
}

router.put("/memory", handleSaveMemory);
router.patch("/memory", handleSaveMemory);

export default router;
