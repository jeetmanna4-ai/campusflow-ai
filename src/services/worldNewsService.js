import crypto from "crypto";
import { GoogleGenAI } from "@google/genai";
import { ENV } from "../config/env.js";
import { getDb } from "../db/database.js";
import { sanitizeAssistantPlainText } from "./geminiService.js";

const ai = new GoogleGenAI({
    apiKey: ENV.GEMINI_API_KEY
});

export const NEWS_CATEGORIES = [
    "All",
    "Top & Breaking",
    "Politics & Governance",
    "Economy & Markets",
    "Technology & AI",
    "Science & Space",
    "Education & Exams",
    "Health & Environment",
    "Sports",
    "Culture & Society"
];

const FETCH_HEADERS = {
    "User-Agent":
        "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36",
    Accept: "application/rss+xml, application/xml, text/xml;q=0.9, */*;q=0.8"
};

const INDIA_RSS_FEEDS = [
    {
        url: "https://news.google.com/rss?hl=en-IN&gl=IN&ceid=IN:en",
        defaultCategory: "Top & Breaking"
    },
    {
        url: "https://news.google.com/rss/search?q=India+economy+RBI+infrastructure+government+policy&hl=en-IN&gl=IN&ceid=IN:en",
        defaultCategory: "Economy & Markets"
    },
    {
        url: "https://news.google.com/rss/search?q=India+technology+AI+ISRO+science+startups&hl=en-IN&gl=IN&ceid=IN:en",
        defaultCategory: "Technology & AI"
    },
    {
        url: "https://news.google.com/rss/search?q=India+education+university+exams+engineering+placements&hl=en-IN&gl=IN&ceid=IN:en",
        defaultCategory: "Education & Exams"
    },
    {
        url: "https://news.google.com/rss/search?q=India+cricket+sports+climate+health+culture&hl=en-IN&gl=IN&ceid=IN:en",
        defaultCategory: "Sports"
    }
];

const WORLD_RSS_FEEDS = [
    {
        url: "https://news.google.com/rss?hl=en-US&gl=US&ceid=US:en",
        defaultCategory: "Top & Breaking"
    },
    {
        url: "https://news.google.com/rss/search?q=world+geopolitics+UN+summit+global+economy+markets&hl=en-US&gl=US&ceid=US:en",
        defaultCategory: "Politics & Governance"
    },
    {
        url: "https://news.google.com/rss/search?q=global+artificial+intelligence+technology+space+science+NASA&hl=en-US&gl=US&ceid=US:en",
        defaultCategory: "Technology & AI"
    },
    {
        url: "https://news.google.com/rss/search?q=world+climate+environment+global+health+education&hl=en-US&gl=US&ceid=US:en",
        defaultCategory: "Health & Environment"
    },
    {
        url: "https://news.google.com/rss/search?q=world+sports+championship+olympics+culture+international&hl=en-US&gl=US&ceid=US:en",
        defaultCategory: "Sports"
    }
];

const lastSyncAtByScope = {
    india: 0,
    world: 0
};
let activeSyncPromise = null;
let autoSyncTimer = null;

function decodeHtmlEntities(str = "") {
    return String(str)
        .replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, "$1")
        .replace(/&amp;/g, "&")
        .replace(/&lt;/g, "<")
        .replace(/&gt;/g, ">")
        .replace(/&quot;/g, '"')
        .replace(/&#39;|&apos;/g, "'")
        .replace(/&nbsp;/g, " ")
        .replace(/&#(\d+);/g, (_m, n) => String.fromCharCode(Number(n)))
        .replace(/<[^>]+>/g, " ")
        .replace(/\s+/g, " ")
        .trim();
}

function classifyArticleCategory(title = "", summary = "", fallback = "Top & Breaking") {
    const text = `${title} ${summary}`.toLowerCase();
    if (/\b(ai|artificial intelligence|gemini|openai|chatgpt|chip|semiconductor|software|cyber|startup|robot|tech|computing|5g)\b/.test(text)) {
        return "Technology & AI";
    }
    if (/\b(isro|nasa|space|rocket|satellite|moon|mars|quantum|physics|biology|astronomy|scientific|research|discovery)\b/.test(text)) {
        return "Science & Space";
    }
    if (/\b(exam|university|jee|neet|upsc|gate|rgpv|aicte|ugc|college|student|scholarship|campus|school|education)\b/.test(text)) {
        return "Education & Exams";
    }
    if (/\b(sensex|nifty|rbi|fed|inflation|gdp|market|stock|rupee|dollar|tariff|trade|bank|economy|investment|ipo|budget)\b/.test(text)) {
        return "Economy & Markets";
    }
    if (/\b(climate|pollution|weather|cyclone|flood|heatwave|solar|renewable|vaccine|hospital|who|health|disease|environment)\b/.test(text)) {
        return "Health & Environment";
    }
    if (/\b(cricket|ipl|bcci|football|fifa|olympic|tennis|badminton|chess|medal|match|world cup|trophy|tournament)\b/.test(text)) {
        return "Sports";
    }
    if (/\b(parliament|election|minister|prime minister|president|summit|treaty|diplomacy|defence|defense|army|border|un |nato|policy|court|supreme)\b/.test(text)) {
        return "Politics & Governance";
    }
    if (/\b(film|festival|cinema|music|heritage|tourism|culture|award|art|bollywood)\b/.test(text)) {
        return "Culture & Society";
    }
    return fallback;
}

function parseRssFeedXml(xmlText, scope, defaultCategory) {
    const items = [];
    const itemRegex = /<item>([\s\S]*?)<\/item>/gi;
    let match;

    while ((match = itemRegex.exec(xmlText)) !== null) {
        const block = match[1];
        const rawTitle = (block.match(/<title>([\s\S]*?)<\/title>/i) || [])[1] || "";
        const rawLink = (block.match(/<link>([\s\S]*?)<\/link>/i) || [])[1] || "";
        const rawPubDate = (block.match(/<pubDate>([\s\S]*?)<\/pubDate>/i) || [])[1] || "";
        const rawSource = (block.match(/<source[^>]*>([\s\S]*?)<\/source>/i) || [])[1] || "";
        const rawSourceHomepage = (block.match(/<source[^>]*url=["']([^"']+)["'][^>]*>/i) || [])[1] || "";
        const rawDesc = (block.match(/<description>([\s\S]*?)<\/description>/i) || [])[1] || "";

        let cleanTitle = decodeHtmlEntities(rawTitle);
        let sourceName = decodeHtmlEntities(rawSource);

        // Google News headlines typically append " - Publisher Name"
        if (cleanTitle.includes(" - ")) {
            const lastDash = cleanTitle.lastIndexOf(" - ");
            const maybeSource = cleanTitle.slice(lastDash + 3).trim();
            if (!sourceName && maybeSource.length > 1 && maybeSource.length < 60) {
                sourceName = maybeSource;
            }
            if (maybeSource === sourceName || maybeSource.length < 55) {
                cleanTitle = cleanTitle.slice(0, lastDash).trim();
            }
        }

        if (!cleanTitle || cleanTitle.length < 12) continue;

        let cleanDesc = decodeHtmlEntities(rawDesc);
        if (!cleanDesc || cleanDesc.toLowerCase() === cleanTitle.toLowerCase()) {
            cleanDesc = `Reported by ${sourceName || "Live News Wire"} — click Read Full Source or use Gemini Deep Analysis for full context.`;
        } else if (cleanDesc.startsWith(cleanTitle)) {
            cleanDesc = cleanDesc.slice(cleanTitle.length).replace(/^[\s\-:|]+/, "").trim() || cleanDesc;
        }

        const link = decodeHtmlEntities(rawLink) || "https://news.google.com/";
        let publishedIso = new Date().toISOString();
        if (rawPubDate) {
            const parsedDt = new Date(decodeHtmlEntities(rawPubDate));
            if (!Number.isNaN(parsedDt.getTime())) {
                publishedIso = parsedDt.toISOString();
            }
        }

        const idHash = crypto
            .createHash("sha1")
            .update(`${scope}:${cleanTitle.toLowerCase()}`)
            .digest("hex")
            .slice(0, 14);

        const category = classifyArticleCategory(cleanTitle, cleanDesc, defaultCategory);

        items.push({
            id: `news-${scope}-${idHash}`,
            scope,
            category,
            title: cleanTitle.slice(0, 260),
            summary: cleanDesc.slice(0, 420),
            sourceName: (sourceName || "Global News Wire").slice(0, 80),
            sourceUrl: link,
            sourceHomepage: decodeHtmlEntities(rawSourceHomepage) || "",
            publishedAt: publishedIso
        });
    }
    return items;
}

async function fetchScopeRssArticles(scope) {
    const feeds = scope === "india" ? INDIA_RSS_FEEDS : WORLD_RSS_FEEDS;
    const results = await Promise.allSettled(
        feeds.map(async (f) => {
            const res = await fetch(f.url, {
                headers: FETCH_HEADERS,
                signal: AbortSignal.timeout(8000)
            });
            if (!res.ok) throw new Error(`HTTP ${res.status}`);
            const xml = await res.text();
            return parseRssFeedXml(xml, scope, f.defaultCategory);
        })
    );

    const seenTitles = new Set();
    const merged = [];
    for (const r of results) {
        if (r.status !== "fulfilled") continue;
        for (const item of r.value) {
            const normKey = item.title.toLowerCase().replace(/[^a-z0-9]+/g, " ").trim();
            if (!normKey || seenTitles.has(normKey)) continue;
            seenTitles.add(normKey);
            merged.push(item);
        }
    }

    // Sort newest first across A-Z categories
    merged.sort((a, b) => new Date(b.publishedAt).getTime() - new Date(a.publishedAt).getTime());
    return merged.slice(0, 42);
}

function parseJsonObjectSafe(text = "") {
    if (typeof text !== "string") return null;
    const trimmed = text.trim();
    const fenced = trimmed.match(/```(?:json)?\s*([\s\S]*?)```/i);
    const body = fenced ? fenced[1].trim() : trimmed;
    try {
        return JSON.parse(body);
    } catch {
        const start = body.indexOf("{");
        const end = body.lastIndexOf("}");
        if (start !== -1 && end > start) {
            try {
                return JSON.parse(body.slice(start, end + 1));
            } catch {
                return null;
            }
        }
        return null;
    }
}

async function synthesizeGeminiBriefing(scope, articles) {
    const scopeLabel = scope === "india" ? "India (National A-Z)" : "Overworld / Global (A-Z)";
    const sampleList = articles
        .slice(0, 18)
        .map((a, i) => `${i + 1}. [${a.category}] ${a.title} (Source: ${a.sourceName})`)
        .join("\n");

    const prompt = `
You are a live factual news editor for JNCT CampusFlow AI.
Summarize what is happening right now across ${scopeLabel} using ONLY these verified live headlines fetched just now:

${sampleList}

Return strictly valid JSON with plain text values (NEVER use **, *, #, or backticks):
{
  "headline": "concise A-Z headline capturing current live events (under 14 words)",
  "overview": "3 to 4 sentences summarizing major developments across Governance, Economy, Technology/AI, Science, Education, Health/Environment, and Sports.",
  "highlights": ["4 to 6 short factual bullet takeaways across different categories based strictly on the headlines above"],
  "insights": {
    "0": "1-sentence impact takeaway for headline #1",
    "1": "1-sentence impact takeaway for headline #2",
    "2": "1-sentence impact takeaway for headline #3",
    "3": "1-sentence impact takeaway for headline #4",
    "4": "1-sentence impact takeaway for headline #5"
  }
}
`.trim();

    if (!ENV.GEMINI_API_KEY) {
        return { geminiActive: false, status: "Live RSS Feed Active (Gemini API key not configured)", parsed: null };
    }

    try {
        const response = await ai.models.generateContent({
            model: ENV.GEMINI_MODEL,
            contents: prompt,
            config: {
                temperature: 0.2,
                responseMimeType: "application/json"
            }
        });
        const parsed = parseJsonObjectSafe(response.text || "");
        if (parsed && typeof parsed.overview === "string") {
            return {
                geminiActive: true,
                status: `Gemini Live Briefing Active (${ENV.GEMINI_MODEL})`,
                parsed
            };
        }
        return {
            geminiActive: true,
            status: `Gemini Live Active (${ENV.GEMINI_MODEL})`,
            parsed: null
        };
    } catch (err) {
        const msg = String(err?.message || "");
        const isQuota = msg.includes("429") || msg.includes("RESOURCE_EXHAUSTED") || msg.toLowerCase().includes("quota");
        return {
            geminiActive: false,
            status: isQuota
                ? "Live Real-Time Feed Active (Gemini Briefing on Quota Cooldown)"
                : "Live Real-Time Feed Active (Gemini Standby)",
            parsed: null
        };
    }
}

function buildFallbackBriefing(scope, articles) {
    const scopeName = scope === "india" ? "Only India (A–Z National Pulse)" : "Overworld (Global A–Z Pulse)";
    const categoriesSeen = [...new Set(articles.map((a) => a.category))];
    const topFive = articles.slice(0, 5);
    return {
        headline: `${scopeName}: ${articles.length} Live Verified Updates Across ${categoriesSeen.length} Categories`,
        overview:
            topFive.length > 0
                ? `Live real-time coverage across ${categoriesSeen.join(", ")}. Latest updates include "${topFive[0].title}"${topFive[1] ? ` and "${topFive[1].title}"` : ""}. All stories link directly to their verified news publishers.`
                : "Live news wires are ready and continuously polling for breaking updates.",
        highlights: topFive.map((a) => `[${a.category}] ${a.title} (${a.sourceName})`)
    };
}

export async function syncScopeNews(scope = "world", { force = false } = {}) {
    const cleanScope = scope === "india" ? "india" : "world";
    const nowMs = Date.now();
    if (!force && nowMs - (lastSyncAtByScope[cleanScope] || 0) < 25_000) {
        return getNewsFeed({ scope: cleanScope });
    }

    const db = getDb();
    const fetchedAt = new Date().toISOString();
    const articles = await fetchScopeRssArticles(cleanScope);

    if (articles.length > 0) {
        const geminiRes = await synthesizeGeminiBriefing(cleanScope, articles);
        const fallback = buildFallbackBriefing(cleanScope, articles);
        const parsed = geminiRes.parsed;
        const insightsMap = parsed?.insights && typeof parsed.insights === "object" ? parsed.insights : {};

        db.exec("BEGIN IMMEDIATE");
        try {
            // Keep historical tail bounded cleanly while updating active live items
            const existingIds = new Set(
                articles.map((a) => a.id)
            );
            const upsertStmt = db.prepare(`
                INSERT INTO live_news_articles (
                    id, scope, category, title, summary, ai_insight, source_name, source_url, published_at, fetched_at
                ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
                ON CONFLICT(id) DO UPDATE SET
                    category = excluded.category,
                    summary = excluded.summary,
                    ai_insight = CASE WHEN length(excluded.ai_insight) > 0 THEN excluded.ai_insight ELSE live_news_articles.ai_insight END,
                    source_url = excluded.source_url,
                    published_at = excluded.published_at,
                    fetched_at = excluded.fetched_at
            `);

            articles.forEach((a, idx) => {
                const rawInsight = insightsMap[String(idx)] || "";
                const cleanInsight = sanitizeAssistantPlainText(String(rawInsight)).slice(0, 260);
                upsertStmt.run(
                    a.id,
                    a.scope,
                    a.category,
                    a.title,
                    sanitizeAssistantPlainText(a.summary),
                    cleanInsight,
                    a.sourceName,
                    a.sourceUrl,
                    a.publishedAt,
                    fetchedAt
                );
            });

            // Prune oldest items beyond latest 60 per scope to keep SQLite fast
            const rowsToKeep = db
                .prepare("SELECT id FROM live_news_articles WHERE scope = ? ORDER BY published_at DESC LIMIT 60")
                .all(cleanScope)
                .map((r) => r.id);
            const keepSet = new Set([...rowsToKeep, ...existingIds]);
            const allInScope = db.prepare("SELECT id FROM live_news_articles WHERE scope = ?").all(cleanScope);
            const delStmt = db.prepare("DELETE FROM live_news_articles WHERE id = ?");
            for (const row of allInScope) {
                if (!keepSet.has(row.id)) delStmt.run(row.id);
            }

            const headline = sanitizeAssistantPlainText(parsed?.headline || fallback.headline).slice(0, 180);
            const overview = sanitizeAssistantPlainText(parsed?.overview || fallback.overview).slice(0, 900);
            const highlights = (Array.isArray(parsed?.highlights) && parsed.highlights.length ? parsed.highlights : fallback.highlights)
                .slice(0, 6)
                .map((h) => sanitizeAssistantPlainText(String(h)).slice(0, 200));

            db.prepare(`
                INSERT OR REPLACE INTO live_news_briefings (
                    scope, headline, overview, highlights_json, gemini_active, sync_status, synced_at
                ) VALUES (?, ?, ?, ?, ?, ?, ?)
            `).run(
                cleanScope,
                headline,
                overview,
                JSON.stringify(highlights),
                geminiRes.geminiActive ? 1 : 0,
                geminiRes.status,
                fetchedAt
            );

            db.exec("COMMIT");
            lastSyncAtByScope[cleanScope] = nowMs;
        } catch (err) {
            try {
                db.exec("ROLLBACK");
            } catch {
                // ignore
            }
            throw err;
        }
    }

    return getNewsFeed({ scope: cleanScope });
}

export async function syncAllNews({ force = false } = {}) {
    if (activeSyncPromise) return activeSyncPromise;
    activeSyncPromise = (async () => {
        try {
            const [world, india] = await Promise.allSettled([
                syncScopeNews("world", { force }),
                syncScopeNews("india", { force })
            ]);
            return {
                world: world.status === "fulfilled" ? world.value : null,
                india: india.status === "fulfilled" ? india.value : null
            };
        } finally {
            activeSyncPromise = null;
        }
    })();
    return activeSyncPromise;
}

export function getNewsFeed({ scope = "world", category = "All", q = "" } = {}) {
    const cleanScope = scope === "india" ? "india" : "world";
    const db = getDb();

    const allScopeArticles = db
        .prepare(`
            SELECT id, scope, category, title, summary, ai_insight, source_name, source_url, published_at, fetched_at
            FROM live_news_articles
            WHERE scope = ?
            ORDER BY published_at DESC, fetched_at DESC
            LIMIT 60
        `)
        .all(cleanScope);

    const countsByCategory = { All: allScopeArticles.length };
    for (const c of NEWS_CATEGORIES) {
        if (c !== "All") countsByCategory[c] = 0;
    }
    for (const a of allScopeArticles) {
        countsByCategory[a.category] = (countsByCategory[a.category] || 0) + 1;
    }

    let filtered = allScopeArticles;
    if (category && category !== "All") {
        filtered = filtered.filter((a) => a.category === category);
    }
    const cleanQ = String(q || "").trim().toLowerCase();
    if (cleanQ) {
        filtered = filtered.filter(
            (a) =>
                a.title.toLowerCase().includes(cleanQ) ||
                a.summary.toLowerCase().includes(cleanQ) ||
                a.category.toLowerCase().includes(cleanQ) ||
                a.source_name.toLowerCase().includes(cleanQ)
        );
    }

    const briefingRow = db
        .prepare("SELECT * FROM live_news_briefings WHERE scope = ?")
        .get(cleanScope);

    let highlights = [];
    if (briefingRow?.highlights_json) {
        try {
            highlights = JSON.parse(briefingRow.highlights_json);
        } catch {
            highlights = [];
        }
    }

    return {
        scope: cleanScope,
        categories: NEWS_CATEGORIES,
        countsByCategory,
        totalInScope: allScopeArticles.length,
        articles: filtered,
        briefing: briefingRow
            ? {
                  scope: briefingRow.scope,
                  headline: briefingRow.headline,
                  overview: briefingRow.overview,
                  highlights,
                  geminiActive: Boolean(briefingRow.gemini_active),
                  syncStatus: briefingRow.sync_status,
                  syncedAt: briefingRow.synced_at
              }
            : null
    };
}

export async function ensureFreshNews({ scope = "world", category = "All", q = "" } = {}) {
    const cleanScope = scope === "india" ? "india" : "world";
    const db = getDb();
    const row = db.prepare("SELECT synced_at FROM live_news_briefings WHERE scope = ?").get(cleanScope);
    const countRow = db.prepare("SELECT COUNT(*) AS c FROM live_news_articles WHERE scope = ?").get(cleanScope);

    // Only populate automatically if DB cache is completely empty; otherwise refresh manually via button
    if (!row || !countRow?.c) {
        try {
            await syncScopeNews(cleanScope, { force: false });
        } catch {
            // Serve cached rows cleanly on transient upstream issues
        }
    }
    return getNewsFeed({ scope: cleanScope, category, q });
}

export async function analyzeNewsArticleWithGemini(articleId) {
    const db = getDb();
    const article = db
        .prepare("SELECT * FROM live_news_articles WHERE id = ?")
        .get(articleId);
    if (!article) {
        const err = new Error("News article not found.");
        err.statusCode = 404;
        throw err;
    }

    if (article.ai_insight && article.ai_insight.length >= 60) {
        return {
            articleId: article.id,
            analysis: article.ai_insight,
            geminiUsed: true
        };
    }

    const prompt = `
Explain the significance of this verified ${article.scope === "india" ? "India" : "Global"} news headline for university students in clean plain text (NEVER use **, *, #, or backticks).
Organize concisely into 3 short hyphen lines:
- What Happened: ...
- Why It Matters (${article.scope === "india" ? "India" : "World"}): ...
- Student / Engineering Relevance: ...

Headline: ${article.title}
Category: ${article.category}
Publisher: ${article.source_name}
Summary: ${article.summary}
`.trim();

    if (ENV.GEMINI_API_KEY) {
        try {
            const response = await ai.models.generateContent({
                model: ENV.GEMINI_MODEL,
                contents: prompt,
                config: { temperature: 0.25 }
            });
            const clean = sanitizeAssistantPlainText(response.text || "").slice(0, 750);
            if (clean) {
                db.prepare("UPDATE live_news_articles SET ai_insight = ? WHERE id = ?").run(clean, article.id);
                return { articleId: article.id, analysis: clean, geminiUsed: true };
            }
        } catch {
            // Graceful fallback below
        }
    }

    const fallbackText =
        `- What Happened: ${article.title} (reported by ${article.source_name}).\n` +
        `- Category Scope: Tracked under ${article.category} in ${article.scope === "india" ? "India National" : "Overworld Global"} live coverage.\n` +
        `- Note: Gemini live deep-dive is currently in quota cooldown; use Read Full Source to inspect the complete publisher report.`;

    return {
        articleId: article.id,
        analysis: fallbackText,
        geminiUsed: false
    };
}

export async function searchLiveTopicNews({ query, scope = "world" } = {}) {
    const cleanQuery = String(query || "").trim();
    if (!cleanQuery || cleanQuery.length < 2) {
        const err = new Error("Please enter a news question or topic to search.");
        err.statusCode = 400;
        throw err;
    }

    const cleanScope = scope === "india" ? "india" : "world";
    const encodedQ = encodeURIComponent(cleanQuery);
    const primaryUrl =
        cleanScope === "india"
            ? `https://news.google.com/rss/search?q=${encodedQ}&hl=en-IN&gl=IN&ceid=IN:en`
            : `https://news.google.com/rss/search?q=${encodedQ}&hl=en-US&gl=US&ceid=US:en`;
    const fallbackGlobalUrl = `https://news.google.com/rss/search?q=${encodedQ}&hl=en-US&gl=US&ceid=US:en`;

    let results = [];
    try {
        const res = await fetch(primaryUrl, { headers: FETCH_HEADERS, signal: AbortSignal.timeout(8500) });
        if (res.ok) {
            const xml = await res.text();
            results = parseRssFeedXml(xml, cleanScope, "Top & Breaking");
        }
        if (results.length < 3 && cleanScope === "india") {
            const resGlobal = await fetch(fallbackGlobalUrl, { headers: FETCH_HEADERS, signal: AbortSignal.timeout(8500) });
            if (resGlobal.ok) {
                const xmlG = await resGlobal.text();
                const globalItems = parseRssFeedXml(xmlG, "world", "Top & Breaking");
                const seen = new Set(results.map((r) => r.title.toLowerCase()));
                for (const g of globalItems) {
                    if (!seen.has(g.title.toLowerCase())) results.push(g);
                }
            }
        }
    } catch {
        // Fallback below if transient fetch issue
    }

    results = results.slice(0, 12);
    const googleNewsSearchUrl = `https://news.google.com/search?q=${encodedQ}`;

    let directAnswer = "";
    let geminiUsed = false;
    if (results.length > 0 && ENV.GEMINI_API_KEY) {
        const contextLines = results
            .slice(0, 8)
            .map((r, i) => `${i + 1}. ${r.title} (Source: ${r.sourceName}, Date: ${r.publishedAt.slice(0, 10)}) — ${r.summary}`)
            .join("\n");
        const prompt = `
Answer the user's news query clearly and accurately using ONLY these verified live news search results.
Never use markdown symbols like **, *, #, or backticks.
Write 2 to 4 crisp plain-text sentences answering directly, followed by key source names.

User Query: ${cleanQuery}

Live News Results:
${contextLines}
`.trim();

        try {
            const response = await ai.models.generateContent({
                model: ENV.GEMINI_MODEL,
                contents: prompt,
                config: { temperature: 0.2 }
            });
            const text = sanitizeAssistantPlainText(response.text || "").slice(0, 900);
            if (text) {
                directAnswer = text;
                geminiUsed = true;
            }
        } catch {
            // Fallback answer below
        }
    }

    if (!directAnswer) {
        directAnswer =
            results.length > 0
                ? `Top live news match for "${cleanQuery}": ${results[0].title} (reported by ${results[0].sourceName}). Click "Open Website" on any card below to read the full coverage on the publisher's site.`
                : `No direct RSS articles matched "${cleanQuery}". Use "Open Google News Search" below to browse live web articles directly.`;
    }

    return {
        query: cleanQuery,
        scope: cleanScope,
        directAnswer,
        geminiUsed,
        googleNewsSearchUrl,
        topResult: results[0] || null,
        results
    };
}

export function startNewsAutoSyncScheduler() {
    // Initial warm-up only when empty; live updates occur on demand via Refresh Latest News button
    if (autoSyncTimer) return;
    autoSyncTimer = true;
    const db = getDb();
    const c = Number(db.prepare("SELECT COUNT(*) AS c FROM live_news_articles").get()?.c || 0);
    if (c === 0) {
        setTimeout(() => {
            syncAllNews({ force: true }).catch(() => {});
        }, 3000);
    }
}
