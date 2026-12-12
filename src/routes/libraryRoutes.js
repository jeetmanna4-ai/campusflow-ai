import express from "express";
import crypto from "crypto";
import { getDb } from "../db/database.js";
import { requireAuthApi, requireRoles } from "../middleware/auth.js";
import { logAudit } from "../services/auditService.js";
import { createNotification } from "../services/notificationService.js";
import { listLibraryEbooks, lookupOrGenerateEbook } from "../services/ebookService.js";

const router = express.Router();
router.use(requireAuthApi);

router.get("/", (req, res) => {
    const db = getDb();
    const q = typeof req.query.q === "string" ? req.query.q.trim().toLowerCase() : "";
    const subject = typeof req.query.subject === "string" ? req.query.subject.trim() : "";
    const branch = typeof req.query.branch === "string" ? req.query.branch.trim() : "";
    const author = typeof req.query.author === "string" ? req.query.author.trim().toLowerCase() : "";
    const shelf = typeof req.query.shelf === "string" ? req.query.shelf.trim() : "";
    const availability = typeof req.query.availability === "string" ? req.query.availability.trim() : "";

    const allBooks = db.prepare("SELECT * FROM library_books ORDER BY title ASC").all();

    const filtered = allBooks.filter((b) => {
        if (subject && subject !== "All" && b.subject !== subject) return false;
        if (branch && branch !== "All" && b.branch !== branch) return false;
        if (shelf && shelf !== "All" && `${b.floor} ${b.shelf_no}` !== shelf) return false;
        if (availability && availability !== "All" && b.availability_status !== availability) return false;
        if (author && !b.author.toLowerCase().includes(author)) return false;
        if (q) {
            const hay = `${b.book_code} ${b.title} ${b.author} ${b.isbn} ${b.subject} ${b.branch} ${b.block} ${b.floor} ${b.shelf_no} ${b.rack_no} ${b.description}`.toLowerCase();
            if (!hay.includes(q)) return false;
        }
        return true;
    });

    res.json({
        success: true,
        catalogueNotice: "Library coordinates and Digital E-Book Reader are synced with the CampusFlow catalogue.",
        subjects: ["All", ...new Set(allBooks.map((b) => b.subject))],
        branches: ["All", ...new Set(allBooks.map((b) => b.branch))],
        availabilityOptions: ["All", ...new Set(allBooks.map((b) => b.availability_status))],
        books: filtered
    });
});

router.get("/ebooks", (req, res) => {
    const data = listLibraryEbooks({
        q: req.query.q || "",
        author: req.query.author || "",
        branch: req.query.branch || "All"
    });
    res.json({ success: true, ...data });
});

router.post("/ebooks/lookup", async (req, res, next) => {
    try {
        const { title = "", author = "", branch = "CSE" } = req.body || {};
        const result = await lookupOrGenerateEbook({ title, author, branch });
        res.json({ success: true, ...result });
    } catch (err) {
        next(err);
    }
});

router.get("/loans", (req, res) => {
    const db = getDb();
    const isStaff = ["librarian", "admin"].includes(req.user.role);
    const scopeAll = isStaff && req.query.scope === "all";

    const sql = scopeAll
        ? `
            SELECT l.*, b.book_code, b.title, b.author, b.block, b.floor, b.shelf_no, b.rack_no,
                   u.full_name AS student_name, u.student_id, u.department
            FROM book_loans l
            JOIN library_books b ON b.id = l.book_id
            JOIN users u ON u.id = l.user_id
            ORDER BY l.requested_at DESC
        `
        : `
            SELECT l.*, b.book_code, b.title, b.author, b.block, b.floor, b.shelf_no, b.rack_no
            FROM book_loans l
            JOIN library_books b ON b.id = l.book_id
            WHERE l.user_id = ?
            ORDER BY l.requested_at DESC
        `;

    const loans = scopeAll ? db.prepare(sql).all() : db.prepare(sql).all(req.user.id);
    res.json({ success: true, loans });
});

router.post("/requests", (req, res) => {
    const { bookId, notes = "" } = req.body || {};
    if (!bookId) {
        return res.status(400).json({ success: false, error: "bookId is required." });
    }

    const db = getDb();
    const book = db.prepare("SELECT * FROM library_books WHERE id = ?").get(bookId);
    if (!book) {
        return res.status(404).json({ success: false, error: "Book not found." });
    }

    const duplicate = db
        .prepare("SELECT id FROM book_loans WHERE book_id = ? AND user_id = ? AND status IN ('Requested', 'Issued')")
        .get(bookId, req.user.id);
    if (duplicate) {
        return res.status(409).json({
            success: false,
            error: "You already have an active request or issued loan for this book."
        });
    }

    const now = new Date().toISOString();
    const loanId = `loan-${crypto.randomUUID().slice(0, 8)}`;

    db.prepare(`
        INSERT INTO book_loans (id, book_id, user_id, status, requested_at, notes)
        VALUES (?, ?, ?, 'Requested', ?, ?)
    `).run(loanId, bookId, req.user.id, now, String(notes).trim().slice(0, 300));

    createNotification({
        userId: req.user.id,
        type: "library",
        title: "Book Request Placed",
        message: `Requested "${book.title}" — ${book.block}, Shelf ${book.shelf_no}, Rack ${book.rack_no}.`,
        linkSection: "library"
    });

    return res.status(201).json({
        success: true,
        message: `Book request submitted for ${book.title}. Location: ${book.block}, Shelf ${book.shelf_no}, Rack ${book.rack_no}.`,
        loanId
    });
});

function cancelPendingLoanRecord(db, user, loan) {
    if (!loan) {
        return { status: 404, body: { success: false, error: "Book request not found." } };
    }
    if (loan.user_id !== user.id) {
        return { status: 403, body: { success: false, error: "You can only cancel your own book requests." } };
    }
    if (loan.status !== "Requested") {
        return { status: 400, body: { success: false, error: `Cannot cancel request with status '${loan.status}'.` } };
    }

    db.prepare("DELETE FROM book_loans WHERE id = ? AND user_id = ?").run(loan.id, user.id);
    logAudit({
        actorId: user.id,
        actorRole: user.role,
        action: "CANCEL_BOOK_REQUEST",
        entityType: "book_loan",
        entityId: loan.id
    });

    return { status: 200, body: { success: true, message: "Book request cancelled.", loanId: loan.id } };
}

router.delete("/requests/:bookId", (req, res) => {
    const db = getDb();
    const loan = db
        .prepare("SELECT * FROM book_loans WHERE book_id = ? AND user_id = ? AND status = 'Requested' ORDER BY requested_at DESC LIMIT 1")
        .get(req.params.bookId, req.user.id);
    const result = cancelPendingLoanRecord(db, req.user, loan);
    return res.status(result.status).json(result.body);
});

router.delete("/loans/:loanId", (req, res) => {
    const db = getDb();
    const loan = db.prepare("SELECT * FROM book_loans WHERE id = ?").get(req.params.loanId);
    const result = cancelPendingLoanRecord(db, req.user, loan);
    return res.status(result.status).json(result.body);
});

router.patch("/loans/:loanId", requireRoles("librarian", "admin"), (req, res) => {
    const { action } = req.body || {};
    if (!["issue", "return", "reject"].includes(action)) {
        return res.status(400).json({ success: false, error: "action must be 'issue', 'return', or 'reject'." });
    }

    const db = getDb();
    const loan = db.prepare("SELECT * FROM book_loans WHERE id = ?").get(req.params.loanId);
    if (!loan) {
        return res.status(404).json({ success: false, error: "Loan record not found." });
    }

    const book = db.prepare("SELECT * FROM library_books WHERE id = ?").get(loan.book_id);
    const now = new Date();
    const nowIso = now.toISOString();

    if (action === "issue") {
        if (book.available_copies <= 0) {
            return res.status(400).json({ success: false, error: "No available copies left to issue." });
        }
        const dueDate = new Date(now.getTime() + 14 * 24 * 60 * 60 * 1000).toISOString().slice(0, 10);
        const newAvail = book.available_copies - 1;
        const newStatus = newAvail > 0 ? "Available" : "Checked Out";

        db.prepare("UPDATE book_loans SET status = 'Issued', issued_at = ?, due_date = ? WHERE id = ?").run(nowIso, dueDate, loan.id);
        db.prepare("UPDATE library_books SET available_copies = ?, availability_status = ? WHERE id = ?").run(newAvail, newStatus, book.id);

        createNotification({
            userId: loan.user_id,
            type: "library",
            title: "Book Issued — Due Date Reminder",
            message: `"${book.title}" has been issued. Return due date: ${dueDate}.`,
            linkSection: "library"
        });
    } else if (action === "return") {
        const newAvail = Math.min(book.total_copies, book.available_copies + 1);
        db.prepare("UPDATE book_loans SET status = 'Returned', returned_at = ? WHERE id = ?").run(nowIso, loan.id);
        db.prepare("UPDATE library_books SET available_copies = ?, availability_status = 'Available' WHERE id = ?").run(newAvail, book.id);
    } else {
        db.prepare("UPDATE book_loans SET status = 'Rejected' WHERE id = ?").run(loan.id);
    }

    logAudit({
        actorId: req.user.id,
        actorRole: req.user.role,
        action: `LIBRARY_${action.toUpperCase()}`,
        entityType: "book_loan",
        entityId: loan.id
    });

    return res.json({ success: true, message: `Loan updated (${action}).` });
});

router.post("/books", requireRoles("librarian", "admin"), (req, res) => {
    const b = req.body || {};
    const required = ["bookCode", "title", "author", "subject", "branch", "block", "shelfNo", "rackNo"];
    for (const key of required) {
        if (typeof b[key] !== "string" || !b[key].trim()) {
            return res.status(400).json({ success: false, error: `Field '${key}' is required.` });
        }
    }

    const totalCopies = Math.max(1, Number(b.totalCopies) || 1);
    const db = getDb();
    const id = `bk-${crypto.randomUUID().slice(0, 8)}`;

    db.prepare(`
        INSERT INTO library_books (
            id, book_code, title, author, isbn, subject, branch, edition,
            total_copies, available_copies, availability_status, block, floor,
            shelf_no, rack_no, data_source, description, created_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'Available', ?, ?, ?, ?, 'Librarian Entry', ?, ?)
    `).run(
        id,
        b.bookCode.trim().toUpperCase(),
        b.title.trim(),
        b.author.trim(),
        (b.isbn || "").trim(),
        b.subject.trim(),
        b.branch.trim(),
        (b.edition || "1st Ed.").trim(),
        totalCopies,
        totalCopies,
        b.block.trim(),
        (b.floor || "Central Wing").trim(),
        b.shelfNo.trim(),
        b.rackNo.trim(),
        (b.description || "").trim(),
        new Date().toISOString()
    );

    logAudit({ actorId: req.user.id, actorRole: req.user.role, action: "ADD_LIBRARY_BOOK", entityType: "library_book", entityId: id });
    return res.status(201).json({ success: true, message: "Book added to library catalog.", id });
});

router.put("/books/:id", requireRoles("librarian", "admin"), (req, res) => {
    const db = getDb();
    const existing = db.prepare("SELECT * FROM library_books WHERE id = ?").get(req.params.id);
    if (!existing) {
        return res.status(404).json({ success: false, error: "Book not found." });
    }
    const b = req.body || {};
    const totalCopies = b.totalCopies !== undefined ? Math.max(1, Number(b.totalCopies) || existing.total_copies) : existing.total_copies;
    const issuedOut = Math.max(0, existing.total_copies - existing.available_copies);
    const availableCopies =
        b.availableCopies !== undefined
            ? Math.max(0, Math.min(totalCopies, Number(b.availableCopies)))
            : Math.max(0, totalCopies - issuedOut);
    const availabilityStatus = availableCopies > 0 ? "Available" : "Checked Out";

    db.prepare(`
        UPDATE library_books SET
            book_code = ?,
            title = ?,
            author = ?,
            isbn = ?,
            subject = ?,
            branch = ?,
            edition = ?,
            total_copies = ?,
            available_copies = ?,
            availability_status = ?,
            block = ?,
            floor = ?,
            shelf_no = ?,
            rack_no = ?,
            description = ?
        WHERE id = ?
    `).run(
        typeof b.bookCode === "string" && b.bookCode.trim() ? b.bookCode.trim().toUpperCase() : existing.book_code,
        typeof b.title === "string" && b.title.trim() ? b.title.trim() : existing.title,
        typeof b.author === "string" && b.author.trim() ? b.author.trim() : existing.author,
        typeof b.isbn === "string" ? b.isbn.trim() : existing.isbn,
        typeof b.subject === "string" && b.subject.trim() ? b.subject.trim() : existing.subject,
        typeof b.branch === "string" && b.branch.trim() ? b.branch.trim() : existing.branch,
        typeof b.edition === "string" && b.edition.trim() ? b.edition.trim() : existing.edition,
        totalCopies,
        availableCopies,
        availabilityStatus,
        typeof b.block === "string" && b.block.trim() ? b.block.trim() : existing.block,
        typeof b.floor === "string" && b.floor.trim() ? b.floor.trim() : existing.floor,
        typeof b.shelfNo === "string" && b.shelfNo.trim() ? b.shelfNo.trim() : existing.shelf_no,
        typeof b.rackNo === "string" && b.rackNo.trim() ? b.rackNo.trim() : existing.rack_no,
        typeof b.description === "string" ? b.description.trim() : existing.description,
        existing.id
    );

    logAudit({ actorId: req.user.id, actorRole: req.user.role, action: "UPDATE_LIBRARY_BOOK", entityType: "library_book", entityId: existing.id });
    return res.json({ success: true, message: "Library book details updated." });
});

export default router;
