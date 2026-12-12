import fs from "fs";
import path from "path";
import { DatabaseSync } from "node:sqlite";
import { ENV } from "../config/env.js";

let dbInstance = null;

export function getDb() {
    if (dbInstance) return dbInstance;

    const dir = path.dirname(ENV.DB_PATH);
    fs.mkdirSync(dir, { recursive: true });

    const db = new DatabaseSync(ENV.DB_PATH);
    db.exec("PRAGMA journal_mode = WAL;");
    db.exec("PRAGMA foreign_keys = ON;");

    initSchema(db);
    dbInstance = db;
    return db;
}

export function resetDbConnection() {
    if (!dbInstance) return;
    try {
        dbInstance.close();
    } catch {
        // Ignore close errors during blob refresh
    }
    dbInstance = null;
}

function ensureColumn(db, table, column, definition) {
    const cols = db.prepare(`PRAGMA table_info(${table})`).all();
    if (!cols.some((c) => c.name === column)) {
        db.exec(`ALTER TABLE ${table} ADD COLUMN ${column} ${definition};`);
    }
}

function initSchema(db) {
    db.exec(`
        CREATE TABLE IF NOT EXISTS system_meta (
            key TEXT PRIMARY KEY,
            value TEXT NOT NULL
        );

        CREATE TABLE IF NOT EXISTS users (
            id TEXT PRIMARY KEY,
            role TEXT NOT NULL DEFAULT 'student',
            full_name TEXT NOT NULL,
            email TEXT NOT NULL UNIQUE,
            email_verified INTEGER NOT NULL DEFAULT 0,
            phone TEXT UNIQUE,
            phone_verified INTEGER NOT NULL DEFAULT 0,
            google_id TEXT UNIQUE,
            auth_provider TEXT NOT NULL DEFAULT 'email',
            password_hash TEXT,
            student_id TEXT UNIQUE,
            college_name TEXT DEFAULT 'CampusFlow Affiliated Institute',
            department TEXT NOT NULL DEFAULT 'CSE',
            academic_year TEXT DEFAULT '2nd Year',
            semester TEXT DEFAULT 'Semester 4',
            section TEXT DEFAULT 'A',
            admission_year TEXT DEFAULT '2024',
            skills_json TEXT NOT NULL DEFAULT '[]',
            hobbies TEXT DEFAULT '',
            interests TEXT DEFAULT '',
            career_goal TEXT DEFAULT '',
            clubs_interest_json TEXT NOT NULL DEFAULT '[]',
            avatar_data_url TEXT DEFAULT '',
            privacy_public_profile INTEGER NOT NULL DEFAULT 1,
            privacy_online_challenges INTEGER NOT NULL DEFAULT 1,
            is_active INTEGER NOT NULL DEFAULT 1,
            last_seen_at TEXT,
            created_at TEXT NOT NULL,
            updated_at TEXT NOT NULL
        );

        CREATE INDEX IF NOT EXISTS idx_users_role ON users(role);
        CREATE INDEX IF NOT EXISTS idx_users_dept ON users(department);

        CREATE TABLE IF NOT EXISTS sessions (
            id TEXT PRIMARY KEY,
            user_id TEXT NOT NULL,
            expires_at INTEGER NOT NULL,
            created_at INTEGER NOT NULL,
            FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
        );
        CREATE INDEX IF NOT EXISTS idx_sessions_user ON sessions(user_id);

        CREATE TABLE IF NOT EXISTS verification_tokens (
            id TEXT PRIMARY KEY,
            user_id TEXT,
            target TEXT NOT NULL,
            purpose TEXT NOT NULL,
            code_hash TEXT NOT NULL,
            attempts INTEGER NOT NULL DEFAULT 0,
            expires_at INTEGER NOT NULL,
            consumed INTEGER NOT NULL DEFAULT 0,
            created_at INTEGER NOT NULL
        );
        CREATE INDEX IF NOT EXISTS idx_tokens_target ON verification_tokens(target, purpose);

        CREATE TABLE IF NOT EXISTS campus_buildings (
            id TEXT PRIMARY KEY,
            code TEXT NOT NULL UNIQUE,
            name TEXT NOT NULL,
            category TEXT NOT NULL,
            department TEXT DEFAULT 'General Campus',
            office_info TEXT DEFAULT 'Ground Floor Reception',
            floors_count INTEGER NOT NULL DEFAULT 1,
            grid_x INTEGER NOT NULL,
            grid_y INTEGER NOT NULL,
            width INTEGER NOT NULL DEFAULT 2,
            depth INTEGER NOT NULL DEFAULT 2,
            height INTEGER NOT NULL DEFAULT 2,
            description TEXT NOT NULL,
            facilities_json TEXT NOT NULL DEFAULT '[]',
            accessibility TEXT DEFAULT 'Accessible entrance',
            is_verified_layout INTEGER NOT NULL DEFAULT 0,
            updated_at TEXT NOT NULL
        );

        CREATE TABLE IF NOT EXISTS campus_rooms (
            id TEXT PRIMARY KEY,
            building_id TEXT,
            code TEXT NOT NULL UNIQUE,
            name TEXT NOT NULL,
            block TEXT NOT NULL,
            floor TEXT NOT NULL,
            room_type TEXT NOT NULL,
            department TEXT DEFAULT 'General',
            capacity INTEGER NOT NULL,
            status TEXT NOT NULL,
            timetable_status TEXT NOT NULL DEFAULT 'Timetable Pending',
            live_occupancy_status TEXT NOT NULL DEFAULT 'Information Unavailable',
            occupancy_count INTEGER,
            data_source TEXT NOT NULL DEFAULT 'Information Unavailable',
            current_schedule TEXT DEFAULT '',
            next_available_slot TEXT DEFAULT '',
            equipment_json TEXT NOT NULL DEFAULT '[]',
            facilities_json TEXT NOT NULL DEFAULT '[]',
            map_x INTEGER NOT NULL DEFAULT 50,
            map_y INTEGER NOT NULL DEFAULT 50,
            updated_by TEXT,
            updated_at TEXT NOT NULL
        );
        CREATE INDEX IF NOT EXISTS idx_rooms_block ON campus_rooms(block);
        CREATE INDEX IF NOT EXISTS idx_rooms_status ON campus_rooms(status);

        CREATE TABLE IF NOT EXISTS library_books (
            id TEXT PRIMARY KEY,
            book_code TEXT NOT NULL UNIQUE,
            title TEXT NOT NULL,
            author TEXT NOT NULL,
            isbn TEXT DEFAULT '',
            subject TEXT NOT NULL,
            branch TEXT NOT NULL,
            edition TEXT DEFAULT '',
            total_copies INTEGER NOT NULL DEFAULT 1,
            available_copies INTEGER NOT NULL DEFAULT 1,
            availability_status TEXT NOT NULL DEFAULT 'Available',
            block TEXT NOT NULL,
            floor TEXT NOT NULL,
            shelf_no TEXT NOT NULL,
            rack_no TEXT NOT NULL,
            data_source TEXT NOT NULL DEFAULT 'Catalogue Record',
            description TEXT DEFAULT '',
            created_at TEXT NOT NULL
        );
        CREATE INDEX IF NOT EXISTS idx_books_branch ON library_books(branch);
        CREATE INDEX IF NOT EXISTS idx_books_subject ON library_books(subject);

        CREATE TABLE IF NOT EXISTS book_loans (
            id TEXT PRIMARY KEY,
            book_id TEXT NOT NULL,
            user_id TEXT NOT NULL,
            status TEXT NOT NULL,
            requested_at TEXT NOT NULL,
            issued_at TEXT,
            due_date TEXT,
            returned_at TEXT,
            notes TEXT DEFAULT '',
            FOREIGN KEY (book_id) REFERENCES library_books(id) ON DELETE CASCADE,
            FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
        );
        CREATE INDEX IF NOT EXISTS idx_loans_user ON book_loans(user_id);

        CREATE TABLE IF NOT EXISTS notices (
            id TEXT PRIMARY KEY,
            title TEXT NOT NULL,
            category TEXT NOT NULL,
            institution TEXT NOT NULL DEFAULT 'Campus',
            semester TEXT NOT NULL DEFAULT 'All',
            priority TEXT NOT NULL DEFAULT 'Normal',
            source_label TEXT NOT NULL,
            source_url TEXT DEFAULT '',
            is_verified INTEGER NOT NULL DEFAULT 0,
            is_pinned INTEGER NOT NULL DEFAULT 0,
            published_date TEXT NOT NULL,
            department TEXT NOT NULL,
            body TEXT NOT NULL,
            created_by TEXT,
            created_at TEXT NOT NULL
        );
        CREATE INDEX IF NOT EXISTS idx_notices_cat ON notices(category);

        CREATE TABLE IF NOT EXISTS notice_bookmarks (
            user_id TEXT NOT NULL,
            notice_id TEXT NOT NULL,
            created_at TEXT NOT NULL,
            PRIMARY KEY (user_id, notice_id),
            FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE,
            FOREIGN KEY (notice_id) REFERENCES notices(id) ON DELETE CASCADE
        );

        CREATE TABLE IF NOT EXISTS community_posts (
            id TEXT PRIMARY KEY,
            author_id TEXT,
            author_label TEXT DEFAULT '',
            group_scope TEXT NOT NULL,
            branch TEXT DEFAULT 'All',
            semester TEXT DEFAULT 'All',
            subject TEXT DEFAULT 'General',
            post_type TEXT NOT NULL,
            title TEXT NOT NULL,
            body TEXT NOT NULL,
            tags_json TEXT NOT NULL DEFAULT '[]',
            resource_url TEXT DEFAULT '',
            is_flagged INTEGER NOT NULL DEFAULT 0,
            flag_reason TEXT DEFAULT '',
            is_hidden INTEGER NOT NULL DEFAULT 0,
            created_at TEXT NOT NULL,
            FOREIGN KEY (author_id) REFERENCES users(id) ON DELETE SET NULL
        );
        CREATE INDEX IF NOT EXISTS idx_posts_scope ON community_posts(group_scope);

        CREATE TABLE IF NOT EXISTS community_likes (
            user_id TEXT NOT NULL,
            post_id TEXT NOT NULL,
            PRIMARY KEY (user_id, post_id),
            FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE,
            FOREIGN KEY (post_id) REFERENCES community_posts(id) ON DELETE CASCADE
        );

        CREATE TABLE IF NOT EXISTS community_bookmarks (
            user_id TEXT NOT NULL,
            post_id TEXT NOT NULL,
            PRIMARY KEY (user_id, post_id),
            FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE,
            FOREIGN KEY (post_id) REFERENCES community_posts(id) ON DELETE CASCADE
        );

        CREATE TABLE IF NOT EXISTS community_comments (
            id TEXT PRIMARY KEY,
            post_id TEXT NOT NULL,
            author_id TEXT,
            author_label TEXT DEFAULT '',
            body TEXT NOT NULL,
            is_hidden INTEGER NOT NULL DEFAULT 0,
            created_at TEXT NOT NULL,
            FOREIGN KEY (post_id) REFERENCES community_posts(id) ON DELETE CASCADE,
            FOREIGN KEY (author_id) REFERENCES users(id) ON DELETE SET NULL
        );

        CREATE TABLE IF NOT EXISTS mcq_questions (
            id TEXT PRIMARY KEY,
            branch_category TEXT NOT NULL,
            difficulty TEXT NOT NULL,
            question_text TEXT NOT NULL,
            options_json TEXT NOT NULL,
            correct_index INTEGER NOT NULL,
            explanation TEXT DEFAULT '',
            is_daily INTEGER NOT NULL DEFAULT 0,
            created_by TEXT,
            created_at TEXT NOT NULL
        );
        CREATE INDEX IF NOT EXISTS idx_mcq_cat_diff ON mcq_questions(branch_category, difficulty);

        CREATE TABLE IF NOT EXISTS quiz_challenges (
            id TEXT PRIMARY KEY,
            challenger_id TEXT NOT NULL,
            opponent_id TEXT,
            branch_category TEXT NOT NULL,
            difficulty TEXT NOT NULL,
            total_marks INTEGER NOT NULL,
            question_count INTEGER NOT NULL,
            duration_seconds INTEGER NOT NULL,
            question_ids_json TEXT NOT NULL,
            status TEXT NOT NULL DEFAULT 'Pending',
            started_at INTEGER,
            ends_at INTEGER,
            completed_at INTEGER,
            winner_id TEXT,
            forfeited_by TEXT,
            created_at TEXT NOT NULL,
            FOREIGN KEY (challenger_id) REFERENCES users(id) ON DELETE CASCADE
        );

        CREATE TABLE IF NOT EXISTS quiz_attempts (
            challenge_id TEXT NOT NULL,
            user_id TEXT NOT NULL,
            answers_json TEXT NOT NULL DEFAULT '{}',
            score REAL NOT NULL DEFAULT 0,
            correct_count INTEGER NOT NULL DEFAULT 0,
            incorrect_count INTEGER NOT NULL DEFAULT 0,
            unanswered_count INTEGER NOT NULL DEFAULT 0,
            accuracy_pct REAL NOT NULL DEFAULT 0,
            completion_seconds INTEGER DEFAULT 0,
            forfeited INTEGER NOT NULL DEFAULT 0,
            completed INTEGER NOT NULL DEFAULT 0,
            credits_awarded INTEGER NOT NULL DEFAULT 0,
            is_winner INTEGER NOT NULL DEFAULT 0,
            submitted_at TEXT,
            PRIMARY KEY (challenge_id, user_id),
            FOREIGN KEY (challenge_id) REFERENCES quiz_challenges(id) ON DELETE CASCADE,
            FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
        );

        CREATE TABLE IF NOT EXISTS credit_ledger (
            id TEXT PRIMARY KEY,
            user_id TEXT NOT NULL,
            activity_type TEXT NOT NULL,
            credits_delta INTEGER NOT NULL,
            balance_after INTEGER NOT NULL,
            related_match_id TEXT,
            reason TEXT NOT NULL,
            week_key TEXT NOT NULL,
            month_key TEXT NOT NULL,
            created_at TEXT NOT NULL,
            FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
        );
        CREATE INDEX IF NOT EXISTS idx_ledger_user_time ON credit_ledger(user_id, created_at);
        CREATE INDEX IF NOT EXISTS idx_ledger_week ON credit_ledger(week_key, user_id);
        CREATE INDEX IF NOT EXISTS idx_ledger_month ON credit_ledger(month_key, user_id);
        CREATE UNIQUE INDEX IF NOT EXISTS idx_ledger_unique_match_activity
            ON credit_ledger(user_id, related_match_id, activity_type)
            WHERE related_match_id IS NOT NULL;

        CREATE TABLE IF NOT EXISTS achievements (
            id TEXT PRIMARY KEY,
            code TEXT NOT NULL UNIQUE,
            title TEXT NOT NULL,
            description TEXT NOT NULL,
            icon TEXT NOT NULL,
            credit_bonus INTEGER NOT NULL DEFAULT 0,
            category TEXT NOT NULL DEFAULT 'general'
        );

        CREATE TABLE IF NOT EXISTS user_achievements (
            user_id TEXT NOT NULL,
            achievement_id TEXT NOT NULL,
            unlocked_at TEXT NOT NULL,
            PRIMARY KEY (user_id, achievement_id),
            FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE,
            FOREIGN KEY (achievement_id) REFERENCES achievements(id) ON DELETE CASCADE
        );

        CREATE TABLE IF NOT EXISTS user_question_history (
            id TEXT PRIMARY KEY,
            user_id TEXT NOT NULL,
            challenge_id TEXT,
            question_id TEXT NOT NULL,
            subject TEXT NOT NULL,
            topic TEXT NOT NULL DEFAULT 'Core Fundamentals',
            user_answer TEXT DEFAULT '',
            is_correct INTEGER NOT NULL DEFAULT 0,
            attempted_at TEXT NOT NULL,
            FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
        );
        CREATE INDEX IF NOT EXISTS idx_uqh_user_subj ON user_question_history(user_id, subject, is_correct);

        CREATE TABLE IF NOT EXISTS clubs (
            id TEXT PRIMARY KEY,
            name TEXT NOT NULL UNIQUE,
            category TEXT NOT NULL,
            description TEXT NOT NULL,
            objectives TEXT NOT NULL,
            activities TEXT NOT NULL,
            eligibility TEXT NOT NULL,
            achievements TEXT DEFAULT '',
            joining_process TEXT DEFAULT 'Submit membership request in CampusFlow AI',
            leader_user_id TEXT,
            president_name TEXT NOT NULL,
            vice_president_name TEXT DEFAULT 'Awaiting Assignment',
            secretary_name TEXT NOT NULL,
            student_coordinator TEXT DEFAULT 'Awaiting Assignment',
            faculty_coordinator TEXT NOT NULL,
            contact_method TEXT NOT NULL,
            data_source TEXT NOT NULL DEFAULT 'Institutional Directory',
            created_at TEXT NOT NULL
        );

        CREATE TABLE IF NOT EXISTS club_memberships (
            club_id TEXT NOT NULL,
            user_id TEXT NOT NULL,
            status TEXT NOT NULL DEFAULT 'Pending',
            role_title TEXT DEFAULT 'Member',
            requested_at TEXT NOT NULL,
            PRIMARY KEY (club_id, user_id),
            FOREIGN KEY (club_id) REFERENCES clubs(id) ON DELETE CASCADE,
            FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
        );

        CREATE TABLE IF NOT EXISTS club_events (
            id TEXT PRIMARY KEY,
            club_id TEXT NOT NULL,
            title TEXT NOT NULL,
            event_date TEXT NOT NULL,
            venue TEXT NOT NULL,
            description TEXT NOT NULL,
            created_by TEXT,
            created_at TEXT NOT NULL,
            FOREIGN KEY (club_id) REFERENCES clubs(id) ON DELETE CASCADE
        );

        CREATE TABLE IF NOT EXISTS faculty_directory (
            id TEXT PRIMARY KEY,
            full_name TEXT NOT NULL,
            designation TEXT NOT NULL,
            department TEXT NOT NULL,
            branch TEXT NOT NULL,
            subjects_json TEXT NOT NULL DEFAULT '[]',
            qualifications TEXT NOT NULL,
            experience_years INTEGER NOT NULL DEFAULT 5,
            expertise TEXT NOT NULL,
            work_responsibility TEXT NOT NULL DEFAULT '',
            brief_bio TEXT NOT NULL DEFAULT '',
            research_interests TEXT NOT NULL,
            office_location TEXT NOT NULL,
            consultation_hours TEXT NOT NULL,
            contact_info TEXT NOT NULL,
            photo_url TEXT DEFAULT '',
            data_source TEXT NOT NULL DEFAULT 'Awaiting Official Verification',
            updated_at TEXT NOT NULL
        );

        CREATE TABLE IF NOT EXISTS notifications (
            id TEXT PRIMARY KEY,
            user_id TEXT NOT NULL,
            category TEXT NOT NULL DEFAULT 'academic',
            entity_id TEXT,
            type TEXT NOT NULL,
            status TEXT NOT NULL DEFAULT 'unread',
            title TEXT NOT NULL,
            message TEXT NOT NULL,
            link_section TEXT DEFAULT 'overview',
            meta_json TEXT DEFAULT '{}',
            is_read INTEGER NOT NULL DEFAULT 0,
            read_at TEXT,
            responded_at TEXT,
            created_at TEXT NOT NULL,
            FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
        );
        CREATE INDEX IF NOT EXISTS idx_notif_user ON notifications(user_id, is_read);

        CREATE TABLE IF NOT EXISTS audit_logs (
            id TEXT PRIMARY KEY,
            actor_id TEXT,
            actor_role TEXT,
            action TEXT NOT NULL,
            entity_type TEXT NOT NULL,
            entity_id TEXT,
            details_json TEXT DEFAULT '{}',
            created_at TEXT NOT NULL
        );

        CREATE TABLE IF NOT EXISTS user_memory_state (
            user_id TEXT PRIMARY KEY,
            memory_json TEXT NOT NULL DEFAULT '{}',
            updated_at TEXT NOT NULL,
            FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
        );

        CREATE TABLE IF NOT EXISTS ai_chat_messages (
            id TEXT PRIMARY KEY,
            user_id TEXT NOT NULL,
            role TEXT NOT NULL,
            content TEXT NOT NULL,
            created_at TEXT NOT NULL,
            FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
        );
        CREATE INDEX IF NOT EXISTS idx_ai_chat_user_created ON ai_chat_messages(user_id, created_at);

        CREATE TABLE IF NOT EXISTS class_sessions (
            id TEXT PRIMARY KEY,
            course_code TEXT NOT NULL,
            class_name TEXT NOT NULL,
            room_code TEXT NOT NULL,
            department TEXT NOT NULL,
            faculty_name TEXT DEFAULT 'Information not yet updated',
            schedule_slot TEXT DEFAULT 'Information not yet updated',
            verification_status TEXT NOT NULL DEFAULT 'Information not yet updated',
            created_at TEXT NOT NULL
        );

        CREATE TABLE IF NOT EXISTS class_attendance (
            session_id TEXT NOT NULL,
            user_id TEXT NOT NULL,
            attendance_date TEXT NOT NULL,
            week_key TEXT NOT NULL,
            status TEXT NOT NULL DEFAULT 'Present',
            recorded_by TEXT,
            created_at TEXT NOT NULL,
            PRIMARY KEY (session_id, user_id, attendance_date),
            FOREIGN KEY (session_id) REFERENCES class_sessions(id) ON DELETE CASCADE,
            FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
        );
        CREATE INDEX IF NOT EXISTS idx_att_week ON class_attendance(week_key, session_id);

        CREATE TABLE IF NOT EXISTS canteen_info (
            id TEXT PRIMARY KEY,
            canteen_name TEXT NOT NULL DEFAULT 'JNCT Canteen & Food Court',
            opening_hours TEXT NOT NULL DEFAULT 'Information not yet updated',
            closing_hours TEXT NOT NULL DEFAULT 'Information not yet updated',
            contact_info TEXT NOT NULL DEFAULT 'Information not yet updated',
            location_note TEXT NOT NULL DEFAULT 'Cafeteria / Food Court (South Campus Center)',
            verification_status TEXT NOT NULL DEFAULT 'Information not yet updated',
            updated_by TEXT DEFAULT '',
            updated_at TEXT NOT NULL
        );

        CREATE TABLE IF NOT EXISTS canteen_menu (
            id TEXT PRIMARY KEY,
            meal_category TEXT NOT NULL,
            item_name TEXT NOT NULL,
            price_label TEXT NOT NULL DEFAULT 'Information not yet updated',
            price_amount REAL NOT NULL DEFAULT 0,
            day_of_week TEXT NOT NULL DEFAULT 'Daily',
            is_daily_special INTEGER NOT NULL DEFAULT 0,
            is_available INTEGER NOT NULL DEFAULT 1,
            availability_status TEXT NOT NULL DEFAULT 'Available',
            food_type TEXT NOT NULL DEFAULT 'Veg',
            prep_time TEXT NOT NULL DEFAULT '10-15 mins',
            serving_size TEXT NOT NULL DEFAULT '1 Serving',
            ingredients TEXT DEFAULT '',
            calories TEXT DEFAULT '',
            spice_level TEXT DEFAULT 'Mild',
            image_url TEXT DEFAULT '',
            description TEXT DEFAULT '',
            verification_status TEXT NOT NULL DEFAULT 'Information not yet updated',
            updated_by TEXT DEFAULT '',
            updated_at TEXT NOT NULL
        );

        CREATE TABLE IF NOT EXISTS canteen_preorders (
            id TEXT PRIMARY KEY,
            user_id TEXT NOT NULL,
            item_id TEXT NOT NULL,
            item_name TEXT NOT NULL,
            quantity INTEGER NOT NULL DEFAULT 1,
            unit_price REAL NOT NULL,
            total_amount REAL NOT NULL,
            deposit_percent INTEGER NOT NULL DEFAULT 30,
            deposit_paid REAL NOT NULL,
            balance_due REAL NOT NULL,
            pickup_slot TEXT NOT NULL,
            payment_method TEXT NOT NULL DEFAULT 'UPI (Campus Pay)',
            payment_reference TEXT NOT NULL,
            order_status TEXT NOT NULL DEFAULT 'Confirmed (30% Paid)',
            notes TEXT DEFAULT '',
            created_at TEXT NOT NULL,
            FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE,
            FOREIGN KEY (item_id) REFERENCES canteen_menu(id) ON DELETE CASCADE
        );
        CREATE INDEX IF NOT EXISTS idx_canteen_orders_user ON canteen_preorders(user_id, created_at);

        CREATE TABLE IF NOT EXISTS weekly_timetable (
            id TEXT PRIMARY KEY,
            day_of_week TEXT NOT NULL,
            category TEXT NOT NULL,
            course TEXT NOT NULL DEFAULT '',
            branch TEXT NOT NULL DEFAULT '',
            section TEXT NOT NULL DEFAULT '',
            start_time TEXT NOT NULL DEFAULT 'Information not yet updated',
            end_time TEXT NOT NULL DEFAULT 'Information not yet updated',
            title TEXT NOT NULL,
            subject_name TEXT DEFAULT 'Information not yet updated',
            faculty_name TEXT DEFAULT 'Information not yet updated',
            room_code TEXT DEFAULT 'Information not yet updated',
            department TEXT DEFAULT 'All',
            details TEXT DEFAULT 'Information not yet updated',
            verification_status TEXT NOT NULL DEFAULT 'Information not yet updated',
            updated_by TEXT DEFAULT '',
            updated_at TEXT NOT NULL
        );
        CREATE INDEX IF NOT EXISTS idx_tt_day ON weekly_timetable(day_of_week, category);

        CREATE TABLE IF NOT EXISTS skill_game_sessions (
            id TEXT PRIMARY KEY,
            user_id TEXT NOT NULL,
            game_type TEXT NOT NULL,
            subject TEXT NOT NULL DEFAULT 'Mixed Engineering',
            difficulty TEXT NOT NULL DEFAULT 'Medium',
            payload_json TEXT NOT NULL,
            answers_json TEXT DEFAULT '{}',
            total_items INTEGER NOT NULL DEFAULT 0,
            correct_count INTEGER NOT NULL DEFAULT 0,
            score INTEGER NOT NULL DEFAULT 0,
            max_score INTEGER NOT NULL DEFAULT 100,
            accuracy_pct REAL NOT NULL DEFAULT 0,
            duration_seconds INTEGER NOT NULL DEFAULT 0,
            credits_awarded INTEGER NOT NULL DEFAULT 0,
            submitted INTEGER NOT NULL DEFAULT 0,
            created_at TEXT NOT NULL,
            submitted_at TEXT,
            FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
        );
        CREATE INDEX IF NOT EXISTS idx_skill_games_user ON skill_game_sessions(user_id, game_type, submitted);

        CREATE TABLE IF NOT EXISTS placement_records (
            id TEXT PRIMARY KEY,
            academic_year TEXT NOT NULL,
            student_name TEXT NOT NULL,
            roll_no TEXT DEFAULT '',
            branch TEXT NOT NULL,
            company_name TEXT NOT NULL,
            role_title TEXT NOT NULL,
            package_lpa TEXT DEFAULT 'Undisclosed / Official Cell Record',
            drive_type TEXT NOT NULL DEFAULT 'On-Campus',
            drive_date TEXT DEFAULT '',
            verification_status TEXT NOT NULL DEFAULT 'Official Placement Cell Record',
            notes TEXT DEFAULT '',
            updated_at TEXT NOT NULL
        );
        CREATE INDEX IF NOT EXISTS idx_placement_branch_year ON placement_records(branch, academic_year);

        CREATE TABLE IF NOT EXISTS alumni_members (
            id TEXT PRIMARY KEY,
            full_name TEXT NOT NULL,
            graduation_year TEXT NOT NULL,
            branch TEXT NOT NULL,
            current_company TEXT NOT NULL,
            designation TEXT NOT NULL,
            city TEXT DEFAULT 'Bhopal / India',
            expertise TEXT NOT NULL,
            mentorship_available INTEGER NOT NULL DEFAULT 1,
            contact_channel TEXT DEFAULT 'Via JNCT Alumni Cell',
            bio TEXT DEFAULT '',
            verification_status TEXT NOT NULL DEFAULT 'Registered Alumni Member',
            updated_at TEXT NOT NULL
        );
        CREATE INDEX IF NOT EXISTS idx_alumni_branch_year ON alumni_members(branch, graduation_year);

        CREATE TABLE IF NOT EXISTS rgpv_pyqs (
            id TEXT PRIMARY KEY,
            branch TEXT NOT NULL,
            semester TEXT NOT NULL,
            subject_code TEXT NOT NULL,
            subject_name TEXT NOT NULL,
            exam_sessions TEXT NOT NULL,
            unit_topics_json TEXT NOT NULL DEFAULT '[]',
            important_questions_json TEXT NOT NULL DEFAULT '[]',
            rgpv_scheme_url TEXT NOT NULL DEFAULT 'https://www.rgpv.ac.in/Uni/frm_ViewScheme.aspx',
            gemini_summary TEXT DEFAULT '',
            source_type TEXT NOT NULL DEFAULT 'Official RGPV Scheme + Gemini PYQ Revision',
            last_synced_at TEXT NOT NULL
        );
        CREATE INDEX IF NOT EXISTS idx_rgpv_pyqs_bs ON rgpv_pyqs(branch, semester);

        CREATE TABLE IF NOT EXISTS rgpv_sync_logs (
            id TEXT PRIMARY KEY,
            trigger_source TEXT NOT NULL,
            fetched_notices_count INTEGER NOT NULL DEFAULT 0,
            new_notices_count INTEGER NOT NULL DEFAULT 0,
            pyqs_updated_count INTEGER NOT NULL DEFAULT 0,
            gemini_used INTEGER NOT NULL DEFAULT 0,
            status TEXT NOT NULL,
            details TEXT DEFAULT '',
            synced_at TEXT NOT NULL
        );

        CREATE TABLE IF NOT EXISTS live_news_articles (
            id TEXT PRIMARY KEY,
            scope TEXT NOT NULL,
            category TEXT NOT NULL,
            title TEXT NOT NULL,
            summary TEXT NOT NULL,
            ai_insight TEXT DEFAULT '',
            source_name TEXT NOT NULL,
            source_url TEXT NOT NULL,
            published_at TEXT NOT NULL,
            fetched_at TEXT NOT NULL
        );
        CREATE INDEX IF NOT EXISTS idx_live_news_scope ON live_news_articles(scope, category, published_at);

        CREATE TABLE IF NOT EXISTS live_news_briefings (
            scope TEXT PRIMARY KEY,
            headline TEXT NOT NULL,
            overview TEXT NOT NULL,
            highlights_json TEXT NOT NULL DEFAULT '[]',
            gemini_active INTEGER NOT NULL DEFAULT 0,
            sync_status TEXT NOT NULL DEFAULT '',
            synced_at TEXT NOT NULL
        );
    `);

    // Safe forward migrations for existing databases
    ensureColumn(db, "campus_buildings", "department", "TEXT DEFAULT 'General Campus'");
    ensureColumn(db, "campus_buildings", "office_info", "TEXT DEFAULT 'Ground Floor Reception'");
    ensureColumn(db, "campus_rooms", "building_id", "TEXT");
    ensureColumn(db, "campus_rooms", "department", "TEXT DEFAULT 'General'");
    ensureColumn(db, "campus_rooms", "timetable_status", "TEXT NOT NULL DEFAULT 'Timetable Pending'");
    ensureColumn(db, "campus_rooms", "live_occupancy_status", "TEXT NOT NULL DEFAULT 'Information Unavailable'");
    ensureColumn(db, "campus_rooms", "equipment_json", "TEXT NOT NULL DEFAULT '[]'");
    ensureColumn(db, "campus_rooms", "operating_hours", "TEXT NOT NULL DEFAULT 'Information not yet updated'");
    ensureColumn(db, "campus_rooms", "purpose", "TEXT NOT NULL DEFAULT ''");
    ensureColumn(db, "campus_rooms", "verification_status", "TEXT NOT NULL DEFAULT 'Estimated'");
    ensureColumn(db, "notices", "institution", "TEXT NOT NULL DEFAULT 'Campus'");
    ensureColumn(db, "notices", "semester", "TEXT NOT NULL DEFAULT 'All'");
    ensureColumn(db, "notices", "priority", "TEXT NOT NULL DEFAULT 'Normal'");
    ensureColumn(db, "community_posts", "subject", "TEXT DEFAULT 'General'");
    ensureColumn(db, "quiz_challenges", "completed_at", "INTEGER");
    ensureColumn(db, "quiz_challenges", "forfeited_by", "TEXT");
    ensureColumn(db, "quiz_attempts", "incorrect_count", "INTEGER NOT NULL DEFAULT 0");
    ensureColumn(db, "quiz_attempts", "unanswered_count", "INTEGER NOT NULL DEFAULT 0");
    ensureColumn(db, "quiz_attempts", "completion_seconds", "INTEGER DEFAULT 0");
    ensureColumn(db, "quiz_attempts", "forfeited", "INTEGER NOT NULL DEFAULT 0");
    ensureColumn(db, "clubs", "achievements", "TEXT DEFAULT ''");
    ensureColumn(db, "clubs", "joining_process", "TEXT DEFAULT 'Submit membership request in CampusFlow AI'");
    ensureColumn(db, "clubs", "vice_president_name", "TEXT DEFAULT 'Awaiting Assignment'");
    ensureColumn(db, "clubs", "student_coordinator", "TEXT DEFAULT 'Awaiting Assignment'");
    ensureColumn(db, "faculty_directory", "data_source", "TEXT DEFAULT 'Awaiting Official Verification'");
    ensureColumn(db, "faculty_directory", "experience_years", "INTEGER NOT NULL DEFAULT 5");
    ensureColumn(db, "faculty_directory", "work_responsibility", "TEXT NOT NULL DEFAULT ''");
    ensureColumn(db, "faculty_directory", "brief_bio", "TEXT NOT NULL DEFAULT ''");
    ensureColumn(db, "notifications", "category", "TEXT NOT NULL DEFAULT 'academic'");
    ensureColumn(db, "notifications", "entity_id", "TEXT");
    ensureColumn(db, "notifications", "read_at", "TEXT");
    ensureColumn(db, "notifications", "status", "TEXT NOT NULL DEFAULT 'unread'");
    ensureColumn(db, "notifications", "responded_at", "TEXT");
    ensureColumn(db, "canteen_menu", "price_amount", "REAL NOT NULL DEFAULT 0");
    ensureColumn(db, "canteen_menu", "availability_status", "TEXT NOT NULL DEFAULT 'Available'");
    ensureColumn(db, "canteen_menu", "food_type", "TEXT NOT NULL DEFAULT 'Veg'");
    ensureColumn(db, "canteen_menu", "prep_time", "TEXT NOT NULL DEFAULT '10-15 mins'");
    ensureColumn(db, "canteen_menu", "serving_size", "TEXT NOT NULL DEFAULT '1 Serving'");
    ensureColumn(db, "canteen_menu", "ingredients", "TEXT DEFAULT ''");
    ensureColumn(db, "canteen_menu", "calories", "TEXT DEFAULT ''");
    ensureColumn(db, "canteen_menu", "spice_level", "TEXT DEFAULT 'Mild'");
    ensureColumn(db, "canteen_menu", "image_url", "TEXT DEFAULT ''");
    ensureColumn(db, "weekly_timetable", "course", "TEXT NOT NULL DEFAULT ''");
    ensureColumn(db, "weekly_timetable", "branch", "TEXT NOT NULL DEFAULT ''");
    ensureColumn(db, "weekly_timetable", "section", "TEXT NOT NULL DEFAULT ''");
    db.exec("CREATE INDEX IF NOT EXISTS idx_tt_cbs ON weekly_timetable(course, branch, section, day_of_week);");
    db.exec("CREATE INDEX IF NOT EXISTS idx_notif_cat ON notifications(user_id, category, is_read);");
    db.exec("CREATE INDEX IF NOT EXISTS idx_notif_status ON notifications(user_id, status, is_read);");
    ensureColumn(db, "community_posts", "author_label", "TEXT DEFAULT ''");
    ensureColumn(db, "community_comments", "author_label", "TEXT DEFAULT ''");
    ensureColumn(db, "users", "lifetime_credits", "INTEGER NOT NULL DEFAULT 0");
    ensureColumn(db, "users", "weekly_credits", "INTEGER NOT NULL DEFAULT 0");
    ensureColumn(db, "users", "monthly_credits", "INTEGER NOT NULL DEFAULT 0");
    ensureColumn(db, "users", "current_streak", "INTEGER NOT NULL DEFAULT 0");
    ensureColumn(db, "users", "longest_streak", "INTEGER NOT NULL DEFAULT 0");
    ensureColumn(db, "users", "last_activity_date", "TEXT DEFAULT ''");
    ensureColumn(db, "users", "rank_title", "TEXT NOT NULL DEFAULT 'Beginner'");
    ensureColumn(db, "users", "accuracy_reset_at", "TEXT NOT NULL DEFAULT ''");
    ensureColumn(db, "mcq_questions", "question_type", "TEXT NOT NULL DEFAULT 'mcq'");
    ensureColumn(db, "mcq_questions", "topic", "TEXT DEFAULT 'Core Fundamentals'");
    ensureColumn(db, "mcq_questions", "semester", "TEXT DEFAULT 'All'");
    ensureColumn(db, "mcq_questions", "branch", "TEXT DEFAULT 'All'");
    ensureColumn(db, "mcq_questions", "acceptable_answers_json", "TEXT DEFAULT '[]'");
    ensureColumn(db, "quiz_challenges", "challenge_mode", "TEXT NOT NULL DEFAULT 'Subject-wise MCQ'");
    ensureColumn(db, "quiz_challenges", "challenger_branch", "TEXT DEFAULT ''");
    ensureColumn(db, "quiz_challenges", "opponent_branch", "TEXT DEFAULT ''");
    ensureColumn(db, "quiz_challenges", "credits_settled", "INTEGER NOT NULL DEFAULT 0");
    ensureColumn(db, "quiz_challenges", "hidden_by_challenger", "INTEGER NOT NULL DEFAULT 0");
    ensureColumn(db, "quiz_challenges", "hidden_by_opponent", "INTEGER NOT NULL DEFAULT 0");
    ensureColumn(db, "quiz_attempts", "credits_awarded", "INTEGER NOT NULL DEFAULT 0");
    ensureColumn(db, "quiz_attempts", "is_winner", "INTEGER NOT NULL DEFAULT 0");
    ensureColumn(db, "rgpv_pyqs", "qa_pairs_json", "TEXT NOT NULL DEFAULT '[]'");
    db.exec(`
        CREATE TABLE IF NOT EXISTS library_ebooks (
            id TEXT PRIMARY KEY,
            title TEXT NOT NULL,
            author TEXT NOT NULL,
            branch TEXT NOT NULL,
            subject TEXT NOT NULL,
            edition TEXT DEFAULT 'Open Edition',
            isbn TEXT DEFAULT '',
            pages_estimate INTEGER NOT NULL DEFAULT 320,
            summary TEXT NOT NULL DEFAULT '',
            chapters_json TEXT NOT NULL DEFAULT '[]',
            open_url TEXT DEFAULT '',
            source_label TEXT NOT NULL DEFAULT 'CampusFlow E-Book Reader',
            created_by TEXT DEFAULT 'System',
            created_at TEXT NOT NULL
        );
        CREATE INDEX IF NOT EXISTS idx_ebooks_branch ON library_ebooks(branch, subject);

        CREATE TABLE IF NOT EXISTS rgpv_pyq_pdfs (
            id TEXT PRIMARY KEY,
            branch TEXT NOT NULL,
            semester TEXT NOT NULL,
            subject_code TEXT NOT NULL,
            subject_name TEXT NOT NULL,
            exam_year INTEGER NOT NULL,
            exam_session TEXT NOT NULL,
            title TEXT NOT NULL,
            source_type TEXT NOT NULL DEFAULT 'RGPV Question Paper PDF',
            questions_json TEXT NOT NULL DEFAULT '[]',
            pdf_base64 TEXT DEFAULT '',
            uploaded_by TEXT DEFAULT 'System',
            created_at TEXT NOT NULL
        );
        CREATE INDEX IF NOT EXISTS idx_pyq_pdfs_filter ON rgpv_pyq_pdfs(branch, semester, exam_year);
    `);
    db.exec("CREATE INDEX IF NOT EXISTS idx_mcq_type ON mcq_questions(question_type, branch_category, difficulty);");

    // Migrate legacy NOT NULL author_id on community_posts/comments if present from older builds
    const postAuthorCol = db.prepare("PRAGMA table_info(community_posts)").all().find((c) => c.name === "author_id");
    if (postAuthorCol && postAuthorCol.notnull === 1) {
        db.exec(`
            PRAGMA foreign_keys = OFF;
            DROP TABLE IF EXISTS community_comments;
            DROP TABLE IF EXISTS community_likes;
            DROP TABLE IF EXISTS community_bookmarks;
            DROP TABLE IF EXISTS community_posts;
            PRAGMA foreign_keys = ON;
        `);
        initSchema(db);
    }
}
