import crypto from "crypto";
import { getDb } from "../db/database.js";

const INITIAL_PLACEMENTS = [
    {
        id: "plc-001",
        academic_year: "2025-26",
        student_name: "Aarav Verma (Sample Record)",
        roll_no: "0187CS221004",
        branch: "CSE",
        company_name: "TCS (Tata Consultancy Services)",
        role_title: "Systems Engineer (Digital)",
        package_lpa: "7.0 LPA (Sample — Update via T&P Admin)",
        drive_type: "On-Campus",
        drive_date: "2026-01-18",
        verification_status: "Sample Record (Editable by T&P Admin)",
        notes: "Selected via TCS NQT Campus Drive coordinated by JNCT Training & Placement Cell."
    },
    {
        id: "plc-002",
        academic_year: "2025-26",
        student_name: "Priya Sharma (Sample Record)",
        roll_no: "0187AI221019",
        branch: "AIML",
        company_name: "Infosys",
        role_title: "Specialist Programmer",
        package_lpa: "9.5 LPA (Sample — Update via T&P Admin)",
        drive_type: "Pool Campus",
        drive_date: "2026-02-05",
        verification_status: "Sample Record (Editable by T&P Admin)",
        notes: "Cleared InfyTQ + HackWithInfy coding rounds."
    },
    {
        id: "plc-003",
        academic_year: "2025-26",
        student_name: "Rohan Patidar (Sample Record)",
        roll_no: "0187IT221032",
        branch: "IT",
        company_name: "Cognizant",
        role_title: "GenC Next Developer",
        package_lpa: "6.75 LPA (Sample — Update via T&P Admin)",
        drive_type: "On-Campus",
        drive_date: "2026-02-22",
        verification_status: "Sample Record (Editable by T&P Admin)",
        notes: "Full-stack Java + SQL evaluation track."
    },
    {
        id: "plc-004",
        academic_year: "2025-26",
        student_name: "Sneha Tiwari (Sample Record)",
        roll_no: "0187EC221011",
        branch: "ECE",
        company_name: "Capgemini",
        role_title: "Embedded & Cloud Analyst",
        package_lpa: "5.75 LPA (Sample — Update via T&P Admin)",
        drive_type: "On-Campus",
        drive_date: "2026-03-04",
        verification_status: "Sample Record (Editable by T&P Admin)",
        notes: "Embedded C, Digital Logic & IoT Systems interview panel."
    },
    {
        id: "plc-005",
        academic_year: "2024-25",
        student_name: "Kunal Deshmukh (Sample Record)",
        roll_no: "0187ME211027",
        branch: "Mechanical",
        company_name: "Bharat Heavy Electricals / Industrial Trainee Track",
        role_title: "Graduate Engineer Trainee (GET)",
        package_lpa: "Information not yet updated",
        drive_type: "Pool Campus",
        drive_date: "2025-04-12",
        verification_status: "Sample Record (Editable by T&P Admin)",
        notes: "Core CAD/CAM & Thermodynamics technical round."
    },
    {
        id: "plc-006",
        academic_year: "2024-25",
        student_name: "Neha Chouhan (Sample Record)",
        roll_no: "0187CE211008",
        branch: "Civil",
        company_name: "L&T Construction (Infrastructure Track)",
        role_title: "Site Planning Engineer",
        package_lpa: "Information not yet updated",
        drive_type: "On-Campus",
        drive_date: "2025-03-28",
        verification_status: "Sample Record (Editable by T&P Admin)",
        notes: "Structural analysis & AutoCAD assessment."
    },
    {
        id: "plc-007",
        academic_year: "2025-26",
        student_name: "Harshwardhan Singh (Sample Record)",
        roll_no: "0187EX221014",
        branch: "Electrical",
        company_name: "Wipro",
        role_title: "Project Engineer (Power & Automation)",
        package_lpa: "4.5 LPA (Sample — Update via T&P Admin)",
        drive_type: "On-Campus",
        drive_date: "2026-01-29",
        verification_status: "Sample Record (Editable by T&P Admin)",
        notes: "PLC automation & power systems aptitude."
    },
    {
        id: "plc-008",
        academic_year: "2025-26",
        student_name: "Ananya Joshi (Sample Record)",
        roll_no: "0187CS221041",
        branch: "CSE",
        company_name: "Accenture",
        role_title: "Associate Software Engineer",
        package_lpa: "6.5 LPA (Sample — Update via T&P Admin)",
        drive_type: "On-Campus",
        drive_date: "2026-03-11",
        verification_status: "Sample Record (Editable by T&P Admin)",
        notes: "Cleared cognitive & technical coding rounds."
    }
];

const INITIAL_ALUMNI = [
    {
        id: "alu-001",
        full_name: "Siddharth Mishra (Sample Alumni)",
        graduation_year: "2021",
        branch: "CSE",
        current_company: "Microsoft India",
        designation: "Software Engineer II",
        city: "Hyderabad",
        expertise: "Distributed Systems, DSA, System Design & Interview Prep",
        mentorship_available: 1,
        contact_channel: "JNCT Alumni Cell Portal",
        bio: "Guides final-year JNCT CSE/IT batches through mock DSA & backend architecture interviews.",
        verification_status: "Sample Alumni Profile (Editable by Admin)"
    },
    {
        id: "alu-002",
        full_name: "Rituraj Dubey (Sample Alumni)",
        graduation_year: "2020",
        branch: "AIML",
        current_company: "NVIDIA / AI Systems",
        designation: "ML Engineer",
        city: "Bengaluru",
        expertise: "PyTorch, Computer Vision, RAG Pipelines & Research Papers",
        mentorship_available: 1,
        contact_channel: "JNCT Alumni Cell Portal",
        bio: "Former AI Club coordinator helping juniors deploy real ML projects and Kaggle portfolios.",
        verification_status: "Sample Alumni Profile (Editable by Admin)"
    },
    {
        id: "alu-003",
        full_name: "Megha Saxena (Sample Alumni)",
        graduation_year: "2022",
        branch: "ECE",
        current_company: "Qualcomm India",
        designation: "VLSI Verification Engineer",
        city: "Bengaluru",
        expertise: "SystemVerilog, RTL Design, Digital Electronics & GATE Prep",
        mentorship_available: 1,
        contact_channel: "JNCT Alumni Cell Portal",
        bio: "Mentors ECE & Electrical students transitioning into semiconductor and embedded domains.",
        verification_status: "Sample Alumni Profile (Editable by Admin)"
    },
    {
        id: "alu-004",
        full_name: "Vikramaditya Patel (Sample Alumni)",
        graduation_year: "2019",
        branch: "Mechanical",
        current_company: "Tata Motors",
        designation: "Lead Design Engineer",
        city: "Pune",
        expertise: "EV Powertrain Packaging, SolidWorks, ANSYS & Core Interviews",
        mentorship_available: 1,
        contact_channel: "JNCT Alumni Cell Portal",
        bio: "Supports Mechanical & Civil cohorts on CAD certification and core engineering GATE/PSU prep.",
        verification_status: "Sample Alumni Profile (Editable by Admin)"
    },
    {
        id: "alu-005",
        full_name: "Nandini Kulkarni (Sample Alumni)",
        graduation_year: "2023",
        branch: "IT",
        current_company: "Deloitte USI",
        designation: "Cloud & Cyber Risk Analyst",
        city: "Mumbai",
        expertise: "AWS Security, SOC Operations, Cloud DevOps & Resume Reviews",
        mentorship_available: 1,
        contact_channel: "JNCT Alumni Cell Portal",
        bio: "Active speaker at JNCT cybersecurity & cloud workshops.",
        verification_status: "Sample Alumni Profile (Editable by Admin)"
    },
    {
        id: "alu-006",
        full_name: "Abhishek Tiwari (Sample Alumni)",
        graduation_year: "2018",
        branch: "Civil",
        current_company: "National Highways / Infra Consultancy",
        designation: "Senior Structural Consultant",
        city: "Bhopal",
        expertise: "STAAD.Pro, Smart City Infrastructure & Sustainable Concrete",
        mentorship_available: 0,
        contact_channel: "JNCT Alumni Cell Portal",
        bio: "Collaborates with JNCT Civil Engineering faculty on live site-visit seminars in Bhopal.",
        verification_status: "Sample Alumni Profile (Editable by Admin)"
    }
];

export function ensurePlacementSeeded() {
    const db = getDb();
    const now = new Date().toISOString();

    const pCount = db.prepare("SELECT COUNT(*) AS cnt FROM placement_records").get().cnt;
    if (pCount === 0) {
        const stmt = db.prepare(`
            INSERT INTO placement_records (
                id, academic_year, student_name, roll_no, branch, company_name, role_title,
                package_lpa, drive_type, drive_date, verification_status, notes, updated_at
            ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
        `);
        for (const p of INITIAL_PLACEMENTS) {
            stmt.run(
                p.id,
                p.academic_year,
                p.student_name,
                p.roll_no,
                p.branch,
                p.company_name,
                p.role_title,
                p.package_lpa,
                p.drive_type,
                p.drive_date,
                p.verification_status,
                p.notes,
                now
            );
        }
    }

    const aCount = db.prepare("SELECT COUNT(*) AS cnt FROM alumni_members").get().cnt;
    if (aCount === 0) {
        const stmt = db.prepare(`
            INSERT INTO alumni_members (
                id, full_name, graduation_year, branch, current_company, designation, city,
                expertise, mentorship_available, contact_channel, bio, verification_status, updated_at
            ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
        `);
        for (const a of INITIAL_ALUMNI) {
            stmt.run(
                a.id,
                a.full_name,
                a.graduation_year,
                a.branch,
                a.current_company,
                a.designation,
                a.city,
                a.expertise,
                a.mentorship_available,
                a.contact_channel,
                a.bio,
                a.verification_status,
                now
            );
        }
    }
}

export function getPlacementAndAlumniData({ q = "", branch = "All", year = "All", driveType = "All", mentorshipOnly = false } = {}) {
    ensurePlacementSeeded();
    const db = getDb();
    const allPlacements = db.prepare("SELECT * FROM placement_records ORDER BY academic_year DESC, drive_date DESC, student_name ASC").all();
    const allAlumni = db.prepare("SELECT * FROM alumni_members ORDER BY graduation_year DESC, full_name ASC").all();

    const cleanQ = String(q || "").trim().toLowerCase();

    const placements = allPlacements.filter((r) => {
        if (branch && branch !== "All" && r.branch !== branch) return false;
        if (year && year !== "All" && r.academic_year !== year) return false;
        if (driveType && driveType !== "All" && r.drive_type !== driveType) return false;
        if (cleanQ) {
            const hay = `${r.student_name} ${r.roll_no} ${r.branch} ${r.company_name} ${r.role_title} ${r.notes}`.toLowerCase();
            if (!hay.includes(cleanQ)) return false;
        }
        return true;
    });

    const alumni = allAlumni.filter((a) => {
        if (branch && branch !== "All" && a.branch !== branch) return false;
        if (year && year !== "All" && a.graduation_year !== year) return false;
        if (mentorshipOnly && !a.mentorship_available) return false;
        if (cleanQ) {
            const hay = `${a.full_name} ${a.branch} ${a.current_company} ${a.designation} ${a.expertise} ${a.city}`.toLowerCase();
            if (!hay.includes(cleanQ)) return false;
        }
        return true;
    });

    const uniqueCompanies = new Set(allPlacements.map((r) => r.company_name)).size;
    const mentorsCount = allAlumni.filter((a) => a.mentorship_available === 1).length;

    return {
        summary: {
            totalPlacementRecords: allPlacements.length,
            uniqueRecruiters: uniqueCompanies,
            totalAlumniMembers: allAlumni.length,
            activeAlumniMentors: mentorsCount,
            branchesCovered: [...new Set(allPlacements.map((p) => p.branch).concat(allAlumni.map((a) => a.branch)))].sort(),
            academicYears: [...new Set(allPlacements.map((p) => p.academic_year))].sort().reverse(),
            graduationYears: [...new Set(allAlumni.map((a) => a.graduation_year))].sort().reverse(),
            tpCellLocation: "Placement Cell & T&P Wing (North-West Block, JNCT Bhopal)"
        },
        placements,
        alumni
    };
}

export function createPlacementRecord(payload) {
    const db = getDb();
    const id = `plc-${crypto.randomUUID().slice(0, 8)}`;
    const now = new Date().toISOString();
    db.prepare(`
        INSERT INTO placement_records (
            id, academic_year, student_name, roll_no, branch, company_name, role_title,
            package_lpa, drive_type, drive_date, verification_status, notes, updated_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `).run(
        id,
        String(payload.academicYear || "2025-26").trim(),
        String(payload.studentName || "").trim(),
        String(payload.rollNo || "").trim(),
        String(payload.branch || "CSE").trim(),
        String(payload.companyName || "").trim(),
        String(payload.roleTitle || "").trim(),
        String(payload.packageLpa || "Information not yet updated").trim(),
        String(payload.driveType || "On-Campus").trim(),
        String(payload.driveDate || now.slice(0, 10)).trim(),
        String(payload.verificationStatus || "Official Placement Cell Record").trim(),
        String(payload.notes || "").trim(),
        now
    );
    return id;
}

export function createAlumniMember(payload) {
    const db = getDb();
    const id = `alu-${crypto.randomUUID().slice(0, 8)}`;
    const now = new Date().toISOString();
    db.prepare(`
        INSERT INTO alumni_members (
            id, full_name, graduation_year, branch, current_company, designation, city,
            expertise, mentorship_available, contact_channel, bio, verification_status, updated_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `).run(
        id,
        String(payload.fullName || "").trim(),
        String(payload.graduationYear || "2024").trim(),
        String(payload.branch || "CSE").trim(),
        String(payload.currentCompany || "").trim(),
        String(payload.designation || "").trim(),
        String(payload.city || "India").trim(),
        String(payload.expertise || "").trim(),
        payload.mentorshipAvailable ? 1 : 0,
        String(payload.contactChannel || "Via JNCT Alumni Cell").trim(),
        String(payload.bio || "").trim(),
        String(payload.verificationStatus || "Verified Alumni Member").trim(),
        now
    );
    return id;
}
