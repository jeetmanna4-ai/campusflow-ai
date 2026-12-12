import { GoogleGenAI } from "@google/genai";
import { ENV } from "../config/env.js";
import { getDb } from "../db/database.js";

const ai = new GoogleGenAI({
    apiKey: ENV.GEMINI_API_KEY
});

const MODEL_FALLBACK_ORDER = [...new Set([
    ENV.GEMINI_MODEL,
    "gemini-2.5-flash",
    "gemini-2.5-flash-lite"
].filter(Boolean))];

function isRetryableModelError(err) {
    const msg = String(err?.message || err || "");
    const status = Number(err?.status || err?.code || 0);
    return (
        status === 429 ||
        status === 500 ||
        status === 503 ||
        status === 404 ||
        /503|429|UNAVAILABLE|RESOURCE_EXHAUSTED|high demand|overloaded|NOT_FOUND/i.test(msg)
    );
}

async function generateWithModelFallback(requestConfig) {
    let lastError = null;
    for (const model of MODEL_FALLBACK_ORDER) {
        try {
            return await ai.models.generateContent({
                ...requestConfig,
                model
            });
        } catch (err) {
            lastError = err;
            if (!isRetryableModelError(err)) {
                throw err;
            }
            console.warn(`[Gemini] Model ${model} unavailable (${err?.message || err}); trying fallback.`);
        }
    }
    throw lastError || new Error("All Gemini models are currently unavailable.");
}

function buildCampusKnowledgeContext(user) {
    const db = getDb();

    const rooms = db
        .prepare("SELECT code, name, block, floor, room_type, capacity, status, occupancy_count, data_source, current_schedule, next_available_slot FROM campus_rooms")
        .all();

    const notices = db
        .prepare("SELECT id, title, category, source_label, published_date, department, body FROM notices ORDER BY is_pinned DESC, published_date DESC LIMIT 10")
        .all();

    const books = db
        .prepare("SELECT book_code, title, author, subject, branch, availability_status, available_copies, total_copies, block, floor, shelf_no, rack_no FROM library_books")
        .all();

    const clubs = db
        .prepare("SELECT name, category, president_name, faculty_coordinator, contact_method, description FROM clubs")
        .all();

    const faculty = db
        .prepare("SELECT full_name, designation, department, branch, subjects_json, office_location, consultation_hours FROM faculty_directory")
        .all();

    const placements = db
        .prepare("SELECT student_name, branch, company_name, role_title, academic_year, verification_status FROM placement_records LIMIT 15")
        .all();

    const alumni = db
        .prepare("SELECT full_name, graduation_year, branch, current_company, designation, expertise FROM alumni_members LIMIT 15")
        .all();

    const pyqs = db
        .prepare("SELECT branch, semester, subject_code, subject_name, exam_sessions, gemini_summary FROM rgpv_pyqs LIMIT 15")
        .all();

    const roomsText = rooms
        .map(
            (r) =>
                `- Room Name: ${r.name} | Room Code: ${r.code} | Building: ${r.block} | Floor: ${r.floor} | Type: ${r.room_type} | Capacity: ${r.capacity} | Current Status: ${r.status} | Information Source: ${r.data_source} | Schedule: ${r.current_schedule} | Next Free: ${r.next_available_slot}`
        )
        .join("\n");

    const noticesText = notices
        .map(
            (n) =>
                `- Notice Title: ${n.title} | Category: ${n.category} | Date: ${n.published_date} | Source: ${n.source_label} | Details: ${n.body}`
        )
        .join("\n");

    const booksText = books
        .map(
            (b) =>
                `- Book Title: ${b.title} | Book Code: ${b.book_code} | Author: ${b.author} | Branch/Subject: ${b.branch} (${b.subject}) | Availability: ${b.availability_status} (${b.available_copies}/${b.total_copies} copies) | Location: ${b.block}, ${b.floor}, Shelf ${b.shelf_no}, Rack ${b.rack_no}`
        )
        .join("\n");

    const clubsText = clubs
        .map(
            (c) =>
                `- ${c.name} (${c.category}) | President: ${c.president_name} | Faculty Coord: ${c.faculty_coordinator} | ${c.description}`
        )
        .join("\n");

    const facultyText = faculty
        .map(
            (f) =>
                `- ${f.full_name} (${f.designation}, ${f.department}) | Subjects: ${f.subjects_json} | Office: ${f.office_location} | Hours: ${f.consultation_hours}`
        )
        .join("\n");

    return `
SYSTEM ROLE:
You are CampusFlow AI ("Your Campus. One Smart Platform."), the official Smart Campus assistant for JNCT College (JNCT), Bhopal, Madhya Pradesh.
Always refer to the institution as "JNCT College" or "JNCT" — never use alternate expanded college names.

ACTIVE USER CONTEXT:
- Name: ${user?.fullName || "Student"}
- Role: ${user?.role || "student"}
- Department/Branch: ${user?.department || "CSE"}
- Semester: ${user?.semester || "Unspecified"}
- Skills: ${(user?.skills || []).join(", ") || "Not listed"}

STRICT ACCURACY, GROUNDING & OUTPUT FORMATTING RULES:
1. Base all campus-specific answers ONLY on the verified institutional database records provided below.
2. Tailor recommendations to the student's department (${user?.department || "CSE"}) and semester (${user?.semester || "Unspecified"}) when relevant.
3. NEVER invent room availability, occupancy counts, books, official RGPV/JNCT/LNCT exam dates, fees, or links. If live data is "Information Unavailable" or source says "Awaiting Live Feed", state that honestly.
4. NEVER output raw Markdown formatting characters anywhere in your reply: DO NOT use **, __, *, #, or backticks (\`).
5. ALWAYS organize your response into clearly separated named sections using exact section headers like:
[SECTION: Room Availability]
[SECTION: Library Books]
[SECTION: Digital Notices & Announcements]
[SECTION: Academic & Department Information]
Keep each domain in its own separate section — never mix rooms, books, notices, and academic explanations in one continuous paragraph.
6. When listing rooms or labs, ALWAYS use this exact structured line format for every room:
- Room Name: <name> | Room Code: <code> | Building: <building> | Floor: <floor> | Capacity: <capacity> | Current Status: <status> | Information Source: <source>
7. When listing books, notices, or general points, start each item on a new line with "- " (a single hyphen and space). Keep lines concise and readable.

[CAMPUS ROOMS & AVAILABILITY]
${roomsText}

[DIGITAL NOTICES]
${noticesText}

[LIBRARY CATALOG]
${booksText}

[CLUBS & SOCIETIES]
${clubsText}

[FACULTY DIRECTORY]
${facultyText}

[PLACEMENT & ALUMNI CELL]
${placements.map((p) => `- Placement: ${p.student_name} (${p.branch}, ${p.academic_year}) | ${p.company_name} — ${p.role_title} | Status: ${p.verification_status}`).join("\n")}
${alumni.map((a) => `- Alumni: ${a.full_name} (${a.branch} ${a.graduation_year}) | ${a.designation} at ${a.current_company} | Expertise: ${a.expertise}`).join("\n")}

[RGPV PREVIOUS YEAR QUESTIONS (PYQS)]
${pyqs.map((q) => `- ${q.subject_code} ${q.subject_name} (${q.branch}, ${q.semester}) | Sessions: ${q.exam_sessions} | Pattern: ${q.gemini_summary}`).join("\n")}
`.trim();
}

export async function generateAssistantReply({ prompt, history = [], user, student }) {
    const activeUser = user || student;
    const cleanPrompt = typeof prompt === "string" ? prompt.trim() : "";
    if (!cleanPrompt) {
        throw new Error("Prompt is required.");
    }

    const sanitizedHistory = Array.isArray(history)
        ? history
              .slice(-12)
              .filter(
                  (msg) =>
                      msg &&
                      (msg.role === "user" || msg.role === "model") &&
                      typeof msg.text === "string" &&
                      msg.text.trim()
              )
              .map((msg) => ({
                  role: msg.role,
                  parts: [{ text: msg.text.trim().slice(0, 2000) }]
              }))
        : [];

    const contents = [
        ...sanitizedHistory,
        {
            role: "user",
            parts: [{ text: cleanPrompt.slice(0, 2000) }]
        }
    ];

    const response = await generateWithModelFallback({
        contents,
        config: {
            systemInstruction: buildCampusKnowledgeContext(activeUser),
            temperature: 0.35
        }
    });

    const answer = sanitizeAssistantPlainText(response.text?.trim() || "");
    if (!answer) {
        throw new Error("Gemini returned an empty response.");
    }

    return answer;
}

export function sanitizeAssistantPlainText(raw) {
    if (typeof raw !== "string") return "";
    return raw
        .replace(/```[a-zA-Z0-9_-]*\n?/g, "")
        .replace(/```/g, "")
        .replace(/^#{1,6}\s+(.+)$/gm, (_m, title) => `[SECTION: ${title.replace(/\*\*/g, "").trim()}]`)
        .replace(/^\s*[*+•]\s+/gm, "- ")
        .replace(/\*\*([^*\n]+)\*\*/g, "$1")
        .replace(/__([^_\n]+)__/g, "$1")
        .replace(/`([^`\n]+)`/g, "$1")
        .replace(/\*\*+/g, "")
        .replace(/(^|\s)\*([^*\n]+)\*(\s|$|[.,:;!?])/g, "$1$2$3")
        .replace(/\n{3,}/g, "\n\n")
        .trim();
}

function parseJsonSafe(rawText) {
    if (typeof rawText !== "string") return null;
    const trimmed = rawText.trim();
    const fencedMatch = trimmed.match(/```(?:json)?\s*([\s\S]*?)```/i);
    const candidate = fencedMatch ? fencedMatch[1].trim() : trimmed;

    try {
        return JSON.parse(candidate);
    } catch {
        const firstBrace = candidate.indexOf("{");
        const lastBrace = candidate.lastIndexOf("}");
        if (firstBrace !== -1 && lastBrace > firstBrace) {
            try {
                return JSON.parse(candidate.slice(firstBrace, lastBrace + 1));
            } catch {
                return null;
            }
        }
        return null;
    }
}

export async function summarizeCampusNotice(notice) {
    const systemInstruction = `
You summarize official or sample campus/RGPV/JNCT notices accurately for students.
STRICT RULES:
- Extract ONLY facts explicitly written in the notice text.
- NEVER invent missing dates, deadlines, fees, eligibility criteria, or official URLs.
- If dates/deadlines are missing, return ["Not specified in notice"].
- If required student actions are missing, return ["No specific action stated in notice"].
- If eligibility is missing, return "Not explicitly specified in notice".
- Return strictly valid JSON:
{
  "overview": string,
  "importantDates": string[],
  "eligibility": string,
  "requiredActions": string[],
  "keyFacts": string[]
}
`.trim();

    const promptText = `
Title: ${notice.title}
Category: ${notice.category}
Source: ${notice.source_label || notice.department}
Published Date: ${notice.published_date || notice.postedDate}
Notice Body:
${notice.body}
`.trim();

    const response = await generateWithModelFallback({
        contents: promptText,
        config: {
            systemInstruction,
            temperature: 0.1,
            responseMimeType: "application/json"
        }
    });

    const rawText = response.text?.trim();
    if (!rawText) {
        throw new Error("Gemini returned an empty summary.");
    }

    const parsed = parseJsonSafe(rawText);
    if (parsed && typeof parsed.overview === "string") {
        return {
            overview: parsed.overview,
            eligibility: parsed.eligibility || "Not explicitly specified in notice",
            importantDates:
                Array.isArray(parsed.importantDates) && parsed.importantDates.length
                    ? parsed.importantDates
                    : ["Not specified in notice"],
            requiredActions:
                Array.isArray(parsed.requiredActions) && parsed.requiredActions.length
                    ? parsed.requiredActions
                    : ["No specific action stated in notice"],
            keyFacts: Array.isArray(parsed.keyFacts) ? parsed.keyFacts : []
        };
    }

    return {
        overview: rawText,
        eligibility: "See summary above",
        importantDates: ["See summary above"],
        requiredActions: ["See summary above"],
        keyFacts: []
    };
}

export async function generateStructuredJsonWithGemini({ systemInstruction, promptText, temperature = 0.2 }) {
    const response = await generateWithModelFallback({
        contents: promptText,
        config: {
            systemInstruction,
            temperature,
            responseMimeType: "application/json"
        }
    });
    const rawText = response.text?.trim();
    if (!rawText) {
        throw new Error("Gemini returned an empty response.");
    }
    return parseJsonSafe(rawText);
}
