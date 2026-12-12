import crypto from "crypto";
import { ENV } from "../config/env.js";
import { getDb } from "../db/database.js";
import { hashPassword, verifyPassword } from "../utils/password.js";

function signSessionId(sessionId) {
    return crypto
        .createHmac("sha256", ENV.SESSION_SECRET)
        .update(sessionId)
        .digest("hex");
}

function createSignedToken(sessionId) {
    return `${sessionId}.${signSessionId(sessionId)}`;
}

function verifySignedToken(token) {
    if (typeof token !== "string" || !token.includes(".")) return null;
    const dotIndex = token.indexOf(".");
    const sessionId = token.slice(0, dotIndex);
    const providedSig = token.slice(dotIndex + 1);
    if (!sessionId || !providedSig) return null;

    const expectedSig = signSessionId(sessionId);
    const providedBuf = Buffer.from(providedSig, "utf8");
    const expectedBuf = Buffer.from(expectedSig, "utf8");
    if (providedBuf.length !== expectedBuf.length) return null;
    if (!crypto.timingSafeEqual(providedBuf, expectedBuf)) return null;

    return sessionId;
}

export function parseCookies(cookieHeader) {
    const cookies = {};
    if (typeof cookieHeader !== "string" || !cookieHeader) return cookies;
    for (const pair of cookieHeader.split(";")) {
        const idx = pair.indexOf("=");
        if (idx === -1) continue;
        const key = pair.slice(0, idx).trim();
        const val = pair.slice(idx + 1).trim();
        if (key) {
            try {
                cookies[key] = decodeURIComponent(val);
            } catch {
                cookies[key] = val;
            }
        }
    }
    return cookies;
}

export function sanitizeUser(row) {
    if (!row) return null;
    const parseArr = (str) => {
        try {
            const parsed = JSON.parse(str || "[]");
            return Array.isArray(parsed) ? parsed : [];
        } catch {
            return [];
        }
    };

    return {
        id: row.id,
        role: row.role,
        fullName: row.full_name,
        email: row.email,
        emailVerified: Boolean(row.email_verified),
        phone: row.phone || "",
        phoneVerified: Boolean(row.phone_verified),
        authProvider: row.auth_provider,
        studentId: row.student_id || "",
        collegeName: row.college_name || "",
        department: row.department || "CSE",
        academicYear: row.academic_year || "",
        semester: row.semester || "",
        section: row.section || "",
        admissionYear: row.admission_year || "",
        skills: parseArr(row.skills_json),
        hobbies: row.hobbies || "",
        interests: row.interests || "",
        careerGoal: row.career_goal || "",
        clubsInterest: parseArr(row.clubs_interest_json),
        avatarDataUrl: row.avatar_data_url || "",
        privacyPublicProfile: Boolean(row.privacy_public_profile),
        privacyOnlineChallenges: Boolean(row.privacy_online_challenges),
        isActive: Boolean(row.is_active),
        lastSeenAt: row.last_seen_at,
        lifetimeCredits: Number(row.lifetime_credits || 0),
        weeklyCredits: Number(row.weekly_credits || 0),
        monthlyCredits: Number(row.monthly_credits || 0),
        currentStreak: Number(row.current_streak || 0),
        longestStreak: Number(row.longest_streak || 0),
        rankTitle: row.rank_title || "Beginner"
    };
}

export function findUserByLoginIdentifier(identifier) {
    if (typeof identifier !== "string") return null;
    const norm = identifier.trim().toLowerCase();
    if (!norm) return null;

    const db = getDb();
    return db
        .prepare(`
            SELECT * FROM users
            WHERE lower(email) = ? OR lower(student_id) = ? OR lower(phone) = ?
            LIMIT 1
        `)
        .get(norm, norm, norm);
}

export function findUserById(userId) {
    const db = getDb();
    return db.prepare("SELECT * FROM users WHERE id = ? LIMIT 1").get(userId);
}

export function authenticateWithPassword(identifier, password) {
    const user = findUserByLoginIdentifier(identifier);
    if (!user || !user.password_hash || !user.is_active) {
        return null;
    }

    const ok = verifyPassword(password, user.password_hash);
    if (!ok) return null;
    return sanitizeUser(user);
}

export function createUserRecord(payload) {
    const db = getDb();
    const now = new Date().toISOString();
    const id = `usr-${crypto.randomUUID().slice(0, 10)}`;

    const email = payload.email.trim().toLowerCase();
    const phone = payload.phone ? payload.phone.trim() : null;
    const studentId = payload.studentId ? payload.studentId.trim().toUpperCase() : null;

    const existingEmail = db.prepare("SELECT id FROM users WHERE lower(email) = ?").get(email);
    if (existingEmail) {
        const err = new Error("An account with this email already exists.");
        err.statusCode = 409;
        throw err;
    }

    if (phone) {
        const existingPhone = db.prepare("SELECT id FROM users WHERE phone = ?").get(phone);
        if (existingPhone) {
            const err = new Error("An account with this phone number already exists.");
            err.statusCode = 409;
            throw err;
        }
    }

    if (studentId) {
        const existingSid = db.prepare("SELECT id FROM users WHERE lower(student_id) = ?").get(studentId.toLowerCase());
        if (existingSid) {
            const err = new Error("This Student ID / Enrollment Number is already registered.");
            err.statusCode = 409;
            throw err;
        }
    }

    const passwordHash = payload.password ? hashPassword(payload.password) : null;

    db.prepare(`
        INSERT INTO users (
            id, role, full_name, email, email_verified, phone, phone_verified,
            google_id, auth_provider, password_hash, student_id, college_name,
            department, academic_year, semester, section, admission_year,
            skills_json, hobbies, interests, career_goal, clubs_interest_json,
            avatar_data_url, last_seen_at, created_at, updated_at
        ) VALUES (
            ?, 'student', ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?,
            ?, ?, ?, ?, ?, ?, ?, ?, ?
        )
    `).run(
        id,
        payload.fullName.trim(),
        email,
        payload.emailVerified ? 1 : 0,
        phone,
        payload.phoneVerified ? 1 : 0,
        payload.googleId || null,
        payload.authProvider || "email",
        passwordHash,
        studentId,
        (payload.collegeName || "JNCT College").trim(),
        (payload.department || "CSE").trim(),
        (payload.academicYear || "1st Year").trim(),
        (payload.semester || "Semester 1").trim(),
        (payload.section || "A").trim(),
        (payload.admissionYear || "2026").trim(),
        JSON.stringify(Array.isArray(payload.skills) ? payload.skills.slice(0, 15) : []),
        (payload.hobbies || "").trim(),
        (payload.interests || "").trim(),
        (payload.careerGoal || "").trim(),
        JSON.stringify(Array.isArray(payload.clubsInterest) ? payload.clubsInterest.slice(0, 10) : []),
        payload.avatarDataUrl || "",
        now,
        now,
        now
    );

    return sanitizeUser(findUserById(id));
}

export function issueVerificationCode({ userId = null, target, purpose }) {
    const db = getDb();
    const code = String(crypto.randomInt(100000, 999999));
    const now = Date.now();
    const expiresAt = now + 10 * 60 * 1000; // 10 minutes
    const id = `tok-${crypto.randomUUID().slice(0, 10)}`;

    // Invalidate earlier unconsumed codes for same target+purpose
    db.prepare("UPDATE verification_tokens SET consumed = 1 WHERE target = ? AND purpose = ? AND consumed = 0").run(
        target.toLowerCase(),
        purpose
    );

    db.prepare(`
        INSERT INTO verification_tokens (id, user_id, target, purpose, code_hash, attempts, expires_at, consumed, created_at)
        VALUES (?, ?, ?, ?, ?, 0, ?, 0, ?)
    `).run(id, userId, target.toLowerCase(), purpose, hashPassword(code), expiresAt, now);

    return { code, expiresAt };
}

export function verifyCodeToken({ target, purpose, code }) {
    const db = getDb();
    const token = db
        .prepare(`
            SELECT * FROM verification_tokens
            WHERE target = ? AND purpose = ? AND consumed = 0
            ORDER BY created_at DESC
            LIMIT 1
        `)
        .get(target.trim().toLowerCase(), purpose);

    if (!token) {
        return { valid: false, error: "No active verification code found. Please request a new one." };
    }

    if (Date.now() > token.expires_at) {
        db.prepare("UPDATE verification_tokens SET consumed = 1 WHERE id = ?").run(token.id);
        return { valid: false, error: "Verification code expired. Please request a new code." };
    }

    if (token.attempts >= 5) {
        db.prepare("UPDATE verification_tokens SET consumed = 1 WHERE id = ?").run(token.id);
        return { valid: false, error: "Too many failed attempts. Please request a fresh code." };
    }

    const ok = verifyPassword(String(code).trim(), token.code_hash);
    if (!ok) {
        db.prepare("UPDATE verification_tokens SET attempts = attempts + 1 WHERE id = ?").run(token.id);
        return { valid: false, error: "Incorrect verification code." };
    }

    db.prepare("UPDATE verification_tokens SET consumed = 1 WHERE id = ?").run(token.id);
    return { valid: true, userId: token.user_id };
}

export function createSession(userId) {
    const db = getDb();
    const sessionId = crypto.randomBytes(24).toString("hex");
    const now = Date.now();
    const expiresAt = now + ENV.SESSION_TTL_MS;

    db.prepare(`
        INSERT INTO sessions (id, user_id, expires_at, created_at)
        VALUES (?, ?, ?, ?)
    `).run(sessionId, userId, expiresAt, now);

    db.prepare("UPDATE users SET last_seen_at = ? WHERE id = ?").run(new Date(now).toISOString(), userId);

    return {
        sessionId,
        token: createSignedToken(sessionId)
    };
}

export function getSessionFromRequest(req) {
    const cookies = parseCookies(req.headers.cookie);
    const rawToken = cookies[ENV.SESSION_COOKIE_NAME];
    if (!rawToken) return null;

    const sessionId = verifySignedToken(rawToken);
    if (!sessionId) return null;

    const db = getDb();
    const session = db.prepare("SELECT * FROM sessions WHERE id = ?").get(sessionId);
    if (!session) return null;

    if (Date.now() > session.expires_at) {
        db.prepare("DELETE FROM sessions WHERE id = ?").run(sessionId);
        return null;
    }

    const userRow = findUserById(session.user_id);
    if (!userRow || !userRow.is_active) {
        db.prepare("DELETE FROM sessions WHERE id = ?").run(sessionId);
        return null;
    }

    const lastSeenMs = userRow.last_seen_at ? Date.parse(userRow.last_seen_at) : 0;
    if (!lastSeenMs || Number.isNaN(lastSeenMs) || Date.now() - lastSeenMs > 120_000) {
        db.prepare("UPDATE users SET last_seen_at = ? WHERE id = ?").run(new Date().toISOString(), userRow.id);
    }

    return {
        sessionId,
        user: sanitizeUser(userRow)
    };
}

export function destroySessionFromRequest(req) {
    const cookies = parseCookies(req.headers.cookie);
    const rawToken = cookies[ENV.SESSION_COOKIE_NAME];
    if (!rawToken) return false;

    const sessionId = verifySignedToken(rawToken);
    if (!sessionId) return false;

    const db = getDb();
    const res = db.prepare("DELETE FROM sessions WHERE id = ?").run(sessionId);
    return res.changes > 0;
}

export function destroyAllUserSessions(userId) {
    const db = getDb();
    db.prepare("DELETE FROM sessions WHERE user_id = ?").run(userId);
}

export function setSessionCookie(res, token, req) {
    const maxAgeSec = Math.floor(ENV.SESSION_TTL_MS / 1000);
    const isHttps = Boolean(req?.secure || req?.get?.("x-forwarded-proto") === "https" || ENV.FORCE_HTTPS);
    const isCrossOrigin = Boolean(req?.headers?.origin && ENV.CORS_ORIGINS.includes(req.headers.origin));
    const parts = [
        `${ENV.SESSION_COOKIE_NAME}=${encodeURIComponent(token)}`,
        "Path=/",
        "HttpOnly",
        isCrossOrigin && isHttps ? "SameSite=None" : "SameSite=Lax",
        `Max-Age=${maxAgeSec}`
    ];
    if (isHttps) parts.push("Secure");
    res.setHeader("Set-Cookie", parts.join("; "));
}

export function clearSessionCookie(res, req) {
    const isHttps = Boolean(req?.secure || req?.get?.("x-forwarded-proto") === "https" || ENV.FORCE_HTTPS);
    const isCrossOrigin = Boolean(req?.headers?.origin && ENV.CORS_ORIGINS.includes(req.headers.origin));
    const parts = [
        `${ENV.SESSION_COOKIE_NAME}=`,
        "Path=/",
        "HttpOnly",
        isCrossOrigin && isHttps ? "SameSite=None" : "SameSite=Lax",
        "Max-Age=0"
    ];
    if (isHttps) parts.push("Secure");
    res.setHeader("Set-Cookie", parts.join("; "));
}
