import crypto from "crypto";
import { getDb } from "../db/database.js";

export function logAudit({ actorId = null, actorRole = null, action, entityType, entityId = null, details = {} }) {
    try {
        const db = getDb();
        db.prepare(`
            INSERT INTO audit_logs (id, actor_id, actor_role, action, entity_type, entity_id, details_json, created_at)
            VALUES (?, ?, ?, ?, ?, ?, ?, ?)
        `).run(
            `aud-${crypto.randomUUID().slice(0, 10)}`,
            actorId,
            actorRole,
            action,
            entityType,
            entityId,
            JSON.stringify(details),
            new Date().toISOString()
        );
    } catch (err) {
        console.error("Audit log error:", err.message);
    }
}

export function listAuditLogs(limit = 50) {
    const db = getDb();
    return db
        .prepare(`
            SELECT a.*, u.full_name AS actor_name, u.email AS actor_email
            FROM audit_logs a
            LEFT JOIN users u ON u.id = a.actor_id
            ORDER BY a.created_at DESC
            LIMIT ?
        `)
        .all(limit);
}
