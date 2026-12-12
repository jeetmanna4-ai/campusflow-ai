import express from "express";
import crypto from "crypto";
import { ENV } from "../config/env.js";
import { getDb } from "../db/database.js";
import { requireAuthApi } from "../middleware/auth.js";
import { createRateLimiter } from "../middleware/rateLimiter.js";
import { logAudit } from "../services/auditService.js";
import {
    authenticateWithPassword,
    clearSessionCookie,
    createSession,
    createUserRecord,
    destroyAllUserSessions,
    destroySessionFromRequest,
    findUserById,
    findUserByLoginIdentifier,
    issueVerificationCode,
    sanitizeUser,
    setSessionCookie,
    verifyCodeToken
} from "../services/authService.js";
import { sendSmsOtp, sendTransactionalEmail } from "../services/emailService.js";
import { createNotification, getNotificationSnapshot } from "../services/notificationService.js";
import { hashPassword } from "../utils/password.js";

const router = express.Router();
const authLimiter = createRateLimiter({ windowMs: 60_000, max: 30, keyPrefix: "auth" });

function getBaseUrl(req) {
    const proto = req.get("x-forwarded-proto") || req.protocol || "http";
    return `${proto}://${req.get("host")}`;
}

function seedInitialUserNotifications(userId) {
    const db = getDb();
    const totalEver = db.prepare("SELECT COUNT(*) AS c FROM notifications WHERE user_id = ?").get(userId)?.c || 0;
    if (totalEver > 0) return;

    createNotification({
        userId,
        category: "notice",
        entityId: "not-rgpv-01",
        type: "notice",
        title: "Pinned RGPV Portal Notice",
        message: "Review exam form and enrollment verification guidelines in the Noticeboard.",
        linkSection: "notices"
    });
    createNotification({
        userId,
        category: "library",
        entityId: "bk-09",
        type: "library",
        title: "Smart Library Catalogue Ready",
        message: "Explore 35 textbooks, shelf locations, and manage your reading loans.",
        linkSection: "library"
    });
    createNotification({
        userId,
        category: "community",
        entityId: "post-104",
        type: "reply",
        title: "Campus FAQ Thread Highlight",
        message: "Read the RGPV payment & enrollment verification guide in Community.",
        linkSection: "community"
    });
}

function validateAvatarDataUrl(url) {
    if (!url) return "";
    if (typeof url !== "string") return "";
    const trimmed = url.trim();
    if (!trimmed) return "";
    if (!/^data:image\/(png|jpeg|jpg|webp);base64,[A-Za-z0-9+/=]+$/.test(trimmed)) {
        const err = new Error("Profile photo must be a valid PNG, JPEG, or WebP image.");
        err.statusCode = 400;
        throw err;
    }
    if (trimmed.length > 420_000) {
        const err = new Error("Profile photo is too large (max ~300KB).");
        err.statusCode = 400;
        throw err;
    }
    return trimmed;
}

function parseListField(val) {
    if (Array.isArray(val)) {
        return val.map((x) => String(x).trim()).filter(Boolean).slice(0, 15);
    }
    if (typeof val === "string") {
        return val
            .split(",")
            .map((x) => x.trim())
            .filter(Boolean)
            .slice(0, 15);
    }
    return [];
}

router.get("/providers", (_req, res) => {
    return res.json({
        success: true,
        googleOAuthConfigured: ENV.GOOGLE_OAUTH_CONFIGURED,
        smsProviderConfigured: ENV.SMS_PROVIDER_CONFIGURED,
        emailProviderConfigured: ENV.EMAIL_PROVIDER_CONFIGURED,
        isProduction: ENV.IS_PRODUCTION
    });
});

router.post("/login", authLimiter, async (req, res, next) => {
    try {
        const { identifier, email, username, password, portal } = req.body || {};
        const loginId = identifier || email || username;

        if (typeof loginId !== "string" || !loginId.trim()) {
            return res.status(400).json({
                success: false,
                error: "Please enter your email, Student ID, or phone number."
            });
        }

        if (typeof password !== "string" || !password) {
            return res.status(400).json({
                success: false,
                error: "Please enter your password."
            });
        }

        const user = authenticateWithPassword(loginId, password);
        if (!user) {
            return res.status(401).json({
                success: false,
                error: "Invalid credentials or inactive account."
            });
        }

        if (portal === "faculty" && !["faculty", "admin"].includes(user.role)) {
            return res.status(403).json({
                success: false,
                error: "This tab is restricted to Faculty & Staff accounts. Students please use the Sign In tab."
            });
        }

        if (!user.emailVerified && user.authProvider === "email") {
            if (!ENV.EMAIL_PROVIDER_CONFIGURED && ENV.IS_PRODUCTION) {
                return res.status(503).json({
                    success: false,
                    error: "Email verification service is not configured on this server."
                });
            }

            const { code } = issueVerificationCode({
                userId: user.id,
                target: user.email,
                purpose: "email_verify"
            });

            const verifyUrl = `${getBaseUrl(req)}/api/auth/verify-email-link?email=${encodeURIComponent(user.email)}&code=${encodeURIComponent(code)}`;
            await sendTransactionalEmail({
                to: user.email,
                subject: "Verify your CampusFlow AI account",
                text: `Your CampusFlow AI verification code is ${code}. It expires in 10 minutes. Or verify at: ${verifyUrl}`,
                html: `<p>Your CampusFlow AI verification code is <strong>${code}</strong> (expires in 10 minutes).</p><p><a href="${verifyUrl}">Verify Email Address</a></p>`
            });

            return res.status(403).json({
                success: false,
                requiresEmailVerification: true,
                email: user.email,
                emailProviderConfigured: ENV.EMAIL_PROVIDER_CONFIGURED,
                localVerificationPreview: !ENV.EMAIL_PROVIDER_CONFIGURED && !ENV.IS_PRODUCTION ? code : undefined,
                error: "Please verify your email address before signing in."
            });
        }

        const { token } = createSession(user.id);
        setSessionCookie(res, token, req);
        logAudit({ actorId: user.id, actorRole: user.role, action: "LOGIN_PASSWORD", entityType: "user", entityId: user.id });

        return res.json({
            success: true,
            message: `Welcome back, ${user.fullName}!`,
            user,
            student: user
        });
    } catch (err) {
        return next(err);
    }
});

router.post("/register/email", authLimiter, async (req, res, next) => {
    try {
        if (!ENV.EMAIL_PROVIDER_CONFIGURED && ENV.IS_PRODUCTION) {
            return res.status(503).json({
                success: false,
                error: "Email verification provider (RESEND_API_KEY) is not configured for production registration."
            });
        }

        const body = req.body || {};
        const fullName = typeof body.fullName === "string" ? body.fullName.trim() : "";
        const email = typeof body.email === "string" ? body.email.trim().toLowerCase() : "";
        const password = typeof body.password === "string" ? body.password : "";

        if (fullName.length < 2) {
            return res.status(400).json({ success: false, error: "Full name is required (min 2 characters)." });
        }
        if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
            return res.status(400).json({ success: false, error: "Please enter a valid email address." });
        }
        if (password.length < 8) {
            return res.status(400).json({ success: false, error: "Password must be at least 8 characters long." });
        }

        const avatarDataUrl = validateAvatarDataUrl(body.avatarDataUrl);

        const user = createUserRecord({
            fullName,
            email,
            password,
            emailVerified: false,
            phone: body.phone || null,
            phoneVerified: false,
            authProvider: "email",
            studentId: body.studentId || null,
            collegeName: body.collegeName || "JNCT College",
            department: body.department,
            academicYear: body.academicYear,
            semester: body.semester,
            section: body.section,
            admissionYear: body.admissionYear,
            skills: parseListField(body.skills),
            hobbies: body.hobbies,
            interests: body.interests,
            careerGoal: body.careerGoal,
            clubsInterest: parseListField(body.clubsInterest),
            avatarDataUrl
        });

        const { code } = issueVerificationCode({
            userId: user.id,
            target: user.email,
            purpose: "email_verify"
        });

        const verifyUrl = `${getBaseUrl(req)}/api/auth/verify-email-link?email=${encodeURIComponent(user.email)}&code=${encodeURIComponent(code)}`;
        await sendTransactionalEmail({
            to: user.email,
            subject: "Verify your CampusFlow AI account",
            text: `Welcome to CampusFlow AI, ${user.fullName}. Your verification code is ${code} (valid 10 minutes). Verify link: ${verifyUrl}`,
            html: `<p>Welcome to CampusFlow AI, <strong>${user.fullName}</strong>.</p><p>Your verification code is <strong>${code}</strong> (valid 10 minutes).</p><p><a href="${verifyUrl}">Click to verify your email</a></p>`
        });

        logAudit({ actorId: user.id, actorRole: user.role, action: "REGISTER_EMAIL", entityType: "user", entityId: user.id });

        return res.status(201).json({
            success: true,
            requiresEmailVerification: true,
            email: user.email,
            emailProviderConfigured: ENV.EMAIL_PROVIDER_CONFIGURED,
            localVerificationPreview: !ENV.EMAIL_PROVIDER_CONFIGURED && !ENV.IS_PRODUCTION ? code : undefined,
            message: ENV.EMAIL_PROVIDER_CONFIGURED
                ? "Account created! Check your email for the 6-digit verification code or verification link."
                : "Account created! No external email provider is configured in local mode; use the verification code shown below to activate your account."
        });
    } catch (err) {
        return next(err);
    }
});

router.post("/resend-verification", authLimiter, async (req, res, next) => {
    try {
        if (!ENV.EMAIL_PROVIDER_CONFIGURED && ENV.IS_PRODUCTION) {
            return res.status(503).json({
                success: false,
                error: "Email provider is not configured on this server."
            });
        }

        const cleanEmail = typeof req.body?.email === "string" ? req.body.email.trim().toLowerCase() : "";
        if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(cleanEmail)) {
            return res.status(400).json({ success: false, error: "Valid email address is required." });
        }

        const user = findUserByLoginIdentifier(cleanEmail);
        if (!user) {
            return res.status(404).json({ success: false, error: "No account found for this email address." });
        }
        if (user.email_verified) {
            return res.json({ success: true, alreadyVerified: true, message: "Email is already verified. You can sign in." });
        }

        const { code } = issueVerificationCode({
            userId: user.id,
            target: cleanEmail,
            purpose: "email_verify"
        });

        const verifyUrl = `${getBaseUrl(req)}/api/auth/verify-email-link?email=${encodeURIComponent(cleanEmail)}&code=${encodeURIComponent(code)}`;
        await sendTransactionalEmail({
            to: cleanEmail,
            subject: "CampusFlow AI Email Verification Code",
            text: `Your verification code is ${code}. Link: ${verifyUrl}`,
            html: `<p>Your CampusFlow AI verification code is <strong>${code}</strong>.</p><p><a href="${verifyUrl}">Verify Email Address</a></p>`
        });

        return res.json({
            success: true,
            emailProviderConfigured: ENV.EMAIL_PROVIDER_CONFIGURED,
            localVerificationPreview: !ENV.EMAIL_PROVIDER_CONFIGURED && !ENV.IS_PRODUCTION ? code : undefined,
            message: ENV.EMAIL_PROVIDER_CONFIGURED
                ? "A new verification code was sent to your email."
                : "A fresh verification code was generated for local verification."
        });
    } catch (err) {
        return next(err);
    }
});

router.get("/verify-email-link", authLimiter, (req, res) => {
    const email = typeof req.query.email === "string" ? req.query.email.trim().toLowerCase() : "";
    const code = typeof req.query.code === "string" ? req.query.code.trim() : "";
    if (!email || !code) {
        return res.redirect("/?verify_error=Missing+verification+parameters");
    }

    const check = verifyCodeToken({ target: email, purpose: "email_verify", code });
    if (!check.valid) {
        return res.redirect(`/?verify_error=${encodeURIComponent(check.error)}`);
    }

    const db = getDb();
    db.prepare("UPDATE users SET email_verified = 1, updated_at = ? WHERE lower(email) = ?").run(
        new Date().toISOString(),
        email
    );
    const user = sanitizeUser(findUserByLoginIdentifier(email));
    if (!user) {
        return res.redirect("/?verify_error=Account+not+found");
    }

    seedInitialUserNotifications(user.id);
    const { token } = createSession(user.id);
    setSessionCookie(res, token, req);
    logAudit({ actorId: user.id, actorRole: user.role, action: "VERIFY_EMAIL_LINK", entityType: "user", entityId: user.id });

    return res.redirect("/dashboard.html");
});

router.post("/verify-email", authLimiter, (req, res) => {
    const { email, code } = req.body || {};
    if (typeof email !== "string" || !email.trim() || !code) {
        return res.status(400).json({ success: false, error: "Email and verification code are required." });
    }

    const check = verifyCodeToken({ target: email, purpose: "email_verify", code });
    if (!check.valid) {
        return res.status(400).json({ success: false, error: check.error });
    }

    const db = getDb();
    db.prepare("UPDATE users SET email_verified = 1, updated_at = ? WHERE lower(email) = ?").run(
        new Date().toISOString(),
        email.trim().toLowerCase()
    );

    const userRow = findUserByLoginIdentifier(email);
    const user = sanitizeUser(userRow);
    seedInitialUserNotifications(user.id);

    const { token } = createSession(user.id);
    setSessionCookie(res, token, req);

    logAudit({ actorId: user.id, actorRole: user.role, action: "VERIFY_EMAIL", entityType: "user", entityId: user.id });

    return res.json({
        success: true,
        message: "Email verified! Signing you in...",
        user,
        student: user
    });
});

router.post("/otp/request", authLimiter, async (req, res, next) => {
    try {
        if (!ENV.SMS_PROVIDER_CONFIGURED) {
            return res.status(503).json({
                success: false,
                error: "Phone OTP authentication is disabled because no SMS provider (SMS_WEBHOOK_URL / SMS_API_KEY) is configured."
            });
        }

        const { phone, mode } = req.body || {};
        const cleanPhone = typeof phone === "string" ? phone.trim() : "";

        if (!/^\+?[0-9]{10,15}$/.test(cleanPhone)) {
            return res.status(400).json({
                success: false,
                error: "Enter a valid phone number (10-15 digits, optional + country code)."
            });
        }

        const existing = findUserByLoginIdentifier(cleanPhone);
        if (mode === "login" && !existing) {
            return res.status(404).json({
                success: false,
                error: "No student account found for this phone number. Switch to Register to create one."
            });
        }

        const { code } = issueVerificationCode({
            userId: existing?.id || null,
            target: cleanPhone,
            purpose: "phone_otp"
        });

        await sendSmsOtp({
            to: cleanPhone,
            message: `Your CampusFlow AI OTP is ${code}. Valid for 10 minutes.`
        });

        return res.json({
            success: true,
            existingAccount: Boolean(existing),
            message: "OTP sent to your mobile number."
        });
    } catch (err) {
        return next(err);
    }
});

router.post("/otp/verify", authLimiter, (req, res, next) => {
    try {
        if (!ENV.SMS_PROVIDER_CONFIGURED) {
            return res.status(503).json({
                success: false,
                error: "Phone OTP authentication is disabled because no SMS provider is configured."
            });
        }

        const body = req.body || {};
        const cleanPhone = typeof body.phone === "string" ? body.phone.trim() : "";
        const code = body.code;

        if (!cleanPhone || !code) {
            return res.status(400).json({ success: false, error: "Phone number and OTP code are required." });
        }

        const check = verifyCodeToken({ target: cleanPhone, purpose: "phone_otp", code });
        if (!check.valid) {
            return res.status(400).json({ success: false, error: check.error });
        }

        let userRow = findUserByLoginIdentifier(cleanPhone);
        const db = getDb();

        if (!userRow) {
            const fullName = typeof body.fullName === "string" ? body.fullName.trim() : "";
            const email = typeof body.email === "string" ? body.email.trim().toLowerCase() : "";
            if (fullName.length < 2 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
                return res.status(400).json({
                    success: false,
                    error: "To complete phone registration, provide your full name and valid email address."
                });
            }

            const avatarDataUrl = validateAvatarDataUrl(body.avatarDataUrl);
            const created = createUserRecord({
                fullName,
                email,
                password: null,
                emailVerified: true,
                phone: cleanPhone,
                phoneVerified: true,
                authProvider: "phone",
                studentId: body.studentId || null,
                collegeName: body.collegeName || "JNCT College",
                department: body.department,
                academicYear: body.academicYear,
                semester: body.semester,
                section: body.section,
                admissionYear: body.admissionYear,
                skills: parseListField(body.skills),
                hobbies: body.hobbies,
                interests: body.interests,
                careerGoal: body.careerGoal,
                clubsInterest: parseListField(body.clubsInterest),
                avatarDataUrl
            });
            userRow = findUserById(created.id);
            seedInitialUserNotifications(created.id);
        } else {
            db.prepare("UPDATE users SET phone_verified = 1, updated_at = ? WHERE id = ?").run(
                new Date().toISOString(),
                userRow.id
            );
            userRow = findUserById(userRow.id);
        }

        const user = sanitizeUser(userRow);
        const { token } = createSession(user.id);
        setSessionCookie(res, token, req);
        logAudit({ actorId: user.id, actorRole: user.role, action: "LOGIN_PHONE_OTP", entityType: "user", entityId: user.id });

        return res.json({
            success: true,
            message: `Verified! Welcome, ${user.fullName}.`,
            user,
            student: user
        });
    } catch (err) {
        return next(err);
    }
});

router.get("/google/config", (_req, res) => {
    res.json({
        success: true,
        googleOAuthConfigured: ENV.GOOGLE_OAUTH_CONFIGURED,
        clientIdConfigured: ENV.GOOGLE_OAUTH_CONFIGURED
    });
});

router.get("/google", (req, res) => {
    if (!ENV.GOOGLE_OAUTH_CONFIGURED) {
        return res.status(503).json({
            success: false,
            error: "Google Sign-In is disabled because GOOGLE_CLIENT_ID and GOOGLE_CLIENT_SECRET are not configured."
        });
    }

    const state = crypto.randomBytes(24).toString("hex");
    const callbackUrl = ENV.GOOGLE_CALLBACK_URL || `${getBaseUrl(req)}/api/auth/google/callback`;
    const isHttps = Boolean(req.secure || req.get("x-forwarded-proto") === "https" || ENV.FORCE_HTTPS);
    const cookieParts = [`cf_oauth_state=${state}`, "Path=/", "HttpOnly", "SameSite=Lax", "Max-Age=600"];
    if (isHttps) cookieParts.push("Secure");
    res.setHeader("Set-Cookie", cookieParts.join("; "));

    const params = new URLSearchParams({
        client_id: ENV.GOOGLE_CLIENT_ID,
        redirect_uri: callbackUrl,
        response_type: "code",
        scope: "openid email profile",
        state,
        prompt: "select_account"
    });
    return res.redirect(`https://accounts.google.com/o/oauth2/v2/auth?${params.toString()}`);
});

router.get("/google/callback", authLimiter, async (req, res, next) => {
    try {
        if (!ENV.GOOGLE_OAUTH_CONFIGURED) {
            return res.redirect("/?oauth_error=Google+Sign-In+is+not+configured");
        }

        const { code, state } = req.query || {};
        const rawCookie = req.headers.cookie || "";
        const stateMatch = rawCookie.match(/(?:^|;\s*)cf_oauth_state=([^;]+)/);
        const expectedState = stateMatch ? decodeURIComponent(stateMatch[1]) : "";

        if (!code || !state || !expectedState || state !== expectedState) {
            return res.redirect("/?oauth_error=Invalid+Google+OAuth+state");
        }

        const callbackUrl = ENV.GOOGLE_CALLBACK_URL || `${getBaseUrl(req)}/api/auth/google/callback`;
        const tokenResp = await fetch("https://oauth2.googleapis.com/token", {
            method: "POST",
            headers: { "Content-Type": "application/x-www-form-urlencoded" },
            body: new URLSearchParams({
                code: String(code),
                client_id: ENV.GOOGLE_CLIENT_ID,
                client_secret: ENV.GOOGLE_CLIENT_SECRET,
                redirect_uri: callbackUrl,
                grant_type: "authorization_code"
            })
        });

        const tokenData = await tokenResp.json().catch(() => ({}));
        if (!tokenResp.ok || !tokenData.access_token) {
            return res.redirect("/?oauth_error=Failed+to+exchange+Google+OAuth+code");
        }

        const profileResp = await fetch("https://www.googleapis.com/oauth2/v3/userinfo", {
            headers: { Authorization: `Bearer ${tokenData.access_token}` }
        });
        const profile = await profileResp.json().catch(() => ({}));
        if (!profileResp.ok || !profile.email || !profile.email_verified) {
            return res.redirect("/?oauth_error=Google+account+email+is+not+verified");
        }

        const email = String(profile.email).trim().toLowerCase();
        let userRow = findUserByLoginIdentifier(email);
        const db = getDb();

        if (!userRow) {
            const created = createUserRecord({
                fullName: profile.name || email.split("@")[0],
                email,
                password: null,
                emailVerified: true,
                googleId: String(profile.sub),
                authProvider: "google",
                collegeName: "JNCT College"
            });
            userRow = findUserById(created.id);
            seedInitialUserNotifications(created.id);
        } else if (!userRow.google_id) {
            db.prepare("UPDATE users SET google_id = ?, email_verified = 1, updated_at = ? WHERE id = ?").run(
                String(profile.sub),
                new Date().toISOString(),
                userRow.id
            );
            userRow = findUserById(userRow.id);
        }

        const user = sanitizeUser(userRow);
        const { token } = createSession(user.id);
        setSessionCookie(res, token, req);
        logAudit({ actorId: user.id, actorRole: user.role, action: "LOGIN_GOOGLE_OAUTH", entityType: "user", entityId: user.id });

        return res.redirect("/dashboard.html");
    } catch (err) {
        return next(err);
    }
});

router.post("/forgot-password", authLimiter, async (req, res, next) => {
    try {
        if (!ENV.EMAIL_PROVIDER_CONFIGURED && ENV.IS_PRODUCTION) {
            return res.status(503).json({
                success: false,
                error: "Password reset email provider is not configured on this server."
            });
        }

        const { email } = req.body || {};
        const cleanEmail = typeof email === "string" ? email.trim().toLowerCase() : "";

        if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(cleanEmail)) {
            return res.status(400).json({ success: false, error: "Please enter a valid registered email." });
        }

        const user = findUserByLoginIdentifier(cleanEmail);
        if (!user) {
            return res.status(404).json({ success: false, error: "No account found with that email address." });
        }

        const { code } = issueVerificationCode({
            userId: user.id,
            target: cleanEmail,
            purpose: "password_reset"
        });

        await sendTransactionalEmail({
            to: cleanEmail,
            subject: "CampusFlow AI Password Reset Code",
            text: `Your password reset code is ${code}. It expires in 10 minutes.`,
            html: `<p>Your CampusFlow AI password reset code is <strong>${code}</strong> (valid for 10 minutes).</p>`
        });

        return res.json({
            success: true,
            emailProviderConfigured: ENV.EMAIL_PROVIDER_CONFIGURED,
            localResetPreview: !ENV.EMAIL_PROVIDER_CONFIGURED && !ENV.IS_PRODUCTION ? code : undefined,
            message: ENV.EMAIL_PROVIDER_CONFIGURED
                ? "Password reset code sent to your email."
                : "Password reset code generated (no email provider configured in local mode)."
        });
    } catch (err) {
        return next(err);
    }
});

router.post("/reset-password", authLimiter, (req, res) => {
    const { email, code, newPassword } = req.body || {};
    const cleanEmail = typeof email === "string" ? email.trim().toLowerCase() : "";

    if (!cleanEmail || !code || typeof newPassword !== "string" || newPassword.length < 8) {
        return res.status(400).json({
            success: false,
            error: "Email, reset code, and a new password (min 8 chars) are required."
        });
    }

    const check = verifyCodeToken({ target: cleanEmail, purpose: "password_reset", code });
    if (!check.valid) {
        return res.status(400).json({ success: false, error: check.error });
    }

    const user = findUserByLoginIdentifier(cleanEmail);
    if (!user) {
        return res.status(404).json({ success: false, error: "User not found." });
    }

    const db = getDb();
    db.prepare("UPDATE users SET password_hash = ?, email_verified = 1, updated_at = ? WHERE id = ?").run(
        hashPassword(newPassword),
        new Date().toISOString(),
        user.id
    );
    destroyAllUserSessions(user.id);

    logAudit({ actorId: user.id, actorRole: user.role, action: "RESET_PASSWORD", entityType: "user", entityId: user.id });

    return res.json({
        success: true,
        message: "Password updated successfully. You can now sign in with your new password."
    });
});

router.get("/me", requireAuthApi, (req, res) => {
    return res.json({
        success: true,
        user: req.user,
        student: req.user
    });
});

router.put("/profile", requireAuthApi, (req, res, next) => {
    try {
        const body = req.body || {};
        const db = getDb();
        const existing = findUserById(req.user.id);
        if (!existing) {
            return res.status(404).json({ success: false, error: "User not found." });
        }

        const fullName = typeof body.fullName === "string" && body.fullName.trim().length >= 2
            ? body.fullName.trim()
            : existing.full_name;

        const avatarDataUrl =
            body.avatarDataUrl !== undefined
                ? validateAvatarDataUrl(body.avatarDataUrl)
                : existing.avatar_data_url;

        const now = new Date().toISOString();
        db.prepare(`
            UPDATE users SET
                full_name = ?,
                phone = ?,
                college_name = ?,
                department = ?,
                academic_year = ?,
                semester = ?,
                section = ?,
                admission_year = ?,
                skills_json = ?,
                hobbies = ?,
                interests = ?,
                career_goal = ?,
                clubs_interest_json = ?,
                avatar_data_url = ?,
                privacy_public_profile = ?,
                privacy_online_challenges = ?,
                updated_at = ?
            WHERE id = ?
        `).run(
            fullName,
            typeof body.phone === "string" ? body.phone.trim() || null : existing.phone,
            typeof body.collegeName === "string" ? body.collegeName.trim() : existing.college_name,
            typeof body.department === "string" ? body.department.trim() : existing.department,
            typeof body.academicYear === "string" ? body.academicYear.trim() : existing.academic_year,
            typeof body.semester === "string" ? body.semester.trim() : existing.semester,
            typeof body.section === "string" ? body.section.trim() : existing.section,
            typeof body.admissionYear === "string" ? body.admissionYear.trim() : existing.admission_year,
            body.skills !== undefined ? JSON.stringify(parseListField(body.skills)) : existing.skills_json,
            typeof body.hobbies === "string" ? body.hobbies.trim() : existing.hobbies,
            typeof body.interests === "string" ? body.interests.trim() : existing.interests,
            typeof body.careerGoal === "string" ? body.careerGoal.trim() : existing.career_goal,
            body.clubsInterest !== undefined ? JSON.stringify(parseListField(body.clubsInterest)) : existing.clubs_interest_json,
            avatarDataUrl,
            body.privacyPublicProfile !== undefined ? (body.privacyPublicProfile ? 1 : 0) : existing.privacy_public_profile,
            body.privacyOnlineChallenges !== undefined ? (body.privacyOnlineChallenges ? 1 : 0) : existing.privacy_online_challenges,
            now,
            req.user.id
        );

        const updated = sanitizeUser(findUserById(req.user.id));
        logAudit({ actorId: updated.id, actorRole: updated.role, action: "UPDATE_PROFILE", entityType: "user", entityId: updated.id });

        return res.json({
            success: true,
            message: "Profile and privacy preferences saved.",
            user: updated,
            student: updated
        });
    } catch (err) {
        return next(err);
    }
});

router.post("/logout", (req, res) => {
    destroySessionFromRequest(req);
    clearSessionCookie(res, req);
    return res.json({ success: true, message: "Signed out safely." });
});

export default router;
