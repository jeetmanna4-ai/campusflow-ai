import express from "express";
import crypto from "crypto";
import { getDb } from "../db/database.js";
import { requireAuthApi } from "../middleware/auth.js";
import { createNotification, syncChallengeNotificationsForUser } from "../services/notificationService.js";
import {
    awardDailyChallengeCredits,
    calculatePerformanceGrade,
    CREDIT_POLICY,
    deleteQuizHistoryForUser,
    getLeaderboard,
    getRankInfo,
    getStudentAnalytics,
    getUserGamificationSummary,
    getWeeklyClassAttendance,
    getWeeklyPointsOnlyLeaderboard,
    RANK_TIERS,
    recordClassAttendance,
    refreshUserStatsAndRanks,
    resetUserAverageAccuracy,
    settleChallengeRewards
} from "../services/gamificationService.js";
import {
    getSkillGamesCatalogForUser,
    startSkillGameSession,
    submitSkillGameSession
} from "../services/skillGamesService.js";

const router = express.Router();
router.use(requireAuthApi);

export const SUBJECT_CATEGORIES = [
    "Engineering Mathematics",
    "Applied Physics",
    "Engineering Chemistry",
    "Basic Electrical Engineering",
    "Basic Electronics",
    "Engineering Mechanics",
    "Engineering Graphics",
    "Programming in C",
    "C++",
    "Python",
    "Java",
    "Data Structures",
    "Algorithms",
    "Database Management Systems",
    "Operating Systems",
    "Computer Networks",
    "Artificial Intelligence",
    "Machine Learning",
    "Cybersecurity",
    "Web Development",
    "Digital Electronics",
    "Communication Systems",
    "Mechanical Engineering",
    "Civil Engineering",
    "Environmental Engineering",
    "General Aptitude",
    "Mixed Engineering"
];

export const CHALLENGE_MODES = [
    "Subject-wise MCQ",
    "Mixed Engineering MCQ",
    "Mathematics Challenge",
    "One-Word Answer Challenge",
    "Formula Identification",
    "Numerical Problem Challenge",
    "Output Prediction in Programming",
    "Find the Correct Answer",
    "True or False",
    "Rapid-Fire Quiz",
    "Daily Knowledge Challenge",
    "Branch-versus-Branch Competition",
    "Head-to-Head Student Battles"
];

export const DIFFICULTIES = ["Easy", "Medium", "Hard", "Expert"];

export const QUIZ_FORMATS = {
    10: { totalMarks: 10, questionCount: 5, durationSeconds: 150, marksPerQ: 2 },
    20: { totalMarks: 20, questionCount: 10, durationSeconds: 300, marksPerQ: 2 },
    30: { totalMarks: 30, questionCount: 15, durationSeconds: 450, marksPerQ: 2 },
    50: { totalMarks: 50, questionCount: 25, durationSeconds: 750, marksPerQ: 2 },
    100: { totalMarks: 100, questionCount: 25, durationSeconds: 1200, marksPerQ: 4 }
};

const BRANCH_SUBJECT_MAP = {
    CSE: ["Programming in C", "C++", "Java", "Data Structures", "Algorithms", "Database Management Systems", "Operating Systems", "Web Development"],
    IT: ["Computer Networks", "Database Management Systems", "Cybersecurity", "Web Development", "Python", "Java"],
    AIML: ["Artificial Intelligence", "Machine Learning", "Python", "Data Structures", "Algorithms", "Engineering Mathematics"],
    ECE: ["Basic Electronics", "Digital Electronics", "Communication Systems", "Applied Physics"],
    Electrical: ["Basic Electrical Engineering", "Applied Physics", "Engineering Mathematics"],
    Mechanical: ["Mechanical Engineering", "Engineering Mechanics", "Engineering Graphics", "Applied Physics"],
    Civil: ["Civil Engineering", "Environmental Engineering", "Engineering Mechanics", "Engineering Graphics"]
};

function normalizeShortAnswer(val) {
    return String(val ?? "")
        .trim()
        .toLowerCase()
        .replace(/\s+/g, " ")
        .replace(/\.0+$/, "");
}

function parseOptions(q) {
    try {
        const parsed = JSON.parse(q.options_json || "[]");
        return Array.isArray(parsed) ? parsed : [];
    } catch {
        return [];
    }
}

function parseAcceptableAnswers(q) {
    try {
        const parsed = JSON.parse(q.acceptable_answers_json || "[]");
        return Array.isArray(parsed) ? parsed : [];
    } catch {
        return [];
    }
}

function isQuestionTextInput(q) {
    const opts = parseOptions(q);
    return opts.length === 0 || ["one_word", "numerical"].includes(q.question_type);
}

function evaluateQuestionAnswer(q, rawAnswer) {
    if (rawAnswer === undefined || rawAnswer === null || String(rawAnswer).trim() === "") {
        return { answered: false, isCorrect: false, displayAnswer: "" };
    }

    if (isQuestionTextInput(q)) {
        const norm = normalizeShortAnswer(rawAnswer);
        const acceptable = parseAcceptableAnswers(q).map(normalizeShortAnswer);
        const isCorrect = acceptable.includes(norm);
        return { answered: true, isCorrect, displayAnswer: String(rawAnswer).trim() };
    }

    const idx = Number(rawAnswer);
    const opts = parseOptions(q);
    if (!Number.isInteger(idx) || idx < 0 || idx >= opts.length) {
        return { answered: false, isCorrect: false, displayAnswer: "" };
    }
    return {
        answered: true,
        isCorrect: idx === q.correct_index,
        displayAnswer: opts[idx] || String(idx)
    };
}

function getModePreferredTypes(challengeMode) {
    switch (challengeMode) {
        case "One-Word Answer Challenge":
            return ["one_word", "numerical"];
        case "Numerical Problem Challenge":
            return ["numerical", "math_equation"];
        case "Formula Identification":
            return ["formula", "math_equation"];
        case "Output Prediction in Programming":
            return ["output_prediction", "mcq"];
        case "True or False":
            return ["true_false"];
        case "Mathematics Challenge":
            return ["math_equation", "numerical", "mcq"];
        default:
            return [];
    }
}

function selectChallengeQuestions(db, { branchCategory, difficulty, challengeMode, neededCount, topicFilter = "" }) {
    const preferredTypes = getModePreferredTypes(challengeMode);
    let subjectFilter = null;
    if (BRANCH_SUBJECT_MAP[branchCategory]) {
        subjectFilter = BRANCH_SUBJECT_MAP[branchCategory];
    } else if (challengeMode === "Mathematics Challenge") {
        subjectFilter = ["Engineering Mathematics"];
    } else if (challengeMode === "Output Prediction in Programming") {
        subjectFilter = ["Programming in C", "C++", "Python", "Java", "Web Development"];
    } else if (
        branchCategory !== "Mixed Engineering" &&
        challengeMode !== "Mixed Engineering MCQ" &&
        challengeMode !== "Branch-versus-Branch Competition"
    ) {
        subjectFilter = [branchCategory];
    }

    const pools = [];

    if (subjectFilter && preferredTypes.length) {
        const sp = subjectFilter.map(() => "?").join(",");
        const tp = preferredTypes.map(() => "?").join(",");
        pools.push(
            db
                .prepare(`SELECT id FROM mcq_questions WHERE branch_category IN (${sp}) AND question_type IN (${tp}) AND difficulty = ? ORDER BY RANDOM()`)
                .all(...subjectFilter, ...preferredTypes, difficulty)
                .map((r) => r.id),
            db
                .prepare(`SELECT id FROM mcq_questions WHERE branch_category IN (${sp}) AND question_type IN (${tp}) ORDER BY RANDOM()`)
                .all(...subjectFilter, ...preferredTypes)
                .map((r) => r.id)
        );
    }

    if (preferredTypes.length) {
        const tp = preferredTypes.map(() => "?").join(",");
        pools.push(
            db
                .prepare(`SELECT id FROM mcq_questions WHERE question_type IN (${tp}) AND difficulty = ? ORDER BY RANDOM()`)
                .all(...preferredTypes, difficulty)
                .map((r) => r.id),
            db
                .prepare(`SELECT id FROM mcq_questions WHERE question_type IN (${tp}) ORDER BY RANDOM()`)
                .all(...preferredTypes)
                .map((r) => r.id)
        );
    }

    if (topicFilter) {
        pools.push(
            db
                .prepare("SELECT id FROM mcq_questions WHERE lower(topic) LIKE ? ORDER BY RANDOM()")
                .all(`%${topicFilter.toLowerCase()}%`)
                .map((r) => r.id)
        );
    }

    if (subjectFilter) {
        const sp = subjectFilter.map(() => "?").join(",");
        pools.push(
            db
                .prepare(`SELECT id FROM mcq_questions WHERE branch_category IN (${sp}) AND difficulty = ? ORDER BY RANDOM()`)
                .all(...subjectFilter, difficulty)
                .map((r) => r.id),
            db
                .prepare(`SELECT id FROM mcq_questions WHERE branch_category IN (${sp}) ORDER BY RANDOM()`)
                .all(...subjectFilter)
                .map((r) => r.id)
        );
    }

    // Broad engineering fallback so 20/30/50/100 mark modes never fail due to narrow single-subject counts
    pools.push(
        db.prepare("SELECT id FROM mcq_questions WHERE difficulty = ? ORDER BY RANDOM()").all(difficulty).map((r) => r.id),
        db.prepare("SELECT id FROM mcq_questions ORDER BY RANDOM()").all().map((r) => r.id)
    );

    const combined = [...new Set(pools.flat())];
    return combined.slice(0, Math.min(neededCount, combined.length));
}

function recordUserQuestionHistory(db, userId, challengeId, q, evalRes) {
    if (!evalRes.answered) return;
    const now = new Date().toISOString();
    const existing = db
        .prepare("SELECT id FROM user_question_history WHERE user_id = ? AND challenge_id = ? AND question_id = ?")
        .get(userId, challengeId, q.id);
    if (existing) return;

    db.prepare(`
        INSERT INTO user_question_history (id, user_id, challenge_id, question_id, subject, topic, user_answer, is_correct, attempted_at)
        VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
    `).run(
        `uqh-${crypto.randomUUID().slice(0, 10)}`,
        userId,
        challengeId,
        q.id,
        q.branch_category,
        q.topic || "Core Fundamentals",
        evalRes.displayAnswer.slice(0, 120),
        evalRes.isCorrect ? 1 : 0,
        now
    );
}

function finalizeAttemptStats(db, challenge, attempt, userId, nowMs) {
    const questionIds = JSON.parse(challenge.question_ids_json || "[]");
    const placeholders = questionIds.map(() => "?").join(",");
    const qRows = questionIds.length
        ? db.prepare(`SELECT * FROM mcq_questions WHERE id IN (${placeholders})`).all(...questionIds)
        : [];

    const answers = JSON.parse(attempt.answers_json || "{}");
    const marksPerQ = challenge.total_marks / Math.max(1, questionIds.length);
    let correctCount = 0;
    let incorrectCount = 0;
    let unansweredCount = 0;

    for (const q of qRows) {
        const evalRes = evaluateQuestionAnswer(q, answers[q.id]);
        if (!evalRes.answered) {
            unansweredCount += 1;
        } else {
            recordUserQuestionHistory(db, userId, challenge.id, q, evalRes);
            if (evalRes.isCorrect) correctCount += 1;
            else incorrectCount += 1;
        }
    }

    const score = Math.round(correctCount * marksPerQ * 10) / 10;
    const accuracyPct = Math.round((correctCount / Math.max(1, questionIds.length)) * 1000) / 10;
    const elapsed = challenge.started_at
        ? Math.min(challenge.duration_seconds, Math.max(1, Math.round((nowMs - challenge.started_at) / 1000)))
        : 0;

    db.prepare(`
        UPDATE quiz_attempts SET
            score = ?,
            correct_count = ?,
            incorrect_count = ?,
            unanswered_count = ?,
            accuracy_pct = ?,
            completion_seconds = ?,
            completed = 1,
            submitted_at = ?
        WHERE challenge_id = ? AND user_id = ?
    `).run(score, correctCount, incorrectCount, unansweredCount, accuracyPct, elapsed, new Date(nowMs).toISOString(), challenge.id, userId);

    return { score, correctCount, incorrectCount, unansweredCount, accuracyPct, completionSeconds: elapsed };
}

function reconcileExpiredActiveChallenges(db) {
    const nowMs = Date.now();
    const expiredActives = db
        .prepare("SELECT id, ends_at FROM quiz_challenges WHERE status = 'Active' AND ends_at IS NOT NULL AND ends_at < ?")
        .all(nowMs - 5000);

    for (const c of expiredActives) {
        const attempts = db.prepare("SELECT completed FROM quiz_attempts WHERE challenge_id = ?").all(c.id);
        const allCompleted = attempts.length > 0 && attempts.every((a) => a.completed === 1);
        if (allCompleted) {
            const fullAttempts = db.prepare("SELECT * FROM quiz_attempts WHERE challenge_id = ?").all(c.id);
            const sorted = [...fullAttempts].sort((a, b) => b.score - a.score);
            const winnerId = sorted.length > 1 && sorted[0].score === sorted[1].score ? null : sorted[0]?.user_id || null;
            db.prepare("UPDATE quiz_challenges SET status = 'Completed', winner_id = ?, completed_at = ? WHERE id = ?").run(
                winnerId,
                c.ends_at || nowMs,
                c.id
            );
            settleChallengeRewards(c.id);
        } else {
            db.prepare("UPDATE quiz_challenges SET status = 'Expired', completed_at = ? WHERE id = ?").run(
                c.ends_at || nowMs,
                c.id
            );
        }
    }
}

router.get("/overview", (req, res) => {
    const db = getDb();

    // Finalize or mark expired any timed-out active matches so ended matches never show as joinable
    reconcileExpiredActiveChallenges(db);

    // Sync user's rank, credits, and knowledge score before loading peers & leaderboard
    const gamification = getUserGamificationSummary(req.user.id);

    const peers = db
        .prepare(`
            SELECT id, full_name, student_id, department, semester, role, lifetime_credits, rank_title, last_seen_at
            FROM users
            WHERE id != ? AND is_active = 1 AND privacy_online_challenges = 1 AND role IN ('student', 'club_leader')
            ORDER BY last_seen_at DESC
            LIMIT 30
        `)
        .all(req.user.id);

    const challenges = db
        .prepare(`
            SELECT c.*,
                   u1.full_name AS challenger_name, u1.department AS challenger_dept,
                   u2.full_name AS opponent_name, u2.department AS opponent_dept,
                   COALESCE(mya.completed, 0) AS my_completed
            FROM quiz_challenges c
            JOIN users u1 ON u1.id = c.challenger_id
            LEFT JOIN users u2 ON u2.id = c.opponent_id
            LEFT JOIN quiz_attempts mya ON mya.challenge_id = c.id AND mya.user_id = ?
            WHERE (
                    (c.challenger_id = ? AND COALESCE(c.hidden_by_challenger, 0) = 0)
                 OR (c.opponent_id = ? AND COALESCE(c.hidden_by_opponent, 0) = 0)
                 OR (c.opponent_id IS NULL AND c.status = 'Pending' AND c.challenger_id != ?)
            )
            ORDER BY c.created_at DESC
            LIMIT 35
        `)
        .all(req.user.id, req.user.id, req.user.id, req.user.id)
        .map((c) => ({
            ...c,
            is_expired: Boolean(c.ends_at && Date.now() > c.ends_at)
        }));

    const leaderboard = getLeaderboard({ scope: "global", department: "All", semester: "All" });

    const dailyQuestions = db
        .prepare("SELECT * FROM mcq_questions WHERE is_daily = 1 LIMIT 3")
        .all()
        .map((q) => ({
            id: q.id,
            branchCategory: q.branch_category,
            difficulty: q.difficulty,
            questionType: q.question_type || "mcq",
            topic: q.topic || "Core Fundamentals",
            questionText: q.question_text,
            options: parseOptions(q)
        }));

    res.json({
        success: true,
        categories: SUBJECT_CATEGORIES,
        challengeModes: CHALLENGE_MODES,
        difficulties: DIFFICULTIES,
        formats: Object.values(QUIZ_FORMATS),
        creditPolicy: CREDIT_POLICY,
        rankTiers: RANK_TIERS,
        fairPlayRules: [
            "Server-enforced countdown timers, atomic SQLite credit transactions, and verified question banks.",
            "Zero credits for self-challenging, empty matches, or forfeiting an active challenge.",
            "Weekly & monthly competition leaderboards stay separate from lifetime student credit balances.",
            "Explanations and correct answers unlock after answer lock or completion to support real learning."
        ],
        onlinePeers: peers,
        challenges,
        leaderboard,
        gamification,
        dailyQuestions
    });
});

router.get("/gamification", (req, res) => {
    const summary = getUserGamificationSummary(req.user.id);
    if (!summary) {
        return res.status(404).json({ success: false, error: "Student record not found." });
    }
    return res.json({ success: true, ...summary });
});

router.get("/leaderboard", (req, res) => {
    const scope = ["global", "weekly", "monthly", "branch", "semester"].includes(req.query.scope)
        ? req.query.scope
        : "global";
    const department = typeof req.query.department === "string" ? req.query.department.trim() : "All";
    const semester = typeof req.query.semester === "string" ? req.query.semester.trim() : "All";

    if (scope === "weekly") {
        const weeklyData = getWeeklyPointsOnlyLeaderboard({ department, semester });
        return res.json({
            success: true,
            scope: "weekly",
            weekKey: weeklyData.weekKey,
            department,
            semester,
            leaderboard: weeklyData.leaderboard
        });
    }

    const entries = getLeaderboard({ scope, department, semester });
    return res.json({
        success: true,
        scope,
        department,
        semester,
        leaderboard: entries
    });
});

router.get("/weekly-points", (req, res) => {
    const department = typeof req.query.department === "string" ? req.query.department.trim() : "All";
    const semester = typeof req.query.semester === "string" ? req.query.semester.trim() : "All";
    const weeklyPoints = getWeeklyPointsOnlyLeaderboard({ department, semester });
    const summary = getUserGamificationSummary(req.user.id);
    return res.json({
        success: true,
        ...weeklyPoints,
        userStreak: Number(summary?.currentStreak || 0),
        userWeeklyPoints: Number(summary?.weeklyCredits || 0),
        weeklyPointsLeaderboard: weeklyPoints.leaderboard
    });
});

router.get("/attendance", (req, res) => {
    const department = typeof req.query.department === "string" ? req.query.department.trim() : "All";
    const semester = typeof req.query.semester === "string" ? req.query.semester.trim() : "All";
    const attendance = getWeeklyClassAttendance(req.user.id);
    const weeklyPoints = getWeeklyPointsOnlyLeaderboard({ department, semester });
    return res.json({
        success: true,
        ...attendance,
        weeklyPointsLeaderboard: weeklyPoints.leaderboard
    });
});

router.post("/attendance/record", (req, res, next) => {
    try {
        const { sessionId, userId, status = "Present" } = req.body || {};
        if (!sessionId || typeof sessionId !== "string") {
            return res.status(400).json({ success: false, error: "sessionId is required." });
        }

        const isStaff = ["admin", "faculty"].includes(req.user.role);
        const targetUserId = isStaff && typeof userId === "string" && userId.trim() ? userId.trim() : req.user.id;
        const cleanStatus = isStaff && status === "Absent" ? "Absent" : "Present";

        const updated = recordClassAttendance({
            sessionId: sessionId.trim(),
            targetUserId,
            recordedByUser: req.user,
            status: cleanStatus
        });

        return res.json({
            success: true,
            message: `Attendance (${cleanStatus}) saved cleanly from database records.`,
            ...updated
        });
    } catch (err) {
        return next(err);
    }
});

router.get("/analytics", (req, res) => {
    const analytics = getStudentAnalytics(req.user.id);
    const gamification = getUserGamificationSummary(req.user.id);
    return res.json({
        success: true,
        analytics,
        gamification
    });
});

router.get("/history", (req, res) => {
    const db = getDb();
    const rows = db
        .prepare(`
            SELECT c.id, c.branch_category, c.challenge_mode, c.difficulty, c.total_marks, c.question_count,
                   c.duration_seconds, c.status, c.winner_id, c.forfeited_by, c.created_at,
                   u1.full_name AS challenger_name, u2.full_name AS opponent_name,
                   a.score, a.correct_count, a.incorrect_count, a.unanswered_count,
                   a.accuracy_pct, a.completion_seconds, a.forfeited, a.completed, a.credits_awarded, a.is_winner, a.submitted_at
            FROM quiz_attempts a
            JOIN quiz_challenges c ON c.id = a.challenge_id
            JOIN users u1 ON u1.id = c.challenger_id
            LEFT JOIN users u2 ON u2.id = c.opponent_id
            WHERE a.user_id = ? AND c.status IN ('Completed', 'Forfeited')
            ORDER BY c.created_at DESC
            LIMIT 40
        `)
        .all(req.user.id);

    res.json({ success: true, history: rows });
});

router.post("/refresh-stats", (req, res) => {
    try {
        const result = refreshUserStatsAndRanks(req.user.id);
        res.json({ success: true, ...result });
    } catch (err) {
        res.status(err.statusCode || 500).json({
            success: false,
            error: err.message || "Failed to refresh stats and ranks."
        });
    }
});

router.post("/accuracy/reset", (req, res) => {
    try {
        const result = resetUserAverageAccuracy(req.user.id);
        res.json({ success: true, ...result });
    } catch (err) {
        res.status(err.statusCode || 500).json({
            success: false,
            error: err.message || "Failed to reset average accuracy."
        });
    }
});

router.delete("/history", (req, res) => {
    try {
        const result = deleteQuizHistoryForUser({
            userId: req.user.id,
            deleteAll: true
        });
        res.json({ success: true, ...result });
    } catch (err) {
        res.status(err.statusCode || 500).json({
            success: false,
            error: err.message || "Failed to delete quiz match history."
        });
    }
});

router.delete("/history/:challengeId", (req, res) => {
    try {
        const result = deleteQuizHistoryForUser({
            userId: req.user.id,
            challengeId: req.params.challengeId,
            deleteAll: false
        });
        res.json({ success: true, ...result });
    } catch (err) {
        res.status(err.statusCode || 500).json({
            success: false,
            error: err.message || "Failed to remove quiz match history."
        });
    }
});

router.post("/challenges", (req, res) => {
    const {
        branchCategory = "Engineering Mathematics",
        challengeMode = "Subject-wise MCQ",
        difficulty = "Medium",
        totalMarks = 10,
        questionCount,
        durationMinutes,
        opponentId = null,
        topicFilter = ""
    } = req.body || {};

    const allowedCategories = new Set([...SUBJECT_CATEGORIES, ...Object.keys(BRANCH_SUBJECT_MAP), "Physics", "Chemistry", "Programming"]);
    if (!allowedCategories.has(branchCategory)) {
        return res.status(400).json({ success: false, error: "Invalid subject or branch category." });
    }
    if (!CHALLENGE_MODES.includes(challengeMode)) {
        return res.status(400).json({ success: false, error: "Invalid challenge mode." });
    }
    if (!DIFFICULTIES.includes(difficulty)) {
        return res.status(400).json({ success: false, error: "Difficulty must be Easy, Medium, Hard, or Expert." });
    }

    const baseFormat = QUIZ_FORMATS[Number(totalMarks)] || QUIZ_FORMATS[10];
    const requestedCount = questionCount ? Math.max(3, Math.min(30, Number(questionCount))) : baseFormat.questionCount;
    let requestedDuration = durationMinutes ? Math.max(60, Math.min(2400, Number(durationMinutes) * 60)) : baseFormat.durationSeconds;
    if (challengeMode === "Rapid-Fire Quiz" && !durationMinutes) {
        requestedDuration = Math.max(60, requestedCount * 15);
    }

    const db = getDb();
    let cleanOpponentId = null;
    let opponentBranch = "";

    if (opponentId === "random") {
        const candidates = db
            .prepare(`
                SELECT id, department FROM users
                WHERE id != ? AND is_active = 1 AND privacy_online_challenges = 1 AND role IN ('student', 'club_leader')
                ORDER BY RANDOM()
                LIMIT 1
            `)
            .all(req.user.id);
        if (candidates.length > 0) {
            cleanOpponentId = candidates[0].id;
            opponentBranch = candidates[0].department || "";
        }
    } else if (opponentId === "branch_battle") {
        const candidates = db
            .prepare(`
                SELECT id, department FROM users
                WHERE id != ? AND department != ? AND is_active = 1 AND privacy_online_challenges = 1 AND role IN ('student', 'club_leader')
                ORDER BY RANDOM()
                LIMIT 1
            `)
            .all(req.user.id, req.user.department || "");
        if (candidates.length > 0) {
            cleanOpponentId = candidates[0].id;
            opponentBranch = candidates[0].department || "";
        }
    } else if (opponentId && opponentId !== "open") {
        const opp = db.prepare("SELECT id, full_name, department FROM users WHERE id = ? AND is_active = 1").get(opponentId);
        if (!opp || opp.id === req.user.id) {
            return res.status(400).json({ success: false, error: "Self-challenging is forbidden and invalid opponents are rejected." });
        }
        cleanOpponentId = opp.id;
        opponentBranch = opp.department || "";
    }

    const mappedCategory =
        branchCategory === "Physics"
            ? "Applied Physics"
            : branchCategory === "Chemistry"
                ? "Engineering Chemistry"
                : branchCategory === "Programming"
                    ? "Programming in C"
                    : branchCategory;

    const questionIds = selectChallengeQuestions(db, {
        branchCategory: mappedCategory,
        difficulty,
        challengeMode,
        neededCount: requestedCount,
        topicFilter
    });
    if (questionIds.length === 0) {
        return res.status(400).json({ success: false, error: "No questions available in question bank." });
    }

    const challengeId = `quiz-${crypto.randomUUID().slice(0, 8)}`;
    const now = new Date().toISOString();

    db.prepare(`
        INSERT INTO quiz_challenges (
            id, challenger_id, opponent_id, branch_category, challenge_mode, difficulty,
            challenger_branch, opponent_branch,
            total_marks, question_count, duration_seconds, question_ids_json,
            status, created_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'Pending', ?)
    `).run(
        challengeId,
        req.user.id,
        cleanOpponentId,
        mappedCategory,
        challengeMode,
        difficulty,
        req.user.department || "",
        opponentBranch,
        baseFormat.totalMarks,
        questionIds.length,
        requestedDuration,
        JSON.stringify(questionIds),
        now
    );

    db.prepare("INSERT INTO quiz_attempts (challenge_id, user_id) VALUES (?, ?)").run(challengeId, req.user.id);

    if (cleanOpponentId) {
        db.prepare("INSERT INTO quiz_attempts (challenge_id, user_id) VALUES (?, ?)").run(challengeId, cleanOpponentId);
        createNotification({
            userId: cleanOpponentId,
            category: "quiz",
            entityId: challengeId,
            type: "challenge",
            title: `${challengeMode} Invitation!`,
            message: `${req.user.fullName} (${req.user.department}) challenged you to ${mappedCategory} (${difficulty}, ${baseFormat.totalMarks} marks).`,
            linkSection: "quizzes",
            meta: { challengeId }
        });
    } else {
        const peers = db
            .prepare("SELECT id FROM users WHERE id != ? AND role IN ('student', 'club_leader') AND privacy_online_challenges = 1 LIMIT 5")
            .all(req.user.id);
        for (const p of peers) {
            createNotification({
                userId: p.id,
                category: "quiz",
                entityId: challengeId,
                type: "challenge",
                title: `Open ${challengeMode}!`,
                message: `${req.user.fullName} opened a ${mappedCategory} (${difficulty}, ${baseFormat.totalMarks} marks) challenge.`,
                linkSection: "quizzes",
                meta: { challengeId }
            });
        }
    }

    return res.status(201).json({
        success: true,
        message: cleanOpponentId
            ? "Challenge invitation sent! You can cancel it anytime before your opponent accepts."
            : "Open challenge created! Start solo anytime or wait for an online peer.",
        challengeId
    });
});

router.post("/practice/similar", (req, res) => {
    const { subject = "Engineering Mathematics", topic = "" } = req.body || {};
    const db = getDb();
    const mappedSubject = SUBJECT_CATEGORIES.includes(subject) ? subject : "Mixed Engineering";
    const questionIds = selectChallengeQuestions(db, {
        branchCategory: mappedSubject,
        difficulty: "Medium",
        challengeMode: "Subject-wise MCQ",
        neededCount: 5,
        topicFilter: topic
    });
    if (!questionIds.length) {
        return res.status(400).json({ success: false, error: "No practice questions found." });
    }

    const challengeId = `quiz-${crypto.randomUUID().slice(0, 8)}`;
    const nowMs = Date.now();
    const durationSeconds = 180;

    db.prepare(`
        INSERT INTO quiz_challenges (
            id, challenger_id, opponent_id, branch_category, challenge_mode, difficulty,
            challenger_branch, opponent_branch, total_marks, question_count, duration_seconds,
            question_ids_json, status, started_at, ends_at, created_at
        ) VALUES (?, ?, NULL, ?, 'Subject-wise MCQ', 'Medium', ?, '', 10, ?, ?, ?, 'Active', ?, ?, ?)
    `).run(
        challengeId,
        req.user.id,
        mappedSubject,
        req.user.department || "",
        questionIds.length,
        durationSeconds,
        JSON.stringify(questionIds),
        nowMs,
        nowMs + durationSeconds * 1000,
        new Date(nowMs).toISOString()
    );

    db.prepare("INSERT INTO quiz_attempts (challenge_id, user_id) VALUES (?, ?)").run(challengeId, req.user.id);

    return res.status(201).json({
        success: true,
        challengeId,
        message: `Targeted practice match created for ${mappedSubject}${topic ? ` (${topic})` : ""}.`
    });
});

router.delete("/challenges", (req, res) => {
    const db = getDb();
    try {
        // 1. Delete completed/forfeited quiz history & reconcile credits, accuracy, badges cleanly
        const histResult = deleteQuizHistoryForUser({ userId: req.user.id, deleteAll: true });

        // 2. Cancel pending/active challenges created by user & hide/remove all challenge cards for this user
        const myChallenges = db
            .prepare("SELECT * FROM quiz_challenges WHERE challenger_id = ? OR opponent_id = ?")
            .all(req.user.id, req.user.id);

        for (const c of myChallenges) {
            if (c.status === "Pending" && c.challenger_id === req.user.id) {
                db.prepare("UPDATE quiz_challenges SET status = 'Cancelled' WHERE id = ?").run(c.id);
                if (c.opponent_id) {
                    syncChallengeNotificationsForUser(c.opponent_id, c.id, "declined");
                }
            } else if (c.status === "Pending" && c.opponent_id === req.user.id) {
                db.prepare("UPDATE quiz_challenges SET status = 'Declined' WHERE id = ?").run(c.id);
                syncChallengeNotificationsForUser(req.user.id, c.id, "declined");
            } else if (c.status === "Active" && !c.opponent_id && c.challenger_id === req.user.id) {
                db.prepare("UPDATE quiz_challenges SET status = 'Cancelled' WHERE id = ?").run(c.id);
            }

            db.prepare("DELETE FROM quiz_attempts WHERE challenge_id = ? AND user_id = ?").run(c.id, req.user.id);
            db.prepare("DELETE FROM user_question_history WHERE challenge_id = ? AND user_id = ?").run(c.id, req.user.id);

            if (!c.opponent_id && c.challenger_id === req.user.id) {
                db.prepare("DELETE FROM quiz_challenges WHERE id = ?").run(c.id);
            } else {
                if (c.challenger_id === req.user.id) {
                    db.prepare("UPDATE quiz_challenges SET hidden_by_challenger = 1 WHERE id = ?").run(c.id);
                }
                if (c.opponent_id === req.user.id) {
                    db.prepare("UPDATE quiz_challenges SET hidden_by_opponent = 1 WHERE id = ?").run(c.id);
                }
                const updated = db.prepare("SELECT hidden_by_challenger, hidden_by_opponent FROM quiz_challenges WHERE id = ?").get(c.id);
                if (updated && updated.hidden_by_challenger === 1 && updated.hidden_by_opponent === 1) {
                    db.prepare("DELETE FROM quiz_challenges WHERE id = ?").run(c.id);
                }
            }
        }

        const refreshed = getUserGamificationSummary(req.user.id);
        return res.json({
            success: true,
            clearedCount: myChallenges.length,
            creditsDeducted: histResult.creditsDeducted || 0,
            gamification: refreshed,
            message: `Cleared ${myChallenges.length} challenge & match record(s).`
        });
    } catch (err) {
        return res.status(err.statusCode || 500).json({
            success: false,
            error: err.message || "Failed to clear challenge history."
        });
    }
});

router.delete("/challenges/:id", (req, res) => {
    const db = getDb();
    try {
        const challenge = db.prepare("SELECT * FROM quiz_challenges WHERE id = ?").get(req.params.id);
        if (!challenge) {
            return res.status(404).json({ success: false, error: "Challenge not found." });
        }
        if (challenge.challenger_id !== req.user.id && challenge.opponent_id !== req.user.id) {
            return res.status(403).json({ success: false, error: "You can only remove your own challenges or invitations." });
        }

        let creditsDeducted = 0;
        if (["Completed", "Forfeited"].includes(challenge.status)) {
            const hasAttempt = db
                .prepare("SELECT 1 FROM quiz_attempts WHERE challenge_id = ? AND user_id = ?")
                .get(challenge.id, req.user.id);
            if (hasAttempt) {
                const delHist = deleteQuizHistoryForUser({ userId: req.user.id, challengeId: challenge.id });
                creditsDeducted = delHist.creditsDeducted || 0;
            }
        }

        if (challenge.status === "Pending" && challenge.challenger_id === req.user.id) {
            db.prepare("UPDATE quiz_challenges SET status = 'Cancelled' WHERE id = ?").run(challenge.id);
            if (challenge.opponent_id) {
                syncChallengeNotificationsForUser(challenge.opponent_id, challenge.id, "declined");
            }
        } else if (challenge.status === "Pending" && challenge.opponent_id === req.user.id) {
            db.prepare("UPDATE quiz_challenges SET status = 'Declined' WHERE id = ?").run(challenge.id);
            syncChallengeNotificationsForUser(req.user.id, challenge.id, "declined");
        } else if (challenge.status === "Active" && !challenge.opponent_id && challenge.challenger_id === req.user.id) {
            db.prepare("UPDATE quiz_challenges SET status = 'Cancelled' WHERE id = ?").run(challenge.id);
        }

        db.prepare("DELETE FROM quiz_attempts WHERE challenge_id = ? AND user_id = ?").run(challenge.id, req.user.id);
        db.prepare("DELETE FROM user_question_history WHERE challenge_id = ? AND user_id = ?").run(challenge.id, req.user.id);

        if (!challenge.opponent_id && challenge.challenger_id === req.user.id) {
            db.prepare("DELETE FROM quiz_challenges WHERE id = ?").run(challenge.id);
        } else {
            if (challenge.challenger_id === req.user.id) {
                db.prepare("UPDATE quiz_challenges SET hidden_by_challenger = 1 WHERE id = ?").run(challenge.id);
            }
            if (challenge.opponent_id === req.user.id) {
                db.prepare("UPDATE quiz_challenges SET hidden_by_opponent = 1 WHERE id = ?").run(challenge.id);
            }
            const updated = db.prepare("SELECT hidden_by_challenger, hidden_by_opponent FROM quiz_challenges WHERE id = ?").get(challenge.id);
            if (updated && updated.hidden_by_challenger === 1 && updated.hidden_by_opponent === 1) {
                db.prepare("DELETE FROM quiz_challenges WHERE id = ?").run(challenge.id);
            }
        }

        const refreshed = getUserGamificationSummary(req.user.id);
        return res.json({
            success: true,
            creditsDeducted,
            gamification: refreshed,
            message:
                creditsDeducted > 0
                    ? `Removed challenge history and deducted ${creditsDeducted} earned credit(s).`
                    : "Challenge entry removed from your list."
        });
    } catch (err) {
        return res.status(err.statusCode || 500).json({
            success: false,
            error: err.message || "Failed to delete challenge."
        });
    }
});

router.post("/challenges/:id/cancel", (req, res) => {
    const db = getDb();
    const challenge = db.prepare("SELECT * FROM quiz_challenges WHERE id = ?").get(req.params.id);
    if (!challenge) {
        return res.status(404).json({ success: false, error: "Challenge not found." });
    }
    if (challenge.challenger_id !== req.user.id) {
        return res.status(403).json({ success: false, error: "Only the sender can cancel this challenge." });
    }
    if (challenge.status !== "Pending") {
        return res.status(400).json({ success: false, error: `Cannot cancel challenge because it is already ${challenge.status}.` });
    }

    db.prepare("UPDATE quiz_challenges SET status = 'Cancelled' WHERE id = ?").run(challenge.id);

    if (challenge.opponent_id) {
        syncChallengeNotificationsForUser(challenge.opponent_id, challenge.id, "declined");
        createNotification({
            userId: challenge.opponent_id,
            category: "quiz",
            entityId: challenge.id,
            type: "challenge",
            status: "unread",
            title: "Quiz Invitation Withdrawn",
            message: `${req.user.fullName} cancelled the ${challenge.branch_category} (${challenge.difficulty}) quiz challenge invitation.`,
            linkSection: "quizzes"
        });
    }

    return res.json({
        success: true,
        status: "Cancelled",
        message: "Challenge cancelled and opponent notified."
    });
});

router.post("/challenges/:id/respond", (req, res) => {
    const { action } = req.body || {};
    if (!["accept", "decline", "start_solo"].includes(action)) {
        return res.status(400).json({ success: false, error: "action must be accept, decline, or start_solo." });
    }

    const db = getDb();
    const challenge = db.prepare("SELECT * FROM quiz_challenges WHERE id = ?").get(req.params.id);
    if (!challenge) {
        return res.status(404).json({ success: false, error: "Challenge not found." });
    }
    if (challenge.status !== "Pending") {
        return res.status(400).json({ success: false, error: `Challenge is ${challenge.status}.` });
    }

    if (action === "decline") {
        if (challenge.opponent_id && challenge.opponent_id !== req.user.id) {
            return res.status(403).json({ success: false, error: "Only the invited opponent can decline." });
        }
        db.prepare("UPDATE quiz_challenges SET status = 'Declined' WHERE id = ?").run(challenge.id);
        syncChallengeNotificationsForUser(req.user.id, challenge.id, "decline");
        createNotification({
            userId: challenge.challenger_id,
            category: "quiz",
            entityId: challenge.id,
            type: "challenge",
            status: "unread",
            title: "Challenge Declined",
            message: `${req.user.fullName} declined your ${challenge.branch_category} quiz challenge.`,
            linkSection: "quizzes"
        });
        return res.json({ success: true, status: "Declined" });
    }

    const nowMs = Date.now();
    const endsAt = nowMs + challenge.duration_seconds * 1000;

    if (action === "accept") {
        if (challenge.challenger_id === req.user.id) {
            return res.status(400).json({ success: false, error: "Cannot accept your own challenge." });
        }
        if (challenge.opponent_id && challenge.opponent_id !== req.user.id) {
            return res.status(403).json({ success: false, error: "Challenge belongs to another student." });
        }
        db.prepare(
            "UPDATE quiz_challenges SET opponent_id = ?, opponent_branch = ?, status = 'Active', started_at = ?, ends_at = ? WHERE id = ?"
        ).run(req.user.id, req.user.department || "", nowMs, endsAt, challenge.id);
        db.prepare("INSERT OR IGNORE INTO quiz_attempts (challenge_id, user_id) VALUES (?, ?)").run(challenge.id, req.user.id);
        syncChallengeNotificationsForUser(req.user.id, challenge.id, "accept");
        createNotification({
            userId: challenge.challenger_id,
            category: "quiz",
            entityId: challenge.id,
            type: "challenge",
            status: "unread",
            title: "Challenge Accepted — Match Started!",
            message: `${req.user.fullName} accepted your ${challenge.branch_category} quiz! Enter the match now.`,
            linkSection: "quizzes"
        });
    } else {
        if (challenge.challenger_id !== req.user.id) {
            return res.status(403).json({ success: false, error: "Only the challenger can start solo." });
        }
        db.prepare("UPDATE quiz_challenges SET status = 'Active', started_at = ?, ends_at = ? WHERE id = ?").run(nowMs, endsAt, challenge.id);
    }

    return res.json({ success: true, status: "Active", challengeId: challenge.id });
});

router.get("/challenges/:id", (req, res) => {
    const db = getDb();
    reconcileExpiredActiveChallenges(db);
    const challenge = db
        .prepare(`
            SELECT c.*, u1.full_name AS challenger_name, u2.full_name AS opponent_name
            FROM quiz_challenges c
            JOIN users u1 ON u1.id = c.challenger_id
            LEFT JOIN users u2 ON u2.id = c.opponent_id
            WHERE c.id = ?
        `)
        .get(req.params.id);

    if (!challenge) {
        return res.status(404).json({ success: false, error: "Challenge not found." });
    }

    const questionIds = JSON.parse(challenge.question_ids_json || "[]");
    const placeholders = questionIds.map(() => "?").join(",");
    const rawQuestions = questionIds.length
        ? db.prepare(`SELECT * FROM mcq_questions WHERE id IN (${placeholders})`).all(...questionIds)
        : [];

    const qMap = new Map(rawQuestions.map((q) => [q.id, q]));
    const myAttempt = db
        .prepare("SELECT * FROM quiz_attempts WHERE challenge_id = ? AND user_id = ?")
        .get(challenge.id, req.user.id);

    const myAnswers = JSON.parse(myAttempt?.answers_json || "{}");
    const matchFinished = ["Completed", "Forfeited"].includes(challenge.status) || Boolean(myAttempt?.completed);

    const questions = questionIds
        .map((id) => qMap.get(id))
        .filter(Boolean)
        .map((q) => {
            const lockedAnswer = myAnswers[q.id];
            const isLocked = lockedAnswer !== undefined && lockedAnswer !== null;
            const revealThis = matchFinished || isLocked;
            const opts = parseOptions(q);
            const acceptable = parseAcceptableAnswers(q);

            return {
                id: q.id,
                branchCategory: q.branch_category,
                difficulty: q.difficulty,
                questionType: q.question_type || "mcq",
                topic: q.topic || "Core Fundamentals",
                isTextInput: isQuestionTextInput(q),
                questionText: q.question_text,
                options: opts,
                lockedAnswer: isLocked ? lockedAnswer : null,
                ...(revealThis
                    ? {
                          correctIndex: q.correct_index,
                          correctText: isQuestionTextInput(q) ? acceptable[0] || "" : opts[q.correct_index] || "",
                          explanation: q.explanation
                      }
                    : {})
            };
        });

    res.json({
        success: true,
        challenge: {
            ...challenge,
            remainingSeconds: challenge.ends_at
                ? Math.max(0, Math.floor((challenge.ends_at - Date.now()) / 1000))
                : challenge.duration_seconds
        },
        questions,
        myAttempt
    });
});

router.post("/challenges/:id/answer", (req, res) => {
    const { questionId, selectedIndex, textAnswer } = req.body || {};
    const db = getDb();
    const challenge = db.prepare("SELECT * FROM quiz_challenges WHERE id = ?").get(req.params.id);

    if (!challenge || challenge.status !== "Active") {
        return res.status(400).json({ success: false, error: "Match is not active." });
    }
    if (challenge.ends_at && Date.now() > challenge.ends_at + 5000) {
        return res.status(400).json({ success: false, error: "Match time has expired." });
    }

    const attempt = db
        .prepare("SELECT * FROM quiz_attempts WHERE challenge_id = ? AND user_id = ?")
        .get(challenge.id, req.user.id);
    if (!attempt || attempt.completed) {
        return res.status(400).json({ success: false, error: "You cannot answer after completing the match." });
    }

    const questionIds = JSON.parse(challenge.question_ids_json || "[]");
    if (!questionIds.includes(questionId)) {
        return res.status(400).json({ success: false, error: "Question does not belong to this match." });
    }

    const answers = JSON.parse(attempt.answers_json || "{}");
    if (answers[questionId] !== undefined && answers[questionId] !== null) {
        return res.status(409).json({
            success: false,
            error: "Answer already submitted and locked for this question."
        });
    }

    const q = db.prepare("SELECT * FROM mcq_questions WHERE id = ?").get(questionId);
    const isText = isQuestionTextInput(q);
    const storedVal = isText ? String(textAnswer ?? "").trim() : Number(selectedIndex);

    if (isText) {
        if (!storedVal) {
            return res.status(400).json({ success: false, error: "Please enter a non-empty answer before submitting." });
        }
    } else {
        const opts = parseOptions(q);
        if (!Number.isInteger(storedVal) || storedVal < 0 || storedVal >= opts.length) {
            return res.status(400).json({ success: false, error: "Invalid option selected." });
        }
    }

    const evalRes = evaluateQuestionAnswer(q, storedVal);
    answers[questionId] = storedVal;

    db.prepare("UPDATE quiz_attempts SET answers_json = ? WHERE challenge_id = ? AND user_id = ?").run(
        JSON.stringify(answers),
        challenge.id,
        req.user.id
    );
    recordUserQuestionHistory(db, req.user.id, challenge.id, q, evalRes);

    const opts = parseOptions(q);
    const acceptable = parseAcceptableAnswers(q);

    return res.json({
        success: true,
        locked: true,
        questionId,
        isTextInput: isText,
        selectedValue: storedVal,
        isCorrect: evalRes.isCorrect,
        correctIndex: q.correct_index,
        correctText: isText ? acceptable[0] || "" : opts[q.correct_index] || "",
        explanation: q.explanation || ""
    });
});

router.post("/challenges/:id/submit", (req, res) => {
    const { answers: submittedBulk = {} } = req.body || {};
    const db = getDb();
    const challenge = db.prepare("SELECT * FROM quiz_challenges WHERE id = ?").get(req.params.id);
    if (!challenge) {
        return res.status(404).json({ success: false, error: "Challenge not found." });
    }
    if (!["Active", "Completed"].includes(challenge.status)) {
        return res.status(400).json({ success: false, error: "Challenge is not active." });
    }

    const attempt = db
        .prepare("SELECT * FROM quiz_attempts WHERE challenge_id = ? AND user_id = ?")
        .get(challenge.id, req.user.id);
    if (!attempt) {
        return res.status(403).json({ success: false, error: "You are not a participant." });
    }
    if (attempt.completed) {
        return res.status(409).json({ success: false, error: "Already submitted." });
    }

    const timedOut = challenge.ends_at && Date.now() > challenge.ends_at + 5000;
    const lockedAnswers = JSON.parse(attempt.answers_json || "{}");
    if (!timedOut && submittedBulk && typeof submittedBulk === "object") {
        const validIds = new Set(JSON.parse(challenge.question_ids_json || "[]"));
        for (const [qid, val] of Object.entries(submittedBulk)) {
            if (!validIds.has(qid) || lockedAnswers[qid] !== undefined) continue;
            if (typeof val === "string" && val.trim()) {
                lockedAnswers[qid] = val.trim();
            } else if (Number.isInteger(Number(val))) {
                lockedAnswers[qid] = Number(val);
            }
        }
        db.prepare("UPDATE quiz_attempts SET answers_json = ? WHERE challenge_id = ? AND user_id = ?").run(
            JSON.stringify(lockedAnswers),
            challenge.id,
            req.user.id
        );
        attempt.answers_json = JSON.stringify(lockedAnswers);
    }

    const nowMs = Date.now();
    const stats = finalizeAttemptStats(db, challenge, attempt, req.user.id, nowMs);

    const allAttempts = db.prepare("SELECT * FROM quiz_attempts WHERE challenge_id = ?").all(challenge.id);
    let rewardInfo = null;

    if (allAttempts.every((a) => a.completed === 1)) {
        const sorted = [...allAttempts].sort((a, b) => b.score - a.score);
        const winnerId = sorted.length > 1 && sorted[0].score === sorted[1].score ? null : sorted[0]?.user_id || null;
        db.prepare("UPDATE quiz_challenges SET status = 'Completed', winner_id = ?, completed_at = ? WHERE id = ?").run(
            winnerId,
            nowMs,
            challenge.id
        );
        const rewardsMap = settleChallengeRewards(challenge.id);
        rewardInfo = rewardsMap[req.user.id] || null;
    }

    return res.json({
        success: true,
        ...stats,
        rewards: rewardInfo,
        message: `You scored ${stats.score} out of ${challenge.total_marks} marks.`
    });
});

router.post("/challenges/:id/forfeit", (req, res) => {
    const db = getDb();
    const challenge = db.prepare("SELECT * FROM quiz_challenges WHERE id = ?").get(req.params.id);
    if (!challenge) {
        return res.status(404).json({ success: false, error: "Challenge not found." });
    }
    if (challenge.status !== "Active") {
        return res.status(400).json({ success: false, error: "Only an active match can be forfeited." });
    }

    const attempt = db
        .prepare("SELECT * FROM quiz_attempts WHERE challenge_id = ? AND user_id = ?")
        .get(challenge.id, req.user.id);
    if (!attempt) {
        return res.status(403).json({ success: false, error: "You are not a participant in this match." });
    }

    const nowMs = Date.now();
    finalizeAttemptStats(db, challenge, attempt, req.user.id, nowMs);
    db.prepare("UPDATE quiz_attempts SET forfeited = 1 WHERE challenge_id = ? AND user_id = ?").run(challenge.id, req.user.id);

    const opponentId =
        challenge.challenger_id === req.user.id ? challenge.opponent_id : challenge.challenger_id;

    db.prepare("UPDATE quiz_challenges SET status = 'Forfeited', forfeited_by = ?, winner_id = ?, completed_at = ? WHERE id = ?").run(
        req.user.id,
        opponentId || null,
        nowMs,
        challenge.id
    );

    settleChallengeRewards(challenge.id);

    if (opponentId) {
        createNotification({
            userId: opponentId,
            category: "quiz",
            entityId: challenge.id,
            type: "challenge",
            title: "Match Won by Forfeit",
            message: `${req.user.fullName} forfeited the ${challenge.branch_category} quiz match. Outcome recorded.`,
            linkSection: "quizzes",
            meta: { challengeId: challenge.id }
        });
    }

    return res.json({
        success: true,
        status: "Forfeited",
        message: "Match forfeited and recorded."
    });
});

router.get("/challenges/:id/results", (req, res) => {
    const db = getDb();
    const challenge = db
        .prepare(`
            SELECT c.*,
                   u1.full_name AS challenger_name,
                   u2.full_name AS opponent_name
            FROM quiz_challenges c
            JOIN users u1 ON u1.id = c.challenger_id
            LEFT JOIN users u2 ON u2.id = c.opponent_id
            WHERE c.id = ?
        `)
        .get(req.params.id);

    if (!challenge) {
        return res.status(404).json({ success: false, error: "Challenge not found." });
    }

    const myAttempt = db
        .prepare("SELECT * FROM quiz_attempts WHERE challenge_id = ? AND user_id = ?")
        .get(challenge.id, req.user.id);
    if (!myAttempt || (!myAttempt.completed && !["Completed", "Forfeited"].includes(challenge.status))) {
        return res.status(403).json({ success: false, error: "Complete or forfeit the match before viewing full results." });
    }

    // Ensure settled if finished
    if (["Completed", "Forfeited"].includes(challenge.status) && !challenge.credits_settled) {
        settleChallengeRewards(challenge.id);
    }

    const freshAttempt = db
        .prepare("SELECT * FROM quiz_attempts WHERE challenge_id = ? AND user_id = ?")
        .get(challenge.id, req.user.id);
    const freshUser = db.prepare("SELECT lifetime_credits, weekly_credits, current_streak, rank_title FROM users WHERE id = ?").get(req.user.id);

    const allAttempts = db
        .prepare(`
            SELECT a.*, u.full_name, u.rank_title
            FROM quiz_attempts a
            JOIN users u ON u.id = a.user_id
            WHERE a.challenge_id = ?
        `)
        .all(challenge.id);

    const questionIds = JSON.parse(challenge.question_ids_json || "[]");
    const placeholders = questionIds.map(() => "?").join(",");
    const rawQuestions = questionIds.length
        ? db.prepare(`SELECT * FROM mcq_questions WHERE id IN (${placeholders})`).all(...questionIds)
        : [];
    const qMap = new Map(rawQuestions.map((q) => [q.id, q]));
    const myAnswers = JSON.parse(freshAttempt.answers_json || "{}");

    const review = questionIds
        .map((id) => qMap.get(id))
        .filter(Boolean)
        .map((q) => {
            const opts = parseOptions(q);
            const acceptable = parseAcceptableAnswers(q);
            const rawVal = myAnswers[q.id];
            const evalRes = evaluateQuestionAnswer(q, rawVal);
            const isText = isQuestionTextInput(q);

            return {
                id: q.id,
                questionText: q.question_text,
                questionType: q.question_type || "mcq",
                topic: q.topic || "Core Fundamentals",
                isTextInput: isText,
                options: opts,
                selectedValue: evalRes.answered ? rawVal : null,
                userAnswerText: evalRes.answered ? evalRes.displayAnswer : "Unanswered",
                correctIndex: q.correct_index,
                correctAnswerText: isText ? acceptable[0] || "" : opts[q.correct_index] || "",
                isCorrect: evalRes.isCorrect,
                explanation: q.explanation
            };
        });

    const opponentAttempt = allAttempts.find((a) => a.user_id !== req.user.id) || null;
    const opponentName =
        challenge.challenger_id === req.user.id
            ? challenge.opponent_name || "Solo Practice"
            : challenge.challenger_name;

    let resultOutcome = "Completed";
    if (challenge.status === "Forfeited") {
        resultOutcome = challenge.forfeited_by === req.user.id ? "Forfeited" : "Winner (Opponent Forfeited)";
    } else if (opponentAttempt && opponentAttempt.completed) {
        if (challenge.winner_id === req.user.id) resultOutcome = "Winner";
        else if (challenge.winner_id === null) resultOutcome = "Draw";
        else resultOutcome = "Runner-Up";
    } else if (opponentAttempt) {
        resultOutcome = "Awaiting Opponent Submission";
    }

    const ledgerForMatch = db
        .prepare("SELECT activity_type, credits_delta, reason FROM credit_ledger WHERE user_id = ? AND related_match_id = ?")
        .all(req.user.id, challenge.id);

    const gamification = getUserGamificationSummary(req.user.id);

    res.json({
        success: true,
        results: {
            challengeId: challenge.id,
            studentName: req.user.fullName,
            opponentId: challenge.challenger_id === req.user.id ? challenge.opponent_id : challenge.challenger_id,
            opponentName,
            branchCategory: challenge.branch_category,
            challengeMode: challenge.challenge_mode || "Subject-wise MCQ",
            difficulty: challenge.difficulty,
            totalQuestions: questionIds.length,
            totalMarks: challenge.total_marks,
            marksObtained: freshAttempt.score,
            scoreSummary: `You scored ${freshAttempt.score} out of ${challenge.total_marks} marks`,
            correctCount: freshAttempt.correct_count,
            incorrectCount: freshAttempt.incorrect_count,
            unansweredCount: freshAttempt.unanswered_count,
            accuracyPct: freshAttempt.accuracy_pct,
            gradeInfo: calculatePerformanceGrade(freshAttempt.accuracy_pct, Boolean(freshAttempt.forfeited)),
            completionSeconds: freshAttempt.completion_seconds,
            matchDurationSeconds: challenge.duration_seconds,
            status: challenge.status,
            resultOutcome,
            creditsEarned: freshAttempt.credits_awarded || 0,
            creditBreakdown: ledgerForMatch,
            updatedCredits: freshUser?.lifetime_credits || 0,
            rankInfo: getRankInfo(freshUser?.lifetime_credits || 0),
            currentStreak: freshUser?.current_streak || 0,
            achievements: gamification?.achievements?.filter((a) => a.unlocked) || [],
            attempts: allAttempts.map((a) => ({
                userId: a.user_id,
                fullName: a.full_name,
                rankTitle: a.rank_title || "Beginner",
                score: a.score,
                accuracyPct: a.accuracy_pct,
                creditsAwarded: a.credits_awarded || 0,
                forfeited: Boolean(a.forfeited),
                completed: Boolean(a.completed)
            })),
            review
        }
    });
});

router.post("/daily/submit", (req, res) => {
    const { answers = {} } = req.body || {};
    const db = getDb();
    const daily = db.prepare("SELECT * FROM mcq_questions WHERE is_daily = 1 LIMIT 3").all();

    let correctCount = 0;
    const review = daily.map((q) => {
        const evalRes = evaluateQuestionAnswer(q, answers[q.id]);
        if (evalRes.answered) {
            recordUserQuestionHistory(db, req.user.id, `daily-${new Date().toISOString().slice(0, 10)}`, q, evalRes);
        }
        if (evalRes.isCorrect) correctCount += 1;
        return {
            id: q.id,
            correctIndex: q.correct_index,
            isCorrect: evalRes.isCorrect,
            explanation: q.explanation
        };
    });

    const answeredAny = Object.keys(answers).length > 0;
    const reward = answeredAny ? awardDailyChallengeCredits(req.user.id, correctCount, daily.length) : null;

    res.json({
        success: true,
        correctCount,
        total: daily.length,
        reward,
        review
    });
});

router.get("/games/catalog", (req, res) => {
    const data = getSkillGamesCatalogForUser(req.user.id);
    res.json({ success: true, ...data });
});

router.post("/games/start", (req, res, next) => {
    try {
        const { gameType, subject, difficulty } = req.body || {};
        const round = startSkillGameSession({
            userId: req.user.id,
            gameType,
            subject: subject || "All Subjects",
            difficulty: difficulty || "Medium"
        });
        res.status(201).json({ success: true, round });
    } catch (err) {
        next(err);
    }
});

router.post("/games/:sessionId/submit", (req, res, next) => {
    try {
        const { answers = {}, durationSeconds = 0 } = req.body || {};
        const result = submitSkillGameSession({
            userId: req.user.id,
            sessionId: req.params.sessionId,
            answers,
            durationSeconds
        });
        res.json({ success: true, result });
    } catch (err) {
        next(err);
    }
});

export default router;
