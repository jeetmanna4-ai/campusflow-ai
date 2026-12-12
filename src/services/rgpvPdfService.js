import crypto from "crypto";
import { getDb } from "../db/database.js";
import { generateStructuredJsonWithGemini } from "./geminiService.js";
import { buildRgpvQuestionPaperPdf } from "../utils/pdfGenerator.js";

export function ensurePyqPdfsSeeded(db = getDb()) {
    const done = db.prepare("SELECT value FROM system_meta WHERE key = 'pyq_pdfs_blank_v1'").get();
    if (done?.value === "1") return;

    // Keep Question Paper PDF section completely blank until developer uploads with college permission
    db.prepare("DELETE FROM rgpv_pyq_pdfs").run();
    db.prepare("INSERT OR REPLACE INTO system_meta (key, value) VALUES ('pyq_pdfs_blank_v1', '1')").run();
}

export function listRgpvPyqPdfs({ branch = "All", semester = "All", year = "All", q = "" } = {}) {
    const db = getDb();
    ensurePyqPdfsSeeded(db);

    const rows = db
        .prepare(`
            SELECT id, branch, semester, subject_code, subject_name, exam_year, exam_session,
                   title, source_type, questions_json, uploaded_by, created_at,
                   CASE WHEN length(pdf_base64) > 0 THEN 1 ELSE 0 END AS has_uploaded_pdf
            FROM rgpv_pyq_pdfs
            ORDER BY exam_year DESC, branch ASC, semester ASC, subject_code ASC
        `)
        .all();

    const qLower = String(q || "").trim().toLowerCase();
    const bVal = String(branch || "All").trim();
    const sVal = String(semester || "All").trim();
    const yNum = year && year !== "All" ? Number(year) : null;

    const filtered = rows
        .map((r) => {
            let questions = [];
            try {
                questions = JSON.parse(r.questions_json || "[]");
            } catch {
                questions = [];
            }
            return {
                id: r.id,
                branch: r.branch,
                semester: r.semester,
                subject_code: r.subject_code,
                subject_name: r.subject_name,
                exam_year: r.exam_year,
                exam_session: r.exam_session,
                title: r.title,
                source_type: r.source_type,
                uploaded_by: r.uploaded_by,
                created_at: r.created_at,
                hasUploadedPdf: Boolean(r.has_uploaded_pdf),
                questionCount: questions.length,
                questions
            };
        })
        .filter((p) => {
            if (bVal !== "All" && p.branch !== bVal) return false;
            if (sVal !== "All" && p.semester !== sVal) return false;
            if (yNum && p.exam_year !== yNum) return false;
            if (qLower) {
                const hay = `${p.title} ${p.branch} ${p.semester} ${p.subject_code} ${p.subject_name} ${p.exam_year} ${p.exam_session}`.toLowerCase();
                if (!hay.includes(qLower)) return false;
            }
            return true;
        });

    return {
        branches: ["All", ...new Set(rows.map((r) => r.branch))],
        semesters: ["All", ...new Set(rows.map((r) => r.semester))],
        years: ["All", ...new Set(rows.map((r) => String(r.exam_year)))],
        pdfs: filtered
    };
}

export async function generatePyqPdfViaGemini({
    branch = "CSE",
    semester = "Semester 4",
    subjectCode = "",
    subjectName = "",
    examYear = 2024,
    uploadedBy = "Gemini AI"
} = {}) {
    const db = getDb();
    ensurePyqPdfsSeeded(db);

    const cleanBranch = String(branch || "CSE").trim();
    const cleanSem = String(semester || "Semester 4").trim();
    const cleanCode = String(subjectCode || "").trim().toUpperCase() || "ENGG-PYQ";
    const cleanName = String(subjectName || "").trim() || `${cleanCode} (${cleanBranch})`;
    const yearInt = Math.min(2026, Math.max(2015, Number(examYear) || 2024));
    const examSession = `Dec ${yearInt}`;

    const systemInstruction = `
You are an academic RGPV B.Tech question paper formatter for JNCT College.
Generate an authentic RGPV-pattern Practice Question Paper (5 units, 7-mark questions with concise model solution outlines) tailored to the requested branch, semester, subject, and examination year.
Return strictly valid JSON:
{
  "subjectName": string,
  "questions": [
    { "unit": "Unit 1", "marks": "7 Marks", "question": string, "answer": string }
  ]
}
Provide 6 to 8 high-quality engineering questions across all 5 units. Clearly treat this as RGPV Syllabus Practice Paper without fabricating official paper serial numbers.
`.trim();

    const promptText = `Branch: ${cleanBranch}\nSemester: ${cleanSem}\nSubject Code: ${cleanCode}\nSubject Name: ${cleanName}\nTarget Exam Year: ${yearInt}`;

    let generated = null;
    let geminiUsed = false;
    try {
        generated = await generateStructuredJsonWithGemini({ systemInstruction, promptText, temperature: 0.2 });
        if (Array.isArray(generated?.questions) && generated.questions.length) {
            geminiUsed = true;
        }
    } catch {
        generated = null;
    }

    const finalSubjectName = generated?.subjectName?.trim() || cleanName;
    const questions =
        Array.isArray(generated?.questions) && generated.questions.length
            ? generated.questions.slice(0, 10).map((q, idx) => ({
                  unit: String(q?.unit || `Unit ${(idx % 5) + 1}`),
                  marks: String(q?.marks || "7 Marks"),
                  question: String(q?.question || ""),
                  answer: String(q?.answer || "")
              }))
            : [
                  { unit: "Unit 1", marks: "7 Marks", question: `Explain the fundamental concepts, definitions, and mathematical basis of ${finalSubjectName}.`, answer: `Outline core principles and key theorems from Unit 1 of ${cleanCode}.` },
                  { unit: "Unit 2", marks: "7 Marks", question: `Derive the standard equations and solve a typical engineering design problem in ${finalSubjectName}.`, answer: "Present step-by-step derivation with labeled assumptions and units." },
                  { unit: "Unit 3", marks: "7 Marks", question: `Compare primary methodologies used in ${finalSubjectName} with advantages, limitations, and real applications.`, answer: "Tabulate comparison metrics clearly for 7-mark evaluation." },
                  { unit: "Unit 4", marks: "7 Marks", question: `Write a structured algorithm / circuit / analytical procedure covered in Unit 4 of ${cleanCode}.`, answer: "Include neat diagram or pseudocode and time/efficiency analysis." },
                  { unit: "Unit 5", marks: "7 Marks", question: `Discuss advanced applications and recent engineering case studies related to ${finalSubjectName}.`, answer: "Connect Unit 5 syllabus topics to industry engineering workflows." }
              ];

    const id = `pyqpdf-${crypto.randomUUID().slice(0, 8)}`;
    const now = new Date().toISOString();
    const title = `RGPV ${cleanCode} ${finalSubjectName} Paper (${yearInt})`;
    const sourceType = geminiUsed ? `Gemini AI RGPV Practice PDF (${yearInt})` : `RGPV Syllabus Pattern PDF (${yearInt})`;

    db.prepare(`
        INSERT INTO rgpv_pyq_pdfs (
            id, branch, semester, subject_code, subject_name, exam_year, exam_session,
            title, source_type, questions_json, pdf_base64, uploaded_by, created_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, '', ?, ?)
    `).run(
        id,
        cleanBranch,
        cleanSem,
        cleanCode,
        finalSubjectName,
        yearInt,
        examSession,
        title,
        sourceType,
        JSON.stringify(questions),
        uploadedBy,
        now
    );

    const created = listRgpvPyqPdfs({}).pdfs.find((p) => p.id === id);
    return { pdfRecord: created, geminiUsed };
}

export function saveUploadedPyqPdf({
    branch = "CSE",
    semester = "Semester 4",
    subjectCode,
    subjectName,
    examYear,
    examSession = "",
    title = "",
    fileBase64 = "",
    uploadedBy = "User"
} = {}) {
    if (!subjectCode || !subjectName || !examYear || !fileBase64) {
        throw new Error("Branch, semester, subject code, subject name, exam year, and PDF file are required.");
    }

    const stripped = String(fileBase64).replace(/^data:application\/pdf;base64,/i, "").trim();
    const buf = Buffer.from(stripped, "base64");
    if (buf.byteLength < 10 || buf.subarray(0, 5).toString("utf8") !== "%PDF-") {
        throw new Error("Invalid file format. Please upload a valid PDF (.pdf) document.");
    }
    if (buf.byteLength > 2.6 * 1024 * 1024) {
        throw new Error("PDF file size must be 2.5 MB or smaller for online cloud storage.");
    }

    const db = getDb();
    ensurePyqPdfsSeeded(db);

    const yearInt = Math.min(2026, Math.max(2005, Number(examYear) || 2024));
    const cleanCode = String(subjectCode).trim().toUpperCase();
    const cleanName = String(subjectName).trim();
    const cleanSession = String(examSession || "").trim() || `Year ${yearInt}`;
    const cleanTitle = String(title || "").trim() || `RGPV ${cleanCode} ${cleanName} (${yearInt})`;
    const id = `pyqpdf-${crypto.randomUUID().slice(0, 8)}`;
    const now = new Date().toISOString();

    db.prepare(`
        INSERT INTO rgpv_pyq_pdfs (
            id, branch, semester, subject_code, subject_name, exam_year, exam_session,
            title, source_type, questions_json, pdf_base64, uploaded_by, created_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, '[]', ?, ?, ?)
    `).run(
        id,
        String(branch).trim(),
        String(semester).trim(),
        cleanCode,
        cleanName,
        yearInt,
        cleanSession,
        cleanTitle,
        `Uploaded PYQ PDF (${yearInt})`,
        stripped,
        uploadedBy,
        now
    );

    return listRgpvPyqPdfs({}).pdfs.find((p) => p.id === id);
}

export function getPyqPdfBinaryById(id, { includeAnswers = false } = {}) {
    const db = getDb();
    ensurePyqPdfsSeeded(db);

    const row = db.prepare("SELECT * FROM rgpv_pyq_pdfs WHERE id = ?").get(id);
    if (!row) return null;

    const safeFileName = `RGPV-${String(row.subject_code || "PYQ").replace(/[^a-zA-Z0-9_-]/g, "")}-${row.exam_year}.pdf`;

    if (row.pdf_base64 && row.pdf_base64.length > 0) {
        return {
            filename: safeFileName,
            buffer: Buffer.from(row.pdf_base64, "base64"),
            record: row
        };
    }

    let questions = [];
    try {
        questions = JSON.parse(row.questions_json || "[]");
    } catch {
        questions = [];
    }

    const buffer = buildRgpvQuestionPaperPdf({
        title: row.title,
        branch: row.branch,
        semester: row.semester,
        subjectCode: row.subject_code,
        subjectName: row.subject_name,
        examYear: row.exam_year,
        examSession: row.exam_session,
        sourceType: row.source_type,
        questions,
        includeAnswers
    });

    return {
        filename: safeFileName,
        buffer,
        record: row
    };
}
