import crypto from "crypto";
import { getDb } from "../db/database.js";
import { createNotification } from "./notificationService.js";

export const RANK_TIERS = [
    {
        title: "Beginner",
        minCredits: 0,
        minKnowledgeScore: 0,
        icon: "🌱",
        badgeClass: "pill",
        trackName: "Stage 1: Orientation Track",
        performanceSummary: "Baseline onboarding stage; complete quizzes and skill games to prove knowledge."
    },
    {
        title: "Learner",
        minCredits: 50,
        minKnowledgeScore: 18,
        icon: "📘",
        badgeClass: "pill-sky",
        trackName: "Stage 2: Foundation Track",
        performanceSummary: "Consistent starter performance across core engineering concepts."
    },
    {
        title: "Achiever",
        minCredits: 150,
        minKnowledgeScore: 32,
        icon: "🏅",
        badgeClass: "pill-cyan",
        trackName: "Stage 3: Steady Performer Track",
        performanceSummary: "Reliable problem-solving accuracy and sustained learning progress."
    },
    {
        title: "Scholar",
        minCredits: 300,
        minKnowledgeScore: 48,
        icon: "🎓",
        badgeClass: "pill-emerald",
        trackName: "Stage 4: Analytical Scholar Track",
        performanceSummary: "Strong multi-subject accuracy backed by verified challenge completions."
    },
    {
        title: "Expert",
        minCredits: 550,
        minKnowledgeScore: 62,
        icon: "⚡",
        badgeClass: "pill-amber",
        trackName: "Stage 5: Multi-Domain Expert Track",
        performanceSummary: "High accuracy across engineering branches and Hard/Expert rigor."
    },
    {
        title: "Master",
        minCredits: 900,
        minKnowledgeScore: 75,
        icon: "🏆",
        badgeClass: "pill-sky",
        trackName: "Stage 6: Precision Mastery Track",
        performanceSummary: "Elite conceptual depth, high win rate, and broad subject command."
    },
    {
        title: "Campus Champion",
        minCredits: 1400,
        minKnowledgeScore: 86,
        icon: "👑",
        badgeClass: "pill-emerald",
        trackName: "Stage 7: Knowledge Leader Track",
        performanceSummary: "Pinnacle JNCT academic mastery, verified credits, and campus leadership."
    }
];

export const SKILL_TRACKS = [
    {
        id: "track-foundations",
        title: "Core Engineering Foundations Track",
        minCredits: 0,
        icon: "📐",
        description: "Build core Mathematics, Physics, Chemistry, Mechanics, and Engineering Graphics fundamentals.",
        performanceMeaning: "0+ Credits: entry baseline establishing verified subject accuracy.",
        subjects: ["Engineering Mathematics", "Applied Physics", "Engineering Chemistry", "Engineering Mechanics", "Engineering Graphics"],
        recommendedBranch: "Engineering Mathematics",
        actionType: "quiz"
    },
    {
        id: "track-games",
        title: "Cognitive Skill Games & Logic Track",
        minCredits: 20,
        icon: "🎮",
        description: "Unlock formula matching, digital logic circuits, recurrences, Big-O, and bug-hunter diagnostics.",
        performanceMeaning: "20+ Credits: reflects active problem-solving engagement beyond memorization.",
        subjects: ["Skill Games", "Engineering Mathematics", "General Aptitude"],
        recommendedBranch: "Algorithms",
        actionType: "games"
    },
    {
        id: "track-programming",
        title: "Programming & Algorithmic Problem Track",
        minCredits: 50,
        icon: "💻",
        description: "Practice C, C++, Python, Java, Data Structures, Algorithms, and code output challenges.",
        performanceMeaning: "50+ Credits: demonstrates consistent coding foundation and accuracy.",
        subjects: ["Programming in C", "C++", "Python", "Java", "Data Structures", "Algorithms"],
        recommendedBranch: "Data Structures",
        actionType: "quiz"
    },
    {
        id: "track-systems",
        title: "Systems, DBMS & Networking Track",
        minCredits: 120,
        icon: "🖥️",
        description: "Master core CS architecture in DBMS, Operating Systems, Networks, Cybersecurity, and Web Tech.",
        performanceMeaning: "120+ Credits: signals strong verified technical reliability.",
        subjects: ["Database Management Systems", "Operating Systems", "Computer Networks", "Cybersecurity", "Web Development"],
        recommendedBranch: "Database Management Systems",
        actionType: "quiz"
    },
    {
        id: "track-ai-hardware",
        title: "AI/ML & Hardware Systems Track",
        minCredits: 220,
        icon: "🤖",
        description: "Advance to Machine Learning, AI reasoning, Electrical, Basic & Digital Electronics, and Comm Systems.",
        performanceMeaning: "220+ Credits: high-tier multidisciplinary engineering performance.",
        subjects: ["Artificial Intelligence", "Machine Learning", "Basic Electrical Engineering", "Basic Electronics", "Digital Electronics", "Communication Systems"],
        recommendedBranch: "Artificial Intelligence",
        actionType: "quiz"
    },
    {
        id: "track-honors",
        title: "RGPV Honors & Competitive Arena Track",
        minCredits: 400,
        icon: "👑",
        description: "Mixed Engineering expert battles, placement aptitude mastery, and top-tier campus competitions.",
        performanceMeaning: "400+ Credits: elite performance tier reserved for consistent high scorers.",
        subjects: ["Mixed Engineering", "General Aptitude"],
        recommendedBranch: "Mixed Engineering",
        actionType: "quiz"
    }
];

export const CREDIT_POLICY = {
    completionByDifficulty: {
        Easy: 5,
        Medium: 10,
        Hard: 15,
        Expert: 25
    },
    winnerBonusByDifficulty: {
        Easy: 5,
        Medium: 8,
        Hard: 12,
        Expert: 18
    },
    drawBonus: 2,
    highAccuracyBonus: 3,
    perfectScoreBonus: 5,
    dailyCompletionBase: 5,
    dailyPerfectBonus: 3,
    saturdayWeeklyStreakPoints: 5,
    weeklyStreakRequiredDays: 6
};

export function isSaturdayDate(date = new Date()) {
    try {
        return new Intl.DateTimeFormat("en-US", { weekday: "short", timeZone: "Asia/Kolkata" }).format(date) === "Sat";
    } catch {
        return date.getDay() === 6;
    }
}

export function getDateKey(date = new Date()) {
    return date.toISOString().slice(0, 10);
}

export function getMonthKey(date = new Date()) {
    return date.toISOString().slice(0, 7);
}

export function getWeekKey(date = new Date()) {
    const d = new Date(Date.UTC(date.getUTCFullYear(), date.getUTCMonth(), date.getUTCDate()));
    const dayNum = d.getUTCDay() || 7;
    d.setUTCDate(d.getUTCDate() + 4 - dayNum);
    const yearStart = new Date(Date.UTC(d.getUTCFullYear(), 0, 1));
    const weekNo = Math.ceil(((d - yearStart) / 86400000 + 1) / 7);
    return `${d.getUTCFullYear()}-W${String(weekNo).padStart(2, "0")}`;
}

export function getKnowledgeStandingLabel(score = 0) {
    if (score >= 86) return "Campus Knowledge Sage";
    if (score >= 75) return "Engineering Polymath";
    if (score >= 62) return "Multi-Domain Expert";
    if (score >= 48) return "Subject Specialist";
    if (score >= 32) return "Analytical Thinker";
    if (score >= 18) return "Developing Learner";
    return "Novice Explorer";
}

export function computeKnowledgeMetrics(db, userId, lifetimeCreditsOverride = null) {
    const uMeta = db
        .prepare("SELECT lifetime_credits, accuracy_reset_at FROM users WHERE id = ?")
        .get(userId);
    let lifetime = lifetimeCreditsOverride;
    if (lifetime === null || lifetime === undefined) {
        lifetime = Number(uMeta?.lifetime_credits || 0);
    }
    lifetime = Math.max(0, Number(lifetime || 0));
    const accResetAt = String(uMeta?.accuracy_reset_at || "");

    const quizAgg = db
        .prepare(`
            SELECT
                COUNT(*) AS completed_count,
                COALESCE(AVG(CASE WHEN (? = '' OR COALESCE(a.submitted_at, c.created_at) > ?) THEN a.accuracy_pct END), 0) AS avg_accuracy,
                COUNT(CASE WHEN (? = '' OR COALESCE(a.submitted_at, c.created_at) > ?) THEN 1 END) AS accuracy_sample_count,
                SUM(CASE WHEN c.difficulty IN ('Hard', 'Expert') AND a.accuracy_pct >= 70 THEN 1 ELSE 0 END) AS hard_expert_high
            FROM quiz_attempts a
            JOIN quiz_challenges c ON c.id = a.challenge_id
            WHERE a.user_id = ? AND c.status IN ('Completed', 'Forfeited') AND a.completed = 1 AND a.forfeited = 0
        `)
        .get(accResetAt, accResetAt, accResetAt, accResetAt, userId);

    const gameAgg = db
        .prepare(`
            SELECT
                COUNT(*) AS completed_count,
                COALESCE(AVG(CASE WHEN (? = '' OR COALESCE(submitted_at, created_at) > ?) THEN accuracy_pct END), 0) AS avg_accuracy,
                COUNT(CASE WHEN (? = '' OR COALESCE(submitted_at, created_at) > ?) THEN 1 END) AS accuracy_sample_count,
                COUNT(DISTINCT game_type) AS distinct_games,
                SUM(CASE WHEN accuracy_pct >= 75 THEN 1 ELSE 0 END) AS high_games
            FROM skill_game_sessions
            WHERE user_id = ? AND submitted = 1
        `)
        .get(accResetAt, accResetAt, accResetAt, accResetAt, userId);

    const subjectRows = db
        .prepare(`
            SELECT
                h.subject,
                COUNT(*) AS attempts,
                ROUND(100.0 * SUM(CASE WHEN h.is_correct = 1 THEN 1 ELSE 0 END) / COUNT(*), 1) AS accuracy_pct
            FROM user_question_history h
            LEFT JOIN quiz_challenges c ON c.id = h.challenge_id
            WHERE h.user_id = ?
              AND (c.status IN ('Completed', 'Forfeited') OR h.challenge_id LIKE 'daily-%')
            GROUP BY h.subject
        `)
        .all(userId);

    const dailyCountRow = db
        .prepare("SELECT COUNT(*) AS c FROM credit_ledger WHERE user_id = ? AND activity_type = 'daily_challenge'")
        .get(userId);
    const dailyCompletedCount = Number(dailyCountRow?.c || 0);

    const distinctSubjectsSet = new Set(subjectRows.map((r) => r.subject));
    const proficientSubjectsSet = new Set(subjectRows.filter((r) => Number(r.accuracy_pct || 0) >= 60).map((r) => r.subject));

    // Also include subjects practiced cleanly through skill games
    const gameSubjects = db
        .prepare(`
            SELECT subject, ROUND(AVG(accuracy_pct), 1) AS avg_acc
            FROM skill_game_sessions
            WHERE user_id = ? AND submitted = 1
            GROUP BY subject
        `)
        .all(userId);
    for (const gs of gameSubjects) {
        if (gs.subject && gs.subject !== "All Subjects") {
            distinctSubjectsSet.add(gs.subject);
            if (Number(gs.avg_acc || 0) >= 60) {
                proficientSubjectsSet.add(gs.subject);
            }
        }
    }

    const quizCount = Number(quizAgg?.completed_count || 0);
    const gameCount = Number(gameAgg?.completed_count || 0);
    const totalAssessments = quizCount + gameCount + dailyCompletedCount;

    const quizAccSamples = Number(quizAgg?.accuracy_sample_count || 0);
    const gameAccSamples = Number(gameAgg?.accuracy_sample_count || 0);
    const totalAccSamples = quizAccSamples + gameAccSamples;

    const avgQuizAccuracy = Number(quizAgg?.avg_accuracy || 0);
    const avgGameAccuracy = Number(gameAgg?.avg_accuracy || 0);
    let overallAccuracy =
        totalAccSamples > 0
            ? Math.round(((avgQuizAccuracy * quizAccSamples + avgGameAccuracy * gameAccSamples) / totalAccSamples) * 10) / 10
            : 0;
    if (totalAccSamples === 0 && dailyCompletedCount > 0 && subjectRows.length > 0) {
        const sumS = subjectRows.reduce((s, r) => s + Number(r.accuracy_pct || 0), 0);
        overallAccuracy = Math.round((sumS / subjectRows.length) * 10) / 10;
    }

    const subjectsCovered = totalAssessments > 0 ? distinctSubjectsSet.size : 0;
    const proficientSubjects = totalAssessments > 0 ? proficientSubjectsSet.size : 0;
    const hardExpertHigh = Number(quizAgg?.hard_expert_high || 0);

    // If the student hasn't completed any quizzes, skill games, or daily challenges, Knowledge Index strictly reflects 0.
    let knowledgeScore = 0;
    if (totalAssessments > 0) {
        const accuracyPts = (totalAccSamples > 0 || dailyCompletedCount > 0) ? Math.round((overallAccuracy / 100) * 42) : 0;
        const breadthPts = Math.min(28, proficientSubjects * 5 + subjectsCovered * 2);
        const rigorPts = Math.min(15, hardExpertHigh * 3 + Math.min(gameCount + dailyCompletedCount, 4) * 2);
        const creditPts = Math.min(15, Math.round((Math.min(lifetime, 600) / 600) * 15));
        knowledgeScore = Math.min(100, accuracyPts + breadthPts + rigorPts + creditPts);
    }

    return {
        knowledgeScore,
        knowledgeStanding: getKnowledgeStandingLabel(knowledgeScore),
        overallAccuracy,
        quizCompleted: quizCount,
        gamesCompleted: gameCount,
        distinctGamesCompleted: Number(gameAgg?.distinct_games || 0),
        highAccuracyGames: Number(gameAgg?.high_games || 0),
        subjectsCovered,
        proficientSubjects,
        hardExpertHigh,
        subjectRows
    };
}

export function getRankInfo(lifetimeCredits = 0, knowledgeMetrics = null) {
    const credits = Math.max(0, Math.floor(Number(lifetimeCredits) || 0));
    const hasKnowledge = Boolean(knowledgeMetrics && typeof knowledgeMetrics.knowledgeScore === "number");
    const knowledgeScore = hasKnowledge ? Math.max(0, Math.min(100, Number(knowledgeMetrics.knowledgeScore || 0))) : null;

    let creditTrackIndex = 0;
    let currentIndex = 0;
    for (let i = 0; i < RANK_TIERS.length; i += 1) {
        const tier = RANK_TIERS[i];
        if (credits >= tier.minCredits) {
            creditTrackIndex = i;
            if (!hasKnowledge || knowledgeScore >= tier.minKnowledgeScore) {
                currentIndex = i;
            }
        }
    }

    const current = RANK_TIERS[currentIndex];
    const next = RANK_TIERS[currentIndex + 1] || null;
    const knowledgeGated = hasKnowledge && creditTrackIndex > currentIndex;

    if (!next) {
        return {
            rankTitle: current.title,
            icon: current.icon,
            badgeClass: current.badgeClass,
            trackName: current.trackName,
            performanceSummary: current.performanceSummary,
            currentCredits: credits,
            currentFloor: current.minCredits,
            nextRankTitle: null,
            nextRankThreshold: current.minCredits,
            nextMinKnowledgeScore: current.minKnowledgeScore,
            creditsRemaining: 0,
            progressPct: 100,
            creditTrackIndex,
            knowledgeScore: knowledgeScore ?? 0,
            knowledgeStanding: knowledgeMetrics?.knowledgeStanding || getKnowledgeStandingLabel(knowledgeScore ?? 0),
            knowledgeGated: false,
            knowledgeGateMessage: ""
        };
    }

    const span = next.minCredits - current.minCredits;
    const gained = credits - current.minCredits;
    const progressPct = Math.min(100, Math.max(0, Math.round((gained / span) * 100)));
    const creditsRemaining = Math.max(0, next.minCredits - credits);

    const knowledgeGateMessage = knowledgeGated
        ? `Credit track (${next.minCredits} cr) reached! Improve Knowledge Index from ${knowledgeScore}/100 to ${next.minKnowledgeScore}/100 via higher accuracy & subject mastery to earn ${next.title} Rank.`
        : "";

    return {
        rankTitle: current.title,
        icon: current.icon,
        badgeClass: current.badgeClass,
        trackName: current.trackName,
        performanceSummary: current.performanceSummary,
        currentCredits: credits,
        currentFloor: current.minCredits,
        nextRankTitle: next.title,
        nextRankThreshold: next.minCredits,
        nextMinKnowledgeScore: next.minKnowledgeScore,
        creditsRemaining,
        progressPct,
        creditTrackIndex,
        knowledgeScore: knowledgeScore ?? 0,
        knowledgeStanding: knowledgeMetrics?.knowledgeStanding || getKnowledgeStandingLabel(knowledgeScore ?? 0),
        knowledgeGated,
        knowledgeGateMessage
    };
}

function runInTransaction(db, fn) {
    db.exec("BEGIN IMMEDIATE");
    try {
        const result = fn();
        db.exec("COMMIT");
        return result;
    } catch (err) {
        try {
            db.exec("ROLLBACK");
        } catch {
            // Ignore rollback errors if not active
        }
        throw err;
    }
}

function recomputeAndSyncUserBalance(db, userId, nowDate = new Date()) {
    const wk = getWeekKey(nowDate);
    const mk = getMonthKey(nowDate);

    const totals = db
        .prepare(`
            SELECT
                COALESCE(SUM(CASE WHEN activity_type != 'saturday_streak_weekly' THEN credits_delta ELSE 0 END), 0) AS lifetime,
                COALESCE(SUM(CASE WHEN week_key = ? AND activity_type = 'saturday_streak_weekly' THEN credits_delta ELSE 0 END), 0) AS weekly,
                COALESCE(SUM(CASE WHEN month_key = ? AND activity_type != 'saturday_streak_weekly' THEN credits_delta ELSE 0 END), 0) AS monthly
            FROM credit_ledger
            WHERE user_id = ?
        `)
        .get(wk, mk, userId);

    const lifetime = Math.max(0, Number(totals?.lifetime || 0));
    const weekly = Math.max(0, Number(totals?.weekly || 0));
    const monthly = Math.max(0, Number(totals?.monthly || 0));
    const knowledgeMetrics = computeKnowledgeMetrics(db, userId, lifetime);
    const rankInfo = getRankInfo(lifetime, knowledgeMetrics);

    db.prepare(`
        UPDATE users
        SET lifetime_credits = ?, weekly_credits = ?, monthly_credits = ?, rank_title = ?
        WHERE id = ?
    `).run(lifetime, weekly, monthly, rankInfo.rankTitle, userId);

    return { lifetimeCredits: lifetime, weeklyCredits: weekly, monthlyCredits: monthly, rankInfo, knowledgeMetrics };
}

function recordLedgerEntry(db, { userId, activityType, creditsDelta, relatedMatchId = null, reason }, nowDate = new Date()) {
    const safeDelta = Math.trunc(Number(creditsDelta) || 0);
    if (safeDelta === 0) return null;

    if (relatedMatchId) {
        const existing = db
            .prepare(`
                SELECT id FROM credit_ledger
                WHERE user_id = ? AND related_match_id = ? AND activity_type = ?
                LIMIT 1
            `)
            .get(userId, relatedMatchId, activityType);
        if (existing) {
            return null;
        }
    }

    const isPointsOnlyEntry = activityType === "saturday_streak_weekly";
    const currentRow = isPointsOnlyEntry
        ? db.prepare("SELECT COALESCE(SUM(CASE WHEN activity_type = 'saturday_streak_weekly' THEN credits_delta ELSE 0 END), 0) AS bal FROM credit_ledger WHERE user_id = ?").get(userId)
        : db.prepare("SELECT COALESCE(SUM(CASE WHEN activity_type != 'saturday_streak_weekly' THEN credits_delta ELSE 0 END), 0) AS bal FROM credit_ledger WHERE user_id = ?").get(userId);
    const currentBal = Math.max(0, Number(currentRow?.bal || 0));
    const effectiveDelta = safeDelta < 0 ? -Math.min(currentBal, Math.abs(safeDelta)) : safeDelta;
    if (effectiveDelta === 0) return null;

    const balanceAfter = Math.max(0, currentBal + effectiveDelta);
    const id = `crd-${crypto.randomUUID().slice(0, 10)}`;

    db.prepare(`
        INSERT INTO credit_ledger (
            id, user_id, activity_type, credits_delta, balance_after,
            related_match_id, reason, week_key, month_key, created_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `).run(
        id,
        userId,
        activityType,
        effectiveDelta,
        balanceAfter,
        relatedMatchId,
        reason,
        getWeekKey(nowDate),
        getMonthKey(nowDate),
        nowDate.toISOString()
    );

    return { id, creditsDelta: effectiveDelta, balanceAfter };
}

export function calculatePerformanceGrade(accuracyPct = 0, forfeited = false) {
    if (forfeited) return { grade: "F", label: "Forfeited (Loss)", cls: "pill-rose" };
    const acc = Number(accuracyPct) || 0;
    if (acc >= 90) return { grade: "A+", label: "Mastery", cls: "pill-emerald" };
    if (acc >= 75) return { grade: "A", label: "Distinction", cls: "pill-emerald" };
    if (acc >= 60) return { grade: "B", label: "Proficient Pass", cls: "pill-sky" };
    if (acc >= 50) return { grade: "C", label: "Pass", cls: "pill-cyan" };
    return { grade: "F", label: "Loss / Needs Practice", cls: "pill-rose" };
}

export function computeLossPenalty(currentCredits = 0, potentialWinCredits = 5, isForfeit = false) {
    const bal = Math.max(0, Math.floor(Number(currentCredits) || 0));
    const winStake = Math.max(1, Math.floor(Number(potentialWinCredits) || 5));
    if (bal <= 0) return 0;
    const baseRatio = isForfeit ? 0.6 : 0.4;
    const balanceStake = Math.min(winStake, bal * 0.03);
    const raw = Math.max(1, Math.round(winStake * baseRatio + balanceStake));
    return Math.min(bal, winStake, raw);
}

function maybeAwardSaturdayStreakWeeklyPoints(db, userId, nowDate = new Date()) {
    if (!isSaturdayDate(nowDate)) return null;
    const today = getDateKey(nowDate);
    const wk = getWeekKey(nowDate);
    const row = db
        .prepare("SELECT current_streak, last_activity_date FROM users WHERE id = ?")
        .get(userId);
    if (!row) return null;

    // Must be active today (Saturday) AND have maintained daily active streak (>= 6 consecutive days)
    if (row.last_activity_date !== today) return null;
    if (Number(row.current_streak || 0) < CREDIT_POLICY.weeklyStreakRequiredDays) return null;

    const entry = recordLedgerEntry(
        db,
        {
            userId,
            activityType: "saturday_streak_weekly",
            creditsDelta: CREDIT_POLICY.saturdayWeeklyStreakPoints,
            relatedMatchId: `sat-wk:${wk}`,
            reason: `Saturday Weekly Streak Points (+${CREDIT_POLICY.saturdayWeeklyStreakPoints} pts for maintaining ${row.current_streak}-day active streak)`
        },
        nowDate
    );
    return entry ? { awarded: true, points: CREDIT_POLICY.saturdayWeeklyStreakPoints, weekKey: wk } : null;
}

function updateUserStreak(db, userId, nowDate = new Date()) {
    const today = getDateKey(nowDate);
    const row = db
        .prepare("SELECT current_streak, longest_streak, last_activity_date FROM users WHERE id = ?")
        .get(userId);
    if (!row) return { currentStreak: 0, longestStreak: 0 };

    if (row.last_activity_date === today) {
        maybeAwardSaturdayStreakWeeklyPoints(db, userId, nowDate);
        return { currentStreak: row.current_streak || 1, longestStreak: row.longest_streak || 1 };
    }

    const yesterdayDate = new Date(nowDate.getTime() - 86400000);
    const yesterday = getDateKey(yesterdayDate);

    const nextStreak = row.last_activity_date === yesterday ? (row.current_streak || 0) + 1 : 1;
    const nextLongest = Math.max(row.longest_streak || 0, nextStreak);

    db.prepare(`
        UPDATE users SET current_streak = ?, longest_streak = ?, last_activity_date = ?
        WHERE id = ?
    `).run(nextStreak, nextLongest, today, userId);

    maybeAwardSaturdayStreakWeeklyPoints(db, userId, nowDate);
    return { currentStreak: nextStreak, longestStreak: nextLongest };
}

function getAchievementEligibilityMap(db, userId) {
    const userStats = db
        .prepare(`
            SELECT
                u.current_streak,
                u.lifetime_credits,
                (SELECT COUNT(*) FROM quiz_attempts a
                    JOIN quiz_challenges c ON c.id = a.challenge_id
                    WHERE a.user_id = ? AND c.status IN ('Completed', 'Forfeited') AND a.completed = 1 AND a.forfeited = 0) AS completed_matches,
                (SELECT COUNT(*) FROM quiz_attempts a
                    JOIN quiz_challenges c ON c.id = a.challenge_id
                    WHERE a.user_id = ? AND c.status IN ('Completed', 'Forfeited') AND a.is_winner = 1) AS total_wins,
                (SELECT COUNT(*) FROM quiz_attempts a
                    JOIN quiz_challenges c ON c.id = a.challenge_id
                    WHERE a.user_id = ? AND c.status IN ('Completed', 'Forfeited') AND a.completed = 1 AND a.forfeited = 0
                      AND c.question_count >= 5 AND a.accuracy_pct >= 100) AS perfect_matches,
                (SELECT COUNT(*) FROM quiz_attempts a
                    JOIN quiz_challenges c ON c.id = a.challenge_id
                    WHERE a.user_id = ? AND c.status IN ('Completed', 'Forfeited') AND a.completed = 1 AND a.forfeited = 0
                      AND a.accuracy_pct >= 80
                      AND (c.branch_category LIKE '%Mathematics%' OR c.challenge_mode = 'Mathematics Challenge')) AS math_high,
                (SELECT COUNT(*) FROM quiz_attempts a
                    JOIN quiz_challenges c ON c.id = a.challenge_id
                    WHERE a.user_id = ? AND c.status IN ('Completed', 'Forfeited') AND a.completed = 1 AND a.forfeited = 0
                      AND a.accuracy_pct >= 80
                      AND (
                          c.branch_category IN ('Programming in C', 'C++', 'Python', 'Java', 'Data Structures', 'Algorithms', 'Programming', 'CSE', 'Web Development')
                          OR c.challenge_mode = 'Output Prediction in Programming'
                      )) AS prog_high,
                (SELECT COUNT(*) FROM quiz_attempts a
                    JOIN quiz_challenges c ON c.id = a.challenge_id
                    WHERE a.user_id = ? AND c.status IN ('Completed', 'Forfeited') AND a.completed = 1 AND a.forfeited = 0
                      AND a.accuracy_pct >= 80
                      AND c.branch_category IN ('Database Management Systems', 'Operating Systems', 'Computer Networks', 'Cybersecurity')) AS core_cs_high,
                (SELECT COUNT(*) FROM quiz_attempts a
                    JOIN quiz_challenges c ON c.id = a.challenge_id
                    WHERE a.user_id = ? AND c.status IN ('Completed', 'Forfeited') AND a.completed = 1 AND a.forfeited = 0
                      AND a.accuracy_pct >= 80
                      AND c.branch_category IN ('Artificial Intelligence', 'Machine Learning', 'AIML')) AS ai_high,
                (SELECT COUNT(*) FROM quiz_attempts a
                    JOIN quiz_challenges c ON c.id = a.challenge_id
                    WHERE a.user_id = ? AND c.status IN ('Completed', 'Forfeited') AND a.completed = 1 AND a.forfeited = 0
                      AND a.accuracy_pct >= 80
                      AND c.branch_category IN ('Basic Electrical Engineering', 'Basic Electronics', 'Digital Electronics', 'Communication Systems', 'ECE')) AS ece_high
            FROM users u
            WHERE u.id = ?
        `)
        .get(userId, userId, userId, userId, userId, userId, userId, userId, userId);

    if (!userStats) return {};

    const km = computeKnowledgeMetrics(db, userId, userStats.lifetime_credits);
    const totalAssessments = (userStats.completed_matches || 0) + (km.gamesCompleted || 0);

    return {
        "ach-first-step": totalAssessments >= 1,
        "ach-first-win": (userStats.total_wins || 0) >= 1,
        "ach-math-master": (userStats.math_high || 0) >= 2,
        "ach-code-expert": (userStats.prog_high || 0) >= 2,
        "ach-core-cs": (userStats.core_cs_high || 0) >= 2,
        "ach-ai-pioneer": (userStats.ai_high || 0) >= 2,
        "ach-circuit-pro": (userStats.ece_high || 0) >= 2,
        "ach-game-tactician": (km.highAccuracyGames || 0) >= 3,
        "ach-game-allrounder": (km.distinctGamesCompleted || 0) >= 4,
        "ach-polymath-3": (km.proficientSubjects || 0) >= 3,
        "ach-polymath-6": (km.proficientSubjects || 0) >= 6,
        "ach-hard-conqueror": (km.hardExpertHigh || 0) >= 3,
        "ach-precision-85": totalAssessments >= 5 && km.overallAccuracy >= 85,
        "ach-perfect-score": (userStats.perfect_matches || 0) >= 1,
        "ach-five-wins": (userStats.total_wins || 0) >= 5,
        "ach-ten-matches": (userStats.completed_matches || 0) >= 10,
        "ach-seven-streak": (userStats.current_streak || 0) >= 7,
        "ach-knowledge-champ": km.knowledgeScore >= 75 && Number(userStats.lifetime_credits || 0) >= 900
    };
}

function reconcileUserAchievementsAndLedger(db, userId) {
    db.prepare(`
        DELETE FROM user_question_history
        WHERE user_id = ?
          AND challenge_id IN (SELECT id FROM quiz_challenges WHERE status = 'Cancelled')
    `).run(userId);

    const checks = getAchievementEligibilityMap(db, userId);
    const unlockedRows = db
        .prepare("SELECT achievement_id FROM user_achievements WHERE user_id = ?")
        .all(userId);

    for (const row of unlockedRows) {
        if (!checks[row.achievement_id]) {
            db.prepare("DELETE FROM user_achievements WHERE user_id = ? AND achievement_id = ?").run(
                userId,
                row.achievement_id
            );
        }
    }

    // Remove any orphaned achievement_bonus ledger rows not backed by a valid earned achievement
    const validAchSet = new Set(
        db.prepare("SELECT achievement_id FROM user_achievements WHERE user_id = ?").all(userId).map((r) => r.achievement_id)
    );
    const achLedgerRows = db
        .prepare("SELECT id, related_match_id FROM credit_ledger WHERE user_id = ? AND activity_type = 'achievement_bonus'")
        .all(userId);
    for (const lr of achLedgerRows) {
        const ref = String(lr.related_match_id || "");
        if (ref.startsWith("ach:")) {
            const achId = ref.slice(4);
            if (!validAchSet.has(achId)) {
                db.prepare("DELETE FROM credit_ledger WHERE id = ?").run(lr.id);
            }
        }
    }
}

function evaluateAndUnlockAchievements(db, userId, nowDate = new Date()) {
    const unlockedNow = [];
    const catalog = db.prepare("SELECT * FROM achievements").all();
    const already = new Set(
        db.prepare("SELECT achievement_id FROM user_achievements WHERE user_id = ?").all(userId).map((r) => r.achievement_id)
    );

    const checks = getAchievementEligibilityMap(db, userId);
    if (!Object.keys(checks).length) return unlockedNow;

    for (const ach of catalog) {
        if (already.has(ach.id)) continue;
        if (!checks[ach.id]) continue;

        db.prepare("INSERT INTO user_achievements (user_id, achievement_id, unlocked_at) VALUES (?, ?, ?)").run(
            userId,
            ach.id,
            nowDate.toISOString()
        );
        if (ach.credit_bonus > 0) {
            recordLedgerEntry(
                db,
                {
                    userId,
                    activityType: "achievement_bonus",
                    creditsDelta: ach.credit_bonus,
                    relatedMatchId: `ach:${ach.id}`,
                    reason: `Achievement unlocked: ${ach.title}`
                },
                nowDate
            );
        }
        unlockedNow.push({
            id: ach.id,
            title: ach.title,
            description: ach.description,
            icon: ach.icon,
            creditBonus: ach.credit_bonus
        });
    }

    return unlockedNow;
}

/**
 * Atomically awards completion, accuracy, winner, streak, and achievement credits for a settled challenge.
 * Guarantees duplicate prevention, forbids empty/forfeited participation rewards, and runs inside BEGIN IMMEDIATE.
 */
export function settleChallengeRewards(challengeId) {
    const db = getDb();
    const nowDate = new Date();

    const summaryByUser = runInTransaction(db, () => {
        const challenge = db.prepare("SELECT * FROM quiz_challenges WHERE id = ?").get(challengeId);
        if (!challenge || !["Completed", "Forfeited"].includes(challenge.status)) {
            return {};
        }

        const attempts = db.prepare("SELECT * FROM quiz_attempts WHERE challenge_id = ?").all(challengeId);
        const resultMap = {};
        const diff = CREDIT_POLICY.completionByDifficulty[challenge.difficulty] ? challenge.difficulty : "Medium";
        const isHeadToHead = Boolean(challenge.opponent_id && challenge.opponent_id !== challenge.challenger_id);

        for (const att of attempts) {
            const answeredCount = (att.correct_count || 0) + (att.incorrect_count || 0);
            const genuinelyCompleted = att.completed === 1 && att.forfeited === 0 && answeredCount >= 1;
            const isWinner = Boolean(isHeadToHead && challenge.winner_id === att.user_id && att.forfeited === 0);
            const isLoser =
                att.forfeited === 1 ||
                Boolean(isHeadToHead && challenge.status === "Completed" && challenge.winner_id && challenge.winner_id !== att.user_id) ||
                (!isHeadToHead && att.completed === 1 && (att.accuracy_pct || 0) < 40);

            if (isWinner) {
                db.prepare("UPDATE quiz_attempts SET is_winner = 1 WHERE challenge_id = ? AND user_id = ?").run(
                    challengeId,
                    att.user_id
                );
            }

            let awardedThisPass = 0;
            const unlocked = [];

            if (isLoser) {
                const curBal = Number(
                    db.prepare("SELECT COALESCE(SUM(credits_delta), 0) AS bal FROM credit_ledger WHERE user_id = ?").get(att.user_id)?.bal || 0
                );
                const potentialWinCredits =
                    CREDIT_POLICY.completionByDifficulty[diff] + (isHeadToHead ? CREDIT_POLICY.winnerBonusByDifficulty[diff] : 0);
                const penalty = computeLossPenalty(curBal, potentialWinCredits, att.forfeited === 1);
                if (penalty > 0) {
                    const lossEntry = recordLedgerEntry(
                        db,
                        {
                            userId: att.user_id,
                            activityType: "match_loss",
                            creditsDelta: -penalty,
                            relatedMatchId: challengeId,
                            reason: `${att.forfeited === 1 ? "Forfeited" : "Lost"} ${diff} ${challenge.branch_category} match (Stake penalty based on balance & ${potentialWinCredits} cr win reward)`
                        },
                        nowDate
                    );
                    if (lossEntry) awardedThisPass += lossEntry.creditsDelta;
                }
            } else if (genuinelyCompleted) {
                const baseCredits = CREDIT_POLICY.completionByDifficulty[diff];
                const baseEntry = recordLedgerEntry(
                    db,
                    {
                        userId: att.user_id,
                        activityType: "match_complete",
                        creditsDelta: baseCredits,
                        relatedMatchId: challengeId,
                        reason: `Completed ${challenge.branch_category} (${diff}) ${challenge.challenge_mode || "Challenge"}`
                    },
                    nowDate
                );
                if (baseEntry) awardedThisPass += baseEntry.creditsDelta;

                let accBonus = 0;
                if (att.accuracy_pct >= 100 && challenge.question_count >= 5) {
                    accBonus = CREDIT_POLICY.perfectScoreBonus;
                } else if (att.accuracy_pct >= 80) {
                    accBonus = CREDIT_POLICY.highAccuracyBonus;
                }
                if (accBonus > 0) {
                    const accEntry = recordLedgerEntry(
                        db,
                        {
                            userId: att.user_id,
                            activityType: "accuracy_bonus",
                            creditsDelta: accBonus,
                            relatedMatchId: challengeId,
                            reason: `High accuracy bonus (${att.accuracy_pct}%) in ${challenge.branch_category}`
                        },
                        nowDate
                    );
                    if (accEntry) awardedThisPass += accEntry.creditsDelta;
                }

                updateUserStreak(db, att.user_id, nowDate);
            }

            if (isWinner && (answeredCount >= 1 || challenge.status === "Forfeited")) {
                // Prevent empty abuse: only award forfeit win if challenger answered >= 1 or opponent answered >= 1 before forfeiting
                const opponentAttempt = attempts.find((other) => other.user_id !== att.user_id);
                const oppAnswered = (opponentAttempt?.correct_count || 0) + (opponentAttempt?.incorrect_count || 0);
                if (answeredCount >= 1 || oppAnswered >= 1) {
                    const winBonus = CREDIT_POLICY.winnerBonusByDifficulty[diff];
                    const winEntry = recordLedgerEntry(
                        db,
                        {
                            userId: att.user_id,
                            activityType: "match_win",
                            creditsDelta: winBonus,
                            relatedMatchId: challengeId,
                            reason: `Won ${diff} match in ${challenge.branch_category}`
                        },
                        nowDate
                    );
                    if (winEntry) awardedThisPass += winEntry.creditsDelta;
                }
            } else if (isHeadToHead && challenge.status === "Completed" && challenge.winner_id === null && genuinelyCompleted) {
                const drawEntry = recordLedgerEntry(
                    db,
                    {
                        userId: att.user_id,
                        activityType: "match_draw",
                        creditsDelta: CREDIT_POLICY.drawBonus,
                        relatedMatchId: challengeId,
                        reason: `Tie match bonus in ${challenge.branch_category}`
                    },
                    nowDate
                );
                if (drawEntry) awardedThisPass += drawEntry.creditsDelta;
            }

            const newAchievements = genuinelyCompleted || isWinner ? evaluateAndUnlockAchievements(db, att.user_id, nowDate) : [];
            for (const a of newAchievements) {
                awardedThisPass += a.creditBonus || 0;
                unlocked.push(a);
            }

            const synced = recomputeAndSyncUserBalance(db, att.user_id, nowDate);

            // Persist total credits awarded on this attempt (from ledger rows tied to this match)
            const matchLedgerSum = db
                .prepare("SELECT COALESCE(SUM(credits_delta), 0) AS s FROM credit_ledger WHERE user_id = ? AND related_match_id = ?")
                .get(att.user_id, challengeId).s;

            db.prepare("UPDATE quiz_attempts SET credits_awarded = ? WHERE challenge_id = ? AND user_id = ?").run(
                matchLedgerSum,
                challengeId,
                att.user_id
            );

            resultMap[att.user_id] = {
                creditsEarnedForMatch: matchLedgerSum,
                newlyAwardedNow: awardedThisPass,
                unlockedAchievements: unlocked,
                ...synced
            };
        }

        if (challenge.status === "Completed" || challenge.status === "Forfeited") {
            db.prepare("UPDATE quiz_challenges SET credits_settled = 1 WHERE id = ?").run(challengeId);
        }

        return resultMap;
    });

    // Emit achievement notifications outside SQLite write lock
    for (const [uid, info] of Object.entries(summaryByUser)) {
        for (const ach of info.unlockedAchievements || []) {
            createNotification({
                userId: uid,
                category: "quiz",
                entityId: challengeId,
                type: "challenge",
                title: `Achievement Unlocked: ${ach.title}`,
                message: `${ach.description} (+${ach.creditBonus} credits)`,
                linkSection: "quizzes"
            });
        }
    }

    return summaryByUser;
}

export function awardDailyChallengeCredits(userId, correctCount, totalQuestions) {
    const db = getDb();
    const nowDate = new Date();
    const dateKey = getDateKey(nowDate);
    const matchKey = `daily-${dateKey}`;

    return runInTransaction(db, () => {
        const existing = db
            .prepare("SELECT id FROM credit_ledger WHERE user_id = ? AND related_match_id = ? AND activity_type = 'daily_quiz'")
            .get(userId, matchKey);

        if (existing) {
            const synced = recomputeAndSyncUserBalance(db, userId, nowDate);
            return {
                alreadyClaimedToday: true,
                creditsEarned: 0,
                unlockedAchievements: [],
                ...synced
            };
        }

        let delta = CREDIT_POLICY.dailyCompletionBase;
        if (totalQuestions > 0 && correctCount === totalQuestions) {
            delta += CREDIT_POLICY.dailyPerfectBonus;
        }

        recordLedgerEntry(
            db,
            {
                userId,
                activityType: "daily_quiz",
                creditsDelta: delta,
                relatedMatchId: matchKey,
                reason: `Completed Daily Knowledge Challenge (${correctCount}/${totalQuestions})`
            },
            nowDate
        );

        updateUserStreak(db, userId, nowDate);
        const unlockedAchievements = evaluateAndUnlockAchievements(db, userId, nowDate);
        const synced = recomputeAndSyncUserBalance(db, userId, nowDate);

        return {
            alreadyClaimedToday: false,
            creditsEarned: delta + unlockedAchievements.reduce((s, a) => s + (a.creditBonus || 0), 0),
            unlockedAchievements,
            ...synced
        };
    });
}

export const SKILL_GAME_DAILY_REWARD_CAP = 5;

const SKILL_GAME_REWARDS = {
    Easy: { base: 4, highAccuracyBonus: 2, perfectBonus: 3 },
    Medium: { base: 7, highAccuracyBonus: 3, perfectBonus: 4 },
    Hard: { base: 10, highAccuracyBonus: 4, perfectBonus: 5 }
};

/**
 * Awards fair-play student credits for a completed interactive skill game session.
 * Enforces unique sessionId ledger locking and a daily cap of 5 rewarded sessions/day.
 */
export function awardSkillGameCredits({ userId, sessionId, gameTitle, difficulty = "Medium", correctCount = 0, totalItems = 0, accuracyPct = 0 }) {
    const db = getDb();
    const nowDate = new Date();
    const dateKey = getDateKey(nowDate);
    const matchKey = `game:${sessionId}`;
    const tier = SKILL_GAME_REWARDS[difficulty] || SKILL_GAME_REWARDS.Medium;
    const potentialWinCredits = tier.base + tier.perfectBonus;
    const gradeInfo = calculatePerformanceGrade(accuracyPct, false);

    return runInTransaction(db, () => {
        const alreadySession = db
            .prepare("SELECT id, credits_delta FROM credit_ledger WHERE user_id = ? AND related_match_id = ? AND activity_type IN ('skill_game', 'skill_game_loss')")
            .get(userId, matchKey);

        if (alreadySession) {
            const synced = recomputeAndSyncUserBalance(db, userId, nowDate);
            return {
                creditsEarned: alreadySession.credits_delta || 0,
                potentialWinCredits,
                gradeInfo,
                isLoss: (alreadySession.credits_delta || 0) < 0,
                dailyCapReached: false,
                rewardedGamesToday: SKILL_GAME_DAILY_REWARD_CAP,
                dailyCap: SKILL_GAME_DAILY_REWARD_CAP,
                unlockedAchievements: [],
                ...synced
            };
        }

        const todayPrefix = `${dateKey}%`;
        const todayCountRow = db
            .prepare(`
                SELECT COUNT(*) AS cnt
                FROM credit_ledger
                WHERE user_id = ? AND activity_type = 'skill_game' AND created_at LIKE ?
            `)
            .get(userId, todayPrefix);
        const rewardedToday = Number(todayCountRow?.cnt || 0);

        const isLoss = accuracyPct < 50 || correctCount < 1;

        if (isLoss) {
            const curBal = Number(
                db.prepare("SELECT COALESCE(SUM(credits_delta), 0) AS bal FROM credit_ledger WHERE user_id = ?").get(userId)?.bal || 0
            );
            const penalty = computeLossPenalty(curBal, potentialWinCredits, false);
            let actualDeducted = 0;
            if (penalty > 0) {
                const lossEntry = recordLedgerEntry(
                    db,
                    {
                        userId,
                        activityType: "skill_game_loss",
                        creditsDelta: -penalty,
                        relatedMatchId: matchKey,
                        reason: `Lost ${gameTitle} (${difficulty} • Grade ${gradeInfo.grade}, ${Math.round(accuracyPct)}%) — stake penalty`
                    },
                    nowDate
                );
                if (lossEntry) actualDeducted = lossEntry.creditsDelta;
            }
            const synced = recomputeAndSyncUserBalance(db, userId, nowDate);
            return {
                creditsEarned: actualDeducted,
                potentialWinCredits,
                gradeInfo,
                isLoss: true,
                dailyCapReached: false,
                rewardedGamesToday: rewardedToday,
                dailyCap: SKILL_GAME_DAILY_REWARD_CAP,
                unlockedAchievements: [],
                ...synced
            };
        }

        if (rewardedToday >= SKILL_GAME_DAILY_REWARD_CAP) {
            updateUserStreak(db, userId, nowDate);
            const synced = recomputeAndSyncUserBalance(db, userId, nowDate);
            return {
                creditsEarned: 0,
                potentialWinCredits,
                gradeInfo,
                isLoss: false,
                dailyCapReached: true,
                rewardedGamesToday: rewardedToday,
                dailyCap: SKILL_GAME_DAILY_REWARD_CAP,
                unlockedAchievements: [],
                ...synced
            };
        }

        let delta = tier.base;
        if (accuracyPct >= 100 && totalItems > 0) {
            delta += tier.perfectBonus;
        } else if (accuracyPct >= 80) {
            delta += tier.highAccuracyBonus;
        }

        recordLedgerEntry(
            db,
            {
                userId,
                activityType: "skill_game",
                creditsDelta: delta,
                relatedMatchId: matchKey,
                reason: `Won ${gameTitle} (${difficulty} • Grade ${gradeInfo.grade}, ${correctCount}/${totalItems}, ${Math.round(accuracyPct)}%)`
            },
            nowDate
        );

        updateUserStreak(db, userId, nowDate);
        const unlockedAchievements = evaluateAndUnlockAchievements(db, userId, nowDate);
        const synced = recomputeAndSyncUserBalance(db, userId, nowDate);

        return {
            creditsEarned: delta,
            potentialWinCredits,
            gradeInfo,
            isLoss: false,
            achievementBonusCredits: unlockedAchievements.reduce((s, a) => s + (a.creditBonus || 0), 0),
            dailyCapReached: false,
            rewardedGamesToday: rewardedToday + 1,
            dailyCap: SKILL_GAME_DAILY_REWARD_CAP,
            unlockedAchievements,
            ...synced
        };
    });
}

export function getUserGamificationSummary(userId) {
    const db = getDb();
    const nowDate = new Date();
    const wk = getWeekKey(nowDate);
    const mk = getMonthKey(nowDate);

    const user = db.prepare("SELECT * FROM users WHERE id = ?").get(userId);
    if (!user) return null;

    const synced = recomputeAndSyncUserBalance(db, userId, nowDate);

    const accResetAt = String(user.accuracy_reset_at || "");
    const matchStats = db
        .prepare(`
            SELECT
                COUNT(CASE WHEN c.status IN ('Completed', 'Forfeited') AND a.completed = 1 AND a.forfeited = 0 THEN 1 END) AS completed_matches,
                COUNT(CASE WHEN c.status IN ('Completed', 'Forfeited') AND a.is_winner = 1 THEN 1 END) AS wins,
                COUNT(CASE WHEN c.status IN ('Completed', 'Forfeited') AND a.completed = 1 AND (a.forfeited = 1 OR (c.winner_id IS NOT NULL AND c.winner_id != a.user_id)) THEN 1 END) AS losses,
                COALESCE(ROUND(AVG(CASE WHEN c.status IN ('Completed', 'Forfeited') AND a.completed = 1 AND (? = '' OR COALESCE(a.submitted_at, c.created_at) > ?) THEN a.accuracy_pct END), 1), 0) AS avg_accuracy
            FROM quiz_attempts a
            JOIN quiz_challenges c ON c.id = a.challenge_id
            WHERE a.user_id = ?
        `)
        .get(accResetAt, accResetAt, userId);

    const catalog = db.prepare("SELECT * FROM achievements ORDER BY credit_bonus ASC").all();
    const unlockedRows = db
        .prepare("SELECT achievement_id, unlocked_at FROM user_achievements WHERE user_id = ?")
        .all(userId);
    const unlockedMap = new Map(unlockedRows.map((r) => [r.achievement_id, r.unlocked_at]));

    const achievements = catalog.map((a) => ({
        id: a.id,
        code: a.code,
        title: a.title,
        description: a.description,
        icon: a.icon,
        category: a.category || "academic",
        creditBonus: a.credit_bonus,
        unlocked: unlockedMap.has(a.id),
        unlockedAt: unlockedMap.get(a.id) || null
    }));

    const ledger = db
        .prepare(`
            SELECT id, activity_type, credits_delta, balance_after, related_match_id, reason, created_at
            FROM credit_ledger
            WHERE user_id = ?
            ORDER BY created_at DESC
            LIMIT 25
        `)
        .all(userId);

    const km = synced.knowledgeMetrics;
    const creditTrackMilestones = RANK_TIERS.map((tier) => {
        const unlockedByCredits = synced.lifetimeCredits >= tier.minCredits;
        const unlockedByKnowledge = km.knowledgeScore >= tier.minKnowledgeScore;
        const unlocked = unlockedByCredits && unlockedByKnowledge;
        return {
            title: tier.title,
            trackName: tier.trackName,
            minCredits: tier.minCredits,
            minKnowledgeScore: tier.minKnowledgeScore,
            icon: tier.icon,
            badgeClass: tier.badgeClass,
            performanceSummary: tier.performanceSummary,
            unlockedByCredits,
            unlockedByKnowledge,
            unlocked,
            isCurrentRank: synced.rankInfo.rankTitle === tier.title,
            creditsNeeded: Math.max(0, tier.minCredits - synced.lifetimeCredits),
            knowledgeNeeded: Math.max(0, tier.minKnowledgeScore - km.knowledgeScore)
        };
    });

    const subjAccMap = new Map(km.subjectRows.map((r) => [r.subject, Number(r.accuracy_pct || 0)]));
    const skillTracks = SKILL_TRACKS.map((track) => {
        const unlocked = synced.lifetimeCredits >= track.minCredits;
        const matchedAcc = track.subjects
            .map((s) => subjAccMap.get(s))
            .filter((v) => typeof v === "number");
        const avgTrackAccuracy = matchedAcc.length
            ? Math.round((matchedAcc.reduce((a, b) => a + b, 0) / matchedAcc.length) * 10) / 10
            : null;
        const progressPct = track.minCredits === 0
            ? 100
            : Math.min(100, Math.round((synced.lifetimeCredits / track.minCredits) * 100));
        return {
            ...track,
            unlocked,
            creditsRemaining: Math.max(0, track.minCredits - synced.lifetimeCredits),
            progressPct,
            avgTrackAccuracy
        };
    });

    return {
        userId,
        lifetimeCredits: synced.lifetimeCredits,
        weeklyCredits: synced.weeklyCredits,
        monthlyCredits: synced.monthlyCredits,
        weekKey: wk,
        monthKey: mk,
        currentStreak: Number(user.current_streak || 0),
        longestStreak: Number(user.longest_streak || 0),
        rankInfo: synced.rankInfo,
        knowledgeMetrics: km,
        creditTrackMilestones,
        skillTracks,
        stats: {
            completedMatches: Number(matchStats?.completed_matches || 0),
            wins: Number(matchStats?.wins || 0),
            losses: Number(matchStats?.losses || 0),
            avgAccuracy: Number(matchStats?.avg_accuracy || 0)
        },
        achievements,
        ledger,
        policy: CREDIT_POLICY,
        rankTiers: RANK_TIERS
    };
}

export function getLeaderboard({ scope = "global", department = "All", semester = "All" } = {}) {
    const db = getDb();
    const wk = getWeekKey();
    const mk = getMonthKey();

    const conditions = ["u.is_active = 1", "u.privacy_public_profile = 1", "u.role IN ('student', 'club_leader')"];
    const params = [];

    if (department && department !== "All") {
        conditions.push("u.department = ?");
        params.push(department);
    }
    if (semester && semester !== "All") {
        conditions.push("u.semester = ?");
        params.push(semester);
    }

    let orderExpr = "u.lifetime_credits DESC, wins DESC, avg_accuracy DESC";
    if (scope === "weekly") {
        orderExpr = "period_credits DESC, u.lifetime_credits DESC, avg_accuracy DESC";
    } else if (scope === "monthly") {
        orderExpr = "period_credits DESC, u.lifetime_credits DESC, avg_accuracy DESC";
    }

    const periodCol =
        scope === "weekly"
            ? "COALESCE((SELECT SUM(cl.credits_delta) FROM credit_ledger cl WHERE cl.user_id = u.id AND cl.week_key = ? AND cl.activity_type = 'saturday_streak_weekly'), 0)"
            : scope === "monthly"
                ? "COALESCE((SELECT SUM(cl.credits_delta) FROM credit_ledger cl WHERE cl.user_id = u.id AND cl.month_key = ? AND cl.activity_type != 'saturday_streak_weekly'), 0)"
                : "u.lifetime_credits";

    const periodParams = scope === "weekly" ? [wk] : scope === "monthly" ? [mk] : [];

    const rows = db
        .prepare(`
            SELECT
                u.id,
                u.full_name,
                u.department,
                u.semester,
                u.student_id,
                u.lifetime_credits,
                u.current_streak,
                u.rank_title,
                ${periodCol} AS period_credits,
                COUNT(CASE WHEN c.status IN ('Completed', 'Forfeited') AND a.completed = 1 AND a.forfeited = 0 THEN 1 END) AS matches_played,
                COUNT(CASE WHEN c.status IN ('Completed', 'Forfeited') AND a.is_winner = 1 THEN 1 END) AS wins,
                COALESCE(ROUND(AVG(CASE WHEN c.status IN ('Completed', 'Forfeited') AND a.completed = 1 AND (u.accuracy_reset_at = '' OR COALESCE(a.submitted_at, '') > u.accuracy_reset_at) THEN a.accuracy_pct END), 1), 0) AS avg_accuracy,
                (SELECT COUNT(*) FROM user_achievements ua WHERE ua.user_id = u.id) AS badges_count
            FROM users u
            LEFT JOIN quiz_attempts a ON a.user_id = u.id
            LEFT JOIN quiz_challenges c ON c.id = a.challenge_id
            WHERE ${conditions.join(" AND ")}
            GROUP BY u.id
            ORDER BY ${orderExpr}
            LIMIT 25
        `)
        .all(...periodParams, ...params);

    return rows.map((r, idx) => {
        const km = computeKnowledgeMetrics(db, r.id, r.lifetime_credits);
        return {
            position: idx + 1,
            ...r,
            knowledgeScore: km.knowledgeScore,
            knowledgeStanding: km.knowledgeStanding,
            rankInfo: getRankInfo(r.lifetime_credits, km)
        };
    });
}

export function getStudentAnalytics(userId) {
    const db = getDb();

    const subjectPerformance = db
        .prepare(`
            SELECT
                h.subject,
                COUNT(*) AS total_attempted,
                SUM(CASE WHEN h.is_correct = 1 THEN 1 ELSE 0 END) AS correct_count,
                ROUND(100.0 * SUM(CASE WHEN h.is_correct = 1 THEN 1 ELSE 0 END) / COUNT(*), 1) AS accuracy_pct
            FROM user_question_history h
            LEFT JOIN quiz_challenges c ON c.id = h.challenge_id
            WHERE h.user_id = ?
              AND (c.status IN ('Completed', 'Forfeited') OR h.challenge_id LIKE 'daily-%')
            GROUP BY h.subject
            ORDER BY accuracy_pct DESC, total_attempted DESC
        `)
        .all(userId);

    const topicPerformance = db
        .prepare(`
            SELECT
                h.subject,
                h.topic,
                COUNT(*) AS total_attempted,
                SUM(CASE WHEN h.is_correct = 1 THEN 1 ELSE 0 END) AS correct_count,
                ROUND(100.0 * SUM(CASE WHEN h.is_correct = 1 THEN 1 ELSE 0 END) / COUNT(*), 1) AS accuracy_pct
            FROM user_question_history h
            LEFT JOIN quiz_challenges c ON c.id = h.challenge_id
            WHERE h.user_id = ?
              AND (c.status IN ('Completed', 'Forfeited') OR h.challenge_id LIKE 'daily-%')
            GROUP BY h.subject, h.topic
            ORDER BY accuracy_pct ASC, total_attempted DESC
        `)
        .all(userId);

    const strongSubjects = subjectPerformance.filter((s) => s.accuracy_pct >= 75);
    const weakTopics = topicPerformance.filter((t) => t.accuracy_pct < 70).slice(0, 6);

    const recentMistakes = db
        .prepare(`
            SELECT h.id AS history_id, h.question_id, h.subject, h.topic, h.user_answer, h.attempted_at,
                   q.question_text, q.question_type, q.options_json, q.correct_index, q.acceptable_answers_json, q.explanation, q.difficulty
            FROM user_question_history h
            JOIN mcq_questions q ON q.id = h.question_id
            WHERE h.user_id = ? AND h.is_correct = 0
            ORDER BY h.attempted_at DESC
            LIMIT 10
        `)
        .all(userId)
        .map((m) => {
            const opts = JSON.parse(m.options_json || "[]");
            const acceptable = JSON.parse(m.acceptable_answers_json || "[]");
            return {
                historyId: m.history_id,
                questionId: m.question_id,
                subject: m.subject,
                topic: m.topic,
                difficulty: m.difficulty,
                questionText: m.question_text,
                questionType: m.question_type,
                userAnswer: m.user_answer,
                correctAnswer:
                    ["one_word", "numerical"].includes(m.question_type)
                        ? acceptable[0] || opts[m.correct_index] || ""
                        : opts[m.correct_index] || "",
                explanation: m.explanation || "",
                attemptedAt: m.attempted_at
            };
        });

    // Recommended practice questions weighted toward weak topics
    let recommendedQuestions = [];
    if (weakTopics.length > 0) {
        const weakSubjects = [...new Set(weakTopics.map((w) => w.subject))];
        const placeholders = weakSubjects.map(() => "?").join(",");
        recommendedQuestions = db
            .prepare(`SELECT id, branch_category, topic, difficulty, question_type, question_text FROM mcq_questions WHERE branch_category IN (${placeholders}) ORDER BY RANDOM() LIMIT 5`)
            .all(...weakSubjects);
    }
    if (recommendedQuestions.length < 5) {
        const extra = db
            .prepare("SELECT id, branch_category, topic, difficulty, question_type, question_text FROM mcq_questions ORDER BY RANDOM() LIMIT ?")
            .all(5 - recommendedQuestions.length);
        recommendedQuestions = [...recommendedQuestions, ...extra];
    }

    // Last 7 days activity counts
    const sevenDays = [];
    for (let i = 6; i >= 0; i -= 1) {
        const d = new Date(Date.now() - i * 86400000).toISOString().slice(0, 10);
        sevenDays.push(d);
    }
    const rawDaily = db
        .prepare(`
            SELECT substr(attempted_at, 1, 10) AS day_key,
                   COUNT(*) AS questions_answered,
                   SUM(is_correct) AS correct_count
            FROM user_question_history
            WHERE user_id = ? AND substr(attempted_at, 1, 10) >= ?
            GROUP BY day_key
        `)
        .all(userId, sevenDays[0]);
    const dailyMap = new Map(rawDaily.map((r) => [r.day_key, r]));
    const weeklyActivity = sevenDays.map((day) => {
        const row = dailyMap.get(day);
        return {
            date: day,
            questionsAnswered: Number(row?.questions_answered || 0),
            correctCount: Number(row?.correct_count || 0)
        };
    });

    return {
        subjectPerformance,
        strongSubjects,
        weakTopics,
        recentMistakes,
        recommendedQuestions,
        weeklyActivity
    };
}

/**
 * Computes real per-class attendance counts strictly from database attendance records.
 */
export function getWeeklyClassAttendance(userId = null) {
    const db = getDb();
    const nowDate = new Date();
    const today = getDateKey(nowDate);
    const wk = getWeekKey(nowDate);

    const rows = db
        .prepare(`
            SELECT
                cs.id,
                cs.course_code,
                cs.class_name,
                cs.room_code,
                cs.department,
                cs.faculty_name,
                cs.schedule_slot,
                cs.verification_status,
                r.id AS room_id,
                r.name AS room_name,
                r.block AS block_name,
                r.floor AS floor_name,
                r.capacity AS room_capacity,
                r.status AS room_status,
                (
                    SELECT COUNT(DISTINCT ca.user_id)
                    FROM class_attendance ca
                    WHERE ca.session_id = cs.id AND ca.attendance_date = ? AND ca.status = 'Present'
                ) AS students_present_today,
                (
                    SELECT COUNT(*)
                    FROM class_attendance ca
                    WHERE ca.session_id = cs.id AND ca.week_key = ? AND ca.status = 'Present'
                ) AS weekly_attendance_marks,
                (
                    SELECT COUNT(*)
                    FROM class_attendance ca
                    WHERE ca.session_id = cs.id AND ca.attendance_date = ? AND ca.user_id = ? AND ca.status = 'Present'
                ) AS marked_by_me_today
            FROM class_sessions cs
            LEFT JOIN campus_rooms r ON r.code = cs.room_code
            ORDER BY cs.department ASC, cs.course_code ASC
        `)
        .all(today, wk, today, userId || "");

    return {
        dateKey: today,
        weekKey: wk,
        classes: rows.map((r) => ({
            id: r.id,
            courseCode: r.course_code,
            className: r.class_name,
            roomCode: r.room_code,
            roomId: r.room_id || null,
            roomName: r.room_name || r.room_code,
            blockName: r.block_name || "",
            floorName: r.floor_name || "",
            roomCapacity: r.room_capacity || null,
            roomStatus: r.room_status || "Information not yet updated",
            department: r.department,
            facultyName: r.faculty_name,
            scheduleSlot: r.schedule_slot,
            verificationStatus: r.verification_status,
            studentsPresentToday: Number(r.students_present_today || 0),
            weeklyAttendanceMarks: Number(r.weekly_attendance_marks || 0),
            markedByMeToday: Boolean(r.marked_by_me_today)
        }))
    };
}

export function recordClassAttendance({ sessionId, targetUserId, recordedByUser, status = "Present" }) {
    const db = getDb();
    const session = db.prepare("SELECT * FROM class_sessions WHERE id = ?").get(sessionId);
    if (!session) {
        const err = new Error("Class session not found.");
        err.statusCode = 404;
        throw err;
    }

    const cleanStatus = status === "Absent" ? "Absent" : "Present";
    const nowDate = new Date();
    const today = getDateKey(nowDate);
    const wk = getWeekKey(nowDate);

    runInTransaction(db, () => {
        db.prepare(`
            INSERT INTO class_attendance (session_id, user_id, attendance_date, week_key, status, recorded_by, created_at)
            VALUES (?, ?, ?, ?, ?, ?, ?)
            ON CONFLICT(session_id, user_id, attendance_date) DO UPDATE SET
                status = excluded.status,
                recorded_by = excluded.recorded_by
        `).run(sessionId, targetUserId, today, wk, cleanStatus, recordedByUser?.id || targetUserId, nowDate.toISOString());

        const presentCount = db
            .prepare("SELECT COUNT(DISTINCT user_id) AS cnt FROM class_attendance WHERE session_id = ? AND attendance_date = ? AND status = 'Present'")
            .get(sessionId, today).cnt;

        db.prepare(`
            UPDATE campus_rooms SET
                occupancy_count = ?,
                live_occupancy_status = ?,
                data_source = 'Staff Update',
                updated_by = ?,
                updated_at = ?
            WHERE code = ?
        `).run(
            presentCount,
            presentCount > 0 ? "Occupied" : "Available",
            recordedByUser?.fullName || "Attendance Record",
            nowDate.toISOString(),
            session.room_code
        );
    });

    return getWeeklyClassAttendance(recordedByUser?.id || targetUserId);
}

/**
 * Strictly weekly leaderboard returning ONLY Saturday streak weekly points (+5 each Saturday
 * when daily active streak >= 6 days is maintained; 0 points if streak is not maintained).
 */
export function getWeeklyPointsOnlyLeaderboard({ department = "All", semester = "All", nowDate = new Date() } = {}) {
    const db = getDb();
    const wk = getWeekKey(nowDate);
    const isSat = isSaturdayDate(nowDate);
    const conditions = ["u.is_active = 1", "u.privacy_public_profile = 1", "u.role IN ('student', 'club_leader')"];
    const params = [wk];

    if (department && department !== "All") {
        conditions.push("u.department = ?");
        params.push(department);
    }
    if (semester && semester !== "All") {
        conditions.push("u.semester = ?");
        params.push(semester);
    }

    const rows = db
        .prepare(`
            SELECT
                u.id,
                u.full_name,
                u.department,
                u.semester,
                u.current_streak,
                u.last_activity_date,
                u.lifetime_credits,
                COALESCE(SUM(CASE WHEN cl.week_key = ? AND cl.activity_type = 'saturday_streak_weekly' THEN cl.credits_delta ELSE 0 END), 0) AS weekly_points
            FROM users u
            LEFT JOIN credit_ledger cl ON cl.user_id = u.id
            WHERE ${conditions.join(" AND ")}
            GROUP BY u.id
            ORDER BY weekly_points DESC, u.current_streak DESC, u.lifetime_credits DESC, u.full_name ASC
            LIMIT 25
        `)
        .all(...params);

    return {
        weekKey: wk,
        isSaturday: isSat,
        requiredStreakDays: CREDIT_POLICY.weeklyStreakRequiredDays,
        saturdayPoints: CREDIT_POLICY.saturdayWeeklyStreakPoints,
        leaderboard: rows.map((r, idx) => ({
            position: idx + 1,
            id: r.id,
            full_name: r.full_name,
            department: r.department,
            semester: r.semester,
            current_streak: Number(r.current_streak || 0),
            weekly_points: Number(r.weekly_points || 0)
        }))
    };
}

/**
 * Deletes one or all completed/forfeited quiz match history entries for a user
 * and deducts any positive credits previously earned from those removed matches.
 * Prevents deleting a lost match from granting free credits.
 */
export function deleteQuizHistoryForUser({ userId, challengeId = null, deleteAll = false }) {
    const db = getDb();
    const nowDate = new Date();

    return runInTransaction(db, () => {
        let attempts = [];
        if (deleteAll) {
            attempts = db
                .prepare(`
                    SELECT a.challenge_id, a.credits_awarded, c.branch_category, c.difficulty, c.status
                    FROM quiz_attempts a
                    JOIN quiz_challenges c ON c.id = a.challenge_id
                    WHERE a.user_id = ? AND c.status IN ('Completed', 'Forfeited')
                `)
                .all(userId);
        } else {
            if (!challengeId) {
                const err = new Error("Challenge ID is required.");
                err.statusCode = 400;
                throw err;
            }
            const single = db
                .prepare(`
                    SELECT a.challenge_id, a.credits_awarded, c.branch_category, c.difficulty, c.status
                    FROM quiz_attempts a
                    JOIN quiz_challenges c ON c.id = a.challenge_id
                    WHERE a.user_id = ? AND a.challenge_id = ? AND c.status IN ('Completed', 'Forfeited')
                `)
                .get(userId, challengeId);
            if (!single) {
                const err = new Error("Saved quiz match history entry not found.");
                err.statusCode = 404;
                throw err;
            }
            attempts = [single];
        }

        if (!attempts.length) {
            const syncedEmpty = recomputeAndSyncUserBalance(db, userId, nowDate);
            return {
                deletedCount: 0,
                creditsDeducted: 0,
                ...syncedEmpty
            };
        }

        // Only deduct positive credits earned from removed matches so deleting a loss never refunds credits.
        const totalPositiveToDeduct = attempts.reduce(
            (sum, att) => sum + Math.max(0, Number(att.credits_awarded || 0)),
            0
        );

        const delAttemptStmt = db.prepare(
            "DELETE FROM quiz_attempts WHERE user_id = ? AND challenge_id = ?"
        );
        const delQuestionHistStmt = db.prepare(
            "DELETE FROM user_question_history WHERE user_id = ? AND challenge_id = ?"
        );

        for (const att of attempts) {
            delAttemptStmt.run(userId, att.challenge_id);
            delQuestionHistStmt.run(userId, att.challenge_id);
        }
        if (deleteAll) {
            // Ensure all remaining quiz question history & analytics also clear when wiping all quiz history
            db.prepare("DELETE FROM user_question_history WHERE user_id = ?").run(userId);
        }

        let actualLedgerDelta = 0;
        if (totalPositiveToDeduct > 0) {
            const refId = deleteAll
                ? `del-all:${Date.now()}:${Math.random().toString(36).slice(2, 8)}`
                : `del-hist:${challengeId}:${Date.now()}`;
            const reason = deleteAll
                ? `Removed all ${attempts.length} saved quiz match history record(s) (-${totalPositiveToDeduct} cr)`
                : `Removed quiz match history (${attempts[0].branch_category} ${attempts[0].difficulty}) (-${totalPositiveToDeduct} cr)`;

            const ledgerRes = recordLedgerEntry(
                db,
                {
                    userId,
                    activityType: "history_deleted",
                    creditsDelta: -totalPositiveToDeduct,
                    relatedMatchId: refId,
                    reason
                },
                nowDate
            );
            actualLedgerDelta = Number(ledgerRes?.creditsDelta || 0);
        }

        reconcileUserAchievementsAndLedger(db, userId);
        const synced = recomputeAndSyncUserBalance(db, userId, nowDate);
        const curResetAt = String(db.prepare("SELECT accuracy_reset_at FROM users WHERE id = ?").get(userId)?.accuracy_reset_at || "");
        const updatedStats = db
            .prepare(`
                SELECT
                    COUNT(CASE WHEN c.status IN ('Completed', 'Forfeited') AND a.completed = 1 AND a.forfeited = 0 THEN 1 END) AS completed_matches,
                    COUNT(CASE WHEN c.status IN ('Completed', 'Forfeited') AND a.is_winner = 1 THEN 1 END) AS wins,
                    COUNT(CASE WHEN c.status IN ('Completed', 'Forfeited') AND a.completed = 1 AND (a.forfeited = 1 OR (c.winner_id IS NOT NULL AND c.winner_id != a.user_id)) THEN 1 END) AS losses,
                    COALESCE(ROUND(AVG(CASE WHEN c.status IN ('Completed', 'Forfeited') AND a.completed = 1 AND (? = '' OR COALESCE(a.submitted_at, c.created_at) > ?) THEN a.accuracy_pct END), 1), 0) AS avg_accuracy
                FROM quiz_attempts a
                JOIN quiz_challenges c ON c.id = a.challenge_id
                WHERE a.user_id = ?
            `)
            .get(curResetAt, curResetAt, userId);

        return {
            deletedCount: attempts.length,
            creditsDeducted: Math.abs(actualLedgerDelta),
            stats: {
                completedMatches: Number(updatedStats?.completed_matches || 0),
                wins: Number(updatedStats?.wins || 0),
                losses: Number(updatedStats?.losses || 0),
                avgAccuracy: Number(updatedStats?.avg_accuracy || 0)
            },
            ...synced
        };
    });
}

/**
 * Resets the user's average accuracy baseline to 0% starting from now,
 * preserving their credits and saved match history.
 */
export function resetUserAverageAccuracy(userId) {
    const db = getDb();
    const nowDate = new Date();
    const resetAt = nowDate.toISOString();

    return runInTransaction(db, () => {
        const exists = db.prepare("SELECT id FROM users WHERE id = ?").get(userId);
        if (!exists) {
            const err = new Error("User not found.");
            err.statusCode = 404;
            throw err;
        }
        db.prepare("UPDATE users SET accuracy_reset_at = ? WHERE id = ?").run(resetAt, userId);
        const synced = recomputeAndSyncUserBalance(db, userId, nowDate);
        return {
            accuracyResetAt: resetAt,
            avgAccuracy: 0,
            ...synced
        };
    });
}

/**
 * Re-evaluates achievements, recomputes ledger balances, knowledge index, and rank titles
 * for the requesting user (and top active leaderboard members) to ensure Stats & Ranks are 100% up-to-date.
 */
export function refreshUserStatsAndRanks(userId, nowDate = new Date()) {
    const db = getDb();

    const { unlockedNow, saturdayBonus } = runInTransaction(db, () => {
        // Sequence: 1) Reconcile stale badges/ledger -> 2) Evaluate valid badges -> 3) Saturday streak points -> 4) Recompute balance/rank
        reconcileUserAchievementsAndLedger(db, userId);
        const unlockedNowList = evaluateAndUnlockAchievements(db, userId, nowDate);
        const satBonus = maybeAwardSaturdayStreakWeeklyPoints(db, userId, nowDate);
        recomputeAndSyncUserBalance(db, userId, nowDate);

        // Keep top visible public leaderboard peers synced cleanly in the same sequence
        const activePeers = db
            .prepare(`
                SELECT id FROM users
                WHERE id != ? AND is_active = 1 AND role IN ('student', 'club_leader')
                ORDER BY lifetime_credits DESC
                LIMIT 25
            `)
            .all(userId);
        for (const p of activePeers) {
            reconcileUserAchievementsAndLedger(db, p.id);
            maybeAwardSaturdayStreakWeeklyPoints(db, p.id, nowDate);
            recomputeAndSyncUserBalance(db, p.id, nowDate);
        }
        return { unlockedNow: unlockedNowList, saturdayBonus: satBonus };
    });

    const gamification = getUserGamificationSummary(userId);
    return {
        newlyUnlockedAchievements: unlockedNow,
        saturdayBonusAwarded: Boolean(saturdayBonus?.awarded),
        gamification
    };
}
