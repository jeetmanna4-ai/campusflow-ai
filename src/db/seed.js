import crypto from "crypto";
import { ACHIEVEMENTS_CATALOG, ENGINEERING_QUESTIONS } from "./questionBankData.js";
import { FACULTY_ROSTER_162 } from "./facultyRosterData.js";

function uid(prefix) {
    return `${prefix}-${crypto.randomUUID().slice(0, 8)}`;
}

export function ensureDetailedCanteenCatalog(db, now = new Date().toISOString()) {
    const flag = db.prepare("SELECT value FROM system_meta WHERE key = 'canteen_catalog_version'").get();
    if (flag?.value === "v2") {
        return;
    }

    // Upgrade legacy unedited placeholder System rows while preserving any staff-added custom items
    db.prepare("DELETE FROM canteen_menu WHERE id LIKE 'cm-%' AND updated_by = 'System'").run();

    const richItems = [
        [
            "cm-1",
            "Snacks",
            "Crispy Punjabi Samosa (2 Pcs)",
            "Rs. 25",
            25,
            "Daily",
            1,
            1,
            "Available",
            "Veg",
            "5-8 mins",
            "2 Samosas + Mint & Tamarind Chutneys",
            "Spiced mashed potatoes, green peas, cumin, coriander seeds, flaky golden pastry",
            "310 kcal",
            "Medium",
            "/images/food/samosa.jpg",
            "Freshly fried golden samosas served piping hot with homemade mint-coriander and sweet tamarind chutneys.",
            "Verified"
        ],
        [
            "cm-2",
            "Snacks",
            "Grilled Cheese Veg Club Sandwich",
            "Rs. 55",
            55,
            "Daily",
            1,
            1,
            "Available",
            "Veg",
            "8-12 mins",
            "1 Triple-Decker Sandwich (4 Halves)",
            "Toasted sandwich bread, cheddar & mozzarella cheese, tomato, cucumber, crisp lettuce, green mint spread",
            "420 kcal",
            "Mild",
            "/images/food/sandwich.jpg",
            "Crispy butter-toasted three-layer club sandwich packed with farm-fresh veggies, melted cheese, and herb spread.",
            "Verified"
        ],
        [
            "cm-3",
            "Snacks",
            "Paneer Tikka Kathi Roll & Veg Momos Combo",
            "Rs. 80",
            80,
            "Daily",
            0,
            0,
            "Sold Out",
            "Veg",
            "12-15 mins",
            "1 Paneer Roll + 4 Crispy Momos + Chili Dip",
            "Chargrilled tandoori paneer cubes, roomali wrap, shredded cabbage & onion, crispy veg momos, red chili garlic dip",
            "540 kcal",
            "Medium-Hot",
            "/images/food/rolls-momos.jpg",
            "Popular evening campus combo with smoky paneer wrap and crunchy veg momos. Fresh batch restocks next break.",
            "Verified"
        ],
        [
            "cm-4",
            "Breakfast",
            "Indori Poha with Ratlami Sev & Peanuts",
            "Rs. 30",
            30,
            "Daily",
            1,
            1,
            "Available",
            "Veg",
            "5 mins",
            "1 Full Ceramic Bowl + Lemon Wedge",
            "Flattened rice, roasted peanuts, crispy Ratlami sev, pomegranate seeds, curry leaves, onion, coriander",
            "280 kcal",
            "Mild",
            "/images/food/poha.jpg",
            "Light and nutritious morning favorite prepared Bhopal-Indore style with crunchy sev, peanuts, and fresh lemon.",
            "Verified"
        ],
        [
            "cm-5",
            "Lunch",
            "North Indian Deluxe Veg Thali",
            "Rs. 90",
            90,
            "Daily",
            1,
            1,
            "Available",
            "Veg",
            "10-12 mins",
            "Full Thali (Paneer, Dal, Rice, 2 Rotis, Raita, Sweet)",
            "Shahi paneer curry, yellow dal tadka, jeera rice, 2 butter tawa rotis, cucumber raita, salad, gulab jamun",
            "760 kcal",
            "Medium",
            "/images/food/veg-thali.jpg",
            "Wholesome mid-day campus meal platter freshly prepared for lunch hours with balanced curries, rice, and dessert.",
            "Verified"
        ],
        [
            "cm-6",
            "Beverages",
            "Kulhad Masala Chai",
            "Rs. 15",
            15,
            "Daily",
            0,
            1,
            "Available",
            "Beverage",
            "3-5 mins",
            "1 Clay Kulhad (150 ml)",
            "Assam CTC tea leaves, fresh crushed ginger, green cardamom, whole milk, cane sugar",
            "110 kcal",
            "Aromatic",
            "/images/food/beverages.jpg",
            "Steaming spiced ginger-cardamom tea brewed fresh in earthen kulhads throughout campus hours.",
            "Verified"
        ],
        [
            "cm-7",
            "Beverages",
            "Iced Cold Coffee with Choco Drizzle",
            "Rs. 45",
            45,
            "Daily",
            1,
            1,
            "Available",
            "Beverage",
            "5 mins",
            "Tall Cafe Glass (300 ml)",
            "Chilled espresso blend, thick toned milk, dark chocolate drizzle, whipped froth",
            "210 kcal",
            "Sweet",
            "/images/food/beverages.jpg",
            "Rich creamy blended cold coffee topped with chocolate drizzle to keep you energized between lectures.",
            "Verified"
        ],
        [
            "cm-8",
            "Snacks",
            "Peri-Peri Crispy Aloo Patty Sandwich",
            "Rs. 50",
            50,
            "Daily",
            0,
            0,
            "Not Available",
            "Veg",
            "10 mins",
            "1 Grilled Patty Sandwich",
            "Crispy spiced potato patty, peri-peri seasoning, melted cheese slice, toasted buns",
            "390 kcal",
            "Hot",
            "/images/food/sandwich.jpg",
            "Currently paused from today's counter rotation; check back during afternoon snack window.",
            "Verified"
        ],
        [
            "cm-9",
            "Dinner",
            "Evening Hostel & Food Court Dinner Thali",
            "Rs. 85",
            85,
            "Daily",
            0,
            0,
            "Not Available",
            "Veg",
            "Dinner Window (07:30 PM - 09:30 PM)",
            "Full Dinner Platter",
            "Seasonal vegetable sabzi, dal fry, steamed basmati rice, 3 chapatis, pickle, salad",
            "700 kcal",
            "Mild",
            "/images/food/veg-thali.jpg",
            "Served strictly during hostel dinner service hours (07:30 PM onwards). Currently unavailable outside dinner slot.",
            "Verified"
        ],
        [
            "cm-10",
            "Snacks",
            "Hot Cheese Paneer Roll & Chutney",
            "Rs. 70",
            70,
            "Daily",
            0,
            0,
            "Sold Out",
            "Veg",
            "10 mins",
            "1 Full Stuffed Paratha Wrap",
            "Grilled cottage cheese cubes, bell peppers, onion rings, mint mayo, whole wheat paratha",
            "460 kcal",
            "Medium",
            "/images/food/rolls-momos.jpg",
            "Current batch sold out due to high break-time demand; new batch opens at next counter cycle.",
            "Verified"
        ]
    ];

    const ins = db.prepare(`
        INSERT OR IGNORE INTO canteen_menu (
            id, meal_category, item_name, price_label, price_amount, day_of_week,
            is_daily_special, is_available, availability_status, food_type, prep_time,
            serving_size, ingredients, calories, spice_level, image_url,
            description, verification_status, updated_by, updated_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'System', ?)
    `);
    for (const item of richItems) {
        ins.run(...item, now);
    }

    db.prepare(
        "INSERT INTO system_meta (key, value) VALUES ('canteen_catalog_version', 'v2') ON CONFLICT(key) DO UPDATE SET value = 'v2'"
    ).run();
}

export function ensureFacultyOnlyTimetable(db) {
    const flag = db.prepare("SELECT value FROM system_meta WHERE key = 'timetable_policy'").get();
    if (flag?.value === "faculty_only_v1") {
        return;
    }
    // Remove pre-populated sample timetable rows so only faculty/admin uploaded timetables exist
    db.prepare("DELETE FROM weekly_timetable WHERE updated_by = 'System'").run();
    db.prepare(
        "INSERT INTO system_meta (key, value) VALUES ('timetable_policy', 'faculty_only_v1') ON CONFLICT(key) DO UPDATE SET value = 'faculty_only_v1'"
    ).run();
}

export function ensureExpandedFacultyRoster(db, now = new Date().toISOString()) {
    const flag = db.prepare("SELECT value FROM system_meta WHERE key = 'faculty_roster_version'").get();
    const count = db.prepare("SELECT COUNT(*) AS c FROM faculty_directory").get().c;
    if (flag?.value === "v2_162" && count >= 150) {
        return;
    }

    db.prepare("DELETE FROM faculty_directory WHERE data_source != 'Authorized Staff Entry'").run();

    const insFac = db.prepare(`
        INSERT OR IGNORE INTO faculty_directory (
            id, full_name, designation, department, branch, subjects_json,
            qualifications, experience_years, expertise, work_responsibility, brief_bio,
            research_interests, office_location, consultation_hours, contact_info,
            photo_url, data_source, updated_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, '', ?, ?)
    `);

    db.exec("BEGIN IMMEDIATE");
    try {
        for (const f of FACULTY_ROSTER_162) {
            insFac.run(
                f.id,
                f.fullName,
                f.designation,
                f.department,
                f.branch,
                JSON.stringify(f.subjects),
                f.qualifications,
                f.experienceYears,
                f.expertise,
                f.workResponsibility,
                f.briefBio,
                f.researchInterests,
                f.officeLocation,
                f.consultationHours,
                f.contactInfo,
                f.dataSource,
                now
            );
        }
        db.prepare(
            "INSERT INTO system_meta (key, value) VALUES ('faculty_roster_version', 'v2_162') ON CONFLICT(key) DO UPDATE SET value = 'v2_162'"
        ).run();
        db.exec("COMMIT");
    } catch (err) {
        try {
            db.exec("ROLLBACK");
        } catch {
            // ignore
        }
        throw err;
    }
}

export function ensureExpandedAchievementsCatalog(db) {
    const insertAch = db.prepare(`
        INSERT OR REPLACE INTO achievements (id, code, title, description, icon, credit_bonus, category)
        VALUES (?, ?, ?, ?, ?, ?, ?)
    `);
    for (const a of ACHIEVEMENTS_CATALOG) {
        insertAch.run(...a);
    }
}

export function seedDatabase(db) {
    const meta = db.prepare("SELECT value FROM system_meta WHERE key = 'seed_version'").get();
    if (meta?.value === "v8") {
        ensureDetailedCanteenCatalog(db);
        ensureFacultyOnlyTimetable(db);
        ensureExpandedFacultyRoster(db);
        ensureExpandedAchievementsCatalog(db);
        return;
    }

    const now = new Date().toISOString();

    // Clear catalog/content tables and purge any legacy seeded/demo accounts
    db.exec(`
        DELETE FROM notifications WHERE user_id IN (SELECT id FROM users WHERE email LIKE '%@campusflow.%');
        DELETE FROM sessions WHERE user_id IN (SELECT id FROM users WHERE email LIKE '%@campusflow.%');
        DELETE FROM verification_tokens WHERE user_id IN (SELECT id FROM users WHERE email LIKE '%@campusflow.%');
        DELETE FROM users WHERE email LIKE '%@campusflow.%';
        DELETE FROM club_events;
        DELETE FROM club_memberships;
        DELETE FROM clubs;
        DELETE FROM faculty_directory;
        DELETE FROM mcq_questions;
        DELETE FROM community_comments;
        DELETE FROM community_likes;
        DELETE FROM community_bookmarks;
        DELETE FROM community_posts;
        DELETE FROM notice_bookmarks;
        DELETE FROM notices;
        DELETE FROM book_loans;
        DELETE FROM library_books;
        DELETE FROM campus_rooms;
        DELETE FROM campus_buildings;
    `);

    // 1. Campus accounts are never pre-seeded; students register and verify their own accounts.

    // 2. Seed Editable Campus Buildings Aligned to JNCT Isometric Campus Blueprint (19 Blocks & Zones)
    const buildings = [
        { id: "bld-a", code: "CSE Block", name: "CSE Block (Computer Science & IT Wing)", category: "Academic", department: "Computer Science & Engineering", office_info: "CSE HOD Office A-104 & Faculty Wing Floor 2", floors_count: 4, grid_x: 7, grid_y: 5, width: 136, depth: 72, height: 64, description: "Primary CSE lecture halls, smart classrooms, programming & DSA computer labs, seminar rooms, and executive conference suite.", facilities: ["Lecture Halls", "Computer Labs", "Seminar Rooms", "Conference Suite", "Faculty Rooms", "Elevator"], accessibility: "Ramp & elevator access" },
        { id: "bld-e", code: "IT Block", name: "IT Block (Information Technology & PG Wing)", category: "Academic", department: "Information Technology & Postgraduate Studies", office_info: "IT Department Office E-101", floors_count: 3, grid_x: 24, grid_y: 5, width: 132, depth: 72, height: 48, description: "IT seminar suites, cybersecurity & networking studios, language communication lab, and postgraduate tutorial rooms.", facilities: ["IT Seminar Suites", "Conference Rooms", "Language Lab", "Faculty Annex"], accessibility: "Ramp & elevator access" },
        { id: "bld-b", code: "ECE Block", name: "ECE Block (Electronics & AIML Wing)", category: "Laboratories", department: "Electronics & AIML Engineering", office_info: "ECE & AI Lab Annex Floor 1", floors_count: 3, grid_x: 41, grid_y: 5, width: 132, depth: 72, height: 56, description: "Dedicated AI/ML compute labs, electronics, VLSI, embedded systems, communication, and IoT laboratories.", facilities: ["AI Compute Lab", "Electronics Labs", "IoT Testbed", "Seminar Room", "Faculty Rooms"], accessibility: "Wide corridors & lift" },
        { id: "bld-d", code: "ME Block", name: "Mechanical Block (ME & CAD Wing)", category: "Academic", department: "Mechanical Engineering", office_info: "Mechanical Department Office D-105", floors_count: 3, grid_x: 58, grid_y: 5, width: 132, depth: 72, height: 50, description: "Mechanical engineering drawing halls, fluid mechanics lab, thermodynamics lab, CAD classrooms, and faculty office.", facilities: ["Drawing Halls", "CAD Lab", "Hydraulics Lab", "Faculty Room"], accessibility: "Ground ramp & wide doors" },
        { id: "bld-c", code: "Civil Block", name: "Civil Block (Civil, Electrical & Sciences)", category: "Academic", department: "Civil, Electrical & Applied Sciences", office_info: "Civil & First-Year Coordinator Office C-102", floors_count: 3, grid_x: 75, grid_y: 5, width: 132, depth: 72, height: 52, description: "Civil engineering & survey labs, Electrical machines lab, Physics Lab, Chemistry Lab, and first-year lecture halls.", facilities: ["Civil Lab", "Electrical Lab", "Physics Lab", "Chemistry Lab", "Faculty Room"], accessibility: "Ground ramp access" },

        { id: "bld-rnd", code: "Placement Cell", name: "Placement Cell & Innovation Center", category: "Administration", department: "Corporate Relations & R&D", office_info: "Placement Cell Suite RND-102", floors_count: 3, grid_x: 7, grid_y: 23, width: 134, depth: 64, height: 48, description: "Campus Placement Cell, corporate interview pods, recruiter briefing lounge, and startup incubation workspace.", facilities: ["Placement Desks", "Interview Suites", "Patent & R&D Cell"], accessibility: "Elevator access" },
        { id: "bld-tp", code: "Training & Dev", name: "Training & Development (T&P)", category: "Administration", department: "Training & Placement Wing", office_info: "T&P Coordinator Suite TP-102", floors_count: 2, grid_x: 7, grid_y: 38, width: 134, depth: 64, height: 40, description: "Training & Development center housing aptitude assessment labs, mock interview cabins, and placement readiness classrooms.", facilities: ["Assessment Lab", "Mock Interview Cabins", "Briefing Hall"], accessibility: "Ground ramp" },
        { id: "bld-wk", code: "Gate 2 / Workshop", name: "Gate 2 (Staff/Student) & Central Workshop", category: "Laboratories", department: "Mechanical Workshop & West Gate", office_info: "Gate 2 Security & Workshop Cabin WK-01", floors_count: 2, grid_x: 7, grid_y: 52, width: 134, depth: 50, height: 34, description: "Staff and student Gate 2 access plaza adjacent to the central mechanical workshop, CNC trainer bay, and prototyping studio.", facilities: ["Gate 2 Entry", "Machine Shop", "CNC Trainer Bay", "Welding Shop"], accessibility: "Ground-level bay entry" },

        { id: "bld-grnd", code: "Central Ground", name: "Central Ground & Eco Fountain Plaza", category: "Sports", department: "Central Campus Green Area", office_info: "Central Lawn & Amphitheater Lawn", floors_count: 1, grid_x: 24, grid_y: 23, width: 248, depth: 162, height: 10, description: "Lush landscaped central campus green ground with walking boulevards, shaded trees, and central circular fountain.", facilities: ["Central Fountain", "Green Lawn", "Shaded Walkways"], accessibility: "Step-free perimeter paths" },
        { id: "bld-adm", code: "Academic Block", name: "Academic Block (Main Building)", category: "Academic", department: "Principal Office, Administration & Exam Cell", office_info: "Main Portico Reception, Registrar & Exam Cell", floors_count: 3, grid_x: 53, grid_y: 23, width: 224, depth: 146, height: 56, description: "Flagship Main Academic & Administrative Building housing the Principal office, RGPV examination cell, student section, and scholarship counter.", facilities: ["Main Lobby Portico", "Student Counter", "Exam & Enrollment Cell", "Scholarship Desk"], accessibility: "Priority ground ramp & lobby" },

        { id: "bld-hst1", code: "Hostel (Boys)", name: "Hostel (Boys) — Residential Wing", category: "Student Activity", department: "Residential Hostel Administration", office_info: "Boys Hostel Warden Office Ground Floor", floors_count: 4, grid_x: 80, grid_y: 22, width: 120, depth: 78, height: 60, description: "On-campus Boys Hostel with common study room, high-speed Wi-Fi, warden office, and 24x7 campus security.", facilities: ["Study Room", "Common Lounge", "Warden Office"], accessibility: "Ground access ramp" },
        { id: "bld-hst2", code: "Hostel (Girls)", name: "Hostel (Girls) — Residential Wing", category: "Student Activity", department: "Residential Hostel Administration", office_info: "Girls Hostel Warden Office Ground Floor", floors_count: 4, grid_x: 80, grid_y: 41, width: 120, depth: 78, height: 60, description: "On-campus Girls Hostel featuring reading hall, dining mess annex, warden supervision, and visitor lounge.", facilities: ["Reading Room", "Mess Annex", "Visitor Lounge"], accessibility: "Ground ramp" },
        { id: "bld-med", code: "Medical Center", name: "Medical & Student Wellness Clinic", category: "Administration", department: "Campus Health & Wellness", office_info: "Medical Duty Nurse Station MED-01", floors_count: 1, grid_x: 80, grid_y: 57, width: 120, depth: 46, height: 24, description: "Campus first-aid clinic, resting bay, and student wellness counseling suite.", facilities: ["First-Aid Bay", "Wellness Desk", "Counseling Suite"], accessibility: "Step-free ground entry" },

        { id: "bld-aud", code: "Auditorium", name: "Main Auditorium & Convention Hall", category: "Auditorium", department: "Central Campus Events", office_info: "Auditorium Control & Booking Office AUD-02", floors_count: 2, grid_x: 7, grid_y: 66, width: 142, depth: 76, height: 48, description: "Iconic curved-roof auditorium for convocations, technical festivals, seminars, guest lectures, and cultural events.", facilities: ["Main Auditorium Stage", "AV Control Suite", "Exhibition Foyer", "Conference Suite"], accessibility: "Dedicated wheelchair bays" },
        { id: "bld-lib", code: "Library", name: "Central Knowledge Library", category: "Library", department: "Central Library Services", office_info: "Chief Librarian & OPAC Desk Floor 1", floors_count: 3, grid_x: 24, grid_y: 66, width: 148, depth: 76, height: 58, description: "Glass-rotunda Central Library housing engineering textbook stacks, quiet reading halls, and digital OPAC catalog terminals.", facilities: ["Book Stacks", "Reading Hall", "Digital Library", "Issue/Return Desk"], accessibility: "Step-free lobby & elevator" },
        { id: "bld-cafe", code: "Cafeteria", name: "Cafeteria / Food Court", category: "Dining", department: "Campus Hospitality", office_info: "Cafeteria Supervisor Desk", floors_count: 1, grid_x: 42, grid_y: 66, width: 132, depth: 66, height: 30, description: "Central Cafeteria and Food Court directly north of the Main Gate offering hygienic meals, snacks, and seating.", facilities: ["Main Dining Court", "Beverage Counter", "Outdoor Seating"], accessibility: "Barrier-free courtyard" },
        { id: "bld-sprt", code: "Sports Complex", name: "Indoor Sports Complex & Gymnasium", category: "Sports", department: "Physical Education & Sports", office_info: "Sports Officer Office SPT-02", floors_count: 1, grid_x: 58, grid_y: 65, width: 142, depth: 76, height: 32, description: "Blue-roofed Indoor Sports Complex with badminton, table-tennis courts, indoor fitness zone, and equipment desk.", facilities: ["Indoor Courts", "Fitness Zone", "Equipment Desk"], accessibility: "Step-free court entry" },
        { id: "bld-act", code: "Sports Ground", name: "Outdoor Sports Ground & Student Activity", category: "Sports", department: "Outdoor Athletics & Student Clubs", office_info: "Sports Pavilion & SAC-102", floors_count: 2, grid_x: 76, grid_y: 69, width: 152, depth: 82, height: 34, description: "Full outdoor athletics track, football turf field, and Student Activity Center (SAC-101) club workspaces.", facilities: ["Athletics Track", "Football Field", "Club Lounges", "Media Studio"], accessibility: "Plaza entrance" },

        { id: "bld-park", code: "Main Gate", name: "Main Gate & Bhopal-Indore Highway Entry", category: "Parking & Outdoors", department: "Campus Entry, Security & Bus Bay", office_info: "Main Gate Security Cabin", floors_count: 1, grid_x: 41, grid_y: 83, width: 152, depth: 46, height: 14, description: "Grand arched Main Gate along the Bhopal - Indore Highway corridor with college bus bays, student parking, and security checkpoint.", facilities: ["Main Arch Gate", "Bus Bays", "Two-Wheeler Parking", "Security Gate"], accessibility: "Paved pedestrian walkways" }
    ];

    const insertBld = db.prepare(`
        INSERT INTO campus_buildings (
            id, code, name, category, department, office_info, floors_count, grid_x, grid_y,
            width, depth, height, description, facilities_json, accessibility, is_verified_layout, updated_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 0, ?)
    `);
    for (const b of buildings) {
        insertBld.run(b.id, b.code, b.name, b.category, b.department, b.office_info, b.floors_count, b.grid_x, b.grid_y, b.width, b.depth, b.height, b.description, JSON.stringify(b.facilities), b.accessibility, now);
    }

    // 3. Seed 38 Comprehensive Rooms Organized Across Buildings & Floors
    // Tuple: [id, buildingId, code, name, block, floor, roomType, dept, cap, status, timetableStatus, liveStatus, occCount, source, schedule, nextSlot, equipment, facilities]
    const rooms = [
        ["rm-a101", "bld-a", "A-101", "Lecture Hall A-101", "Block A (CSE & IT Wing)", "Floor 1", "Lecture Hall", "CSE", 120, "Scheduled", "Scheduled Lecture", "Information Unavailable", null, "Institutional Timetable", "CS-402 Analysis & Design of Algorithms", "13:00 - 14:00 (Tutorial)", ["Dual Projectors", "Smart Podium", "Wireless Mic"], ["Tiered Seating", "AC", "Acoustic Panels"]],
        ["rm-a102", "bld-a", "A-102", "Classroom A-102", "Block A (CSE & IT Wing)", "Floor 1", "Classroom", "CSE", 65, "Available", "Open Slot", "Available", 0, "Staff Update", "No class scheduled in current slot", "14:00 - 15:00 (CS-403 DBMS)", ["Digital Projector", "Glass Whiteboard"], ["Step-Free Access", "Power Outlets"]],
        ["rm-a103", "bld-a", "A-103", "Classroom A-103", "Block A (CSE & IT Wing)", "Floor 1", "Classroom", "IT", 65, "Information Unavailable", "Timetable Pending Sync", "Information Unavailable", null, "Information Unavailable", "Timetable feed pending", "Awaiting Departmental Timetable", ["Whiteboard", "Audio Speaker"], ["Ventilated Hall", "Wi-Fi Access"]],
        ["rm-a201", "bld-a", "A-201", "Computer Lab A-201 (DSA & Java)", "Block A (CSE & IT Wing)", "Floor 2", "Computer Laboratory", "CSE", 60, "Occupied", "Scheduled Practical", "Occupied", 48, "Staff Update", "CS-404 Object Oriented Programming Lab", "14:30 - 16:30 (Open Lab)", ["60 Desktop Workstations", "Lab Projector", "Managed Switch"], ["Gigabit LAN", "UPS Backup", "AC"]],
        ["rm-a202", "bld-a", "A-202", "Computer Lab A-202 (Web & Cloud)", "Block A (CSE & IT Wing)", "Floor 2", "Computer Laboratory", "IT", 55, "Available", "Open Practice Window", "Available", 6, "Staff Update", "Open Practice Window", "15:00 - 17:00 (IT-405 Web Lab)", ["55 Dual-Boot Workstations", "Smart Display"], ["Linux/Windows Env", "High-Speed Wi-Fi"]],
        ["rm-a212", "bld-a", "A-212", "CSE Faculty Room A-212", "Block A (CSE & IT Wing)", "Floor 2", "Faculty Room", "CSE", 16, "Available", "Faculty Consultation", "Information Unavailable", null, "Institutional Timetable", "Faculty Office & Student Consultation", "Consultation Hours", ["Faculty Workstations", "Printer"], ["Private Cabins", "Meeting Desk"]],
        ["rm-a301", "bld-a", "A-301", "Cybersecurity & Networks Lab A-301", "Block A (CSE & IT Wing)", "Floor 3", "Computer Laboratory", "IT", 45, "Scheduled", "Scheduled Practical", "Information Unavailable", null, "Institutional Timetable", "IT-603 Network Security Lab", "16:00 Onwards", ["Managed Switches", "Firewall Rack", "45 Lab Nodes"], ["Isolated Test VLAN", "AC"]],
        ["rm-a304", "bld-a", "A-304", "CSE Seminar Room A-304", "Block A (CSE & IT Wing)", "Floor 3", "Seminar Room", "CSE", 90, "Available", "Open for Booking", "Available", 0, "Staff Update", "Open for Project Reviews", "15:30 - 17:00 (Dept Seminar)", ["4K Display Wall", "Wireless Mic Array"], ["Modular Chairs", "AC"]],
        ["rm-a401", "bld-a", "A-401", "Executive Conference Room A-401", "Block A (CSE & IT Wing)", "Floor 4", "Conference Room", "CSE", 28, "Information Unavailable", "By Reservation", "Information Unavailable", null, "Information Unavailable", "Reserved via Department Office", "Awaiting Confirmation", ["Video Conferencing Bar", "Smart Board"], ["Executive Table", "AC"]],

        ["rm-b101", "bld-b", "B-101", "Lecture Hall B-101", "Block B (AIML & ECE)", "Floor 1", "Lecture Hall", "ECE", 110, "Scheduled", "Scheduled Lecture", "Information Unavailable", null, "Institutional Timetable", "EC-601 Digital Signal Processing", "13:15 - 14:15 (EC-602 VLSI)", ["Smart Board", "PA Audio System"], ["Tiered Seating", "AC"]],
        ["rm-b106", "bld-b", "B-106", "ECE & AIML Faculty Room B-106", "Block B (AIML & ECE)", "Floor 1", "Faculty Room", "ECE", 14, "Available", "Faculty Consultation", "Information Unavailable", null, "Institutional Timetable", "Department Faculty Wing", "Consultation Hours", ["Workstations", "Reference Shelf"], ["Consultation Cubicles"]],
        ["rm-b201", "bld-b", "B-201", "AI & Machine Learning Compute Lab B-201", "Block B (AIML & ECE)", "Floor 2", "Computer Laboratory", "AIML", 45, "Occupied", "Scheduled Practical", "Occupied", 36, "Staff Update", "AL-602 Deep Learning Practical", "15:00 - 17:00 (Open AI Pod)", ["GPU Workstations", "CUDA Compute Nodes"], ["High-Speed LAN", "AC"]],
        ["rm-b203", "bld-b", "B-203", "Electronics & VLSI Lab B-203", "Block B (AIML & ECE)", "Floor 2", "Electronics Laboratory", "ECE", 40, "Available", "Open Hardware Bench", "Available", 4, "Staff Update", "Open Hardware Bench", "14:30 - 16:30 (EC-404 Analog Lab)", ["Digital Oscilloscopes", "FPGA Kits", "Signal Generators"], ["ESD Benches", "Regulated Power"]],
        ["rm-b205", "bld-b", "B-205", "Communication & IoT Lab B-205", "Block B (AIML & ECE)", "Floor 2", "Electronics Laboratory", "ECE", 36, "Information Unavailable", "Timetable Pending Sync", "Information Unavailable", null, "Information Unavailable", "Live sensor feed not linked", "Check ECE Lab Coordinator", ["ESP32/Arduino Kits", "Spectrum Analyzer"], ["Soldering Stations", "Wi-Fi Testbed"]],
        ["rm-b301", "bld-b", "B-301", "Robotics & Automation Seminar Room B-301", "Block B (AIML & ECE)", "Floor 3", "Seminar Room", "AIML", 70, "Available", "Open Slot", "Available", 0, "Staff Update", "Available for Technical Workshops", "Available Now", ["Ceiling Projector", "Podium"], ["Modular Seating", "AC"]],

        ["rm-c101", "bld-c", "C-101", "Engineering Physics Laboratory C-101", "Block C (Sciences & Core)", "Floor 1", "Physics Laboratory", "Applied Physics", 45, "Scheduled", "Scheduled Practical", "Information Unavailable", null, "Institutional Timetable", "BT-101 Optics & Laser Experiment", "13:30 - 15:30 (Batch B2)", ["Optical Benches", "Spectrometers", "He-Ne Lasers"], ["Darkroom Bay", "Safety Signage"]],
        ["rm-c104", "bld-c", "C-104", "Engineering Chemistry Laboratory C-104", "Block C (Sciences & Core)", "Floor 1", "Chemistry Laboratory", "Applied Chemistry", 45, "Available", "Open Preparation", "Available", 0, "Staff Update", "Open for Batch Preparation", "14:00 - 16:00 (BT-102 Titration)", ["Fume Hoods", "Titration Benches", "pH Meters"], ["Emergency Eyewash", "Safety Shower"]],
        ["rm-c110", "bld-c", "C-110", "Sciences Faculty Room C-110", "Block C (Sciences & Core)", "Floor 1", "Faculty Room", "Applied Sciences", 12, "Available", "Faculty Consultation", "Information Unavailable", null, "Institutional Timetable", "Physics, Chemistry & Math Faculty Desk", "Consultation Hours", ["Faculty Desks"], ["Consultation Area"]],
        ["rm-c201", "bld-c", "C-201", "Electrical Machines Lab C-201", "Block C (Sciences & Core)", "Floor 2", "Electronics Laboratory", "Electrical", 40, "Information Unavailable", "Timetable Pending Sync", "Information Unavailable", null, "Information Unavailable", "Schedule awaiting timetable sync", "Check Electrical Dept", ["DC/AC Machines", "Power Analyzers"], ["Insulated Flooring", "Safety Breaker"]],
        ["rm-c204", "bld-c", "C-204", "Civil Materials & Surveying Lab C-204", "Block C (Sciences & Core)", "Floor 2", "Laboratory", "Civil", 40, "Available", "Open Slot", "Available", 0, "Staff Update", "No active batch", "Available Now", ["Compression Tester", "Total Station", "Theodolites"], ["Sample Curing Tank"]],
        ["rm-c301", "bld-c", "C-301", "First-Year Lecture Hall C-301", "Block C (Sciences & Core)", "Floor 3", "Lecture Hall", "Mathematics", 100, "Occupied", "Scheduled Lecture", "Occupied", 82, "Staff Update", "BT-202 Engineering Mathematics II", "12:00 - 13:00 (BT-203 Physics)", ["Projector", "Dual Whiteboards"], ["Acoustic Panels", "Step Access"]],

        ["rm-d101", "bld-d", "D-101", "CAD & Engineering Graphics Lab D-101", "Block D (Mechanical & CAD)", "Floor 1", "Computer Laboratory", "Mechanical", 60, "Available", "Open Practice", "Available", 0, "Staff Update", "Open CAD Lab Slot", "14:00 - 16:00 (ME-201 Graphics)", ["60 CAD Workstations", "Large-Format Plotter"], ["AutoCAD/SolidWorks Env"]],
        ["rm-d201", "bld-d", "D-201", "Fluid Mechanics & Hydraulics Lab D-201", "Block D (Mechanical & CAD)", "Floor 2", "Laboratory", "Mechanical", 40, "Scheduled", "Scheduled Practical", "Information Unavailable", null, "Institutional Timetable", "ME-404 Fluid Mechanics Batch", "15:00 Onwards", ["Venturi Rig", "Turbine Test Bench"], ["Drainage Bay", "Safety Gear"]],
        ["rm-d301", "bld-d", "D-301", "Mechanical Faculty & Seminar Room D-301", "Block D (Mechanical & CAD)", "Floor 3", "Faculty Room", "Mechanical", 20, "Available", "Faculty Consultation", "Information Unavailable", null, "Institutional Timetable", "Mechanical Faculty Consultation", "Consultation Hours", ["Faculty Desks", "Projector"], ["Meeting Table"]],

        ["rm-wk1", "bld-wk", "WK-101", "Central Mechanical & CNC Workshop", "Workshop Complex", "Ground Floor", "Workshop", "Mechanical", 60, "Scheduled", "Scheduled Practical", "Information Unavailable", null, "Institutional Timetable", "ME-403 Manufacturing Practices", "14:00 - 16:00 (Carpentry/Fitting)", ["Center Lathes", "CNC Trainer", "Welding Bays"], ["First-Aid Box", "Ventilation"]],

        ["rm-lib1", "bld-lib", "LIB-101", "Central Reading Hall (Level 1)", "Central Library", "Floor 1", "Library", "Library", 180, "Information Unavailable", "Open Reading Hours", "Information Unavailable", null, "Information Unavailable", "Live seat counter not connected", "Verify at Circulation Desk", ["OPAC Kiosks", "Reading Lamps"], ["Quiet Zone", "Power Outlets"]],
        ["rm-lib2", "bld-lib", "LIB-201", "Engineering Reference & Digital Section", "Central Library", "Floor 2", "Library", "Library", 110, "Information Unavailable", "Open Reference Hours", "Information Unavailable", null, "Information Unavailable", "Live seat counter not connected", "Verify at Circulation Desk", ["E-Journal Terminals", "Group Study Pods"], ["Wi-Fi", "Reference Stacks"]],

        ["rm-aud1", "bld-aud", "AUD-01", "Main Auditorium Hall", "Auditorium Complex", "Ground Floor", "Auditorium", "Central Events", 450, "Scheduled", "Scheduled Event", "Information Unavailable", null, "Institutional Timetable", "Technical Symposium & Placement Orientation", "17:00 Onwards", ["4K Dual Projection", "Stage Lighting", "Line-Array Audio"], ["450-Seat Acoustic Hall", "Wheelchair Bays"]],
        ["rm-aud2", "bld-aud", "AUD-CR1", "Auditorium Conference Suite", "Auditorium Complex", "Floor 1", "Conference Room", "Central Events", 40, "Available", "Open Slot", "Available", 0, "Staff Update", "Available for Jury & Faculty Panels", "Available Now", ["Boardroom Display", "AV Link"], ["AC", "Green Room Access"]],

        ["rm-rnd1", "bld-rnd", "RND-101", "Innovation & Startup Incubation Pod", "R&D Block", "Floor 1", "Student Activity Space", "Innovation Cell", 35, "Available", "Open Co-Working", "Available", 8, "Staff Update", "Open Project Co-working", "Available Now", ["Prototyping Desks", "3D Printer"], ["High-Speed Wi-Fi"]],
        ["rm-e201", "bld-e", "E-201", "PG Seminar & Colloquium Hall E-201", "Block E (PG Wing)", "Floor 2", "Seminar Room", "Postgraduate", 75, "Information Unavailable", "Timetable Pending Sync", "Information Unavailable", null, "Information Unavailable", "Schedule pending sync", "Check PG Office", ["Projector", "Podium"], ["AC", "Acoustic Walls"]],
        ["rm-tp1", "bld-tp", "TP-101", "Placement Assessment & Interview Suite", "T&P Block", "Floor 1", "Conference Room", "Training & Placement", 80, "Scheduled", "Placement Readiness", "Information Unavailable", null, "Institutional Timetable", "Aptitude Assessment Session", "16:00 Onwards", ["80 Test Nodes", "Interview Cabins"], ["Biometric Check-in", "AC"]],
        ["rm-adm1", "bld-adm", "ADM-01", "Student Window & RGPV Enrollment Desk", "Administrative Block", "Ground Floor", "Administrative Office", "Administration", 25, "Available", "Working Hours", "Information Unavailable", null, "Staff Update", "Enrollment, Bonafide & Exam Form Queries", "Working Hours", ["Service Terminals", "Document Scanner"], ["Waiting Seating"]],
        ["rm-adm2", "bld-adm", "ADM-02", "Examination & Scholarship Cell", "Administrative Block", "Floor 1", "Administrative Office", "Administration", 30, "Scheduled", "Working Hours", "Information Unavailable", null, "Staff Update", "Examination Verification & Scholarship Desk", "Working Hours", ["Verification Terminals"], ["Record Archive"]],
        ["rm-act1", "bld-act", "SAC-101", "Student Activity & Club Commons", "Student Activity Center", "Ground Floor", "Student Activity Space", "Student Welfare", 85, "Available", "Open Commons", "Information Unavailable", null, "Staff Update", "Open for Club Meetings & Peer Study", "Available Now", ["Whiteboards", "Display Screens"], ["Collaborative Tables"]],
        ["rm-cafe1", "bld-cafe", "CAF-01", "Main Campus Canteen Hall", "Canteen Plaza", "Ground Floor", "Common Facility", "Campus Hospitality", 160, "Information Unavailable", "Dining Hours", "Information Unavailable", null, "Information Unavailable", "Live queue telemetry not connected", "Open", ["Serving Counters"], ["Indoor & Courtyard Seating"]],
        ["rm-med1", "bld-med", "MED-01", "Campus First-Aid & Medical Clinic", "Medical Center", "Ground Floor", "Common Facility", "Health & Wellness", 12, "Available", "Working Hours", "Information Unavailable", null, "Staff Update", "Primary First-Aid & Wellness", "Working Hours", ["First-Aid Kit", "BP/Oxygen Monitor"], ["Resting Beds"]],
        ["rm-sprt1", "bld-sprt", "SPT-01", "Indoor Sports Pavilion", "Sports Complex", "Ground Floor", "Common Facility", "Sports", 90, "Available", "Open Athletics", "Information Unavailable", null, "Staff Update", "Open for Student Athletics", "Available Now", ["Badminton Nets", "TT Tables"], ["Changing Rooms"]],
        ["rm-awr1", "bld-a", "A-WR1", "CSE Block Washroom Wing (Floor 1)", "CSE Block (Computer Science & IT Wing)", "Floor 1", "Washroom & Utility", "Common Facility", 10, "Available", "Working Hours", "Information Unavailable", null, "Staff Update", "Open during academic hours", "Working Hours", ["Sanitary Fixtures", "Drinking Water Point"], ["Accessible Stall", "Hand Wash"]],
        ["rm-bwr1", "bld-b", "B-WR1", "ECE Block Washroom Wing (Floor 1)", "ECE Block (Electronics & AIML Wing)", "Floor 1", "Washroom & Utility", "Common Facility", 10, "Available", "Working Hours", "Information Unavailable", null, "Staff Update", "Open during academic hours", "Working Hours", ["Sanitary Fixtures", "Drinking Water Point"], ["Accessible Stall"]],
        ["rm-lwr1", "bld-lib", "LIB-WR1", "Central Library Restroom & Water Bay", "Central Knowledge Library", "Ground Floor", "Washroom & Utility", "Common Facility", 8, "Available", "Library Hours", "Information Unavailable", null, "Staff Update", "Open during library hours", "Library Hours", ["Sanitary Fixtures", "RO Water Cooler"], ["Accessible Stall"]],
        ["rm-hst1", "bld-hst1", "HST1-101", "Boys Hostel Study & Common Hall", "Hostel (Boys)", "Ground Floor", "Student Activity Space", "Hostel Administration", 60, "Available", "Open for Residents", "Information Unavailable", null, "Staff Update", "Hostel study & recreation hall", "Open", ["Study Desks", "Wi-Fi Access Points"], ["Warden Office Nearby", "Drinking Water"]],
        ["rm-hst2", "bld-hst2", "HST2-101", "Girls Hostel Reading & Mess Annex", "Hostel (Girls)", "Ground Floor", "Student Activity Space", "Hostel Administration", 60, "Available", "Open for Residents", "Information Unavailable", null, "Staff Update", "Hostel reading room & mess annex", "Open", ["Reading Tables", "Wi-Fi Access Points"], ["Warden Supervision", "Visitor Lounge"]]
    ];

    const insertRoom = db.prepare(`
        INSERT INTO campus_rooms (
            id, building_id, code, name, block, floor, room_type, department, capacity, status,
            timetable_status, live_occupancy_status, occupancy_count, data_source, current_schedule,
            next_available_slot, equipment_json, facilities_json, operating_hours, purpose, verification_status,
            map_x, map_y, updated_by, updated_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 50, 50, 'Institutional Directory', ?)
    `);
    for (const r of rooms) {
        const verStatus = r[13] === "Information Unavailable" ? "Information not yet updated" : "Estimated";
        insertRoom.run(
            r[0], r[1], r[2], r[3], r[4], r[5], r[6], r[7], r[8], r[9],
            r[10], r[11], r[12], r[13], r[14], r[15], JSON.stringify(r[16]), JSON.stringify(r[17]),
            "Information not yet updated", `${r[6]} — ${r[7]}`, verStatus, now
        );
    }

    // 4. Expand Smart Library Catalogue (34 Titles across all requested subjects)
    const books = [
        ["bk-01", "LIB-PRG-101", "Python Crash Course", "Eric Matthes", "978-1718502703", "Python", "CSE", "3rd Ed.", 6, 4, "Available", "Central Library", "Floor 2", "S-01", "R-01", "Hands-on, project-based introduction to Python programming."],
        ["bk-02", "LIB-PRG-102", "Fluent Python", "Luciano Ramalho", "978-1492056355", "Python", "AIML", "2nd Ed.", 4, 2, "Available", "Central Library", "Floor 2", "S-01", "R-02", "Clear, concise guide to idiomatic Python 3 features and concurrency."],
        ["bk-03", "LIB-PRG-105", "Effective Java", "Joshua Bloch", "978-0134685991", "Java", "CSE", "3rd Ed.", 5, 3, "Available", "Central Library", "Floor 2", "S-02", "R-01", "Best practices and design patterns for the Java platform."],
        ["bk-04", "LIB-PRG-108", "Head First Java", "Kathy Sierra, Bert Bates", "978-1491910771", "Java", "IT", "3rd Ed.", 6, 4, "Available", "Central Library", "Floor 2", "S-02", "R-02", "Visual, brain-friendly guide to object-oriented Java programming."],
        ["bk-05", "LIB-PRG-112", "The C Programming Language", "Brian W. Kernighan, Dennis M. Ritchie", "978-0131103627", "C Programming", "All Branches", "2nd Ed.", 10, 6, "Available", "Central Library", "Floor 1", "S-03", "R-01", "Classic authoritative reference on ANSI C programming."],
        ["bk-06", "LIB-PRG-115", "Let Us C", "Yashavant Kanetkar", "978-9389845686", "C Programming", "All Branches", "18th Ed.", 12, 8, "Available", "Central Library", "Floor 1", "S-03", "R-02", "Widely used undergraduate C programming problem-solving book."],
        ["bk-07", "LIB-PRG-120", "Programming: Principles and Practice Using C++", "Bjarne Stroustrup", "978-0321992789", "C++", "CSE", "2nd Ed.", 5, 3, "Available", "Central Library", "Floor 2", "S-04", "R-01", "Modern C++ fundamentals by the creator of C++."],
        ["bk-08", "LIB-DSA-130", "Data Structures and Algorithms Made Easy", "Narasimha Karumanchi", "978-8193245279", "Data Structures", "CSE", "5th Ed.", 8, 5, "Available", "Central Library", "Floor 2", "S-05", "R-01", "Interview and exam-focused coverage of data structures and complexity."],
        ["bk-09", "LIB-DSA-134", "Introduction to Algorithms (CLRS)", "Thomas H. Cormen, Charles E. Leiserson", "978-0262046305", "Algorithms", "CSE", "4th Ed.", 6, 4, "Available", "Central Library", "Floor 2", "S-05", "R-03", "Comprehensive textbook on algorithm design, graphs, and dynamic programming."],
        ["bk-10", "LIB-AI-201", "Artificial Intelligence: A Modern Approach", "Stuart Russell, Peter Norvig", "978-0134610993", "Artificial Intelligence", "AIML", "4th Ed.", 5, 3, "Available", "Central Library", "Floor 2", "S-06", "R-01", "Standard text covering search, reasoning, planning, and intelligent agents."],
        ["bk-11", "LIB-ML-205", "Hands-On Machine Learning with Scikit-Learn & TensorFlow", "Aurélien Géron", "978-1098125974", "Machine Learning", "AIML", "3rd Ed.", 4, 2, "Available", "Central Library", "Floor 2", "S-06", "R-02", "Practical machine learning and deep neural networks."],
        ["bk-12", "LIB-ML-209", "Pattern Recognition and Machine Learning", "Christopher M. Bishop", "978-0387310732", "Machine Learning", "AIML", "1st Ed.", 3, 2, "Available", "Central Library", "Floor 2", "S-06", "R-03", "Bayesian methods, graphical models, and statistical learning theory."],
        ["bk-13", "LIB-CN-220", "Computer Networking: A Top-Down Approach", "James F. Kurose, Keith W. Ross", "978-0136681557", "Computer Networks", "IT", "8th Ed.", 7, 4, "Available", "Central Library", "Floor 2", "S-07", "R-01", "Application-to-physical layer guide to modern internet protocols."],
        ["bk-14", "LIB-CN-224", "Data Communications and Networking", "Behrouz A. Forouzan", "978-0073376226", "Computer Networks", "CSE", "5th Ed.", 8, 5, "Available", "Central Library", "Floor 2", "S-07", "R-02", "Protocol architecture, error control, routing, and TCP/IP."],
        ["bk-15", "LIB-OS-230", "Operating System Concepts", "Abraham Silberschatz, Peter Galvin", "978-1119800361", "Operating Systems", "CSE", "10th Ed.", 8, 5, "Available", "Central Library", "Floor 2", "S-08", "R-01", "Processes, deadlocks, memory management, and file systems."],
        ["bk-16", "LIB-DB-240", "Database System Concepts", "Henry F. Korth, S. Sudarshan", "978-0078022159", "Database Management", "IT", "7th Ed.", 7, 0, "Checked Out", "Central Library", "Floor 2", "S-09", "R-01", "Relational algebra, SQL, normalization, and transactions."],
        ["bk-17", "LIB-DB-244", "Designing Data-Intensive Applications", "Martin Kleppmann", "978-1449373320", "Database Management", "CSE", "1st Ed.", 4, 2, "Available", "Central Library", "Floor 2", "S-09", "R-02", "Distributed storage engines, replication, and stream processing."],
        ["bk-18", "LIB-SEC-250", "Cryptography and Network Security", "William Stallings", "978-0134444284", "Cybersecurity", "IT", "8th Ed.", 5, 3, "Available", "Central Library", "Floor 2", "S-10", "R-01", "Symmetric/public-key cryptography, TLS, authentication, and network defense."],
        ["bk-19", "LIB-SEC-255", "The Web Application Hacker's Handbook", "Dafydd Stuttard, Marcus Pinto", "978-1118026472", "Cybersecurity", "CSE", "2nd Ed.", 3, 2, "Available", "Central Library", "Floor 2", "S-10", "R-02", "Finding and securing web application security flaws."],
        ["bk-20", "LIB-WEB-260", "Eloquent JavaScript", "Marijn Haverbeke", "978-1718504103", "Web Development", "IT", "4th Ed.", 5, 4, "Available", "Central Library", "Floor 2", "S-11", "R-01", "Modern JavaScript, browser DOM, async programming, and Node.js."],
        ["bk-21", "LIB-WEB-264", "Learning Web Design", "Jennifer Niederst Robbins", "978-1491960202", "Web Development", "CSE", "5th Ed.", 4, 3, "Available", "Central Library", "Floor 2", "S-11", "R-02", "HTML5, responsive CSS, SVG, and accessible frontend fundamentals."],
        ["bk-22", "LIB-MA-301", "Higher Engineering Mathematics", "B.S. Grewal", "978-8193328491", "Engineering Mathematics", "All Branches", "44th Ed.", 15, 9, "Available", "Central Library", "Floor 1", "S-01", "R-01", "Calculus, matrices, Laplace/Fourier transforms, and probability for RGPV curricula."],
        ["bk-23", "LIB-MA-305", "Advanced Engineering Mathematics", "Erwin Kreyszig", "978-0470458365", "Engineering Mathematics", "All Branches", "10th Ed.", 8, 5, "Available", "Central Library", "Floor 1", "S-01", "R-03", "Differential equations, linear algebra, complex analysis, and PDEs."],
        ["bk-24", "LIB-PH-310", "Concepts of Modern Physics", "Arthur Beiser", "978-0070495531", "Physics", "All Branches", "6th Ed.", 7, 5, "Available", "Central Library", "Floor 1", "S-04", "R-01", "Quantum mechanics, lasers, optics, and semiconductor physics."],
        ["bk-25", "LIB-CH-320", "Engineering Chemistry", "Jain & Jain", "978-9352160006", "Chemistry", "All Branches", "16th Ed.", 10, 7, "Available", "Central Library", "Floor 1", "S-05", "R-01", "Water treatment, polymers, electrochemistry, and spectroscopy."],
        ["bk-26", "LIB-EC-401", "The Art of Electronics", "Paul Horowitz, Winfield Hill", "978-0521809269", "Electronics", "ECE", "3rd Ed.", 4, 2, "Available", "Central Library", "Floor 3", "S-01", "R-01", "Analog and digital circuit design and practical instrumentation."],
        ["bk-27", "LIB-EC-405", "Microelectronic Circuits", "Adel S. Sedra, Kenneth C. Smith", "978-0190853464", "Electronics", "ECE", "8th Ed.", 6, 4, "Available", "Central Library", "Floor 3", "S-01", "R-03", "MOSFETs, BJTs, op-amps, and integrated circuit analysis."],
        ["bk-28", "LIB-EE-420", "Electric Machinery", "A.E. Fitzgerald, Charles Kingsley", "978-0073380469", "Electrical Engineering", "Electrical", "7th Ed.", 6, 4, "Available", "Central Library", "Floor 3", "S-03", "R-01", "Transformers, induction machines, synchronous generators, and drives."],
        ["bk-29", "LIB-ME-440", "Shigley's Mechanical Engineering Design", "Richard G. Budynas, J. Keith Nisbett", "978-0073398204", "Mechanical Engineering", "Mechanical", "11th Ed.", 6, 4, "Available", "Central Library", "Floor 3", "S-05", "R-01", "Stress, fatigue, shafts, bearings, and mechanical systems."],
        ["bk-30", "LIB-CE-460", "Theory of Structures", "S. Ramamrutham", "978-9387901223", "Civil Engineering", "Civil", "9th Ed.", 5, 3, "Available", "Central Library", "Floor 3", "S-07", "R-01", "Structural analysis of beams, trusses, arches, and frames."],
        ["bk-31", "LIB-CM-501", "Technical Communication: Principles and Practice", "Meenakshi Raman, Sangeeta Sharma", "978-0199457496", "Communication Skills", "All Branches", "3rd Ed.", 7, 5, "Available", "Central Library", "Floor 1", "S-08", "R-01", "Technical writing, presentations, group discussions, and interviews."],
        ["bk-32", "LIB-AP-510", "Quantitative Aptitude for Competitive Examinations", "R.S. Aggarwal", "978-9352534029", "Aptitude", "All Branches", "Revised Ed.", 12, 7, "Available", "Central Library", "Floor 1", "S-09", "R-01", "Aptitude problems for placement drives and competitive exams."],
        ["bk-33", "LIB-EX-520", "GATE Computer Science & IT Chapterwise Solved Papers", "Made Easy Editorial", "978-9388137645", "Competitive Examinations", "CSE", "Latest Ed.", 6, 3, "Available", "Central Library", "Floor 2", "S-12", "R-01", "Topic-wise GATE CSE/IT solved questions with explanations."],
        ["bk-34", "LIB-GN-601", "Clean Architecture", "Robert C. Martin", "978-0134494166", "General Reading", "CSE", "1st Ed.", 4, 3, "Available", "Central Library", "Floor 2", "S-12", "R-03", "Software craftsmanship and modular enterprise system boundaries."],
        ["bk-35", "LIB-GN-605", "Deep Work: Rules for Focused Success", "Cal Newport", "978-1455586691", "General Reading", "All Branches", "1st Ed.", 5, 4, "Available", "Central Library", "Floor 1", "S-10", "R-02", "Strategies for deep technical focus and academic productivity."]
    ];

    const insertBook = db.prepare(`
        INSERT INTO library_books (
            id, book_code, title, author, isbn, subject, branch, edition,
            total_copies, available_copies, availability_status, block, floor,
            shelf_no, rack_no, data_source, description, created_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'Catalogue Record', ?, ?)
    `);
    for (const b of books) {
        insertBook.run(...b, now);
    }

    // Book loans are created dynamically when registered students request or borrow books.

    // 5. Expand Noticeboard (JNCT, LNCT Group, RGPV — strictly honest sourcing, zero fabricated dates/results)
    const notices = [
        ["not-rgpv-01", "RGPV Official Portal & Examination Form Notice Verification", "Examination Forms", "RGPV", "All", "Urgent", "RGPV Official Portal Reference", "https://www.rgpv.ac.in", 1, 1, "2026-12-08", "All Branches", "Students must check examination form opening windows, late-fee slabs, and enrollment status exclusively on the official Rajiv Gandhi Proudyogiki Vishwavidyalaya (RGPV) portal before taking action. CampusFlow AI awaits live institutional feed synchronization for automated form alerts."],
        ["not-rgpv-02", "RGPV Enrollment & Registration Status Check Guidelines", "Enrollment", "RGPV", "Semester 1-2", "High", "RGPV Official Portal Reference", "https://www.rgpv.ac.in", 1, 0, "2026-12-07", "First Year", "Newly admitted students should verify their RGPV enrollment number, branch code, and photo/spelling accuracy through the Student Section and official RGPV student login. Report discrepancies immediately to the Administrative Block Student Counter (ADM-01)."],
        ["not-rgpv-03", "RGPV Results & Revaluation Portal Advisory", "Results", "RGPV", "All", "Normal", "RGPV Official Portal Reference", "https://www.rgpv.ac.in", 1, 0, "2026-12-06", "All Branches", "Official semester results and revaluation windows are published solely on the RGPV university portal. CampusFlow AI does not fabricate or mirror unverified result links; use the verified source link attached to check authentic university announcements."],
        ["not-jnct-01", "JNCT Academic Calendar & Attendance Compliance Notice", "Attendance", "JNCT", "All", "High", "Awaiting Official Institutional Feed", "", 0, 1, "2026-12-08", "Academic Cell", "Students are advised to monitor departmental attendance registers and complete pending laboratory practical files prior to internal assessment verification. Exact cut-off dates are confirmed by individual department coordinators on official notice boards."],
        ["not-jnct-02", "JNCT Internal Assessment & Practical Examination Readiness", "Practical Exams", "JNCT", "Semester 3-4", "High", "Awaiting Official Institutional Feed", "", 0, 0, "2026-12-07", "CSE / IT / ECE", "Practical lab assessments and viva-voce schedules are coordinated in Block A Computer Labs (A-201, A-202) and Block B Labs (B-201, B-203). Carry certified lab manuals and valid student ID cards."],
        ["not-lnct-01", "LNCT Group Training & Placement Drive Readiness Guidelines", "Placement Drives", "LNCT Group", "Semester 5-6", "High", "Awaiting Official Institutional Feed", "", 0, 0, "2026-12-06", "Training & Placement", "Pre-final and final-year students preparing for LNCT Group / campus recruitment drives should keep updated resumes, academic transcripts, and coding profiles ready. Official company-specific drive dates and eligibility lists are released through the Training & Placement Office (ADM-02)."],
        ["not-lnct-02", "LNCT Group Technical Innovation & Project Workshop Series", "Workshops", "LNCT Group", "All", "Normal", "Awaiting Official Institutional Feed", "", 0, 0, "2026-12-05", "Innovation Cell", "Students interested in AI, IoT, and full-stack prototyping workshops can follow club announcements inside CampusFlow AI or contact their respective departmental coordinator for verified registration links."],
        ["not-sch-01", "State & Institutional Scholarship Document Checklist", "Scholarships", "Campus", "All", "Normal", "Awaiting Official Institutional Feed", "", 0, 0, "2026-12-05", "Student Welfare", "Eligible students applying for state post-matric or merit scholarships should keep income certificates, caste/domicile documents (as applicable), fee receipts, and bank passbook copies verified at the Administrative Block Scholarship Desk."],
        ["not-asn-01", "Mid-Semester Assignment & Minor Project Submission Format", "Assignments", "JNCT", "Semester 3-4", "Normal", "Awaiting Official Institutional Feed", "", 0, 0, "2026-12-04", "CSE & AIML", "Ensure all theory assignments and minor project synopses follow the departmental cover-page format and include student enrollment numbers and subject codes before submission to subject faculty."],
        ["not-hol-01", "Academic Calendar & Institutional Holiday Schedule Notice", "Holidays", "Campus", "All", "Normal", "Awaiting Official Institutional Feed", "", 0, 0, "2026-12-03", "Administration", "Official gazetted and institutional holidays follow the university and college academic calendar issued at the start of each semester. Always check administrative circulars before planning travel."],
        ["not-int-01", "Summer Internship & Industrial Training NOC Procedure", "Internships", "Campus", "Semester 5-6", "Normal", "Awaiting Official Institutional Feed", "", 0, 0, "2026-12-02", "Training & Placement", "Students securing external technical internships must obtain an official No Objection Certificate (NOC) endorsed by their Head of Department and the Training & Placement Office."],
        ["not-fest-01", "Annual Technical Festival & Project Expo Call for Abstracts", "Technical Festivals", "Campus", "All", "Normal", "Awaiting Official Institutional Feed", "", 0, 0, "2026-12-01", "Student Activity Center", "Student teams planning software, robotics, or civil/mechanical models for the upcoming technical festival can collaborate through the Community Project Showcase and Student Activity Center (SAC-101)."]
    ];

    const insertNotice = db.prepare(`
        INSERT INTO notices (
            id, title, category, institution, semester, priority, source_label, source_url,
            is_verified, is_pinned, published_date, department, body, created_by, created_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, NULL, ?)
    `);
    for (const n of notices) {
        insertNotice.run(...n, now);
    }

    // 6. Expand Community Discussions & Student FAQs (10 Rich Threads)
    const posts = [
        ["post-101", "CSE Help", "CSE", "Semester 4", "Data Structures & Algorithms", "Question", "Best approach to master Dynamic Programming for ADA & placements?", "I am practicing DP patterns (knapsack, LIS, matrix chain) for CS-402 and coding tests. Which structured problem ladders or visualization techniques worked best for you?", ["DSA", "Algorithms", "Sem4", "CSE"]],
        ["post-102", "Project Collaboration", "ECE", "Semester 6", "Embedded & IoT", "Project Showcase", "Showcase: Privacy-Preserving Ultrasonic + IR Classroom Occupancy Counter", "Built an ESP32 bi-directional doorway counter prototype in Lab B-203 that sends only aggregated headcount webhooks (zero cameras, zero student tracking) for Smart Campus integration.", ["IoT", "ESP32", "Hardware", "Privacy"]],
        ["post-103", "Engineering Mathematics", "All", "Semester 2", "Engineering Mathematics", "Question", "How to approach Laplace Transforms & Differential Equations in RGPV exams?", "First-year and second-year students often struggle with inverse Laplace partial fractions. Let's compile clear step-by-step solved examples and standard formula sheets here.", ["Maths", "Laplace", "RGPV", "ExamPrep"]],
        ["post-104", "RGPV Updates", "All", "All", "Enrollment & Forms", "Discussion", "FAQ: What to check if RGPV enrollment or exam form payment shows 'Pending'?", "If your exam form fee is debited from your bank but portal status shows pending: wait 24 hours for bank reconciliation, save your transaction reference/UTR number, and verify with the Student Counter (ADM-01) before paying twice.", ["RGPV", "ExamForm", "PaymentFAQ", "Enrollment"]],
        ["post-105", "Campus Life", "All", "All", "Library & Labs", "Discussion", "FAQ: How do book requests, shelf lookup, and due-date reminders work?", "Search any textbook in Smart Library to see exact Block, Floor, Shelf, and Rack numbers. Click 'Request Book' to place a reservation, then visit the Central Library issue desk with your student ID.", ["Library", "Books", "CampusLife"]],
        ["post-106", "Placements", "CSE", "Semester 6", "Placement Prep", "Resource", "Placement Roadmap: Aptitude, Core CS (OS/DBMS/CN) & Coding Checklist", "Start with 30 minutes of Quantitative Aptitude daily (see R.S. Aggarwal in Floor 1 Shelf S-09), pair it with OS/DBMS/CN fundamentals, and challenge friends in the MCQ Quiz Arena!", ["Placements", "Aptitude", "DBMS", "OS"]],
        ["post-107", "Programming", "IT", "Semester 4", "Web & Python", "Question", "Practical file & laboratory viva preparation tips for Java and DBMS labs", "Always understand why each SQL join or Java exception handler behaves the way it does rather than memorizing syntax. Keep clean input/output screenshots in your practical record.", ["Practical", "Viva", "Java", "DBMS"]],
        ["post-108", "Campus Life", "All", "All", "Scholarships & Hostel", "Discussion", "FAQ: Common documents needed for scholarship & hostel verification queries", "Keep digital + photocopied sets of admission slip, fee receipt, previous marksheet, domicile/income certificates (if applicable), and Aadhaar-linked bank details ready during verification windows.", ["Scholarship", "Hostel", "Documents"]]
    ];

    const insertPost = db.prepare(`
        INSERT INTO community_posts (
            id, author_id, author_label, group_scope, branch, semester, subject, post_type, title, body, tags_json, created_at
        ) VALUES (?, NULL, 'Campus Knowledge Base', ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `);
    for (const p of posts) {
        insertPost.run(p[0], p[1], p[2], p[3], p[4], p[5], p[6], p[7], JSON.stringify(p[8]), now);
    }

    db.prepare(`
        INSERT INTO community_comments (id, post_id, author_id, author_label, body, created_at)
        VALUES
        ('cmt-1', 'post-101', NULL, 'Campus Knowledge Base', 'Start with memoization on recursion trees before converting to bottom-up DP tables. Practice standard knapsack and LIS transitions step by step.', ?),
        ('cmt-2', 'post-104', NULL, 'Campus Knowledge Base', 'Never make a duplicate payment before checking bank settlement and confirming at the Administrative Block student counter.', ?)
    `).run(now, now);

    // 7. Seed Expanded 26-Subject Engineering Question Bank & Achievements Catalog
    const insertMcq = db.prepare(`
        INSERT OR REPLACE INTO mcq_questions (
            id, branch_category, difficulty, question_type, topic, semester, branch,
            question_text, options_json, correct_index, acceptable_answers_json,
            explanation, is_daily, created_by, created_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, NULL, ?)
    `);
    ENGINEERING_QUESTIONS.forEach((q, idx) => {
        insertMcq.run(
            `mcq-${String(idx + 1).padStart(3, "0")}`,
            q[0],
            q[1],
            q[2],
            q[3],
            q[4],
            q[5],
            q[6],
            JSON.stringify(q[7]),
            q[8],
            JSON.stringify(q[9]),
            q[10],
            q[11],
            now
        );
    });

    const insertAch = db.prepare(`
        INSERT OR REPLACE INTO achievements (id, code, title, description, icon, credit_bonus, category)
        VALUES (?, ?, ?, ?, ?, ?, ?)
    `);
    for (const a of ACHIEVEMENTS_CATALOG) {
        insertAch.run(...a);
    }

    // 8. Expand Clubs & Student Organizations (14 Clubs)
    const clubs = [
        ["club-code", "CodeForge Coding Club", "Coding & Programming", "Peer competitive programming, DSA study jams, and open-source sprints.", "Build strong algorithmic thinking and coding interview readiness.", "Weekly CP contests, code reviews, Git workshops.", "Open to all branches", "Hosted inter-college coding sprint with 180+ participants", null, "Student Lead (Roster Open)", "Vice President (Roster Open)", "Secretary (Roster Open)", "Coordinator Desk (SAC-101)", "Faculty Coordinator (CSE)", "SAC-101 / In-app Club Desk"],
        ["club-aiml", "NeuralCraft AI & ML Club", "AI & Machine Learning", "Applied machine learning, LLM engineering, and computer vision projects.", "Bridge ML theory with deployable campus applications.", "Paper reading circles, Kaggle sprints, Gemini API labs.", "All students interested in Python & ML", "Built campus notice summarizer & study assistant workflows", null, "Student Lead (Roster Open)", "Vice President (Roster Open)", "Secretary (Roster Open)", "Coordinator Desk (Block B)", "CSE/AIML Faculty Desk", "Block B Lab B-201"],
        ["club-robo", "Autonomous Robotics Society", "Robotics & Electronics", "Autonomous bots, embedded systems, IoT telemetry, and hardware prototyping.", "Design practical robotics and smart sensor systems.", "Line follower builds, ESP32 sensor calibration, drone basics.", "Open to ECE, EE, ME, CSE & IT", "Constructed privacy-preserving doorway occupancy prototype", null, "Student Lead (Roster Open)", "Vice President (Roster Open)", "Secretary (Roster Open)", "Coordinator Desk (B-203)", "ECE Faculty Desk", "Block B Lab B-203"],
        ["club-sec", "CyberShield Security Guild", "Cybersecurity", "Ethical hacking, CTF competitions, network defense, and secure coding.", "Promote defensive security literacy across student builders.", "Weekend CTF challenges, OWASP labs, Linux hardening.", "All branches", "Organized campus cybersecurity awareness clinic", null, "Student Lead (Roster Open)", "Vice President (Roster Open)", "Secretary (Roster Open)", "Coordinator Desk (A-301)", "IT Faculty Desk", "Block A Lab A-301"],
        ["club-elec", "VoltSpark Electronics & IoT Forum", "Electronics", "PCB design, microcontroller interfacing, and energy-efficient circuits.", "Empower students with hands-on circuit troubleshooting.", "Soldering bootcamps, KiCad PCB workshops.", "Open to all years", "Designed modular lab power monitor boards", null, "Student Lead (Roster Open)", "Vice President (Roster Open)", "Secretary (Roster Open)", "Coordinator Desk (B-205)", "ECE Faculty Desk", "Block B Lab B-205"],
        ["club-ecell", "E-Cell & Startup Innovation Hub", "Innovation & Entrepreneurship", "Startup ideation, MVP validation, pitch decks, and founder talks.", "Cultivate student entrepreneurship and problem-solving.", "Ideathons, pitch clinics, investor-style review panels.", "All undergraduate students", "Mentored 12 student product prototypes", null, "Student Lead (Roster Open)", "Vice President (Roster Open)", "Secretary (Roster Open)", "Coordinator Desk (SAC-101)", "Management & CSE Desk", "SAC-101 Incubation Pod"],
        ["club-cult", "Aarohan Cultural & Music Collective", "Cultural, Music & Dance", "Vocal, instrumental, classical & contemporary dance, and stage arts.", "Celebrate artistic expression and campus cultural vibrancy.", "Acoustic evenings, annual cultural fest showcases, jam sessions.", "Open auditions each semester", "Headlined annual campus cultural night", null, "Student Lead (Roster Open)", "Vice President (Roster Open)", "Secretary (Roster Open)", "Coordinator Desk (Auditorium)", "Cultural Coordinator Desk", "Main Auditorium Foyer"],
        ["club-photo", "LensCraft Photography & Filmmaking Guild", "Photography & Filmmaking", "Event coverage, short films, cinematography, and visual editing.", "Capture campus milestones and mentor visual storytellers.", "Photo walks, short-film sprints, Lightroom workshops.", "Open to phone and DSLR creators", "Produced campus orientation short documentary", null, "Student Lead (Roster Open)", "Vice President (Roster Open)", "Secretary (Roster Open)", "Coordinator Desk (SAC-101)", "Student Welfare Desk", "SAC-101 Media Bay"],
        ["club-lit", "VoxPop Literary & Debate Society", "Literary & Debate", "Parliamentary debates, MUNs, technical blogging, and public speaking.", "Sharpen structured argumentation and communication skills.", "Weekly extempore, Model UN prep, campus newsletter.", "Open to all branches", "Hosted inter-collegiate debate championship", null, "Student Lead (Roster Open)", "Vice President (Roster Open)", "Secretary (Roster Open)", "Coordinator Desk (A-304)", "Humanities Faculty Desk", "Block A Seminar A-304"],
        ["club-design", "PixelForge UI/UX & Design Club", "Design", "Product design, Figma systems, 3D motion graphics, and accessibility.", "Elevate usability and visual craft in student projects.", "Design critiques, 3D UI jams, branding workshops.", "Open to designers & developers", "Redesigned student club event posters & kits", null, "Student Lead (Roster Open)", "Vice President (Roster Open)", "Secretary (Roster Open)", "Coordinator Desk (SAC-101)", "CSE Faculty Desk", "SAC-101"],
        ["club-game", "Nexus Esports & GameDev Community", "Gaming & GameDev", "Game engine development (Unity/Godot) and structured campus esports.", "Combine graphics programming with healthy competitive gaming.", "Game jams, chess & strategy brackets, shader talks.", "Open to all students", "Ran 48-hour campus game jam", null, "Student Lead (Roster Open)", "Vice President (Roster Open)", "Secretary (Roster Open)", "Coordinator Desk (SAC-101)", "Student Activity Desk", "SAC-101"],
        ["club-sports", "Apex Sports & Athletics Union", "Sports", "Badminton, basketball, cricket, chess, athletics, and fitness.", "Promote physical fitness, teamwork, and sportsmanship.", "Inter-branch tournaments, evening court sessions.", "All enrolled students", "Organized inter-department sports league", null, "Student Lead (Roster Open)", "Vice President (Roster Open)", "Secretary (Roster Open)", "Coordinator Desk (SPT-01)", "Sports Officer Desk", "Sports Complex SPT-01"],
        ["club-nss", "SevaConnect Social Service & NSS Wing", "Social Service", "Blood donation awareness, digital literacy drives, and campus eco-cleanups.", "Engage engineering students in meaningful community service.", "Tree plantation drives, rural school tech camps.", "Open to all volunteers", "Completed campus green-walkway initiative", null, "Student Lead (Roster Open)", "Vice President (Roster Open)", "Secretary (Roster Open)", "Coordinator Desk (ADM)", "NSS Programme Officer Desk", "Admin Block Student Desk"]
    ];

    const insertClub = db.prepare(`
        INSERT INTO clubs (
            id, name, category, description, objectives, activities, eligibility, achievements,
            leader_user_id, president_name, vice_president_name, secretary_name, student_coordinator,
            faculty_coordinator, contact_method, data_source, created_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'Institutional Directory', ?)
    `);
    for (const c of clubs) {
        insertClub.run(...c, now);
    }

    db.prepare(`
        INSERT INTO club_events (id, club_id, title, event_date, venue, description, created_by, created_at)
        VALUES
        ('ce-1', 'club-code', 'DSA & Gemini API Builders Workshop', '2026-12-14', 'Block A Lab A-202', 'Hands-on session building reliable AI-assisted student tools.', NULL, ?),
        ('ce-2', 'club-robo', 'ESP32 Sensor & Telemetry Calibration Clinic', '2026-12-17', 'Block B Lab B-203', 'Privacy-preserving occupancy counting and hardware interfacing.', NULL, ?),
        ('ce-3', 'club-ecell', 'Campus Startup MVP Pitch Review', '2026-12-20', 'Main Auditorium Suite', 'Student founders present product pitches to peer mentors.', NULL, ?)
    `).run(now, now, now);

    // 9. Expand Faculty Details (162 Faculty Profiles across all departments)
    ensureExpandedFacultyRoster(db, now);

    // 10. Seed Classroom Attendance Sessions, Canteen Directory & Weekly Timetable (All unverified details marked "Information not yet updated")
    const classSessions = [
        ["cls-cs402", "CS-402", "Analysis & Design of Algorithms", "A-101", "CSE", "CSE Faculty Coordinator — Systems & Databases", "Institutional Timetable (Sync Pending)", "Estimated"],
        ["cls-cs404", "CS-404", "Object Oriented Programming Lab", "A-201", "CSE", "CSE Faculty Advisor — Algorithms & Web Tech", "Institutional Timetable (Sync Pending)", "Estimated"],
        ["cls-it405", "IT-405", "Web & Cloud Engineering Lab", "A-202", "IT", "IT Faculty Lead — Networks & Cybersecurity", "Institutional Timetable (Sync Pending)", "Estimated"],
        ["cls-al602", "AL-602", "Deep Learning Practical", "B-201", "AIML", "AIML Faculty Lead — Machine Learning & NLP", "Institutional Timetable (Sync Pending)", "Estimated"],
        ["cls-ec601", "EC-601", "Digital Signal Processing", "B-101", "ECE", "ECE Faculty Advisor — Signal Processing", "Institutional Timetable (Sync Pending)", "Estimated"],
        ["cls-bt202", "BT-202", "Engineering Mathematics II", "C-301", "Mathematics", "Engineering Mathematics Faculty Coordinator", "Institutional Timetable (Sync Pending)", "Estimated"]
    ];
    const insCls = db.prepare(`
        INSERT OR IGNORE INTO class_sessions (
            id, course_code, class_name, room_code, department, faculty_name, schedule_slot, verification_status, created_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
    `);
    for (const cs of classSessions) {
        insCls.run(...cs, now);
    }

    db.prepare(`
        INSERT OR IGNORE INTO canteen_info (
            id, canteen_name, opening_hours, closing_hours, contact_info, location_note, verification_status, updated_by, updated_at
        ) VALUES (
            'main-canteen', 'JNCT Canteen & Food Court', 'Information not yet updated', 'Information not yet updated',
            'Information not yet updated', 'Cafeteria / Food Court (South Campus Center, JNCT College)', 'Information not yet updated', 'System', ?
        )
    `).run(now);

    ensureDetailedCanteenCatalog(db, now);
    ensureFacultyOnlyTimetable(db);

    db.prepare("INSERT OR REPLACE INTO system_meta (key, value) VALUES ('seed_version', 'v8')").run();
}
