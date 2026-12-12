import crypto from "crypto";
import { getDb } from "../db/database.js";

// Active SSE response streams keyed by userId
const sseClients = new Map();

function safeJsonParse(str, fallback) {
    try {
        return JSON.parse(str);
    } catch {
        return fallback;
    }
}

export function mapCategoryFromType(type) {
    if (type === "library") return "library";
    if (type === "notice") return "notice";
    if (type === "reply" || type === "community") return "community";
    if (type === "challenge" || type === "quiz") return "quiz";
    if (type === "club") return "club";
    return "academic";
}

function normalizeStatus(row) {
    const raw = row.status;
    if (raw === "accepted" || raw === "declined" || raw === "cleared" || raw === "pending" || raw === "read") {
        return raw;
    }
    const meta = safeJsonParse(row.meta_json, {});
    if (row.type === "challenge" && meta?.challengeId && !row.is_read) {
        return "pending";
    }
    return row.is_read ? "read" : "unread";
}

export function isAllowedAlertNotification(category, type) {
    return (
        category === "notice" ||
        type === "notice" ||
        type === "challenge" ||
        category === "quiz"
    );
}

export function getNotificationSnapshot(userId) {
    const db = getDb();
    // Only Noticeboard notifications and Online Challenge alerts appear in the Notification Centre; exclude declined/cleared
    const rows = db
        .prepare(`
            SELECT id, category, entity_id, type, status, title, message, link_section, meta_json,
                   is_read, read_at, responded_at, created_at
            FROM notifications
            WHERE user_id = ?
              AND COALESCE(status, 'unread') NOT IN ('declined', 'cleared')
              AND (category IN ('notice', 'quiz') OR type IN ('notice', 'challenge'))
            ORDER BY created_at DESC
            LIMIT 50
        `)
        .all(userId);

    const notifications = rows.map((row) => ({
        ...row,
        status: normalizeStatus(row),
        category: row.category || mapCategoryFromType(row.type),
        is_read: Boolean(row.is_read),
        meta: safeJsonParse(row.meta_json, {})
    }));

    const unreadByCategory = {
        library: 0,
        notice: 0,
        community: 0,
        quiz: 0,
        club: 0,
        academic: 0
    };

    let unreadCount = 0;
    for (const n of notifications) {
        if (!n.is_read) {
            unreadCount += 1;
            const cat = unreadByCategory[n.category] !== undefined ? n.category : "academic";
            unreadByCategory[cat] += 1;
        }
    }

    return {
        unreadCount,
        unreadByCategory,
        notifications
    };
}

export function registerSseClient(userId, res) {
    if (!sseClients.has(userId)) {
        sseClients.set(userId, new Set());
    }
    sseClients.get(userId).add(res);

    const snapshot = getNotificationSnapshot(userId);
    res.write(`event: notifications\ndata: ${JSON.stringify(snapshot)}\n\n`);

    const keepAlive = setInterval(() => {
        try {
            res.write(": keepalive\n\n");
        } catch {
            clearInterval(keepAlive);
        }
    }, 25000);

    return () => {
        clearInterval(keepAlive);
        const set = sseClients.get(userId);
        if (set) {
            set.delete(res);
            if (set.size === 0) sseClients.delete(userId);
        }
    };
}

export function emitNotificationUpdate(userId) {
    const clients = sseClients.get(userId);
    if (!clients || clients.size === 0) return;

    const snapshot = getNotificationSnapshot(userId);
    const payload = `event: notifications\ndata: ${JSON.stringify(snapshot)}\n\n`;
    for (const res of clients) {
        try {
            res.write(payload);
        } catch {
            clients.delete(res);
        }
    }
}

export function createNotification({
    userId,
    category,
    entityId = null,
    type = "academic",
    status,
    title,
    message,
    linkSection = "overview",
    meta = {}
}) {
    const db = getDb();
    const resolvedCat = category || mapCategoryFromType(type);
    if (!isAllowedAlertNotification(resolvedCat, type)) {
        return null;
    }
    const resolvedStatus = status || (type === "challenge" && meta?.challengeId ? "pending" : "unread");

    // Prevent duplicate re-delivery for the same user + entity if already declined, or duplicate pending invitations
    if (entityId && type === "challenge") {
        const existing = db
            .prepare(`
                SELECT id, status FROM notifications
                WHERE user_id = ? AND entity_id = ? AND type = 'challenge'
                  AND (status = 'declined' OR (status IN ('pending', 'accepted') AND ? = 'pending'))
                LIMIT 1
            `)
            .get(userId, entityId, resolvedStatus);
        if (existing) {
            return existing.id;
        }
    }

    const id = `ntf-${crypto.randomUUID().slice(0, 10)}`;
    const now = new Date().toISOString();

    db.prepare(`
        INSERT INTO notifications (
            id, user_id, category, entity_id, type, status, title, message, link_section, meta_json, is_read, created_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 0, ?)
    `).run(id, userId, resolvedCat, entityId, type, resolvedStatus, title, message, linkSection, JSON.stringify(meta), now);

    emitNotificationUpdate(userId);
    return id;
}

export function broadcastNotification({
    roles = ["student"],
    category,
    entityId = null,
    type = "notice",
    title,
    message,
    linkSection = "notices"
}) {
    const db = getDb();
    const placeholders = roles.map(() => "?").join(",");
    const targets = db
        .prepare(`SELECT id FROM users WHERE is_active = 1 AND role IN (${placeholders})`)
        .all(...roles);

    for (const user of targets) {
        createNotification({
            userId: user.id,
            category: category || mapCategoryFromType(type),
            entityId,
            type,
            title,
            message,
            linkSection
        });
    }
}

export function listUserNotifications(userId) {
    return getNotificationSnapshot(userId);
}

export function markNotificationRead(userId, notificationId) {
    const db = getDb();
    const now = new Date().toISOString();

    if (notificationId === "all") {
        db.prepare(`
            UPDATE notifications
            SET is_read = 1,
                read_at = ?,
                status = CASE WHEN status IN ('unread', 'pending') THEN 'read' ELSE status END
            WHERE user_id = ? AND status NOT IN ('declined', 'cleared') AND is_read = 0
        `).run(now, userId);
    } else {
        db.prepare(`
            UPDATE notifications
            SET is_read = 1,
                read_at = ?,
                status = CASE WHEN status IN ('unread', 'pending') THEN 'read' ELSE status END
            WHERE id = ? AND user_id = ? AND status NOT IN ('declined', 'cleared') AND is_read = 0
        `).run(now, notificationId, userId);
    }

    emitNotificationUpdate(userId);
    return getNotificationSnapshot(userId);
}

export function clearAllNotifications(userId) {
    const db = getDb();
    const now = new Date().toISOString();
    db.prepare(`
        UPDATE notifications
        SET status = 'cleared',
            is_read = 1,
            read_at = COALESCE(read_at, ?),
            responded_at = COALESCE(responded_at, ?)
        WHERE user_id = ? AND COALESCE(status, 'unread') NOT IN ('declined', 'cleared')
    `).run(now, now, userId);

    emitNotificationUpdate(userId);
    return getNotificationSnapshot(userId);
}

export function markInformationalNotificationsSeen(userId) {
    const db = getDb();
    const now = new Date().toISOString();
    // Mark informational (non-pending-invitation) unread notifications as read when user opens Alerts
    db.prepare(`
        UPDATE notifications
        SET is_read = 1,
            read_at = ?,
            status = CASE WHEN status = 'unread' THEN 'read' ELSE status END
        WHERE user_id = ?
          AND COALESCE(status, 'unread') = 'unread'
          AND is_read = 0
    `).run(now, userId);

    emitNotificationUpdate(userId);
    return getNotificationSnapshot(userId);
}

export function markEntityNotificationsRead(userId, { category, entityId = null }) {
    const db = getDb();
    const now = new Date().toISOString();

    if (entityId) {
        db.prepare(`
            UPDATE notifications
            SET is_read = 1,
                read_at = ?,
                status = CASE WHEN status IN ('unread', 'pending') THEN 'read' ELSE status END
            WHERE user_id = ? AND category = ? AND status NOT IN ('declined', 'cleared') AND is_read = 0 AND (entity_id = ? OR entity_id IS NULL)
        `).run(now, userId, category, entityId);
    } else if (category) {
        db.prepare(`
            UPDATE notifications
            SET is_read = 1,
                read_at = ?,
                status = CASE WHEN status IN ('unread', 'pending') THEN 'read' ELSE status END
            WHERE user_id = ? AND category = ? AND status NOT IN ('declined', 'cleared') AND is_read = 0
        `).run(now, userId, category);
    }

    emitNotificationUpdate(userId);
    return getNotificationSnapshot(userId);
}

/**
 * Synchronizes notification status when a user responds to an invitation notification directly or via challenge arena.
 */
export function syncChallengeNotificationsForUser(userId, challengeId, decision) {
    const db = getDb();
    const now = new Date().toISOString();
    const targetStatus = decision === "accept" || decision === "accepted" ? "accepted" : "declined";
    db.prepare(`
        UPDATE notifications
        SET status = ?, is_read = 1, read_at = ?, responded_at = ?
        WHERE user_id = ? AND type = 'challenge' AND (entity_id = ? OR meta_json LIKE ?)
    `).run(targetStatus, now, now, userId, challengeId, `%${challengeId}%`);
    emitNotificationUpdate(userId);
}

/**
 * Atomically handles Accept / Decline on a notification row, updates any linked quiz challenge,
 * prevents duplicate accept/decline, and permanently hides declined notifications from active view.
 */
export function respondToNotification(user, notificationId, action) {
    if (!["accept", "decline"].includes(action)) {
        const err = new Error("action must be 'accept' or 'decline'.");
        err.statusCode = 400;
        throw err;
    }

    const db = getDb();
    const now = new Date().toISOString();
    const nowMs = Date.now();
    const decision = action === "accept" ? "accepted" : "declined";

    let linkedChallengeId = null;
    let outcome = decision;
    let committed = false;

    db.exec("BEGIN IMMEDIATE");
    try {
        const notif = db
            .prepare("SELECT * FROM notifications WHERE id = ? AND user_id = ?")
            .get(notificationId, user.id);

        if (!notif) {
            const err = new Error("Notification not found.");
            err.statusCode = 404;
            throw err;
        }

        const currentStatus = normalizeStatus(notif);
        if (currentStatus === "accepted") {
            const err = new Error("This notification has already been accepted.");
            err.statusCode = 409;
            throw err;
        }
        if (currentStatus === "declined") {
            const err = new Error("This notification has already been declined.");
            err.statusCode = 409;
            throw err;
        }

        const meta = safeJsonParse(notif.meta_json, {});
        linkedChallengeId = meta?.challengeId || notif.entity_id || null;

        if (notif.type === "challenge" && linkedChallengeId) {
            const challenge = db.prepare("SELECT * FROM quiz_challenges WHERE id = ?").get(linkedChallengeId);
            if (challenge) {
                if (action === "accept") {
                    if (challenge.challenger_id === user.id) {
                        const err = new Error("Cannot accept your own challenge invitation.");
                        err.statusCode = 400;
                        throw err;
                    }
                    if (challenge.status !== "Pending") {
                        // Commit notification status='read' so stale invitation stops appearing pending
                        db.prepare("UPDATE notifications SET status = 'read', is_read = 1, read_at = ? WHERE id = ?").run(now, notif.id);
                        db.exec("COMMIT");
                        committed = true;
                        emitNotificationUpdate(user.id);
                        const err = new Error(`Challenge is no longer pending (status: ${challenge.status}).`);
                        err.statusCode = 409;
                        throw err;
                    }
                    if (challenge.opponent_id && challenge.opponent_id !== user.id) {
                        const err = new Error("This challenge belongs to another student.");
                        err.statusCode = 403;
                        throw err;
                    }

                    const endsAt = nowMs + challenge.duration_seconds * 1000;
                    db.prepare(`
                        UPDATE quiz_challenges
                        SET opponent_id = ?, opponent_branch = ?, status = 'Active', started_at = ?, ends_at = ?
                        WHERE id = ?
                    `).run(user.id, user.department || "", nowMs, endsAt, challenge.id);
                    db.prepare("INSERT OR IGNORE INTO quiz_attempts (challenge_id, user_id) VALUES (?, ?)").run(
                        challenge.id,
                        user.id
                    );
                } else if (challenge.status === "Pending" && (!challenge.opponent_id || challenge.opponent_id === user.id)) {
                    if (challenge.opponent_id === user.id) {
                        db.prepare("UPDATE quiz_challenges SET status = 'Declined' WHERE id = ?").run(challenge.id);
                    }
                }
            }
        }

        db.prepare(`
            UPDATE notifications
            SET status = ?, is_read = 1, read_at = ?, responded_at = ?
            WHERE id = ? AND user_id = ?
        `).run(decision, now, now, notif.id, user.id);

        db.exec("COMMIT");
        committed = true;

        // Notify challenger outside transaction
        if (notif.type === "challenge" && linkedChallengeId) {
            const ch = db.prepare("SELECT challenger_id, branch_category, opponent_id FROM quiz_challenges WHERE id = ?").get(linkedChallengeId);
            if (ch && ch.challenger_id !== user.id) {
                if (action === "accept") {
                    createNotification({
                        userId: ch.challenger_id,
                        category: "quiz",
                        entityId: linkedChallengeId,
                        type: "challenge",
                        status: "unread",
                        title: "Challenge Accepted — Match Started!",
                        message: `${user.fullName} accepted your ${ch.branch_category} quiz! Enter the match now.`,
                        linkSection: "quizzes"
                    });
                } else if (ch.opponent_id === user.id) {
                    createNotification({
                        userId: ch.challenger_id,
                        category: "quiz",
                        entityId: linkedChallengeId,
                        type: "challenge",
                        status: "unread",
                        title: "Challenge Declined",
                        message: `${user.fullName} declined your ${ch.branch_category} quiz challenge.`,
                        linkSection: "quizzes"
                    });
                }
            }
        }
    } catch (err) {
        if (!committed) {
            try {
                db.exec("ROLLBACK");
            } catch {
                // Ignore rollback errors
            }
        }
        throw err;
    }

    emitNotificationUpdate(user.id);
    return {
        decision: outcome,
        challengeId: linkedChallengeId,
        snapshot: getNotificationSnapshot(user.id)
    };
}
