import { API_BASE_URL, apiRequest, resolveApiUrl } from "./api.js";
import { initCampusAssistant } from "./assistant.js";
import { initThemeToggle, setTheme } from "./theme.js";
import { initSatelliteCampusExplorer } from "./satelliteMap.js";
import { initJnctLocationMap } from "./jnctLocation.js";
import { initCampusServices } from "./campusServices.js";
import { initSkillGames } from "./skillGames.js";
import { bind3DTiltEffects, initAmbientMotionCanvas, initVideoHeroReel } from "./motionStage.js";
import { initPlacementHub } from "./placementHub.js";
import { initRgpvHub } from "./rgpvHub.js";
import { initWorldNewsHub } from "./worldNewsHub.js";

const state = {
    user: null,
    memory: {},
    memoryRestored: false,
    activeSection: "overview",
    notices: [],
    noticeFilter: { q: "", category: "All", institution: "All", semester: "All", dateFrom: "", bookmarkedOnly: false },
    activeNotice: null,
    communityFilter: { q: "", scope: "All", bookmarkedOnly: false },
    quizTimerInterval: null,
    activeQuizId: null,
    quizQuestions: [],
    quizDraftSelections: {},
    quizLockedAnswers: {},
    lastResultsData: null,
    notifications: []
};

let pendingMemoryPatch = {};
let memorySaveTimer = null;

function setMemoryPill(label, cls = "pill pill-emerald") {
    const pill = document.getElementById("memorySyncPill");
    if (pill) {
        pill.className = cls;
        pill.textContent = label;
    }
}

async function flushAccountMemory() {
    clearTimeout(memorySaveTimer);
    memorySaveTimer = null;
    if (!Object.keys(pendingMemoryPatch).length) return;
    const payload = { ...pendingMemoryPatch };
    pendingMemoryPatch = {};
    try {
        const res = await apiRequest("/api/campus/memory", {
            method: "PATCH",
            body: JSON.stringify(payload),
            skipAuthRedirect: true,
            keepalive: true
        });
        if (res?.memory) {
            state.memory = res.memory;
        }
        setMemoryPill("Synced to Account", "pill pill-emerald");
    } catch {
        setMemoryPill("Sync Retrying Later", "pill pill-rose");
    }
}

function saveAccountMemory(patch = {}) {
    if (!patch || typeof patch !== "object") return;
    state.memory = { ...state.memory, ...patch };
    pendingMemoryPatch = { ...pendingMemoryPatch, ...patch };
    setMemoryPill("Saving to Account...", "pill pill-amber");

    clearTimeout(memorySaveTimer);
    memorySaveTimer = setTimeout(() => {
        flushAccountMemory();
    }, 180);
}

initThemeToggle("themeToggleBtn", (nextTheme) => {
    saveAccountMemory({ theme: nextTheme });
});

let assistant = null;
let campusExplorer = null;
let jnctLocation = null;
let campusServices = null;
let skillGames = null;
let placementHub = null;
let rgpvHub = null;
let newsHub = null;

function el(tag, className, text) {
    const node = document.createElement(tag);
    if (className) node.className = className;
    if (text !== undefined) node.textContent = text;
    return node;
}

function showToast(msg, type = "success") {
    const t = document.getElementById("toastBanner");
    t.className = `toast-banner alert ${type === "error" ? "alert-error" : type === "info" ? "alert-info" : "alert-success"}`;
    t.textContent = msg;
    t.hidden = false;
    clearTimeout(showToast._timer);
    showToast._timer = setTimeout(() => {
        t.hidden = true;
    }, 3800);
}

function fillSelectOptions(selectEl, options) {
    const current = selectEl.value;
    selectEl.innerHTML = "";
    options.forEach((opt) => {
        const o = document.createElement("option");
        o.value = opt;
        o.textContent = opt;
        selectEl.appendChild(o);
    });
    if (options.includes(current)) selectEl.value = current;
}

function statusPillClass(status) {
    if (status === "Available") return "pill-emerald";
    if (status === "Occupied") return "pill-rose";
    if (status === "Scheduled") return "pill-amber";
    return "pill";
}

// ---------- Sidebar & Section Switching ----------

const sidebar = document.getElementById("sidebar");
const backdrop = document.getElementById("sidebarBackdrop");
document.getElementById("mobileMenuBtn").addEventListener("click", () => {
    sidebar.classList.add("open");
    backdrop.classList.add("open");
});
const closeMenu = () => {
    sidebar.classList.remove("open");
    backdrop.classList.remove("open");
};
document.getElementById("closeSidebarBtn").addEventListener("click", closeMenu);
backdrop.addEventListener("click", closeMenu);

const SECTION_STORAGE_KEY = "campusflow_active_section";

function resolveInitialSection() {
    const hashSection = (window.location.hash || "").replace(/^#/, "").trim();
    const storedSection = sessionStorage.getItem(SECTION_STORAGE_KEY) || "";
    const candidate = hashSection || storedSection || "overview";
    if (candidate && document.getElementById(`section-${candidate}`)) {
        return candidate;
    }
    return "overview";
}

function applySectionVisibility(section) {
    state.activeSection = section;
    document.querySelectorAll(".view-section").forEach((s) => {
        s.hidden = s.id !== `section-${section}`;
    });
    document.querySelectorAll(".nav-btn").forEach((b) => {
        b.classList.toggle("active", b.dataset.section === section);
    });
}

function loadSectionData(section, { includeOverview = true } = {}) {
    if (section === "overview" && includeOverview) loadOverview();
    if (section === "rooms") campusExplorer?.load();
    if (section === "location") jnctLocation?.ensureLoaded();
    if (section === "canteen") campusServices?.loadCanteen();
    if (section === "timetable") campusServices?.loadTimetable();
    if (section === "library") loadLibrary();
    if (section === "notices") loadNotices();
    if (section === "news") newsHub?.setActiveViewing(true);
    else newsHub?.setActiveViewing(false);
    if (section === "pyqs") rgpvHub?.loadRgpvPyqs();
    if (section === "community") loadCommunity();
    if (section === "quizzes") loadQuizzes();
    if (section === "clubs") loadClubs();
    if (section === "placement") placementHub?.loadPlacementHub();
    if (section === "faculty") loadFaculty();
    if (section === "profile") loadProfileAndHistory();
    if (section === "admin") loadAdminConsole();
}

function switchSection(section, { skipMemorySave = false, includeOverview = true } = {}) {
    if (!document.getElementById(`section-${section}`)) section = "overview";
    applySectionVisibility(section);
    sessionStorage.setItem(SECTION_STORAGE_KEY, section);
    if (window.location.hash !== `#${section}`) {
        try {
            history.replaceState(null, "", `#${section}`);
        } catch {
            // Ignore history restrictions
        }
    }
    closeMenu();
    if (state.memoryRestored && !skipMemorySave) {
        saveAccountMemory({ activeSection: section });
    }
    loadSectionData(section, { includeOverview });
}

document.querySelectorAll(".nav-btn").forEach((b) => {
    b.addEventListener("click", () => switchSection(b.dataset.section));
});
document.querySelectorAll("[data-jump]").forEach((b) => {
    b.addEventListener("click", () => switchSection(b.dataset.jump));
});

// ---------- Overview & Unread Notification Badges ----------

let notifEventSource = null;
let lastNotifSignature = "";

function updateNavBadges(unreadByCategory = {}) {
    const map = [
        ["badge-library", unreadByCategory.library || 0],
        ["badge-notices", unreadByCategory.notice || 0],
        ["badge-community", unreadByCategory.community ?? unreadByCategory.reply ?? 0],
        ["badge-quizzes", unreadByCategory.quiz ?? unreadByCategory.challenge ?? 0],
        ["badge-clubs", unreadByCategory.club || 0]
    ];
    map.forEach(([id, count]) => {
        const badge = document.getElementById(id);
        if (badge) {
            badge.textContent = String(count);
            badge.hidden = count === 0;
            badge.style.display = count === 0 ? "none" : "inline-flex";
        }
    });
}

function applyNotificationSnapshot(snapshot) {
    if (!snapshot) return;
    const signature = JSON.stringify({
        notifications: snapshot.notifications || [],
        unreadByCategory: snapshot.unreadByCategory || {},
        unreadCount: snapshot.unreadCount ?? null
    });
    if (signature === lastNotifSignature) return;
    lastNotifSignature = signature;

    state.notifications = snapshot.notifications || [];
    updateNavBadges(snapshot.unreadByCategory || {});
    renderNotifications();
    const unreadStatEl = document.querySelector("[data-stat-unread]");
    if (unreadStatEl) {
        unreadStatEl.textContent = String(snapshot.unreadCount ?? state.notifications.filter((n) => !n.is_read).length);
    }
}

async function markEntityRead(category, entityId = null) {
    const hasMatchingUnread = state.notifications.some((n) => {
        if (n.is_read || n.category !== category) return false;
        if (!entityId) return true;
        return n.entity_id === entityId || n.entity_id == null;
    });
    if (!hasMatchingUnread) return;
    try {
        const res = await apiRequest("/api/campus/notifications/read-by-entity", {
            method: "POST",
            body: JSON.stringify({ category, entityId })
        });
        applyNotificationSnapshot(res);
    } catch {
        // Non-blocking UI enhancement
    }
}

function initNotificationStream() {
    if (notifEventSource || typeof EventSource === "undefined") return;
    let sseErrors = 0;
    const source = new EventSource(resolveApiUrl("/api/campus/notifications/stream"), {
        withCredentials: Boolean(API_BASE_URL)
    });
    notifEventSource = source;
    source.addEventListener("notifications", (evt) => {
        sseErrors = 0;
        try {
            const snapshot = JSON.parse(evt.data);
            if (snapshot?.serverless) {
                source.close();
                if (notifEventSource === source) notifEventSource = null;
            }
            applyNotificationSnapshot(snapshot);
        } catch {
            // Ignore malformed SSE payload
        }
    });
    source.onerror = () => {
        sseErrors += 1;
        if (sseErrors >= 2 || source.readyState === EventSource.CLOSED) {
            source.close();
            if (notifEventSource === source) notifEventSource = null;
        }
    };
}

async function loadOverview() {
    try {
        const data = await apiRequest("/api/campus/overview");
        state.user = data.user;
        state.notifications = data.notifications || [];

        document.getElementById("statusNoticeText").textContent = data.statusNotice;

        renderAvatarElement(document.getElementById("sidebarAvatar"), data.user);
        renderAvatarElement(document.getElementById("profAvatarPreview"), data.user);
        document.getElementById("sidebarName").textContent = data.user.fullName;
        document.getElementById("sidebarMeta").textContent = `${data.user.department} • ${data.user.semester || data.user.role}`;
        document.getElementById("sidebarRolePill").textContent = `${data.user.rankTitle || "Beginner"} • ${data.user.lifetimeCredits || 0} cr`;

        const role = data.user.role;
        document.getElementById("navAdminBtn").hidden = !["admin", "faculty", "librarian"].includes(role);
        const roomStaffEl = document.getElementById("roomStaffPanel");
        if (roomStaffEl) roomStaffEl.hidden = !["admin", "faculty"].includes(role);
        document.getElementById("librarianPanel").hidden = !["admin", "librarian"].includes(role);
        document.getElementById("noticePublishPanel").hidden = !["admin", "faculty"].includes(role);
        document.getElementById("clubLeaderPanel").hidden = !["admin", "club_leader"].includes(role);
        document.getElementById("facultyAdminPanel").hidden = !["admin", "faculty"].includes(role);

        document.getElementById("welcomeTitle").textContent = `Welcome, ${data.user.fullName}`;
        document.getElementById("welcomeSubtitle").textContent =
            `${data.user.collegeName} • ${data.user.department} (${data.user.semester || "Campus Member"}) • ID: ${data.user.studentId || "Registered"}`;
        document.getElementById("aiRecSummary").textContent =
            `Personalized for ${data.user.department} (${data.user.semester || "All"}): Explore campus blocks on the satellite map, branch library shelves, active discussions, and live MCQ challenges.`;

        const statsEl = document.getElementById("overviewStats");
        statsEl.innerHTML = "";
        [
            { label: "Available Rooms", val: `${data.stats.availableRooms}/${data.stats.roomsCount}`, sub: "Interactive satellite map" },
            { label: "Academic Notices", val: data.stats.noticesCount, sub: "JNCT / LNCT / RGPV" },
            { label: "Library Books", val: data.stats.booksCount, sub: "Exact rack & shelf" },
            { label: "Unread Alerts", val: data.stats.unreadNotifications, sub: "Real-time notifications", isUnreadTile: true }
        ].forEach((s) => {
            const tile = el("div", "card-3d card-3d-hover stat-tile");
            const lbl = el("div", "", s.label);
            lbl.style.cssText = "font-size:0.78rem; font-weight:700; color:var(--text-muted); text-transform:uppercase;";
            tile.appendChild(lbl);
            const numEl = el("div", "stat-num", String(s.val));
            if (s.isUnreadTile) numEl.dataset.statUnread = "1";
            tile.appendChild(numEl);
            const sub = el("div", "", s.sub);
            sub.style.cssText = "font-size:0.76rem; color:var(--text-secondary);";
            tile.appendChild(sub);
            statsEl.appendChild(tile);
        });

        const actionFeed = document.getElementById("overviewActionFeed");
        actionFeed.innerHTML = "";
        data.myLoans.forEach((l) => {
            const row = el("div", "alert alert-info");
            row.textContent = `Library (${l.status}): ${l.title} — ${l.due_date ? `Due ${l.due_date}` : `${l.block}, Shelf ${l.shelf_no}`}`;
            actionFeed.appendChild(row);
        });
        data.pendingChallenges.forEach((c) => {
            const row = el("div", "alert alert-success");
            row.textContent = `Quiz (${c.status}): ${c.branch_category} (${c.difficulty}, ${c.total_marks}m) — ${c.challenger_name}`;
            actionFeed.appendChild(row);
        });
        if (!data.myLoans.length && !data.pendingChallenges.length) {
            actionFeed.appendChild(el("div", "empty-state", "No pending book due dates or quiz challenges."));
        }

        const nList = document.getElementById("overviewNoticesList");
        nList.innerHTML = "";
        data.recentNotices.forEach((n) => {
            const item = el("button", "btn btn-ghost btn-sm", `[${n.institution}] ${n.title}`);
            item.style.cssText = "justify-content:flex-start; text-align:left;";
            item.addEventListener("click", () => switchSection("notices"));
            nList.appendChild(item);
        });

        const pList = document.getElementById("overviewPostsList");
        pList.innerHTML = "";
        data.recentPosts.forEach((p) => {
            const item = el("button", "btn btn-ghost btn-sm", `[${p.group_scope}] ${p.title}`);
            item.style.cssText = "justify-content:flex-start; text-align:left;";
            item.addEventListener("click", () => switchSection("community"));
            pList.appendChild(item);
        });

        const eList = document.getElementById("overviewEventsList");
        eList.innerHTML = "";
        data.upcomingEvents.forEach((ev) => {
            const box = el("div", "pill pill-sky", `${ev.event_date}: ${ev.title} (${ev.venue})`);
            box.style.cssText = "border-radius:10px; white-space:normal;";
            eList.appendChild(box);
        });

        updateNavBadges(data.stats.unreadByCategory);
        renderNotifications();
        initNotificationStream();

        if (!state.memoryRestored) {
            state.memoryRestored = true;
            const mem = data.memory && typeof data.memory === "object" ? data.memory : {};
            state.memory = mem;

            if (mem.theme && !localStorage.getItem("campusflow_theme")) {
                setTheme(mem.theme, "themeToggleBtn");
            }
            if (mem.noticeFilter && typeof mem.noticeFilter === "object") {
                state.noticeFilter = { ...state.noticeFilter, ...mem.noticeFilter };
                const nq = document.getElementById("noticeSearchInput");
                if (nq) nq.value = state.noticeFilter.q || "";
                const nbm = document.getElementById("noticeBookmarkToggle");
                if (nbm) nbm.classList.toggle("active", Boolean(state.noticeFilter.bookmarkedOnly));
            }
            if (mem.communityFilter && typeof mem.communityFilter === "object") {
                state.communityFilter = { ...state.communityFilter, ...mem.communityFilter };
            }
            if (mem.libraryFilters && typeof mem.libraryFilters === "object") {
                const lq = document.getElementById("libSearchInput");
                const la = document.getElementById("libAuthorInput");
                if (lq && mem.libraryFilters.q) lq.value = mem.libraryFilters.q;
                if (la && mem.libraryFilters.author) la.value = mem.libraryFilters.author;
            }

            renderSavedMemoryNotes();
        } else {
            renderSavedMemoryNotes();
        }
    } catch (err) {
        showToast(err.message, "error");
    }
}

function renderSavedMemoryNotes() {
    const listEl = document.getElementById("memoryNotesList");
    if (!listEl) return;
    const notes = Array.isArray(state.memory?.savedNotes) ? state.memory.savedNotes : [];
    listEl.innerHTML = "";
    if (!notes.length) {
        listEl.appendChild(el("div", "empty-state", "No personal notes saved yet. Add a note above and it will stay saved in your account."));
        return;
    }

    notes.forEach((note) => {
        const row = el("div", `memory-note-row ${note.done ? "done" : ""}`);
        const left = el("label", "");
        left.style.cssText = "display:flex; align-items:center; gap:10px; flex:1; min-width:0; cursor:pointer;";
        const cb = document.createElement("input");
        cb.type = "checkbox";
        cb.checked = Boolean(note.done);
        cb.style.width = "auto";
        cb.addEventListener("change", () => {
            const nextNotes = notes.map((item) =>
                item.id === note.id ? { ...item, done: cb.checked, updatedAt: new Date().toISOString() } : item
            );
            saveAccountMemory({ savedNotes: nextNotes });
            renderSavedMemoryNotes();
        });
        const txt = el("span", "", note.text);
        txt.style.cssText = "font-size:0.86rem; word-break:break-word;";
        left.appendChild(cb);
        left.appendChild(txt);

        const right = el("div", "");
        right.style.cssText = "display:flex; gap:6px; align-items:center; flex-shrink:0;";
        const del = el("button", "btn btn-ghost btn-sm", "Remove");
        del.addEventListener("click", () => {
            const nextNotes = notes.filter((item) => item.id !== note.id);
            saveAccountMemory({ savedNotes: nextNotes });
            renderSavedMemoryNotes();
            showToast("Note removed from account memory.");
        });
        right.appendChild(del);

        row.appendChild(left);
        row.appendChild(right);
        listEl.appendChild(row);
    });
}

document.getElementById("memoryNoteForm")?.addEventListener("submit", (e) => {
    e.preventDefault();
    const input = document.getElementById("memoryNoteInput");
    const text = input?.value.trim();
    if (!text) return;
    const currentNotes = Array.isArray(state.memory?.savedNotes) ? state.memory.savedNotes : [];
    const nextNotes = [
        { id: `note-${Date.now()}`, text, done: false, updatedAt: new Date().toISOString() },
        ...currentNotes
    ].slice(0, 40);
    input.value = "";
    saveAccountMemory({ savedNotes: nextNotes });
    renderSavedMemoryNotes();
    showToast("Saved to your account memory.");
});

function renderNotifications() {
    const badge = document.getElementById("notifUnreadBadge");
    const visibleNotifications = (state.notifications || []).filter(
        (n) =>
            n.status !== "declined" &&
            n.status !== "cleared" &&
            (n.category === "notice" || n.type === "notice" || n.type === "challenge" || n.category === "quiz")
    );
    const unread = visibleNotifications.filter((n) => !n.is_read).length;
    badge.textContent = String(unread);
    badge.hidden = unread === 0;
    badge.style.display = unread === 0 ? "none" : "inline-flex";

    const drop = document.getElementById("notifDropdown");
    drop.innerHTML = "";

    const head = el("div", "");
    head.style.cssText = "display:flex; justify-content:space-between; align-items:center; flex-wrap:wrap; gap:6px; padding:4px 6px 8px; border-bottom:1px solid var(--border-soft);";
    head.appendChild(el("strong", "", `Notification Centre (${unread} unread)`));

    const headActions = el("div", "");
    headActions.style.cssText = "display:flex; gap:6px; align-items:center; flex-wrap:wrap;";

    const readAllBtn = el("button", "btn btn-ghost btn-sm", "Mark all read");
    readAllBtn.disabled = unread === 0;
    readAllBtn.addEventListener("click", async () => {
        readAllBtn.disabled = true;
        readAllBtn.textContent = "Updating...";
        try {
            const res = await apiRequest("/api/campus/notifications/all/read", { method: "POST" });
            applyNotificationSnapshot(res);
            showToast("All notifications marked as read.");
        } catch (err) {
            showToast(err.message || "Failed to mark all read.", "error");
        } finally {
            readAllBtn.disabled = false;
            readAllBtn.textContent = "Mark all read";
        }
    });
    headActions.appendChild(readAllBtn);

    const clearAllBtn = el("button", "btn btn-danger btn-sm", "Clear All");
    clearAllBtn.disabled = visibleNotifications.length === 0;
    clearAllBtn.addEventListener("click", async (e) => {
        e.stopPropagation();
        clearAllBtn.disabled = true;
        clearAllBtn.textContent = "Clearing...";
        try {
            const res = await apiRequest("/api/campus/notifications", { method: "DELETE" });
            applyNotificationSnapshot(res);
            showToast("All notifications cleared.");
        } catch (err) {
            showToast(err.message || "Failed to clear notifications.", "error");
            clearAllBtn.disabled = false;
            clearAllBtn.textContent = "Clear All";
        }
    });
    headActions.appendChild(clearAllBtn);

    head.appendChild(headActions);
    drop.appendChild(head);

    if (!visibleNotifications.length) {
        drop.appendChild(el("div", "empty-state", "All caught up. No active notifications."));
        return;
    }

    const statusBadgeMeta = (n) => {
        if (n.status === "accepted") return { label: "Accepted", cls: "pill pill-emerald" };
        if (n.status === "pending") return { label: "Pending", cls: "pill pill-amber" };
        if (n.is_read || n.status === "read") return { label: "Read", cls: "pill" };
        return { label: "Unread", cls: "pill pill-sky" };
    };

    async function openNotificationTarget(n, dropEl) {
        if (!n.is_read) {
            try {
                const res = await apiRequest(`/api/campus/notifications/${n.id}/read`, { method: "POST" });
                applyNotificationSnapshot(res);
            } catch {
                // Continue opening target
            }
        }
        if (dropEl) dropEl.hidden = true;

        const targetSection = n.link_section || (n.category === "notice" || n.type === "notice" ? "notices" : "overview");
        switchSection(targetSection);

        if ((n.category === "notice" || n.type === "notice" || targetSection === "notices") && n.entity_id) {
            try {
                let noticeObj = (state.notices || []).find((item) => item.id === n.entity_id);
                if (!noticeObj) {
                    const nRes = await apiRequest(`/api/notices/${encodeURIComponent(n.entity_id)}`);
                    noticeObj = nRes.notice;
                }
                if (noticeObj) {
                    openNoticeModal(noticeObj);
                }
            } catch {
                // Notice list remains visible in background
            }
            return;
        }

        const challengeId = n.meta?.challengeId || (n.type === "challenge" ? n.entity_id : null);
        if (challengeId && targetSection === "quizzes") {
            try {
                await loadQuizzes();
                await openQuizMatchModal(challengeId);
            } catch {
                // Keep quizzes view open
            }
        }
    }

    visibleNotifications.slice(0, 20).forEach((n) => {
        const card = el("div", "");
        const isPendingInvitation =
            n.type === "challenge" &&
            n.meta?.challengeId &&
            n.status !== "accepted" &&
            n.status !== "declined" &&
            n.status !== "read" &&
            (n.status === "pending" || !n.is_read);

        card.style.cssText = `padding:10px; border-radius:10px; margin-top:6px; background:${n.is_read ? "var(--surface-soft)" : "var(--surface-tint)"}; border:1px solid var(--border-soft);${isPendingInvitation ? "" : " cursor:pointer;"}`;

        if (!isPendingInvitation) {
            card.addEventListener("click", (e) => {
                if (e.target.closest("button")) return;
                openNotificationTarget(n, drop);
            });
        }

        const top = el("div", "");
        top.style.cssText = "display:flex; justify-content:space-between; gap:6px; align-items:center;";
        top.appendChild(el("strong", "", n.title)).style.fontSize = "0.82rem";
        const st = statusBadgeMeta(n);
        top.appendChild(el("span", st.cls, st.label));
        card.appendChild(top);

        const msg = el("p", "", n.message);
        msg.style.cssText = "font-size:0.78rem; color:var(--text-secondary); margin:4px 0;";
        card.appendChild(msg);

        const ts = el("div", "", new Date(n.created_at).toLocaleString());
        ts.style.cssText = "font-size:0.7rem; color:var(--text-muted); margin-bottom:4px;";
        card.appendChild(ts);

        const actions = el("div", "");
        actions.style.cssText = "display:flex; gap:6px; flex-wrap:wrap;";

        if (isPendingInvitation) {
            const acc = el("button", "btn btn-primary btn-sm", "Accept");
            const dec = el("button", "btn btn-ghost btn-sm", "Decline");

            const handleRespond = async (actionType, clickedBtn, otherBtn) => {
                clickedBtn.disabled = true;
                otherBtn.disabled = true;
                const origLabel = clickedBtn.textContent;
                clickedBtn.textContent = "Processing...";
                try {
                    const res = await apiRequest(`/api/campus/notifications/${n.id}/respond`, {
                        method: "POST",
                        body: JSON.stringify({ action: actionType })
                    });
                    applyNotificationSnapshot(res.snapshot || res);
                    if (actionType === "accept") {
                        showToast("Challenge accepted! Opening live match...");
                        drop.hidden = true;
                        switchSection("quizzes");
                        if (res.challengeId) {
                            await loadQuizzes();
                            await openQuizMatchModal(res.challengeId);
                        }
                    } else {
                        showToast("Notification declined and removed.");
                    }
                } catch (err) {
                    showToast(err.message || `Failed to ${actionType} notification.`, "error");
                    clickedBtn.disabled = false;
                    otherBtn.disabled = false;
                    clickedBtn.textContent = origLabel;
                    loadOverview().catch(() => { });
                }
            };

            acc.addEventListener("click", () => handleRespond("accept", acc, dec));
            dec.addEventListener("click", () => handleRespond("decline", dec, acc));
            actions.appendChild(acc);
            actions.appendChild(dec);
        } else {
            const isNoticeNotif = n.category === "notice" || n.type === "notice" || n.link_section === "notices";
            const readOpenBtn = el("button", "btn btn-primary btn-sm", isNoticeNotif ? "Read Notice" : n.link_section ? "Read & Open" : "Mark Read");
            readOpenBtn.addEventListener("click", async () => {
                readOpenBtn.disabled = true;
                readOpenBtn.textContent = "Opening...";
                try {
                    await openNotificationTarget(n, drop);
                } catch (err) {
                    showToast(err.message || "Failed to open notification.", "error");
                    readOpenBtn.disabled = false;
                    readOpenBtn.textContent = isNoticeNotif ? "Read Notice" : n.link_section ? "Read & Open" : "Mark Read";
                }
            });
            actions.appendChild(readOpenBtn);
        }
        card.appendChild(actions);
        drop.appendChild(card);
    });
}

document.getElementById("notifBellBtn").addEventListener("click", async () => {
    const drop = document.getElementById("notifDropdown");
    drop.hidden = !drop.hidden;
    if (!drop.hidden) {
        const hasInfoUnread = (state.notifications || []).some(
            (n) => !n.is_read && (n.status === "unread" || !n.status)
        );
        if (hasInfoUnread) {
            try {
                const res = await apiRequest("/api/campus/notifications/mark-seen", { method: "POST" });
                applyNotificationSnapshot(res);
            } catch {
                // Keep UI usable
            }
        }
    }
});

// ---------- SATELLITE CAMPUS EXPLORER (MODULARIZED IN ./satelliteMap.js) ----------

// ---------- SMART LIBRARY ----------

async function loadLibrary() {
    const params = new URLSearchParams({
        q: document.getElementById("libSearchInput").value.trim(),
        author: document.getElementById("libAuthorInput").value.trim(),
        subject: document.getElementById("libSubjectSelect").value,
        branch: document.getElementById("libBranchSelect").value,
        availability: document.getElementById("libAvailSelect").value
    });

    try {
        const [data, loanData] = await Promise.all([
            apiRequest(`/api/library?${params.toString()}`),
            apiRequest("/api/library/loans")
        ]);
        fillSelectOptions(document.getElementById("libSubjectSelect"), data.subjects);
        fillSelectOptions(document.getElementById("libBranchSelect"), data.branches);
        fillSelectOptions(document.getElementById("libAvailSelect"), data.availabilityOptions);

        const activeLoanByBook = new Map();
        (loanData.loans || []).forEach((l) => {
            if ((l.status === "Requested" || l.status === "Issued") && !activeLoanByBook.has(l.book_id)) {
                activeLoanByBook.set(l.book_id, l);
            }
        });

        const grid = document.getElementById("libraryBooksGrid");
        grid.innerHTML = "";
        if (!data.books.length) {
            grid.appendChild(el("div", "empty-state", "No books match your search filters."));
        } else {
            data.books.forEach((b) => {
                const card = el("article", "card-3d card-3d-hover");
                card.style.padding = "18px";
                const top = el("div", "");
                top.style.cssText = "display:flex; justify-content:space-between; gap:8px; margin-bottom:6px; flex-wrap:wrap;";
                top.appendChild(el("span", "pill pill-sky", `${b.book_code} • ${b.subject} (${b.branch})`));
                top.appendChild(el("span", `pill ${b.available_copies > 0 ? "pill-emerald" : "pill-rose"}`, `${b.availability_status} (${b.available_copies}/${b.total_copies})`));
                card.appendChild(top);
                card.appendChild(el("h4", "", b.title));
                card.appendChild(el("p", "", `${b.author} • ${b.edition} • ISBN: ${b.isbn || "N/A"}`)).style.cssText = "font-size:0.82rem; color:var(--text-muted); margin:4px 0;";
                card.appendChild(el("div", "alert alert-info", `Section: ${b.block} • Shelf ${b.shelf_no}, Rack ${b.rack_no}`)).style.margin = "8px 0";
                const cardActions = el("div", "");
                cardActions.style.cssText = "display:flex; gap:8px; flex-wrap:wrap; align-items:center;";

                const activeLoan = activeLoanByBook.get(b.id);
                if (activeLoan?.status === "Requested") {
                    cardActions.appendChild(el("span", "pill pill-amber", "Request Pending"));
                    const cancelBtn = el("button", "btn btn-danger btn-sm", "Cancel Request");
                    cancelBtn.addEventListener("click", async () => {
                        cancelBtn.disabled = true;
                        cancelBtn.textContent = "Cancelling...";
                        try {
                            const r = await apiRequest(`/api/library/requests/${encodeURIComponent(b.id)}`, { method: "DELETE" });
                            showToast(r.message || "Book request cancelled.", "info");
                            loadLibrary();
                        } catch (err) {
                            showToast(err.message, "error");
                            cancelBtn.disabled = false;
                            cancelBtn.textContent = "Cancel Request";
                        }
                    });
                    cardActions.appendChild(cancelBtn);
                } else if (activeLoan?.status === "Issued") {
                    cardActions.appendChild(el("span", "pill pill-emerald", `Issued to You${activeLoan.due_date ? ` • Due ${activeLoan.due_date}` : ""}`));
                } else {
                    const reqBtn = el("button", "btn btn-primary btn-sm", "Request Book");
                    reqBtn.addEventListener("click", async () => {
                        reqBtn.disabled = true;
                        reqBtn.textContent = "Requesting...";
                        try {
                            const r = await apiRequest("/api/library/requests", { method: "POST", body: JSON.stringify({ bookId: b.id }) });
                            showToast(r.message);
                            loadLibrary();
                        } catch (err) {
                            showToast(err.message, "error");
                            reqBtn.disabled = false;
                            reqBtn.textContent = "Request Book";
                        }
                    });
                    cardActions.appendChild(reqBtn);
                }

                if (["admin", "librarian"].includes(state.user?.role)) {
                    const editBkBtn = el("button", "btn btn-secondary btn-sm", "Edit Book");
                    editBkBtn.addEventListener("click", () => startEditBook(b));
                    cardActions.appendChild(editBkBtn);
                }
                card.appendChild(cardActions);
                grid.appendChild(card);
            });
        }

        const loansEl = document.getElementById("myLoansList");
        loansEl.innerHTML = "";
        if (!loanData.loans.length) {
            loansEl.appendChild(el("div", "empty-state", "No book requests or borrowing history yet."));
        } else {
            loanData.loans.forEach((l) => {
                const row = el("div", "alert alert-info");
                row.style.cssText = "display:flex; justify-content:space-between; align-items:center; flex-wrap:wrap; gap:8px;";
                const txt = el("span", "", `[${l.status}] ${l.title} (${l.book_code}) • Shelf ${l.shelf_no}, Rack ${l.rack_no} ${l.due_date ? `• Due Date: ${l.due_date}` : ""}`);
                row.appendChild(txt);
                if (l.status === "Requested") {
                    const cBtn = el("button", "btn btn-danger btn-sm", "Cancel Request");
                    cBtn.addEventListener("click", async () => {
                        cBtn.disabled = true;
                        cBtn.textContent = "Cancelling...";
                        try {
                            const r = await apiRequest(`/api/library/loans/${encodeURIComponent(l.id)}`, { method: "DELETE" });
                            showToast(r.message || "Book request cancelled.", "info");
                            loadLibrary();
                        } catch (err) {
                            showToast(err.message, "error");
                            cBtn.disabled = false;
                            cBtn.textContent = "Cancel Request";
                        }
                    });
                    row.appendChild(cBtn);
                }
                loansEl.appendChild(row);
            });
        }
        markEntityRead("library");

        if (["admin", "librarian"].includes(state.user?.role)) {
            const allLoans = await apiRequest("/api/library/loans?scope=all");
            const qBox = document.getElementById("allLoansQueue");
            qBox.innerHTML = "<h4>Issue / Return Management Queue</h4>";
            allLoans.loans.forEach((l) => {
                const row = el("div", "");
                row.style.cssText = "display:flex; justify-content:space-between; align-items:center; flex-wrap:wrap; gap:8px; padding:8px; border:1px solid var(--border-soft); border-radius:10px;";
                row.appendChild(el("span", "", `${l.student_name} — ${l.title} [${l.status}]`));
                const btns = el("div", "");
                btns.style.cssText = "display:flex; gap:6px;";
                if (l.status === "Requested") {
                    const iss = el("button", "btn btn-primary btn-sm", "Issue");
                    iss.addEventListener("click", async () => {
                        await apiRequest(`/api/library/loans/${l.id}`, { method: "PATCH", body: JSON.stringify({ action: "issue" }) });
                        showToast("Book issued.");
                        loadLibrary();
                    });
                    btns.appendChild(iss);
                }
                if (l.status === "Issued") {
                    const ret = el("button", "btn btn-secondary btn-sm", "Mark Returned");
                    ret.addEventListener("click", async () => {
                        await apiRequest(`/api/library/loans/${l.id}`, { method: "PATCH", body: JSON.stringify({ action: "return" }) });
                        showToast("Book returned.");
                        loadLibrary();
                    });
                    btns.appendChild(ret);
                }
                row.appendChild(btns);
                qBox.appendChild(row);
            });
        }
    } catch (err) {
        showToast(err.message, "error");
    }
}

function startEditBook(b) {
    const editIdEl = document.getElementById("bkEditId");
    if (!editIdEl) return;
    editIdEl.value = b.id;
    document.getElementById("bkCode").value = b.book_code || "";
    document.getElementById("bkTitle").value = b.title || "";
    document.getElementById("bkAuthor").value = b.author || "";
    document.getElementById("bkSubject").value = b.subject || "";
    document.getElementById("bkBranch").value = b.branch || "";
    document.getElementById("bkBlock").value = b.block || "Central Library";
    document.getElementById("bkShelf").value = b.shelf_no || "";
    document.getElementById("bkRack").value = b.rack_no || "";
    document.getElementById("bkCopies").value = b.total_copies || 1;
    document.getElementById("bkSubmitBtn").textContent = "Update Book";
    document.getElementById("bkCancelBtn").hidden = false;
    document.getElementById("addBookForm").scrollIntoView({ behavior: "smooth", block: "center" });
}

function resetBookForm() {
    const editIdEl = document.getElementById("bkEditId");
    if (editIdEl) editIdEl.value = "";
    document.getElementById("addBookForm")?.reset();
    const btn = document.getElementById("bkSubmitBtn");
    const cancelBtn = document.getElementById("bkCancelBtn");
    if (btn) btn.textContent = "Add Book";
    if (cancelBtn) cancelBtn.hidden = true;
}

document.getElementById("bkCancelBtn")?.addEventListener("click", resetBookForm);

["libSearchInput", "libAuthorInput", "libSubjectSelect", "libBranchSelect", "libAvailSelect"].forEach((id) => {
    const onLibChange = () => {
        if (state.memoryRestored) {
            saveAccountMemory({
                libraryFilters: {
                    q: document.getElementById("libSearchInput").value.trim(),
                    author: document.getElementById("libAuthorInput").value.trim()
                }
            });
        }
        loadLibrary();
    };
    document.getElementById(id).addEventListener("input", onLibChange);
    document.getElementById(id).addEventListener("change", onLibChange);
});

document.getElementById("addBookForm").addEventListener("submit", async (e) => {
    e.preventDefault();
    const editId = document.getElementById("bkEditId")?.value || "";
    const payload = {
        bookCode: document.getElementById("bkCode").value,
        title: document.getElementById("bkTitle").value,
        author: document.getElementById("bkAuthor").value,
        subject: document.getElementById("bkSubject").value,
        branch: document.getElementById("bkBranch").value,
        block: document.getElementById("bkBlock").value,
        shelfNo: document.getElementById("bkShelf").value,
        rackNo: document.getElementById("bkRack").value,
        totalCopies: Number(document.getElementById("bkCopies").value)
    };
    try {
        if (editId) {
            await apiRequest(`/api/library/books/${editId}`, { method: "PUT", body: JSON.stringify(payload) });
            showToast("Book details updated in library catalogue.");
        } else {
            await apiRequest("/api/library/books", { method: "POST", body: JSON.stringify(payload) });
            showToast("Book added to library catalogue.");
        }
        resetBookForm();
        loadLibrary();
    } catch (err) {
        showToast(err.message, "error");
    }
});

// ---------- ONLINE E-BOOK LIBRARY & READER WINDOW ----------

let ebookFontSizePx = 15;

function switchLibraryMode(mode = "physical") {
    const physicalPane = document.getElementById("libPhysicalPane");
    const ebookPane = document.getElementById("libEbookPane");
    const physBtn = document.getElementById("libModePhysicalBtn");
    const ebBtn = document.getElementById("libModeEbookBtn");
    const isEbook = mode === "ebooks";
    if (physicalPane) physicalPane.hidden = isEbook;
    if (ebookPane) ebookPane.hidden = !isEbook;
    if (physBtn) physBtn.className = `btn btn-sm ${isEbook ? "btn-secondary" : "btn-primary"}`;
    if (ebBtn) ebBtn.className = `btn btn-sm ${isEbook ? "btn-primary" : "btn-secondary"}`;
    if (isEbook) loadEbooks();
}

function openEbookReader(eb) {
    const modal = document.getElementById("ebookReaderModal");
    if (!modal || !eb) return;
    document.getElementById("ebookModalMetaPill").textContent = `${eb.branch} • ${eb.subject} • ${eb.edition || "Online E-Book"}`;
    document.getElementById("ebookModalTitle").textContent = eb.title;
    document.getElementById("ebookModalAuthor").textContent = `By ${eb.author}${eb.isbn ? ` • ISBN: ${eb.isbn}` : ""} • ~${eb.pages_estimate || 320} pages`;
    document.getElementById("ebookModalSummary").textContent = eb.summary || "Online engineering study reader.";
    const extLink = document.getElementById("ebookExternalOpenLink");
    if (extLink) {
        extLink.href = eb.open_url || `https://openlibrary.org/search?q=${encodeURIComponent(eb.title)}`;
    }

    const chapters = Array.isArray(eb.chapters) && eb.chapters.length
        ? eb.chapters
        : [{ title: "Overview & Notes", keyTopics: eb.subject, summaryNotes: eb.summary }];
    const tabsEl = document.getElementById("ebookChapterTabs");
    const bodyEl = document.getElementById("ebookReaderBody");
    bodyEl.style.fontSize = `${ebookFontSizePx}px`;

    const renderChapter = (idx) => {
        const ch = chapters[idx] || chapters[0];
        Array.from(tabsEl.children).forEach((btn, i) => {
            btn.className = `btn btn-sm ${i === idx ? "btn-primary" : "btn-secondary"}`;
        });
        bodyEl.innerHTML = "";
        bodyEl.appendChild(el("h3", "", ch.title)).style.marginBottom = "6px";
        const kp = el("div", "pill pill-sky", `Key Topics: ${ch.keyTopics || eb.subject}`);
        kp.style.marginBottom = "12px";
        bodyEl.appendChild(kp);
        const notes = el("div", "", ch.summaryNotes || eb.summary);
        notes.style.cssText = "white-space:pre-line; color:var(--text-primary);";
        bodyEl.appendChild(notes);
    };

    tabsEl.innerHTML = "";
    chapters.forEach((ch, idx) => {
        const b = el("button", "btn btn-sm btn-secondary", `Ch. ${idx + 1}`);
        b.type = "button";
        b.title = ch.title;
        b.addEventListener("click", () => renderChapter(idx));
        tabsEl.appendChild(b);
    });
    renderChapter(0);
    modal.hidden = false;
}

async function loadEbooks() {
    const q = document.getElementById("ebookSearchInput")?.value.trim() || "";
    const author = document.getElementById("ebookAuthorInput")?.value.trim() || "";
    const branch = document.getElementById("ebookBranchSelect")?.value || "All";
    try {
        const params = new URLSearchParams({ q, author, branch });
        const data = await apiRequest(`/api/library/ebooks?${params.toString()}`);
        fillSelectOptions(document.getElementById("ebookBranchSelect"), data.branches || ["All"]);

        const grid = document.getElementById("ebookCardsGrid");
        if (!grid) return;
        grid.innerHTML = "";
        if (!data.ebooks?.length) {
            grid.appendChild(
                el(
                    "div",
                    "empty-state",
                    `No pre-indexed e-book matched "${q || author}". Click "Find / Open via Gemini AI" above to generate its interactive online study reader!`
                )
            );
            return;
        }
        data.ebooks.forEach((eb) => {
            const card = el("article", "card-3d card-3d-hover");
            card.style.cssText = "padding:18px; display:flex; flex-direction:column; gap:8px;";
            const top = el("div", "");
            top.style.cssText = "display:flex; justify-content:space-between; gap:8px; flex-wrap:wrap;";
            top.appendChild(el("span", "pill pill-cyan", `${eb.branch} • ${eb.subject}`));
            top.appendChild(el("span", "pill pill-emerald", `${(eb.chapters || []).length} Chapters Online`));
            card.appendChild(top);
            card.appendChild(el("h4", "", eb.title));
            card.appendChild(el("div", "", `Author: ${eb.author} • ${eb.edition}`)).style.cssText = "font-size:0.82rem; color:var(--text-muted); font-weight:600;";
            card.appendChild(el("p", "", eb.summary)).style.cssText = "font-size:0.82rem; color:var(--text-secondary); line-height:1.45;";
            const foot = el("div", "");
            foot.style.cssText = "display:flex; gap:8px; flex-wrap:wrap; margin-top:auto;";
            const readBtn = el("button", "btn btn-primary btn-sm", "Read Online");
            readBtn.type = "button";
            readBtn.addEventListener("click", () => openEbookReader(eb));
            foot.appendChild(readBtn);
            if (eb.open_url) {
                const ext = el("a", "btn btn-secondary btn-sm", "Open Source ↗");
                ext.href = eb.open_url;
                ext.target = "_blank";
                ext.rel = "noopener noreferrer";
                foot.appendChild(ext);
            }
            card.appendChild(foot);
            grid.appendChild(card);
        });
    } catch (err) {
        showToast(err.message, "error");
    }
}

document.getElementById("libModePhysicalBtn")?.addEventListener("click", () => switchLibraryMode("physical"));
document.getElementById("libModeEbookBtn")?.addEventListener("click", () => switchLibraryMode("ebooks"));

let ebookSearchDebounce = null;
["ebookSearchInput", "ebookAuthorInput"].forEach((id) => {
    document.getElementById(id)?.addEventListener("input", () => {
        clearTimeout(ebookSearchDebounce);
        ebookSearchDebounce = setTimeout(loadEbooks, 220);
    });
});
document.getElementById("ebookBranchSelect")?.addEventListener("change", loadEbooks);

document.getElementById("ebookGeminiFindBtn")?.addEventListener("click", async () => {
    const btn = document.getElementById("ebookGeminiFindBtn");
    const title = document.getElementById("ebookSearchInput")?.value.trim() || "";
    const author = document.getElementById("ebookAuthorInput")?.value.trim() || "";
    const branch = document.getElementById("ebookBranchSelect")?.value || "CSE";
    if (!title && !author) {
        showToast("Type a book title, topic, or author name to open with Gemini AI.", "info");
        return;
    }
    btn.disabled = true;
    btn.textContent = "Preparing E-Book...";
    try {
        const res = await apiRequest("/api/library/ebooks/lookup", {
            method: "POST",
            body: JSON.stringify({ title, author, branch: branch === "All" ? (state.user?.department || "CSE") : branch })
        });
        if (res.ebook) {
            openEbookReader(res.ebook);
            await loadEbooks();
            showToast(`Opened Online E-Book Reader for "${res.ebook.title}".`);
        }
    } catch (err) {
        showToast(err.message, "error");
    } finally {
        btn.disabled = false;
        btn.textContent = "Find / Open via Gemini AI";
    }
});

document.getElementById("closeEbookModalBtn")?.addEventListener("click", () => {
    document.getElementById("ebookReaderModal").hidden = true;
});
document.getElementById("ebookReaderModal")?.addEventListener("click", (e) => {
    if (e.target.id === "ebookReaderModal") e.target.hidden = true;
});
document.getElementById("ebookFontUpBtn")?.addEventListener("click", () => {
    ebookFontSizePx = Math.min(22, ebookFontSizePx + 1);
    const body = document.getElementById("ebookReaderBody");
    if (body) body.style.fontSize = `${ebookFontSizePx}px`;
});
document.getElementById("ebookFontDownBtn")?.addEventListener("click", () => {
    ebookFontSizePx = Math.max(12, ebookFontSizePx - 1);
    const body = document.getElementById("ebookReaderBody");
    if (body) body.style.fontSize = `${ebookFontSizePx}px`;
});

// ---------- NOTICEBOARD & AI ----------

async function loadNotices() {
    const params = new URLSearchParams({
        q: state.noticeFilter.q,
        category: state.noticeFilter.category,
        institution: state.noticeFilter.institution,
        semester: state.noticeFilter.semester,
        dateFrom: state.noticeFilter.dateFrom,
        bookmarkedOnly: String(state.noticeFilter.bookmarkedOnly)
    });

    try {
        const data = await apiRequest(`/api/notices?${params.toString()}`);
        state.notices = data.notices;
        rgpvHub?.renderNoticeSyncBanner(data.latestSync);

        fillSelectOptions(document.getElementById("noticeInstSelect"), data.institutions);
        fillSelectOptions(document.getElementById("noticeSemSelect"), data.semesters);

        const pills = document.getElementById("noticeCategoryPills");
        pills.innerHTML = "";
        data.categories.forEach((cat) => {
            const p = el("button", `filter-pill${cat === state.noticeFilter.category ? " active" : ""}`, cat);
            p.addEventListener("click", () => {
                state.noticeFilter.category = cat;
                loadNotices();
            });
            pills.appendChild(p);
        });

        const grid = document.getElementById("noticesGrid");
        grid.innerHTML = "";
        if (!data.notices.length) {
            grid.appendChild(el("div", "empty-state", "No notices matched your filters."));
            return;
        }

        data.notices.forEach((n) => {
            const card = el("article", "card-3d card-3d-hover");
            card.style.padding = "18px";
            const top = el("div", "");
            top.style.cssText = "display:flex; justify-content:space-between; gap:6px; flex-wrap:wrap; margin-bottom:6px;";
            top.appendChild(el("span", "pill pill-sky", `${n.institution} • ${n.category} • ${n.published_date}`));
            top.appendChild(el("span", `pill ${n.priority === "Urgent" ? "pill-rose" : n.isVerified ? "pill-emerald" : "pill-amber"}`, `${n.priority} • ${n.source_label}`));
            card.appendChild(top);

            card.appendChild(el("h4", "", n.title));
            card.appendChild(el("p", "", n.body)).style.cssText = "font-size:0.85rem; color:var(--text-secondary); margin:8px 0;";

            const row = el("div", "");
            row.style.cssText = "display:flex; gap:8px; flex-wrap:wrap;";
            const sumBtn = el("button", "btn btn-primary btn-sm", "Read & AI Summarize");
            sumBtn.addEventListener("click", () => openNoticeModal(n));
            const bmBtn = el("button", "btn btn-secondary btn-sm", n.isBookmarked ? "Saved" : "Save Notice");
            bmBtn.addEventListener("click", async () => {
                await apiRequest(`/api/notices/${n.id}/bookmark`, { method: "POST" });
                loadNotices();
            });
            row.appendChild(sumBtn);
            row.appendChild(bmBtn);
            if (n.source_url) {
                const srcLink = el("a", "btn btn-ghost btn-sm", "Official Portal ↗");
                srcLink.href = n.source_url;
                srcLink.target = "_blank";
                srcLink.rel = "noopener noreferrer";
                row.appendChild(srcLink);
            }
            if (["admin", "faculty"].includes(state.user?.role)) {
                const editNotBtn = el("button", "btn btn-ghost btn-sm", "Edit");
                editNotBtn.addEventListener("click", () => startEditNotice(n));
                row.appendChild(editNotBtn);
                if (state.user?.role === "admin" || n.created_by === state.user?.id) {
                    const delNotBtn = el("button", "btn btn-danger btn-sm", "Delete");
                    delNotBtn.addEventListener("click", async () => {
                        delNotBtn.disabled = true;
                        try {
                            await apiRequest(`/api/notices/${n.id}`, { method: "DELETE" });
                            showToast("Notice removed.");
                            loadNotices();
                        } catch (err) {
                            showToast(err.message, "error");
                            delNotBtn.disabled = false;
                        }
                    });
                    row.appendChild(delNotBtn);
                }
            }
            card.appendChild(row);
            grid.appendChild(card);
        });
    } catch (err) {
        showToast(err.message, "error");
    }
}

function saveNoticeFiltersToMemory() {
    if (state.memoryRestored) {
        saveAccountMemory({ noticeFilter: state.noticeFilter });
    }
}

document.getElementById("noticeSearchInput").addEventListener("input", (e) => {
    state.noticeFilter.q = e.target.value.trim();
    saveNoticeFiltersToMemory();
    loadNotices();
});
document.getElementById("noticeInstSelect").addEventListener("change", (e) => {
    state.noticeFilter.institution = e.target.value;
    saveNoticeFiltersToMemory();
    loadNotices();
});
document.getElementById("noticeSemSelect").addEventListener("change", (e) => {
    state.noticeFilter.semester = e.target.value;
    saveNoticeFiltersToMemory();
    loadNotices();
});
document.getElementById("noticeDateFrom").addEventListener("change", (e) => {
    state.noticeFilter.dateFrom = e.target.value;
    saveNoticeFiltersToMemory();
    loadNotices();
});
document.getElementById("noticeBookmarkToggle").addEventListener("click", (e) => {
    state.noticeFilter.bookmarkedOnly = !state.noticeFilter.bookmarkedOnly;
    e.currentTarget.classList.toggle("active", state.noticeFilter.bookmarkedOnly);
    saveNoticeFiltersToMemory();
    loadNotices();
});

function openNoticeModal(n) {
    state.activeNotice = n;
    markEntityRead("notice", n.id);
    document.getElementById("modalNotCat").textContent = `${n.institution} • ${n.category} • ${n.published_date}`;
    document.getElementById("modalNotTitle").textContent = n.title;
    document.getElementById("modalNotMeta").textContent = `Source: ${n.source_label} • Semester: ${n.semester} • Dept: ${n.department}`;
    document.getElementById("modalNotBody").textContent = n.body;

    const srcWrap = document.getElementById("modalNotSourceWrap");
    srcWrap.innerHTML = "";
    if (n.source_url) {
        const a = el("a", "btn btn-secondary btn-sm", `Verify at Official Source (${n.source_url}) ↗`);
        a.href = n.source_url;
        a.target = "_blank";
        a.rel = "noopener noreferrer";
        srcWrap.appendChild(a);
        srcWrap.hidden = false;
    } else {
        srcWrap.hidden = true;
    }

    document.getElementById("modalSumBox").hidden = true;
    document.getElementById("modalSumErr").hidden = true;
    document.getElementById("noticeModal").hidden = false;
}

document.getElementById("closeNoticeModal").addEventListener("click", () => {
    document.getElementById("noticeModal").hidden = true;
});

document.getElementById("summarizeNoticeBtn").addEventListener("click", async () => {
    if (!state.activeNotice) return;
    const btn = document.getElementById("summarizeNoticeBtn");
    const box = document.getElementById("modalSumBox");
    const errBox = document.getElementById("modalSumErr");
    btn.disabled = true;
    btn.innerHTML = '<span class="spinner"></span> Summarizing with Gemini...';
    box.hidden = true;
    errBox.hidden = true;

    try {
        const res = await apiRequest("/api/ai/summarize-notice", {
            method: "POST",
            body: JSON.stringify({ noticeId: state.activeNotice.id })
        });
        const s = res.summary;
        box.innerHTML = "";
        box.appendChild(el("strong", "", "Gemini AI Summary (Verified Facts Only)"));
        box.appendChild(el("p", "", s.overview));
        box.appendChild(el("p", "", `Eligibility: ${s.eligibility}`));
        box.appendChild(el("p", "", `Important Dates: ${(s.importantDates || []).join("; ")}`));
        box.appendChild(el("p", "", `Required Actions: ${(s.requiredActions || []).join("; ")}`));
        box.hidden = false;
    } catch (err) {
        errBox.textContent = err.message;
        errBox.hidden = false;
    } finally {
        btn.disabled = false;
        btn.textContent = "Summarize with Gemini AI";
    }
});

document.getElementById("askAiNoticeBtn").addEventListener("click", () => {
    if (!state.activeNotice) return;
    const title = state.activeNotice.title;
    document.getElementById("noticeModal").hidden = true;
    assistant?.askQuestion(`Explain the key dates and student actions for notice: "${title}".`);
});

function startEditNotice(n) {
    const editIdEl = document.getElementById("notEditId");
    if (!editIdEl) return;
    editIdEl.value = n.id;
    document.getElementById("notTitle").value = n.title || "";
    document.getElementById("notInst").value = n.institution || "JNCT";
    document.getElementById("notCategory").value = n.category || "Examination Forms";
    document.getElementById("notSem").value = n.semester || "All";
    document.getElementById("notSource").value = n.source_label || "";
    document.getElementById("notUrl").value = n.source_url || "";
    document.getElementById("notBody").value = n.body || "";
    document.getElementById("notSubmitBtn").textContent = "Update Notice";
    document.getElementById("notCancelBtn").hidden = false;
    document.getElementById("publishNoticeForm").scrollIntoView({ behavior: "smooth", block: "center" });
}

function resetNoticeForm() {
    const editIdEl = document.getElementById("notEditId");
    if (editIdEl) editIdEl.value = "";
    document.getElementById("publishNoticeForm")?.reset();
    const btn = document.getElementById("notSubmitBtn");
    const cancelBtn = document.getElementById("notCancelBtn");
    if (btn) btn.textContent = "Publish & Notify Students";
    if (cancelBtn) cancelBtn.hidden = true;
}

document.getElementById("notCancelBtn")?.addEventListener("click", resetNoticeForm);

document.getElementById("publishNoticeForm").addEventListener("submit", async (e) => {
    e.preventDefault();
    const editId = document.getElementById("notEditId")?.value || "";
    const payload = {
        title: document.getElementById("notTitle").value,
        institution: document.getElementById("notInst").value,
        category: document.getElementById("notCategory").value,
        semester: document.getElementById("notSem").value,
        sourceLabel: document.getElementById("notSource").value,
        sourceUrl: document.getElementById("notUrl").value,
        body: document.getElementById("notBody").value
    };
    try {
        const res = editId
            ? await apiRequest(`/api/notices/${editId}`, { method: "PUT", body: JSON.stringify(payload) })
            : await apiRequest("/api/notices", { method: "POST", body: JSON.stringify(payload) });
        showToast(res.message);
        resetNoticeForm();
        loadNotices();
    } catch (err) {
        showToast(err.message, "error");
    }
});

// ---------- STUDENT COMMUNITY ----------

async function loadCommunity() {
    const params = new URLSearchParams({
        q: state.communityFilter.q,
        scope: state.communityFilter.scope,
        bookmarkedOnly: String(state.communityFilter.bookmarkedOnly)
    });

    try {
        const data = await apiRequest(`/api/community/posts?${params.toString()}`);
        const list = document.getElementById("communityPostsList");
        list.innerHTML = "";

        if (!data.posts.length) {
            list.appendChild(el("div", "empty-state", "No community posts match your filters."));
            return;
        }

        data.posts.forEach((p) => {
            const card = el("article", "card-3d");
            card.style.padding = "18px";
            const top = el("div", "");
            top.style.cssText = "display:flex; justify-content:space-between; gap:8px; flex-wrap:wrap; margin-bottom:6px;";
            top.appendChild(el("span", "pill pill-sky", `${p.group_scope} • ${p.post_type} • ${p.branch} (${p.semester})`));
            top.appendChild(el("span", "", `${p.author_name} • ${p.author_dept}`)).style.cssText = "font-size:0.78rem; color:var(--text-muted);";
            card.appendChild(top);
            card.appendChild(el("h4", "", p.title));
            card.appendChild(el("p", "", p.body)).style.cssText = "font-size:0.88rem; color:var(--text-secondary); margin:8px 0;";

            if (p.tags?.length) {
                const tRow = el("div", "");
                tRow.style.cssText = "display:flex; gap:6px; flex-wrap:wrap; margin-bottom:8px;";
                p.tags.forEach((tg) => tRow.appendChild(el("span", "pill", `#${tg}`)));
                card.appendChild(tRow);
            }

            const actions = el("div", "");
            actions.style.cssText = "display:flex; gap:8px; flex-wrap:wrap; margin-bottom:10px;";
            const likeBtn = el("button", "btn btn-secondary btn-sm", `${p.isLiked ? "Liked" : "Like"} (${p.likesCount})`);
            likeBtn.addEventListener("click", async () => {
                await apiRequest(`/api/community/posts/${p.id}/like`, { method: "POST" });
                markEntityRead("community", p.id);
                loadCommunity();
            });
            const bmBtn = el("button", "btn btn-ghost btn-sm", p.isBookmarked ? "Saved" : "Bookmark");
            bmBtn.addEventListener("click", async () => {
                await apiRequest(`/api/community/posts/${p.id}/bookmark`, { method: "POST" });
                markEntityRead("community", p.id);
                loadCommunity();
            });
            const repBtn = el("button", "btn btn-danger btn-sm", "Report");
            repBtn.addEventListener("click", async () => {
                await apiRequest(`/api/community/posts/${p.id}/report`, { method: "POST", body: JSON.stringify({ reason: "Reported for moderation" }) });
                showToast("Post reported to moderators.", "info");
            });
            card.addEventListener("click", (evt) => {
                if (!evt.target.closest("button, form, input")) {
                    markEntityRead("community", p.id);
                }
            });
            actions.appendChild(likeBtn);
            actions.appendChild(bmBtn);
            actions.appendChild(repBtn);
            card.appendChild(actions);

            if (p.comments.length) {
                const cBox = el("div", "");
                cBox.style.cssText = "display:flex; flex-direction:column; gap:6px; padding:10px; border-radius:10px; background:var(--surface-soft); margin-bottom:8px;";
                p.comments.forEach((c) => {
                    cBox.appendChild(el("div", "", `${c.author_name}: ${c.body}`)).style.fontSize = "0.82rem";
                });
                card.appendChild(cBox);
            }

            const replyRow = el("form", "");
            replyRow.style.cssText = "display:flex; gap:8px;";
            const rInput = document.createElement("input");
            rInput.type = "text";
            rInput.placeholder = "Write an answer or reply...";
            rInput.required = true;
            rInput.style.cssText = "flex:1; padding:8px 10px; border-radius:8px; border:1px solid var(--border-soft); background:var(--input-bg);";
            const rBtn = el("button", "btn btn-primary btn-sm", "Reply");
            rBtn.type = "submit";
            replyRow.appendChild(rInput);
            replyRow.appendChild(rBtn);
            replyRow.addEventListener("submit", async (e) => {
                e.preventDefault();
                await apiRequest(`/api/community/posts/${p.id}/comments`, {
                    method: "POST",
                    body: JSON.stringify({ body: rInput.value })
                });
                markEntityRead("community", p.id);
                loadCommunity();
            });
            card.appendChild(replyRow);

            list.appendChild(card);
        });
    } catch (err) {
        showToast(err.message, "error");
    }
}

document.getElementById("createPostForm").addEventListener("submit", async (e) => {
    e.preventDefault();
    try {
        await apiRequest("/api/community/posts", {
            method: "POST",
            body: JSON.stringify({
                title: document.getElementById("postTitle").value,
                groupScope: document.getElementById("postScope").value,
                postType: document.getElementById("postType").value,
                branch: document.getElementById("postBranch").value,
                semester: document.getElementById("postSemester").value,
                subject: document.getElementById("postSubject").value,
                tags: document.getElementById("postTags").value,
                body: document.getElementById("postBody").value
            })
        });
        showToast("Post published to Student Community!");
        e.target.reset();
        loadCommunity();
    } catch (err) {
        showToast(err.message, "error");
    }
});

function saveCommunityFilterMemory() {
    if (state.memoryRestored) {
        saveAccountMemory({ communityFilter: state.communityFilter });
    }
}

document.getElementById("communitySearchInput").addEventListener("input", (e) => {
    state.communityFilter.q = e.target.value.trim();
    saveCommunityFilterMemory();
    loadCommunity();
});
document.getElementById("communityScopeSelect").addEventListener("change", (e) => {
    state.communityFilter.scope = e.target.value;
    saveCommunityFilterMemory();
    loadCommunity();
});
document.getElementById("communityBookmarkToggle").addEventListener("click", (e) => {
    state.communityFilter.bookmarkedOnly = !state.communityFilter.bookmarkedOnly;
    e.currentTarget.classList.toggle("active", state.communityFilter.bookmarkedOnly);
    saveCommunityFilterMemory();
    loadCommunity();
});

// ---------- UPGRADED LIVE MCQ QUIZ ARENA, FORFEIT & COMPLETE RESULTS ----------

document.getElementById("quizMarks").addEventListener("change", (e) => {
    const marks = Number(e.target.value);
    const map = { 10: [5, 3], 20: [10, 5], 30: [15, 8], 50: [25, 13] };
    const [qCount, mins] = map[marks] || [5, 3];
    document.getElementById("quizQCount").value = qCount;
    document.getElementById("quizDurationMin").value = mins;
});

let currentLbScope = "global";

function animateCreditCounter(elNode, targetVal) {
    if (!elNode) return;
    const end = Math.max(0, Number(targetVal) || 0);
    const start = Math.max(0, Number(elNode.dataset.lastCredits || 0));
    elNode.dataset.lastCredits = String(end);
    if (start === end) {
        elNode.textContent = String(end);
        return;
    }
    const startTime = performance.now();
    const duration = 450;
    const step = (now) => {
        const t = Math.min(1, (now - startTime) / duration);
        elNode.textContent = String(Math.round(start + (end - start) * t));
        if (t < 1) requestAnimationFrame(step);
    };
    requestAnimationFrame(step);
}

let activeAchFilter = "all";
let cachedAchievementsList = [];

function renderAchievementsGrid(container, achievements = [], filterCategory = "all") {
    if (!container) return;
    container.innerHTML = "";
    const filtered =
        filterCategory && filterCategory !== "all"
            ? achievements.filter((a) => (a.category || "academic") === filterCategory)
            : achievements;
    if (!filtered.length) {
        container.appendChild(el("div", "empty-state", "No achievements in this category yet."));
        return;
    }
    filtered.forEach((a) => {
        const card = el("div", `achievement-card ${a.unlocked ? "" : "locked"}`);
        const icon = el("span", "achievement-icon", a.icon || "🏅");
        const body = el("div", "");
        body.style.minWidth = "0";
        body.appendChild(el("strong", "", `${a.title}${a.unlocked ? " ✓" : ""}`)).style.fontSize = "0.84rem";
        const desc = el("p", "", `${a.description} (+${a.creditBonus} cr)`);
        desc.style.cssText = "font-size:0.75rem; color:var(--text-secondary); margin-top:2px;";
        body.appendChild(desc);
        card.appendChild(icon);
        card.appendChild(body);
        container.appendChild(card);
    });
}

function renderCreditTrackStepper(milestones = []) {
    const stepper = document.getElementById("arenaCreditTrackStepper");
    if (!stepper) return;
    stepper.innerHTML = "";
    milestones.forEach((m) => {
        const stateCls = m.isCurrentRank
            ? "active"
            : m.unlocked
                ? "unlocked"
                : m.unlockedByCredits
                    ? "credit-only"
                    : "";
        const node = el("div", `track-stage-node ${stateCls}`);
        const top = el("div", "");
        top.style.cssText = "display:flex; justify-content:space-between; align-items:center; gap:6px;";
        top.appendChild(el("strong", "", `${m.icon} ${m.title}`));
        top.appendChild(el("span", "pill", `${m.minCredits} cr`)).style.fontSize = "0.7rem";
        node.appendChild(top);

        const sub = el("div", "", m.trackName || m.title);
        sub.style.cssText = "font-weight:600; color:var(--text-primary); font-size:0.77rem;";
        node.appendChild(sub);

        let statusText = "";
        if (m.isCurrentRank) statusText = "Active Knowledge Rank";
        else if (m.unlocked) statusText = "Unlocked ✓";
        else if (m.unlockedByCredits && !m.unlockedByKnowledge) statusText = `Need Knowledge ${m.minKnowledgeScore}+`;
        else statusText = `${m.creditsNeeded} cr • KS ${m.minKnowledgeScore}+`;

        const foot = el("div", "", statusText);
        foot.style.cssText = `font-size:0.71rem; color:${m.unlocked ? "#10b981" : m.unlockedByCredits ? "#f59e0b" : "var(--text-muted)"};`;
        node.appendChild(foot);
        stepper.appendChild(node);
    });
}

function renderSkillTracksGrid(tracks = []) {
    const grid = document.getElementById("arenaSkillTracksGrid");
    if (!grid) return;
    grid.innerHTML = "";
    tracks.forEach((t) => {
        const card = el("div", `skill-track-card ${t.unlocked ? "" : "locked"}`);
        const top = el("div", "");
        const head = el("div", "");
        head.style.cssText = "display:flex; justify-content:space-between; align-items:center; gap:8px; margin-bottom:6px;";
        head.appendChild(el("strong", "", `${t.icon} ${t.title}`)).style.fontSize = "0.9rem";
        head.appendChild(
            el("span", `pill ${t.unlocked ? "pill-emerald" : "pill-amber"}`, t.unlocked ? "Unlocked ✓" : `${t.minCredits} cr Needed`)
        ).style.fontSize = "0.71rem";
        top.appendChild(head);

        const desc = el("p", "", t.description);
        desc.style.cssText = "font-size:0.78rem; color:var(--text-secondary); margin:0 0 6px 0; line-height:1.42;";
        top.appendChild(desc);

        const perf = el("div", "", t.performanceMeaning);
        perf.style.cssText = "font-size:0.74rem; color:var(--sky-600); font-weight:600;";
        top.appendChild(perf);

        if (t.avgTrackAccuracy !== null && t.avgTrackAccuracy !== undefined) {
            const acc = el("div", "", `Track Accuracy: ${t.avgTrackAccuracy}%`);
            acc.style.cssText = "font-size:0.73rem; color:#059669; font-weight:700; margin-top:4px;";
            top.appendChild(acc);
        }
        card.appendChild(top);

        const foot = el("div", "");
        foot.style.cssText = "display:flex; justify-content:space-between; align-items:center; gap:8px; margin-top:4px;";
        if (t.unlocked) {
            const launchBtn = el("button", "btn btn-primary btn-sm", t.actionType === "games" ? "Open Skill Games" : "Practice Track");
            launchBtn.type = "button";
            launchBtn.addEventListener("click", () => {
                if (t.actionType === "games") {
                    document.getElementById("skillGamesHubSection")?.scrollIntoView({ behavior: "smooth", block: "start" });
                } else {
                    const sel = document.getElementById("quizBranchCat");
                    if (sel && t.recommendedBranch) {
                        sel.value = t.recommendedBranch;
                    }
                    document.getElementById("createChallengeForm")?.scrollIntoView({ behavior: "smooth", block: "center" });
                    showToast(`Selected ${t.title} (${t.recommendedBranch})`, "info");
                }
            });
            foot.appendChild(launchBtn);
        } else {
            const prog = el("span", "", `${t.creditsRemaining} credits left to unlock`);
            prog.style.cssText = "font-size:0.74rem; color:var(--text-muted); font-weight:600;";
            foot.appendChild(prog);
        }
        card.appendChild(foot);
        grid.appendChild(card);
    });
}

function bindAchievementFilterBar() {
    const bar = document.getElementById("achFilterBar");
    if (!bar || bar.dataset.bound === "1") return;
    bar.dataset.bound = "1";
    bar.querySelectorAll("[data-ach-cat]").forEach((btn) => {
        btn.addEventListener("click", () => {
            activeAchFilter = btn.dataset.achCat || "all";
            bar.querySelectorAll("[data-ach-cat]").forEach((b) => b.classList.toggle("active", b === btn));
            renderAchievementsGrid(document.getElementById("arenaAchievementsGrid"), cachedAchievementsList, activeAchFilter);
        });
    });
}

function renderGamificationBanner(g) {
    if (!g) return;
    const r = g.rankInfo || {};
    const km = g.knowledgeMetrics || {};
    const rankPill = document.getElementById("arenaRankPill");
    if (rankPill) {
        rankPill.textContent = `${r.icon || "🌱"} ${r.rankTitle || "Beginner"}`;
        rankPill.className = `pill ${r.badgeClass || "pill-sky"}`;
    }
    const knowledgePill = document.getElementById("arenaKnowledgePill");
    if (knowledgePill) {
        const ks = km.knowledgeScore ?? r.knowledgeScore ?? 0;
        const standing = km.knowledgeStanding || r.knowledgeStanding || "Novice Explorer";
        knowledgePill.textContent = `🧠 Knowledge Index: ${ks}/100 • ${standing}`;
    }
    const trackBadge = document.getElementById("arenaCurrentTrackBadge");
    if (trackBadge) {
        trackBadge.textContent = r.trackName || "Stage 1: Orientation Track";
    }
    const streakPill = document.getElementById("arenaStreakPill");
    if (streakPill) {
        streakPill.textContent = `🔥 ${g.currentStreak || 0}-Day Streak (Best: ${g.longestStreak || 0})`;
    }
    animateCreditCounter(document.getElementById("arenaCreditCounter"), g.lifetimeCredits || 0);

    const nextText = document.getElementById("arenaNextRankText");
    if (nextText) {
        nextText.textContent = r.nextRankTitle
            ? `${r.creditsRemaining} credits away from ${r.nextRankTitle} (${r.nextRankThreshold} cr, Knowledge ${r.nextMinKnowledgeScore || 0}+) • ${r.progressPct}% complete`
            : "Highest Campus Champion Rank Reached!";
    }
    const noteEl = document.getElementById("arenaKnowledgeNote");
    if (noteEl) {
        if (r.knowledgeGated && r.knowledgeGateMessage) {
            noteEl.textContent = `⚠️ ${r.knowledgeGateMessage}`;
            noteEl.style.color = "#f59e0b";
        } else {
            noteEl.textContent = `${r.performanceSummary || ""} (${km.subjectsCovered || 0} subjects practiced • ${km.proficientSubjects || 0} mastered >=60%)`;
            noteEl.style.color = "var(--text-secondary)";
        }
    }
    const fill = document.getElementById("arenaRankProgressFill");
    if (fill) fill.style.width = `${r.progressPct || 0}%`;

    const wkEl = document.getElementById("arenaWeeklyCredits");
    if (wkEl) wkEl.textContent = `${g.weeklyCredits || 0} Pts`;
    const wlEl = document.getElementById("arenaWinLoss");
    if (wlEl) wlEl.textContent = `${g.stats?.wins || 0} / ${g.stats?.completedMatches || 0}`;
    const accEl = document.getElementById("arenaAvgAccuracy");
    if (accEl) accEl.textContent = `${g.stats?.avgAccuracy || 0}%`;
    const unlockedCount = (g.achievements || []).filter((a) => a.unlocked).length;
    const totalAch = (g.achievements || []).length;
    const badgeCountEl = document.getElementById("arenaBadgesCount");
    if (badgeCountEl) badgeCountEl.textContent = `${unlockedCount} / ${totalAch}`;
    const achSummaryPill = document.getElementById("arenaAchSummaryPill");
    if (achSummaryPill) achSummaryPill.textContent = `${unlockedCount} / ${totalAch} Unlocked`;

    cachedAchievementsList = g.achievements || [];
    bindAchievementFilterBar();
    renderAchievementsGrid(document.getElementById("arenaAchievementsGrid"), cachedAchievementsList, activeAchFilter);
    renderCreditTrackStepper(g.creditTrackMilestones || []);
    renderSkillTracksGrid(g.skillTracks || []);

    const ledgerBox = document.getElementById("arenaLedgerList");
    if (ledgerBox) {
        ledgerBox.innerHTML = "";
        if (!g.ledger?.length) {
            ledgerBox.appendChild(el("div", "empty-state", "Complete a match or daily quiz to earn verified credits."));
        } else {
            g.ledger.forEach((tx) => {
                const row = el("div", "");
                row.style.cssText = "display:flex; justify-content:space-between; align-items:center; gap:8px; padding:8px 10px; border-radius:9px; background:var(--surface-soft); border:1px solid var(--border-soft); font-size:0.8rem;";
                const left = el("div", "");
                left.appendChild(el("strong", "", tx.reason));
                const dt = el("div", "", `${new Date(tx.created_at).toLocaleString()} • Bal: ${tx.balance_after} cr`);
                dt.style.cssText = "font-size:0.71rem; color:var(--text-muted);";
                left.appendChild(dt);
                row.appendChild(left);
                const delta = Number(tx.credits_delta || 0);
                const deltaTxt = delta > 0 ? `+${delta} cr` : `${delta} cr`;
                const deltaCls = delta > 0 ? "pill pill-emerald" : delta < 0 ? "pill pill-rose" : "pill";
                row.appendChild(el("span", deltaCls, deltaTxt));
                ledgerBox.appendChild(row);
            });
        }
    }

    if (state.user) {
        state.user.lifetimeCredits = g.lifetimeCredits;
        state.user.rankTitle = r.rankTitle;
        const sideRolePill = document.getElementById("sidebarRolePill");
        if (sideRolePill) sideRolePill.textContent = `${r.rankTitle} • ${g.lifetimeCredits} cr`;
    }
}

function renderLeaderboardRows(rows = [], scope = "global") {
    const lList = document.getElementById("leaderboardList");
    if (!lList) return;
    lList.innerHTML = "";
    if (!rows.length) {
        lList.appendChild(el("div", "empty-state", "No ranked students match the selected department/semester filters yet."));
        return;
    }
    rows.forEach((row) => {
        const isMe = state.user && row.id === state.user.id;
        const item = el("div", `lb-row ${isMe ? "me" : ""}`);
        const left = el("div", "");
        if (scope === "weekly") {
            const title = el("strong", "", `#${row.position} ${row.full_name}`);
            title.style.fontSize = "0.88rem";
            const meta = el("div", "", `${row.department} • ${row.semester || "All"} • Daily Streak: ${row.current_streak || 0}d • Saturday 5-Pt Rule`);
            meta.style.cssText = "font-size:0.74rem; color:var(--text-muted);";
            left.appendChild(title);
            left.appendChild(meta);

            const right = el("div", "");
            right.style.cssText = "display:flex; gap:6px; align-items:center;";
            right.appendChild(el("span", "pill pill-sky", `${row.weekly_points ?? 0} Pts`));
            item.appendChild(left);
            item.appendChild(right);
            lList.appendChild(item);
            return;
        }

        const title = el("strong", "", `#${row.position} ${row.rankInfo?.icon || ""} ${row.full_name}`);
        title.style.fontSize = "0.88rem";
        const meta = el("div", "", `${row.department} • ${row.semester || "All"} • ${row.rankInfo?.rankTitle || row.rank_title} (${row.knowledgeStanding || "Learner"}) • ${row.wins || 0}W / ${row.matches_played || 0}M`);
        meta.style.cssText = "font-size:0.74rem; color:var(--text-muted);";
        left.appendChild(title);
        left.appendChild(meta);

        const right = el("div", "");
        right.style.cssText = "display:flex; gap:6px; align-items:center; flex-wrap:wrap;";
        const scoreLabel = scope === "monthly" ? `${row.period_credits || 0} mo pts` : `${row.lifetime_credits || 0} cr`;
        right.appendChild(el("span", "pill pill-sky", scoreLabel));
        if (typeof row.knowledgeScore === "number") {
            right.appendChild(el("span", "pill pill-cyan", `🧠 KS ${row.knowledgeScore}`));
        }
        right.appendChild(el("span", "pill", `${row.avg_accuracy || 0}%`));
        item.appendChild(left);
        item.appendChild(right);
        lList.appendChild(item);
    });
}

function renderWeeklyPointsStandings(wkData) {
    const wkOnlyBadge = document.getElementById("weeklyOnlyWeekBadge");
    if (wkOnlyBadge) {
        wkOnlyBadge.textContent = wkData?.isSaturday ? "Saturday Point Day" : "Points (+5 on Saturday)";
    }
    const eligPill = document.getElementById("weeklyStreakEligibilityPill");
    if (eligPill && wkData) {
        const curStreak = Number(wkData.userStreak || 0);
        const reqDays = Number(wkData.requiredStreakDays || 6);
        const wkPts = Number(wkData.userWeeklyPoints || 0);
        if (wkPts >= 5) {
            eligPill.textContent = `Streak: ${curStreak}d • ${wkPts} Pts Earned`;
            eligPill.className = "pill pill-emerald";
        } else if (curStreak >= reqDays) {
            eligPill.textContent = `Streak Maintained (${curStreak}/${reqDays}d) • Eligible for +5 Pts on Saturday`;
            eligPill.className = "pill pill-cyan";
        } else {
            eligPill.textContent = `Streak: ${curStreak} / ${reqDays} Days (Maintain ${reqDays}d for 5 Pts)`;
            eligPill.className = "pill pill-amber";
        }
    }

    const wkOnlyList = document.getElementById("weeklyPointsOnlyList");
    if (wkOnlyList && wkData?.weeklyPointsLeaderboard) {
        wkOnlyList.innerHTML = "";
        if (!wkData.weeklyPointsLeaderboard.length) {
            wkOnlyList.appendChild(el("div", "empty-state", "No streak points earned yet."));
        } else {
            wkData.weeklyPointsLeaderboard.forEach((row) => {
                const isMe = state.user && row.id === state.user.id;
                const item = el("div", `lb-row ${isMe ? "me" : ""}`);
                const left = el("div", "");
                left.appendChild(el("strong", "", `#${row.position} ${row.full_name}`)).style.fontSize = "0.86rem";
                left.appendChild(el("div", "", `${row.department} • ${row.semester || "All"} • Streak: ${row.current_streak || 0}d`)).style.cssText = "font-size:0.74rem; color:var(--text-muted);";
                item.appendChild(left);
                item.appendChild(el("span", "pill pill-sky", `${row.weekly_points} Pts`));
                wkOnlyList.appendChild(item);
            });
        }
    }
}

async function loadLeaderboardFiltered() {
    const department = document.getElementById("lbDeptFilter")?.value || "All";
    const semester = document.getElementById("lbSemFilter")?.value || "All";
    try {
        const res = await apiRequest(
            `/api/quizzes/leaderboard?scope=${encodeURIComponent(currentLbScope)}&department=${encodeURIComponent(department)}&semester=${encodeURIComponent(semester)}`
        );
        renderLeaderboardRows(res.leaderboard || [], currentLbScope);
    } catch (err) {
        showToast(err.message, "error");
    }
}

function renderAnalyticsDashboard(analytics) {
    if (!analytics) return;
    const barsEl = document.getElementById("analyticsSubjectBars");
    if (barsEl) {
        barsEl.innerHTML = "";
        if (!analytics.subjectPerformance?.length) {
            barsEl.appendChild(el("div", "empty-state", "Answer questions in challenges or daily quizzes to build subject mastery bars."));
        } else {
            analytics.subjectPerformance.slice(0, 8).forEach((s) => {
                const row = el("div", "analytics-bar-row");
                const head = el("div", "");
                head.style.cssText = "display:flex; justify-content:space-between; font-size:0.8rem;";
                head.appendChild(el("strong", "", s.subject));
                head.appendChild(el("span", "", `${s.correct_count}/${s.total_attempted} (${s.accuracy_pct}%)`));
                const track = el("div", "analytics-bar-track");
                const fill = el("div", "analytics-bar-fill");
                fill.style.width = `${s.accuracy_pct}%`;
                track.appendChild(fill);
                row.appendChild(head);
                row.appendChild(track);
                barsEl.appendChild(row);
            });
        }
    }

    const stripEl = document.getElementById("analyticsWeeklyStrip");
    if (stripEl) {
        stripEl.innerHTML = "";
        (analytics.weeklyActivity || []).forEach((d) => {
            const box = el("div", `activity-day ${d.questionsAnswered > 0 ? "active" : ""}`);
            box.appendChild(el("strong", "", d.date.slice(5)));
            box.appendChild(el("div", "", `${d.questionsAnswered} Qs`));
            stripEl.appendChild(box);
        });
    }

    const focusEl = document.getElementById("analyticsFocusSummary");
    if (focusEl) {
        focusEl.innerHTML = "";
        const strongNames = (analytics.strongSubjects || []).slice(0, 3).map((s) => s.subject).join(", ");
        focusEl.appendChild(
            el("div", "alert alert-success", strongNames ? `Strong Subjects (>=75%): ${strongNames}` : "Keep practicing to unlock strong subject badges!")
        ).style.fontSize = "0.8rem";

        if (analytics.weakTopics?.length) {
            analytics.weakTopics.slice(0, 3).forEach((w) => {
                const card = el("div", "alert alert-info");
                card.style.cssText = "display:flex; justify-content:space-between; align-items:center; gap:8px; font-size:0.8rem;";
                card.appendChild(el("span", "", `Focus Topic: ${w.subject} • ${w.topic} (${w.accuracy_pct}%)`));
                const btn = el("button", "btn btn-secondary btn-sm", "Practice Similar");
                btn.addEventListener("click", async () => {
                    const pr = await apiRequest("/api/quizzes/practice/similar", {
                        method: "POST",
                        body: JSON.stringify({ subject: w.subject, topic: w.topic })
                    });
                    openQuizMatchModal(pr.challengeId);
                });
                card.appendChild(btn);
                focusEl.appendChild(card);
            });
        }
    }

    const mEl = document.getElementById("analyticsMistakesList");
    if (mEl) {
        mEl.innerHTML = "";
        if (!analytics.recentMistakes?.length) {
            mEl.appendChild(el("div", "empty-state", "No incorrect answers logged yet — great accuracy!"));
        } else {
            analytics.recentMistakes.slice(0, 5).forEach((m) => {
                const row = el("div", "");
                row.style.cssText = "padding:12px; border-radius:10px; border:1px solid var(--border-soft); background:var(--surface-soft);";
                const top = el("div", "");
                top.style.cssText = "display:flex; justify-content:space-between; gap:8px; flex-wrap:wrap; margin-bottom:4px;";
                top.appendChild(el("span", "pill pill-sky", `${m.subject} • ${m.topic}`));
                const retryBtn = el("button", "btn btn-secondary btn-sm", "Retry Similar Topic");
                retryBtn.addEventListener("click", async () => {
                    const pr = await apiRequest("/api/quizzes/practice/similar", {
                        method: "POST",
                        body: JSON.stringify({ subject: m.subject, topic: m.topic })
                    });
                    openQuizMatchModal(pr.challengeId);
                });
                top.appendChild(retryBtn);
                row.appendChild(top);
                row.appendChild(el("strong", "", m.questionText)).style.fontSize = "0.86rem";
                row.appendChild(el("p", "", `Your Answer: ${m.userAnswer} | Correct Answer: ${m.correctAnswer}`)).style.cssText = "font-size:0.8rem; color:#be123c; margin-top:3px;";
                if (m.explanation) {
                    row.appendChild(el("p", "", `Explanation: ${m.explanation}`)).style.cssText = "font-size:0.78rem; color:var(--text-secondary); margin-top:2px;";
                }
                mEl.appendChild(row);
            });
        }
    }
}

async function loadQuizzes() {
    try {
        const [ovRes, anRes, wkRes] = await Promise.allSettled([
            apiRequest("/api/quizzes/overview"),
            apiRequest("/api/quizzes/analytics"),
            apiRequest("/api/quizzes/weekly-points")
        ]);
        if (ovRes.status !== "fulfilled") {
            throw ovRes.reason || new Error("Failed to load Skill Arena overview.");
        }
        const data = ovRes.value;
        const analyticsRes = anRes.status === "fulfilled" ? anRes.value : null;
        const wkData = wkRes.status === "fulfilled" ? wkRes.value : null;

        fillSelectOptions(document.getElementById("quizBranchCat"), data.categories);
        fillSelectOptions(document.getElementById("quizMode"), data.challengeModes);

        const oppSel = document.getElementById("quizOpponent");
        oppSel.innerHTML =
            '<option value="open">Open Challenge (Any Online Peer or Start Solo)</option>' +
            '<option value="random">Random Matchmaking (Online Student)</option>' +
            '<option value="branch_battle">Branch-versus-Branch Competition</option>';
        data.onlinePeers.forEach((p) => {
            oppSel.add(new Option(`${p.full_name} (${p.department} • ${p.rank_title || "Beginner"})`, p.id));
        });

        const fpList = document.getElementById("fairPlayList");
        fpList.innerHTML = "";
        data.fairPlayRules.forEach((rule) => fpList.appendChild(el("li", "", rule)));

        document.getElementById("openDailyQuizBtn").onclick = () => {
            const box = document.getElementById("dailyQuizBox");
            box.hidden = !box.hidden;
            if (!box.hidden) renderDailyQuiz(box, data.dailyQuestions);
        };

        renderGamificationBanner(data.gamification);
        if (analyticsRes?.analytics) renderAnalyticsDashboard(analyticsRes.analytics);
        if (wkData) renderWeeklyPointsStandings(wkData);
        try {
            await skillGames?.loadGamesHub();
        } catch {
            // Keep arena stats & leaderboard responsive even if games hub call lags
        }

        const cList = document.getElementById("challengesList");
        cList.innerHTML = "";
        if (!data.challenges.length) {
            cList.appendChild(el("div", "empty-state", "No challenges yet. Create one above!"));
        } else {
            data.challenges.forEach((c) => {
                const item = el("div", "");
                item.style.cssText = "padding:12px; border-radius:12px; background:var(--surface-soft); border:1px solid var(--border-soft); display:flex; flex-direction:column; gap:6px;";
                const displayStatus =
                    c.status === "Active" && c.is_expired
                        ? "Match Ended (Expired)"
                        : c.status === "Active" && c.my_completed
                            ? "Submitted • Waiting for Opponent"
                            : c.status === "Expired"
                                ? "Match Ended (Expired)"
                                : c.status;
                item.appendChild(el("strong", "", `${c.branch_category} • ${c.challenge_mode || "Subject-wise MCQ"} (${c.difficulty})`));
                item.appendChild(el("span", "", `${c.total_marks} Marks (${c.question_count} Qs) • Challenger: ${c.challenger_name} vs ${c.opponent_name || "Open"} • ${displayStatus}`)).style.fontSize = "0.8rem";

                const isParticipant = c.challenger_id === state.user.id || c.opponent_id === state.user.id;
                const btns = el("div", "");
                btns.style.cssText = "display:flex; gap:6px; flex-wrap:wrap; align-items:center;";
                if (c.status === "Pending" && c.challenger_id !== state.user.id) {
                    const acc = el("button", "btn btn-primary btn-sm", "Accept");
                    acc.addEventListener("click", () => respondToChallenge(c.id, "accept"));
                    const dec = el("button", "btn btn-ghost btn-sm", "Decline");
                    dec.addEventListener("click", () => respondToChallenge(c.id, "decline"));
                    btns.appendChild(acc);
                    btns.appendChild(dec);
                } else if (c.status === "Pending" && c.challenger_id === state.user.id) {
                    const solo = el("button", "btn btn-secondary btn-sm", "Start Solo Now");
                    solo.addEventListener("click", () => respondToChallenge(c.id, "start_solo"));
                    const cancel = el("button", "btn btn-danger btn-sm", "Cancel Challenge");
                    cancel.addEventListener("click", () => cancelPendingChallenge(c.id));
                    btns.appendChild(solo);
                    btns.appendChild(cancel);
                } else if (c.status === "Active" && !c.is_expired && !c.my_completed && isParticipant) {
                    const openBtn = el("button", "btn btn-primary btn-sm", "Enter Live Match");
                    openBtn.addEventListener("click", () => openQuizMatchModal(c.id));
                    btns.appendChild(openBtn);
                } else if (c.status === "Active" && c.my_completed) {
                    btns.appendChild(el("span", "pill pill-amber", "Submitted • Waiting for Opponent"));
                } else if (c.status === "Expired" || (c.status === "Active" && c.is_expired)) {
                    btns.appendChild(el("span", "pill pill-rose", "Match Ended"));
                } else if (["Completed", "Forfeited"].includes(c.status)) {
                    const resBtn = el("button", "btn btn-secondary btn-sm", "View Complete Results");
                    resBtn.addEventListener("click", () => openQuizResultsModal(c.id));
                    btns.appendChild(resBtn);
                }

                if (isParticipant) {
                    const delLabel = c.status === "Pending" ? "Delete" : "Remove";
                    const delBtn = el("button", "btn btn-ghost btn-sm", delLabel);
                    delBtn.style.color = "#ef4444";
                    delBtn.addEventListener("click", () => deleteChallengeEntry(c.id, delBtn));
                    btns.appendChild(delBtn);
                }
                item.appendChild(btns);
                cList.appendChild(item);
            });
        }

        await loadLeaderboardFiltered();
    } catch (err) {
        showToast(err.message, "error");
    }
}

document.getElementById("quizMarks")?.addEventListener("change", (e) => {
    const map = {
        10: { q: 5, m: 3 },
        20: { q: 10, m: 5 },
        30: { q: 15, m: 8 },
        50: { q: 25, m: 13 },
        100: { q: 25, m: 20 }
    };
    const cfg = map[Number(e.target.value)] || map[10];
    document.getElementById("quizQCount").value = String(cfg.q);
    document.getElementById("quizDurationMin").value = String(cfg.m);
});

document.querySelectorAll(".lb-scope-btn").forEach((btn) => {
    btn.addEventListener("click", () => {
        currentLbScope = btn.dataset.scope;
        document.querySelectorAll(".lb-scope-btn").forEach((b) => {
            b.className = b === btn ? "btn btn-primary btn-sm lb-scope-btn" : "btn btn-ghost btn-sm lb-scope-btn";
        });
        loadLeaderboardFiltered();
    });
});
document.getElementById("lbDeptFilter")?.addEventListener("change", loadLeaderboardFiltered);
document.getElementById("lbSemFilter")?.addEventListener("change", loadLeaderboardFiltered);
document.getElementById("refreshArenaBtn")?.addEventListener("click", async () => {
    const btn = document.getElementById("refreshArenaBtn");
    if (btn) {
        btn.disabled = true;
        btn.textContent = "Refreshing...";
    }
    try {
        const res = await apiRequest("/api/quizzes/refresh-stats", { method: "POST" });
        await Promise.allSettled([loadQuizzes(), loadLeaderboardFiltered(), loadProfileAndHistory()]);
        const gam = res?.gamification;
        const r = gam?.rankInfo;
        const unlockedCount = (res?.newlyUnlockedAchievements || []).length;
        const extraAch = unlockedCount > 0 ? ` • Unlocked ${unlockedCount} new achievement(s)!` : "";
        const satNote = res?.saturdayBonusAwarded ? " • +5 Saturday Streak Pts!" : "";
        showToast(
            gam
                ? `Stats & Ranks refreshed! ${r?.icon || ""} ${r?.rankTitle || "Beginner"} • ${gam.lifetimeCredits} cr (${gam.stats?.completedMatches || 0} quizzes) • Knowledge ${gam.knowledgeMetrics?.knowledgeScore || 0}/100${extraAch}${satNote}`
                : "Stats & Ranks refreshed!",
            "success"
        );
    } catch (err) {
        showToast(err.message || "Failed to refresh stats & ranks.", "error");
    } finally {
        if (btn) {
            btn.disabled = false;
            btn.textContent = "Refresh Stats & Ranks";
        }
    }
});

document.getElementById("refreshLeaderboardBtn")?.addEventListener("click", async () => {
    const btn = document.getElementById("refreshLeaderboardBtn");
    if (btn) {
        btn.disabled = true;
        btn.textContent = "Refreshing...";
    }
    try {
        await apiRequest("/api/quizzes/refresh-stats", { method: "POST" });
        await Promise.allSettled([loadLeaderboardFiltered(), loadQuizzes()]);
        showToast("Leaderboard refreshed — top rankings and credits updated!", "success");
    } catch (err) {
        showToast(err.message || "Failed to refresh leaderboard.", "error");
    } finally {
        if (btn) {
            btn.disabled = false;
            btn.innerHTML = "&#8635; Refresh";
        }
    }
});

async function cancelPendingChallenge(challengeId) {
    try {
        const res = await apiRequest(`/api/quizzes/challenges/${challengeId}/cancel`, { method: "POST" });
        showToast(res.message);
        loadQuizzes();
    } catch (err) {
        showToast(err.message, "error");
    }
}

async function deleteChallengeEntry(challengeId, btnEl = null) {
    if (btnEl) {
        btnEl.disabled = true;
        btnEl.textContent = "Removing...";
    }
    try {
        const res = await apiRequest(`/api/quizzes/challenges/${encodeURIComponent(challengeId)}`, { method: "DELETE" });
        showToast(res.message || "Challenge removed.", "info");
        await Promise.allSettled([loadQuizzes(), loadProfileAndHistory(), loadOverview()]);
    } catch (err) {
        showToast(err.message || "Failed to remove challenge.", "error");
        if (btnEl) {
            btnEl.disabled = false;
            btnEl.textContent = "Remove";
        }
    }
}

document.getElementById("clearAllChallengesBtn")?.addEventListener("click", async () => {
    const btn = document.getElementById("clearAllChallengesBtn");
    if (btn) {
        btn.disabled = true;
        btn.textContent = "Deleting...";
    }
    try {
        const res = await apiRequest("/api/quizzes/challenges", { method: "DELETE" });
        showToast(res.message || "Cleared all challenge & match history.", "info");
        await Promise.allSettled([loadQuizzes(), loadProfileAndHistory(), loadOverview()]);
    } catch (err) {
        showToast(err.message || "Failed to delete challenge history.", "error");
    } finally {
        if (btn) {
            btn.disabled = false;
            btn.textContent = "Delete All History";
        }
    }
});

function renderDailyQuiz(container, questions) {
    container.innerHTML = "";
    const answers = {};
    questions.forEach((q, idx) => {
        const block = el("div", "");
        block.style.marginBottom = "10px";
        block.appendChild(el("strong", "", `Q${idx + 1} (${q.branchCategory}): ${q.questionText}`)).style.fontSize = "0.85rem";
        if (q.options && q.options.length > 0) {
            q.options.forEach((opt, optIdx) => {
                const btn = el("button", "quiz-option-btn", opt);
                btn.type = "button";
                btn.style.marginTop = "4px";
                btn.addEventListener("click", () => {
                    answers[q.id] = optIdx;
                    block.querySelectorAll(".quiz-option-btn").forEach((b) => b.classList.remove("selected"));
                    btn.classList.add("selected");
                });
                block.appendChild(btn);
            });
        } else {
            const inp = document.createElement("input");
            inp.type = "text";
            inp.className = "quiz-short-input";
            inp.style.marginTop = "6px";
            inp.placeholder = "Enter short answer or numeric value...";
            inp.addEventListener("input", () => {
                answers[q.id] = inp.value;
            });
            block.appendChild(inp);
        }
        container.appendChild(block);
    });
    const sub = el("button", "btn btn-primary btn-sm", "Check Daily Answers & Claim Credits");
    sub.addEventListener("click", async () => {
        const res = await apiRequest("/api/quizzes/daily/submit", { method: "POST", body: JSON.stringify({ answers }) });
        const crMsg = res.reward?.alreadyClaimedToday
            ? "Daily credits already claimed today."
            : res.reward?.creditsEarned
                ? `+${res.reward.creditsEarned} credits added!`
                : "";
        showToast(`Daily Sprint Score: ${res.correctCount}/${res.total}! ${crMsg}`);
        loadQuizzes();
    });
    container.appendChild(sub);
}

async function respondToChallenge(challengeId, action) {
    try {
        const res = await apiRequest(`/api/quizzes/challenges/${challengeId}/respond`, {
            method: "POST",
            body: JSON.stringify({ action })
        });
        apiRequest("/api/campus/notifications").then(applyNotificationSnapshot).catch(() => { });
        if (res.status === "Active") {
            switchSection("quizzes");
            openQuizMatchModal(challengeId);
        } else {
            showToast("Challenge declined.");
            loadQuizzes();
        }
    } catch (err) {
        showToast(err.message, "error");
    }
}

async function openQuizMatchModal(challengeId) {
    state.activeQuizId = challengeId;
    state.quizDraftSelections = {};
    state.quizLockedAnswers = {};
    clearInterval(state.quizTimerInterval);

    const data = await apiRequest(`/api/quizzes/challenges/${challengeId}`);
    const ch = data.challenge;
    state.quizQuestions = data.questions;

    if (data.myAttempt?.completed || ["Completed", "Forfeited"].includes(ch.status)) {
        openQuizResultsModal(challengeId);
        return;
    }
    if (["Expired", "Cancelled", "Declined"].includes(ch.status) || ch.remainingSeconds <= 0) {
        showToast("This match has already ended and can no longer be joined.", "info");
        loadQuizzes();
        return;
    }

    const modal = document.getElementById("quizMatchModal");
    const container = document.getElementById("quizQuestionsContainer");

    document.getElementById("quizMatchTitle").textContent = `${ch.branch_category} (${ch.difficulty}) — ${ch.total_marks} Marks`;
    document.getElementById("quizMatchBadge").textContent = `${ch.challenge_mode || "Challenge"} • ${ch.status}`;
    document.getElementById("quizMatchProgress").textContent =
        `Challenger: ${ch.challenger_name} vs ${ch.opponent_name || "Solo"} • Lock each answer for instant green/red verification.`;

    container.innerHTML = "";

    data.questions.forEach((q, idx) => {
        const qCard = el("div", "");
        qCard.style.cssText = "padding:14px; border-radius:12px; border:1px solid var(--border-soft); background:var(--surface-soft);";
        const metaRow = el("div", "");
        metaRow.style.cssText = "display:flex; gap:6px; flex-wrap:wrap; margin-bottom:6px;";
        metaRow.appendChild(el("span", "pill pill-sky", `${q.branchCategory} • ${q.topic}`));
        metaRow.appendChild(el("span", "pill", `${q.difficulty} • ${q.questionType.replace("_", " ")}`));
        qCard.appendChild(metaRow);
        qCard.appendChild(el("strong", "", `Q${idx + 1}. ${q.questionText}`)).style.whiteSpace = "pre-wrap";

        const optsWrap = el("div", "");
        optsWrap.style.cssText = "display:flex; flex-direction:column; gap:6px; margin-top:8px;";

        const feedbackBox = el("div", "");
        feedbackBox.style.marginTop = "8px";
        feedbackBox.hidden = true;

        const submitQBtn = el("button", "btn btn-secondary btn-sm", "Submit Answer");
        submitQBtn.type = "button";
        submitQBtn.style.marginTop = "8px";

        let optionBtns = [];
        let shortInput = null;

        if (q.isTextInput || !q.options?.length) {
            shortInput = document.createElement("input");
            shortInput.type = "text";
            shortInput.className = "quiz-short-input";
            shortInput.placeholder = q.questionType === "numerical" ? "Enter numeric value..." : "Enter concise one-word answer...";
            shortInput.addEventListener("input", () => {
                if (state.quizLockedAnswers[q.id] !== undefined) return;
                state.quizDraftSelections[q.id] = shortInput.value;
            });
            optsWrap.appendChild(shortInput);
        } else {
            optionBtns = q.options.map((opt, optIdx) => {
                const btn = el("button", "quiz-option-btn", opt);
                btn.type = "button";
                btn.addEventListener("click", () => {
                    if (state.quizLockedAnswers[q.id] !== undefined) return;
                    state.quizDraftSelections[q.id] = optIdx;
                    optionBtns.forEach((b) => b.classList.remove("selected"));
                    btn.classList.add("selected");
                });
                optsWrap.appendChild(btn);
                return btn;
            });
        }

        const applyLockedFeedback = (selectedVal, isCorrect, correctIdx, correctText, explanation) => {
            state.quizLockedAnswers[q.id] = selectedVal;
            if (shortInput) {
                shortInput.value = String(selectedVal ?? "");
                shortInput.disabled = true;
                shortInput.style.borderColor = isCorrect ? "#059669" : "#e11d48";
            } else {
                const selNum = Number(selectedVal);
                optionBtns.forEach((b, i) => {
                    b.disabled = true;
                    b.classList.remove("selected");
                    if (i === correctIdx) b.classList.add("opt-correct");
                    else if (i === selNum && selNum !== correctIdx) b.classList.add("opt-wrong");
                });
            }
            submitQBtn.hidden = true;
            feedbackBox.className = `alert ${isCorrect ? "alert-success" : "alert-error"}`;
            const ansDisplay = correctText || q.options?.[correctIdx] || "";
            feedbackBox.textContent = isCorrect
                ? `Correct! ${explanation ? `Explanation: ${explanation}` : ""}`
                : `Incorrect. Correct answer: "${ansDisplay}". ${explanation ? `Explanation: ${explanation}` : ""}`;
            feedbackBox.hidden = false;
        };

        if (q.lockedAnswer !== null && q.lockedAnswer !== undefined) {
            const isCorrectInit = q.isTextInput
                ? String(q.lockedAnswer).trim().toLowerCase() === String(q.correctText || "").trim().toLowerCase()
                : Number(q.lockedAnswer) === q.correctIndex;
            applyLockedFeedback(q.lockedAnswer, isCorrectInit, q.correctIndex, q.correctText, q.explanation);
        } else {
            submitQBtn.addEventListener("click", async () => {
                const sel = state.quizDraftSelections[q.id];
                if (sel === undefined || String(sel).trim() === "") {
                    showToast("Provide an answer before submitting this question.", "info");
                    return;
                }
                submitQBtn.disabled = true;
                try {
                    const bodyPayload = q.isTextInput
                        ? { questionId: q.id, textAnswer: String(sel) }
                        : { questionId: q.id, selectedIndex: Number(sel) };
                    const ansRes = await apiRequest(`/api/quizzes/challenges/${challengeId}/answer`, {
                        method: "POST",
                        body: JSON.stringify(bodyPayload)
                    });
                    applyLockedFeedback(sel, ansRes.isCorrect, ansRes.correctIndex, ansRes.correctText, ansRes.explanation);
                } catch (err) {
                    showToast(err.message, "error");
                    submitQBtn.disabled = false;
                }
            });
        }

        qCard.appendChild(optsWrap);
        qCard.appendChild(submitQBtn);
        qCard.appendChild(feedbackBox);
        container.appendChild(qCard);
    });

    let secs = ch.remainingSeconds;
    const updateTimer = () => {
        const m = String(Math.floor(secs / 60)).padStart(2, "0");
        const s = String(secs % 60).padStart(2, "0");
        document.getElementById("quizTimerDisplay").textContent = `${m}:${s}`;
        if (secs <= 0) clearInterval(state.quizTimerInterval);
        secs = Math.max(0, secs - 1);
    };
    updateTimer();
    state.quizTimerInterval = setInterval(updateTimer, 1000);

    modal.hidden = false;
}

// Red X -> Forfeit Confirmation Modal (never forfeits unless Confirm Forfeit is clicked)
document.getElementById("quizForfeitOpenBtn").addEventListener("click", () => {
    document.getElementById("quizForfeitConfirmModal").hidden = false;
});
const closeForfeitConfirmOnly = () => {
    document.getElementById("quizForfeitConfirmModal").hidden = true;
};
document.getElementById("continueMatchBtn").addEventListener("click", closeForfeitConfirmOnly);
document.getElementById("dismissForfeitModalBtn").addEventListener("click", closeForfeitConfirmOnly);

document.getElementById("confirmForfeitBtn").addEventListener("click", async () => {
    if (!state.activeQuizId) return;
    closeForfeitConfirmOnly();
    clearInterval(state.quizTimerInterval);
    try {
        await apiRequest(`/api/quizzes/challenges/${state.activeQuizId}/forfeit`, { method: "POST" });
        document.getElementById("quizMatchModal").hidden = true;
        showToast("Match forfeited and recorded.", "info");
        await openQuizResultsModal(state.activeQuizId);
        loadQuizzes();
    } catch (err) {
        showToast(err.message, "error");
    }
});

document.getElementById("submitQuizMatchBtn").addEventListener("click", async () => {
    if (!state.activeQuizId) return;
    clearInterval(state.quizTimerInterval);
    try {
        const res = await apiRequest(`/api/quizzes/challenges/${state.activeQuizId}/submit`, {
            method: "POST",
            body: JSON.stringify({ answers: state.quizDraftSelections })
        });
        document.getElementById("quizMatchModal").hidden = true;
        showToast(res.message);
        await openQuizResultsModal(state.activeQuizId);
        loadQuizzes();
    } catch (err) {
        showToast(err.message, "error");
    }
});

async function openQuizResultsModal(challengeId) {
    try {
        const data = await apiRequest(`/api/quizzes/challenges/${challengeId}/results`);
        const r = data.results;
        state.lastResultsData = r;

        const outcomeEl = document.getElementById("resOutcomePill");
        outcomeEl.textContent = r.resultOutcome;
        outcomeEl.className = `pill ${r.resultOutcome.includes("Winner") ? "pill-emerald" : r.resultOutcome.includes("Forfeit") ? "pill-rose" : "pill-sky"}`;

        document.getElementById("resScoreHeadline").textContent = r.scoreSummary;

        const creditsBanner = document.getElementById("resCreditsBanner");
        if (creditsBanner) {
            const rankStr = r.rankInfo
                ? `${r.rankInfo.icon} ${r.rankInfo.rankTitle}${r.rankInfo.nextRankTitle ? ` (${r.rankInfo.creditsRemaining} cr to ${r.rankInfo.nextRankTitle})` : ""}`
                : "";
            const breakdownStr = (r.creditBreakdown || [])
                .map((c) => `${c.reason}: ${c.credits_delta >= 0 ? "+" : ""}${c.credits_delta}`)
                .join(" | ");
            const crNet = Number(r.creditsEarned || 0);
            const crHeadline = crNet >= 0 ? `Credits Earned: +${crNet} cr` : `Credits Deducted: ${crNet} cr`;
            creditsBanner.className = `alert ${crNet < 0 ? "alert-error" : "alert-success"}`;
            creditsBanner.innerHTML = "";
            creditsBanner.appendChild(
                el("strong", "", `${crHeadline} • Updated Total Balance: ${r.updatedCredits || 0} cr • Current Rank: ${rankStr}`)
            );
            if (breakdownStr) {
                const sub = el("div", "", breakdownStr);
                sub.style.cssText = "font-size:0.78rem; margin-top:3px;";
                creditsBanner.appendChild(sub);
            }
            creditsBanner.hidden = false;
        }

        const metaGrid = document.getElementById("resMetaGrid");
        metaGrid.innerHTML = "";
        [
            ["Student", r.studentName],
            ["Opponent", r.opponentName],
            ["Mode & Subject", `${r.challengeMode} (${r.branchCategory} • ${r.difficulty})`],
            ["Correct / Wrong / Unanswered", `${r.correctCount} / ${r.incorrectCount} / ${r.unansweredCount}`],
            ["Accuracy & Grade", `${r.accuracyPct}% (${r.gradeInfo ? `Grade ${r.gradeInfo.grade} • ${r.gradeInfo.label}` : "Graded"})`],
            ["Time Used / Duration", `${r.completionSeconds}s / ${r.matchDurationSeconds}s`]
        ].forEach(([k, v]) => {
            const box = el("div", "");
            box.style.cssText = "padding:10px; border-radius:10px; background:var(--surface-soft); border:1px solid var(--border-soft);";
            box.appendChild(el("div", "", k)).style.cssText = "font-size:0.74rem; color:var(--text-muted); font-weight:700;";
            box.appendChild(el("strong", "", String(v))).style.fontSize = "0.9rem";
            metaGrid.appendChild(box);
        });

        document.getElementById("resAttemptsBox").textContent =
            "Participant Scores: " + r.attempts.map((a) => `${a.fullName}: ${a.completed ? `${a.score}/${r.totalMarks} (${a.accuracyPct}%, ${a.creditsAwarded >= 0 ? "+" : ""}${a.creditsAwarded} cr)` : "In Progress"}${a.forfeited ? " [Forfeited]" : ""}`).join(" • ");

        const revList = document.getElementById("resReviewList");
        revList.innerHTML = "";
        r.review.forEach((item, idx) => {
            const row = el("div", "");
            row.style.cssText = `padding:12px; border-radius:12px; border:1px solid ${item.isCorrect ? "#059669" : "#e11d48"}; background:${item.isCorrect ? "rgba(16,185,129,0.08)" : "rgba(225,29,72,0.08)"};`;
            row.appendChild(el("strong", "", `Q${idx + 1}. ${item.questionText}`));
            row.appendChild(el("p", "", `Your Answer: ${item.userAnswerText}`)).style.cssText = `font-size:0.84rem; margin-top:4px; color:${item.isCorrect ? "#047857" : "#be123c"}; font-weight:700;`;
            row.appendChild(el("p", "", `Correct Answer: ${item.correctAnswerText}`)).style.cssText = "font-size:0.84rem; color:#047857; font-weight:700;";
            if (item.explanation) {
                row.appendChild(el("p", "", `Explanation: ${item.explanation}`)).style.cssText = "font-size:0.8rem; color:var(--text-secondary); margin-top:3px;";
            }
            revList.appendChild(row);
        });

        document.getElementById("resChallengeSameBtn").hidden = !r.opponentId;
        document.getElementById("quizResultsModal").hidden = false;
    } catch (err) {
        showToast(err.message, "error");
    }
}

document.getElementById("closeResultsModalBtn").addEventListener("click", () => {
    document.getElementById("quizResultsModal").hidden = true;
});
document.getElementById("resReturnArenaBtn").addEventListener("click", () => {
    document.getElementById("quizResultsModal").hidden = true;
    switchSection("quizzes");
});
document.getElementById("resViewHistoryBtn").addEventListener("click", () => {
    document.getElementById("quizResultsModal").hidden = true;
    switchSection("profile");
});
document.getElementById("resPlayAgainBtn").addEventListener("click", async () => {
    if (!state.lastResultsData) return;
    document.getElementById("quizResultsModal").hidden = true;
    const r = state.lastResultsData;
    const ch = await apiRequest("/api/quizzes/challenges", {
        method: "POST",
        body: JSON.stringify({
            branchCategory: r.branchCategory,
            challengeMode: r.challengeMode || "Subject-wise MCQ",
            difficulty: r.difficulty,
            totalMarks: r.totalMarks,
            opponentId: "open"
        })
    });
    await apiRequest(`/api/quizzes/challenges/${ch.challengeId}/respond`, {
        method: "POST",
        body: JSON.stringify({ action: "start_solo" })
    });
    openQuizMatchModal(ch.challengeId);
});
document.getElementById("resChallengeSameBtn").addEventListener("click", async () => {
    if (!state.lastResultsData?.opponentId) return;
    document.getElementById("quizResultsModal").hidden = true;
    const r = state.lastResultsData;
    const res = await apiRequest("/api/quizzes/challenges", {
        method: "POST",
        body: JSON.stringify({
            branchCategory: r.branchCategory,
            challengeMode: r.challengeMode || "Subject-wise MCQ",
            difficulty: r.difficulty,
            totalMarks: r.totalMarks,
            opponentId: r.opponentId
        })
    });
    showToast(res.message);
    loadQuizzes();
});

document.getElementById("createChallengeForm").addEventListener("submit", async (e) => {
    e.preventDefault();
    try {
        const res = await apiRequest("/api/quizzes/challenges", {
            method: "POST",
            body: JSON.stringify({
                branchCategory: document.getElementById("quizBranchCat").value,
                challengeMode: document.getElementById("quizMode").value,
                difficulty: document.getElementById("quizDifficulty").value,
                totalMarks: Number(document.getElementById("quizMarks").value),
                questionCount: Number(document.getElementById("quizQCount").value),
                durationMinutes: Number(document.getElementById("quizDurationMin").value),
                opponentId: document.getElementById("quizOpponent").value
            })
        });
        showToast(res.message);
        loadQuizzes();
    } catch (err) {
        showToast(err.message, "error");
    }
});

// ---------- CLUBS & LEADERS ----------

async function loadClubs() {
    try {
        const params = new URLSearchParams({
            q: document.getElementById("clubSearchInput").value.trim(),
            category: document.getElementById("clubCategorySelect").value
        });
        const data = await apiRequest(`/api/clubs?${params.toString()}`);
        fillSelectOptions(document.getElementById("clubCategorySelect"), data.categories);

        const grid = document.getElementById("clubsGrid");
        grid.innerHTML = "";
        const ceClubSel = document.getElementById("ceClubId");
        ceClubSel.innerHTML = "";

        data.clubs.forEach((c) => {
            ceClubSel.add(new Option(c.name, c.id));
            const card = el("article", "card-3d");
            card.style.padding = "18px";
            const top = el("div", "");
            top.style.cssText = "display:flex; justify-content:space-between; gap:6px; margin-bottom:6px; flex-wrap:wrap;";
            top.appendChild(el("span", "pill pill-sky", c.category));
            top.appendChild(el("span", "pill pill-emerald", `${c.approvedMembers} Members`));
            card.appendChild(top);
            card.appendChild(el("h3", "", c.name));
            card.appendChild(el("p", "", c.description)).style.cssText = "font-size:0.86rem; color:var(--text-secondary); margin:6px 0;";
            card.appendChild(el("p", "", `Objectives: ${c.objectives} | Eligibility: ${c.eligibility}`)).style.fontSize = "0.8rem";
            card.appendChild(el("p", "", `President: ${c.president_name} | VP: ${c.vice_president_name} | Secretary: ${c.secretary_name}`)).style.cssText = "font-size:0.8rem; margin-top:4px;";
            card.appendChild(el("p", "", `Student Coord: ${c.student_coordinator} | Faculty Coord: ${c.faculty_coordinator} | Contact: ${c.contact_method}`)).style.cssText = "font-size:0.78rem; color:var(--text-muted); margin-bottom:8px;";
            if (c.achievements) {
                card.appendChild(el("div", "pill pill-cyan", `Achievement: ${c.achievements}`)).style.cssText = "margin-bottom:8px; white-space:normal; border-radius:10px;";
            }

            c.events.forEach((ev) => {
                card.appendChild(el("div", "alert alert-info", `Event (${ev.event_date}): ${ev.title} @ ${ev.venue}`)).style.marginBottom = "6px";
            });

            if (c.myMembershipStatus === "None") {
                const btn = el("button", "btn btn-primary btn-sm", "Request for Joining");
                btn.addEventListener("click", async () => {
                    btn.disabled = true;
                    try {
                        await apiRequest(`/api/clubs/${c.id}/join`, { method: "POST" });
                        showToast(`Joining request sent for ${c.name}.`);
                        loadClubs();
                    } catch (err) {
                        showToast(err.message || "Failed to send joining request.", "error");
                        btn.disabled = false;
                    }
                });
                card.appendChild(btn);
            } else if (c.myMembershipStatus === "Pending") {
                const actionRow = el("div", "");
                actionRow.style.cssText = "display:flex; align-items:center; gap:8px; flex-wrap:wrap; margin-top:4px;";
                actionRow.appendChild(el("span", "pill pill-amber", "Joining Request: Pending"));
                const cancelBtn = el("button", "btn btn-danger btn-sm", "Cancel Request");
                cancelBtn.addEventListener("click", async () => {
                    cancelBtn.disabled = true;
                    cancelBtn.textContent = "Cancelling...";
                    try {
                        await apiRequest(`/api/clubs/${c.id}/join`, { method: "DELETE" });
                        showToast(`Joining application cancelled for ${c.name}.`, "info");
                        loadClubs();
                    } catch (err) {
                        showToast(err.message || "Failed to cancel joining request.", "error");
                        cancelBtn.disabled = false;
                        cancelBtn.textContent = "Cancel Request";
                    }
                });
                actionRow.appendChild(cancelBtn);
                card.appendChild(actionRow);
            } else {
                card.appendChild(el("span", "pill pill-cyan", `Membership: ${c.myMembershipStatus}`));
            }
            grid.appendChild(card);
        });

        if (["admin", "club_leader"].includes(state.user?.role)) {
            const reqData = await apiRequest("/api/clubs/leader/requests");
            const rBox = document.getElementById("clubRequestsList");
            rBox.innerHTML = "<h4>Membership Requests</h4>";
            reqData.requests.forEach((r) => {
                const row = el("div", "");
                row.style.cssText = "display:flex; justify-content:space-between; align-items:center; flex-wrap:wrap; gap:8px; padding:8px; border:1px solid var(--border-soft); border-radius:10px;";
                row.appendChild(el("span", "", `${r.full_name} (${r.department}) -> ${r.club_name} [${r.status}]`));
                if (r.status === "Pending") {
                    const bWrap = el("div", "");
                    bWrap.style.cssText = "display:flex; gap:6px;";
                    const app = el("button", "btn btn-primary btn-sm", "Approve");
                    app.addEventListener("click", async () => {
                        await apiRequest(`/api/clubs/${r.club_id}/members/${r.user_id}`, { method: "PATCH", body: JSON.stringify({ status: "Approved" }) });
                        loadClubs();
                    });
                    const rej = el("button", "btn btn-danger btn-sm", "Reject");
                    rej.addEventListener("click", async () => {
                        await apiRequest(`/api/clubs/${r.club_id}/members/${r.user_id}`, { method: "PATCH", body: JSON.stringify({ status: "Rejected" }) });
                        loadClubs();
                    });
                    bWrap.appendChild(app);
                    bWrap.appendChild(rej);
                    row.appendChild(bWrap);
                }
                rBox.appendChild(row);
            });
        }
    } catch (err) {
        showToast(err.message, "error");
    }
}

document.getElementById("clubSearchInput").addEventListener("input", loadClubs);
document.getElementById("clubCategorySelect").addEventListener("change", loadClubs);

document.getElementById("createClubEventForm").addEventListener("submit", async (e) => {
    e.preventDefault();
    try {
        await apiRequest(`/api/clubs/${document.getElementById("ceClubId").value}/events`, {
            method: "POST",
            body: JSON.stringify({
                title: document.getElementById("ceTitle").value,
                eventDate: document.getElementById("ceDate").value,
                venue: document.getElementById("ceVenue").value,
                description: document.getElementById("ceDesc").value
            })
        });
        showToast("Club event published & members notified!");
        e.target.reset();
        loadClubs();
    } catch (err) {
        showToast(err.message, "error");
    }
});

// ---------- FACULTY DETAILS (160+ PROFILES WITH WORK, SUBJECTS, BIO & MODAL) ----------

async function loadFaculty() {
    const params = new URLSearchParams({
        q: document.getElementById("facultySearchInput").value.trim(),
        department: document.getElementById("facultyDeptSelect").value,
        branch: document.getElementById("facultyBranchSelect").value,
        designation: document.getElementById("facultyDesigSelect").value
    });

    try {
        const data = await apiRequest(`/api/faculty?${params.toString()}`);
        fillSelectOptions(document.getElementById("facultyDeptSelect"), data.departments);
        fillSelectOptions(document.getElementById("facultyBranchSelect"), data.branches);
        fillSelectOptions(document.getElementById("facultyDesigSelect"), data.designations);

        const countPill = document.getElementById("facultyCountPill");
        if (countPill) {
            countPill.textContent = `Showing ${data.faculty.length} of ${data.totalCount || data.faculty.length} Faculty Members`;
        }

        const grid = document.getElementById("facultyGrid");
        grid.innerHTML = "";
        if (!data.faculty.length) {
            grid.appendChild(el("div", "empty-state", "No faculty profiles match your filters."));
            return;
        }
        const frag = document.createDocumentFragment();
        data.faculty.forEach((f) => {
            const card = el("article", "card-3d card-3d-hover");
            card.style.padding = "18px";
            const top = el("div", "");
            top.style.cssText = "display:flex; justify-content:space-between; gap:6px; margin-bottom:6px; flex-wrap:wrap;";
            top.appendChild(el("span", "pill pill-sky", f.designation));
            top.appendChild(el("span", "pill pill-cyan", `${f.branch} • ${f.experience_years || 5}+ Yrs Exp`));
            card.appendChild(top);
            card.appendChild(el("h3", "", f.full_name));
            card.appendChild(el("p", "", `${f.department} • ${f.qualifications}`)).style.cssText = "font-size:0.81rem; color:var(--text-muted); margin:4px 0 6px;";

            if (f.brief_bio) {
                const bioEl = el("p", "", f.brief_bio);
                bioEl.style.cssText = "font-size:0.83rem; color:var(--text-secondary); margin-bottom:6px; line-height:1.45;";
                card.appendChild(bioEl);
            }
            if (f.work_responsibility) {
                const workEl = el("p", "", `Work & Responsibilities: ${f.work_responsibility}`);
                workEl.style.cssText = "font-size:0.81rem; color:var(--text-secondary); margin-bottom:6px; line-height:1.4;";
                card.appendChild(workEl);
            }

            const subjEl = el("p", "", `Teaches: ${f.subjects.join(", ")}`);
            subjEl.style.cssText = "font-size:0.83rem; font-weight:600; color:var(--sky-600); margin-bottom:6px;";
            card.appendChild(subjEl);

            card.appendChild(el("div", "alert alert-info", `Cabin: ${f.office_location} • Hours: ${f.consultation_hours}`)).style.margin = "8px 0";

            const btnRow = el("div", "");
            btnRow.style.cssText = "display:flex; gap:8px; flex-wrap:wrap;";
            const viewBtn = el("button", "btn btn-secondary btn-sm", "Full Faculty Details");
            viewBtn.addEventListener("click", () => openFacultyProfileModal(f));
            btnRow.appendChild(viewBtn);

            if (["admin", "faculty"].includes(state.user?.role)) {
                const editBtn = el("button", "btn btn-ghost btn-sm", "Edit");
                editBtn.addEventListener("click", () => startEditFaculty(f));
                btnRow.appendChild(editBtn);
            }
            card.appendChild(btnRow);
            frag.appendChild(card);
        });
        grid.appendChild(frag);
    } catch (err) {
        showToast(err.message, "error");
    }
}

function openFacultyProfileModal(f) {
    document.getElementById("facModalBadge").textContent = `${f.branch} • ${f.experience_years || 5}+ Yrs • ${f.data_source}`;
    document.getElementById("facModalName").textContent = f.full_name;
    document.getElementById("facModalSub").textContent = `${f.designation} — ${f.department}`;
    const box = document.getElementById("facModalDetails");
    box.innerHTML = "";
    [
        ["Brief Description", f.brief_bio || `${f.designation} in ${f.department}`],
        ["College Work & Responsibilities", f.work_responsibility || "Teaching, labs & student mentoring"],
        ["Subjects & Labs Taught", f.subjects.join(", ")],
        ["Qualifications & Experience", `${f.qualifications} (${f.experience_years || 5}+ years)`],
        ["Areas of Expertise", f.expertise],
        ["Research Interests", f.research_interests || "Pending update"],
        ["Office / Cabin Location", f.office_location],
        ["Consultation Hours", f.consultation_hours],
        ["Departmental Contact", f.contact_info]
    ].forEach(([k, v]) => {
        const row = el("div", "alert alert-info");
        row.textContent = `${k}: ${v}`;
        box.appendChild(row);
    });
    document.getElementById("facultyModal").hidden = false;
}

document.getElementById("closeFacultyModal").addEventListener("click", () => {
    document.getElementById("facultyModal").hidden = true;
});

function startEditFaculty(f) {
    document.getElementById("facEditId").value = f.id;
    document.getElementById("facName").value = f.full_name;
    document.getElementById("facDesig").value = f.designation;
    document.getElementById("facDept").value = f.department;
    document.getElementById("facBranch").value = f.branch;
    document.getElementById("facSubjects").value = f.subjects.join(", ");
    document.getElementById("facOffice").value = f.office_location;
    document.getElementById("facHours").value = f.consultation_hours;
    document.getElementById("facQual").value = f.qualifications;
    if (document.getElementById("facExp")) document.getElementById("facExp").value = f.experience_years || 5;
    if (document.getElementById("facWork")) document.getElementById("facWork").value = f.work_responsibility || "";
    if (document.getElementById("facBio")) document.getElementById("facBio").value = f.brief_bio || "";
    document.getElementById("facSaveBtn").textContent = "Update Faculty";
    document.getElementById("facCancelEditBtn").hidden = false;
    document.getElementById("facultyAdminPanel").scrollIntoView({ behavior: "smooth" });
}

document.getElementById("facCancelEditBtn").addEventListener("click", () => {
    document.getElementById("facEditId").value = "";
    document.getElementById("addFacultyForm").reset();
    document.getElementById("facSaveBtn").textContent = "Save Faculty";
    document.getElementById("facCancelEditBtn").hidden = true;
});

["facultySearchInput", "facultyDeptSelect", "facultyBranchSelect", "facultyDesigSelect"].forEach((id) => {
    document.getElementById(id).addEventListener("input", loadFaculty);
    document.getElementById(id).addEventListener("change", loadFaculty);
});

document.getElementById("addFacultyForm").addEventListener("submit", async (e) => {
    e.preventDefault();
    const editId = document.getElementById("facEditId").value;
    const payload = {
        fullName: document.getElementById("facName").value,
        designation: document.getElementById("facDesig").value,
        department: document.getElementById("facDept").value,
        branch: document.getElementById("facBranch").value,
        subjects: document.getElementById("facSubjects").value,
        officeLocation: document.getElementById("facOffice").value,
        consultationHours: document.getElementById("facHours").value,
        qualifications: document.getElementById("facQual").value,
        experienceYears: Number(document.getElementById("facExp")?.value || 5),
        workResponsibility: document.getElementById("facWork")?.value || "",
        briefBio: document.getElementById("facBio")?.value || ""
    };
    try {
        if (editId) {
            await apiRequest(`/api/faculty/${editId}`, { method: "PUT", body: JSON.stringify(payload) });
            showToast("Faculty profile updated.");
        } else {
            await apiRequest("/api/faculty", { method: "POST", body: JSON.stringify(payload) });
            showToast("Faculty record added.");
        }
        document.getElementById("facCancelEditBtn").click();
        loadFaculty();
    } catch (err) {
        showToast(err.message, "error");
    }
});

// ---------- PROFILE & SAVED MATCH HISTORY ----------

function setSelectFieldValue(selectId, value, fallback = "") {
    const sel = document.getElementById(selectId);
    if (!sel) return;
    const desired = String(value || fallback || "").trim();
    if (!desired) {
        if (sel.options.length > 0) sel.selectedIndex = 0;
        return;
    }
    const match = Array.from(sel.options).find(
        (opt) => opt.value.toLowerCase() === desired.toLowerCase()
    );
    if (match) {
        sel.value = match.value;
        return;
    }
    const customOpt = document.createElement("option");
    customOpt.value = desired;
    customOpt.textContent = desired;
    sel.appendChild(customOpt);
    sel.value = desired;
}

async function loadProfileAndHistory() {
    if (state.user) {
        renderAvatarElement(document.getElementById("profAvatarPreview"), state.user);
        document.getElementById("profName").value = state.user.fullName || "";
        document.getElementById("profPhone").value = state.user.phone || "";
        document.getElementById("profCollege").value = state.user.collegeName || "JNCT College";
        setSelectFieldValue("profDept", state.user.department, "CSE");
        setSelectFieldValue("profYear", state.user.academicYear, "2nd Year");
        setSelectFieldValue("profSem", state.user.semester, "Semester 4");
        setSelectFieldValue("profSection", state.user.section, "A");
        setSelectFieldValue("profSkills", (state.user.skills || []).join(", "), "C, C++, Data Structures");
        setSelectFieldValue("profCareer", state.user.careerGoal, "Software Engineer / Full-Stack Developer");
        setSelectFieldValue("profHobbies", state.user.hobbies, "Coding & Competitive Programming");
        setSelectFieldValue("profInterests", state.user.interests, "Artificial Intelligence & Generative AI");
        document.getElementById("profPrivacyPublic").checked = state.user.privacyPublicProfile;
        document.getElementById("profPrivacyChallenge").checked = state.user.privacyOnlineChallenges;
    }

    try {
        const [hist, gam, memRes] = await Promise.all([
            apiRequest("/api/quizzes/history"),
            apiRequest("/api/quizzes/gamification"),
            apiRequest("/api/campus/memory").catch(() => ({ memory: state.memory }))
        ]);
        if (memRes?.memory) state.memory = memRes.memory;
        renderProfileMemorySummary();

        const pRank = document.getElementById("profileRankBadge");
        if (pRank && gam.rankInfo) {
            pRank.textContent = `${gam.rankInfo.icon} ${gam.rankInfo.rankTitle} • ${gam.lifetimeCredits} Credits`;
        }
        const pKnow = document.getElementById("profileKnowledgePill");
        if (pKnow && gam.knowledgeMetrics) {
            pKnow.textContent = `🧠 Knowledge Index: ${gam.knowledgeMetrics.knowledgeScore}/100 • ${gam.knowledgeMetrics.knowledgeStanding}`;
        }
        const pAcc = document.getElementById("profileAvgAccuracyPill");
        if (pAcc && gam.stats) {
            pAcc.textContent = `Avg Accuracy: ${gam.stats.avgAccuracy || 0}% (${gam.stats.completedMatches || 0} matches)`;
        }
        window.__profileGamificationCache = gam;
        const pTrackNote = document.getElementById("profileKnowledgeTrackNote");
        if (pTrackNote && gam.rankInfo) {
            const unlockedTracks = (gam.skillTracks || []).filter((t) => t.unlocked).length;
            const totalTracks = (gam.skillTracks || []).length;
            const achUnlocked = (gam.achievements || []).filter((a) => a.unlocked).length;
            pTrackNote.textContent = `${gam.rankInfo.trackName || ""} • Unlocked ${unlockedTracks}/${totalTracks} Performance Tracks • ${achUnlocked}/${(gam.achievements || []).length} Achievements • ${gam.rankInfo.performanceSummary || ""}`;
        }
        renderAchievementsGrid(document.getElementById("profileAchievementsWrap"), gam.achievements || []);

        const historyItems = hist.history || [];
        window.__savedQuizHistoryCache = historyItems;

        const box = document.getElementById("profileQuizHistory");
        box.innerHTML = "";
        if (!historyItems.length) {
            box.appendChild(el("div", "empty-state", "No completed or forfeited quiz matches yet."));
            return;
        }
        historyItems.forEach((h) => {
            const row = el("div", "");
            row.style.cssText = "display:flex; justify-content:space-between; align-items:center; flex-wrap:wrap; gap:10px; padding:10px 12px; border-radius:10px; background:var(--surface-soft); border:1px solid var(--border-soft);";
            const crVal = Number(h.credits_awarded || 0);
            const crText = crVal >= 0 ? `+${crVal} cr` : `${crVal} cr`;
            const positiveDeduct = Math.max(0, crVal);
            row.appendChild(el("span", "", `${h.branch_category} (${h.challenge_mode || "Quiz"}, ${h.difficulty}) — Scored ${h.score}/${h.total_marks} (${h.accuracy_pct}%) • ${crText} • ${h.status}`));

            const actions = el("div", "");
            actions.style.cssText = "display:inline-flex; align-items:center; gap:8px;";

            const btn = el("button", "btn btn-secondary btn-sm", "Inspect Scorecard");
            btn.addEventListener("click", () => openQuizResultsModal(h.id));
            actions.appendChild(btn);

            const menuWrap = el("div", "history-menu-wrap");
            const dotBtn = el("button", "three-dot-btn");
            dotBtn.type = "button";
            dotBtn.innerHTML = "&#8942;";
            dotBtn.setAttribute("aria-label", `Actions for ${h.branch_category} match`);
            dotBtn.setAttribute("aria-haspopup", "true");
            dotBtn.setAttribute("aria-expanded", "false");
            dotBtn.title = "Match History Options";

            const popover = el("div", "history-popover");
            popover.hidden = true;
            popover.setAttribute("role", "menu");

            const removeItemBtn = el("button", "history-popover-item danger", "Remove This History");
            removeItemBtn.type = "button";
            removeItemBtn.setAttribute("role", "menuitem");
            removeItemBtn.addEventListener("click", (e) => {
                e.stopPropagation();
                popover.hidden = true;
                dotBtn.setAttribute("aria-expanded", "false");
                openDeleteHistoryModal({
                    mode: "single",
                    challengeId: h.id,
                    titleText: `${h.branch_category} (${h.challenge_mode || "Quiz"}, ${h.difficulty}) • Scored ${h.score}/${h.total_marks}`,
                    creditsToDeduct: positiveDeduct
                });
            });

            dotBtn.addEventListener("click", (e) => {
                e.stopPropagation();
                const willOpen = popover.hidden;
                closeAllHistoryPopovers();
                popover.hidden = !willOpen;
                dotBtn.setAttribute("aria-expanded", String(willOpen));
            });

            popover.appendChild(removeItemBtn);
            menuWrap.appendChild(dotBtn);
            menuWrap.appendChild(popover);
            actions.appendChild(menuWrap);

            row.appendChild(actions);
            box.appendChild(row);
        });
    } catch (err) {
        showToast(err.message, "error");
    }
}

let pendingHistoryDelete = null;

function closeAllHistoryPopovers() {
    document.querySelectorAll(".history-popover").forEach((pop) => {
        pop.hidden = true;
        const btn = pop.parentElement?.querySelector(".three-dot-btn");
        if (btn) btn.setAttribute("aria-expanded", "false");
    });
}

function closeDeleteHistoryModal() {
    const modal = document.getElementById("deleteHistoryModal");
    if (modal) modal.hidden = true;
    pendingHistoryDelete = null;
}

function openDeleteHistoryModal({ mode, challengeId = null, titleText = "", creditsToDeduct = 0, matchCount = 1 }) {
    const modal = document.getElementById("deleteHistoryModal");
    if (!modal) return;
    pendingHistoryDelete = { mode, challengeId, creditsToDeduct, matchCount };

    const titleEl = document.getElementById("delHistTitle");
    const descEl = document.getElementById("delHistWarningDesc");
    const summaryEl = document.getElementById("delHistTargetSummary");
    const impactEl = document.getElementById("delHistCreditImpact");

    const curAvg = Number(window.__profileGamificationCache?.stats?.avgAccuracy || 0);
    const allItems = window.__savedQuizHistoryCache || [];
    let projectedAvg = 0;
    if (mode !== "all" && allItems.length > 1) {
        const remaining = allItems.filter((item) => item.id !== challengeId);
        if (remaining.length) {
            const sumAcc = remaining.reduce((s, item) => s + Number(item.accuracy_pct || 0), 0);
            projectedAvg = Math.round((sumAcc / remaining.length) * 10) / 10;
        }
    }

    if (mode === "all") {
        titleEl.textContent = "Warning: Remove All Quiz Match History?";
        descEl.textContent =
            "Your saved quiz match history is an official record showing how knowledgeable you are across subjects, competitions, and verified scores. Removing all saved quiz history will erase your match records, reset your quiz average accuracy to 0%, and deduct credits earned from those deleted matches.";
        summaryEl.textContent = `Selected Action: Remove all ${matchCount} saved quiz match record(s).`;
    } else {
        titleEl.textContent = "Warning: Remove This Quiz Match History?";
        descEl.textContent =
            "Your saved quiz match history showcases how knowledgeable you are in this subject and verifies your academic progression. Removing this quiz history will recalculate your quiz average accuracy without this match and deduct any credits earned from it.";
        summaryEl.textContent = `Selected Match: ${titleText}`;
    }

    const accNote =
        mode === "all"
            ? `Average Accuracy Impact: ${curAvg}% -> 0%`
            : `Average Accuracy Impact: ${curAvg}% -> ${projectedAvg}%`;

    if (creditsToDeduct > 0) {
        impactEl.textContent = `Deduction Warning: -${creditsToDeduct} credit(s) deducted • ${accNote}`;
    } else {
        impactEl.textContent = `Account Impact: 0 net positive credits deducted (lost-match penalties remain enforced) • ${accNote}`;
    }

    modal.hidden = false;
}

function bindQuizHistoryManagement() {
    const bulkBtn = document.getElementById("quizHistoryBulkMenuBtn");
    const bulkDrop = document.getElementById("quizHistoryBulkDropdown");
    const removeAllBtn = document.getElementById("removeAllQuizHistoryBtn");
    const closeModalBtn = document.getElementById("closeDeleteHistoryModal");
    const cancelBtn = document.getElementById("cancelDeleteHistoryBtn");
    const confirmBtn = document.getElementById("confirmDeleteHistoryBtn");

    if (bulkBtn && bulkDrop) {
        bulkBtn.addEventListener("click", (e) => {
            e.stopPropagation();
            const willOpen = bulkDrop.hidden;
            closeAllHistoryPopovers();
            bulkDrop.hidden = !willOpen;
            bulkBtn.setAttribute("aria-expanded", String(willOpen));
        });
    }

    if (removeAllBtn) {
        removeAllBtn.addEventListener("click", (e) => {
            e.stopPropagation();
            closeAllHistoryPopovers();
            const items = window.__savedQuizHistoryCache || [];
            if (!items.length) {
                showToast("You have no saved quiz match history to remove.", "info");
                return;
            }
            const totalCreditsToDeduct = items.reduce(
                (sum, item) => sum + Math.max(0, Number(item.credits_awarded || 0)),
                0
            );
            openDeleteHistoryModal({
                mode: "all",
                creditsToDeduct: totalCreditsToDeduct,
                matchCount: items.length
            });
        });
    }

    closeModalBtn?.addEventListener("click", closeDeleteHistoryModal);
    cancelBtn?.addEventListener("click", closeDeleteHistoryModal);

    const resetAccBtn = document.getElementById("resetAvgAccuracyBtn");
    resetAccBtn?.addEventListener("click", async () => {
        resetAccBtn.disabled = true;
        resetAccBtn.textContent = "...";
        try {
            const res = await apiRequest("/api/quizzes/accuracy/reset", { method: "POST" });
            if (res?.success) {
                const accEl = document.getElementById("arenaAvgAccuracy");
                if (accEl) accEl.textContent = "0%";
                showToast("Average Accuracy reset to 0%. Future completions calculate from a fresh baseline.", "info");
                await Promise.all([loadQuizzes(), loadProfileAndHistory()]);
            }
        } catch (err) {
            showToast(err.message || "Failed to reset average accuracy.", "error");
        } finally {
            resetAccBtn.disabled = false;
            resetAccBtn.textContent = "Reset";
        }
    });

    const modalBackdrop = document.getElementById("deleteHistoryModal");
    modalBackdrop?.addEventListener("click", (e) => {
        if (e.target === modalBackdrop) closeDeleteHistoryModal();
    });
    document.addEventListener("keydown", (e) => {
        if (e.key === "Escape" && modalBackdrop && !modalBackdrop.hidden) {
            closeDeleteHistoryModal();
        }
    });

    confirmBtn?.addEventListener("click", async () => {
        if (!pendingHistoryDelete) return;
        const target = pendingHistoryDelete;
        confirmBtn.disabled = true;
        confirmBtn.textContent = "Removing...";
        try {
            const endpoint =
                target.mode === "all"
                    ? "/api/quizzes/history"
                    : `/api/quizzes/history/${encodeURIComponent(target.challengeId)}`;
            const res = await apiRequest(endpoint, { method: "DELETE" });
            closeDeleteHistoryModal();
            const deducted = Number(res.creditsDeducted || 0);
            const newAvg = res.stats ? Number(res.stats.avgAccuracy || 0) : 0;
            showToast(
                deducted > 0
                    ? `Removed ${res.deletedCount} match history entry(s), deducted ${deducted} credits • Avg Accuracy: ${newAvg}% • Balance: ${res.lifetimeCredits} cr`
                    : `Removed ${res.deletedCount} match history entry(s) • Avg Accuracy: ${newAvg}% • Balance: ${res.lifetimeCredits} cr`,
                "info"
            );
            await Promise.all([loadProfileAndHistory(), loadQuizzes(), loadOverview()]);
        } catch (err) {
            showToast(err.message || "Failed to delete match history.", "error");
        } finally {
            confirmBtn.disabled = false;
            confirmBtn.textContent = "Delete & Deduct Credits";
        }
    });
}

let profileDirty = false;
let profileSaveTimer = null;
let profileAvatarOverride = undefined;

function renderAvatarElement(avatarEl, user) {
    if (!avatarEl) return;
    avatarEl.innerHTML = "";
    const url = user?.avatarDataUrl;
    if (url) {
        const img = document.createElement("img");
        img.src = url;
        img.alt = user?.fullName || "Profile photo";
        avatarEl.appendChild(img);
    } else {
        const name = String(user?.fullName || "ST");
        const initials = name.split(" ").map((w) => w[0]).join("").slice(0, 2).toUpperCase();
        avatarEl.textContent = initials || "ST";
    }
}

function loadImageElementFromFile(file) {
    return new Promise((resolve, reject) => {
        const reader = new FileReader();
        reader.onerror = () => reject(new Error("Could not read selected image file."));
        reader.onload = () => {
            const img = new Image();
            img.onerror = () => reject(new Error("Unsupported image format."));
            img.onload = () => resolve(img);
            img.src = reader.result;
        };
        reader.readAsDataURL(file);
    });
}

const cropState = {
    img: null,
    zoom: 1,
    rotationDeg: 0,
    offsetX: 0,
    offsetY: 0,
    dragging: false,
    lastX: 0,
    lastY: 0
};

function drawCropCanvas(targetCanvas, outSize = 280) {
    if (!targetCanvas || !cropState.img) return;
    const ctx = targetCanvas.getContext("2d");
    const img = cropState.img;
    const scaleFactor = outSize / 280;

    ctx.clearRect(0, 0, outSize, outSize);
    ctx.fillStyle = "#0f172a";
    ctx.fillRect(0, 0, outSize, outSize);

    const swapped = cropState.rotationDeg % 180 !== 0;
    const natW = swapped ? img.height : img.width;
    const natH = swapped ? img.width : img.height;
    const coverScale = Math.max(280 / natW, 280 / natH) * cropState.zoom;

    ctx.save();
    ctx.translate(outSize / 2 + cropState.offsetX * scaleFactor, outSize / 2 + cropState.offsetY * scaleFactor);
    ctx.rotate((cropState.rotationDeg * Math.PI) / 180);
    ctx.scale(coverScale * scaleFactor, coverScale * scaleFactor);
    ctx.drawImage(img, -img.width / 2, -img.height / 2);
    ctx.restore();
}

function openAvatarCropModal(img) {
    cropState.img = img;
    cropState.zoom = 1;
    cropState.rotationDeg = 0;
    cropState.offsetX = 0;
    cropState.offsetY = 0;

    const zoomInp = document.getElementById("avatarCropZoom");
    const zoomLbl = document.getElementById("avatarCropZoomVal");
    if (zoomInp) zoomInp.value = "1";
    if (zoomLbl) zoomLbl.textContent = "1.00x";

    document.getElementById("avatarCropModal").hidden = false;
    drawCropCanvas(document.getElementById("avatarCropCanvas"), 280);
}

function closeAvatarCropModal() {
    cropState.dragging = false;
    cropState.img = null;
    const modal = document.getElementById("avatarCropModal");
    if (modal) modal.hidden = true;
}

(() => {
    const cropCanvas = document.getElementById("avatarCropCanvas");
    if (!cropCanvas) return;

    cropCanvas.addEventListener("pointerdown", (e) => {
        if (!cropState.img) return;
        cropState.dragging = true;
        cropState.lastX = e.clientX;
        cropState.lastY = e.clientY;
        cropCanvas.setPointerCapture?.(e.pointerId);
    });

    cropCanvas.addEventListener("pointermove", (e) => {
        if (!cropState.dragging || !cropState.img) return;
        const dx = e.clientX - cropState.lastX;
        const dy = e.clientY - cropState.lastY;
        cropState.lastX = e.clientX;
        cropState.lastY = e.clientY;
        const limit = 220 * cropState.zoom;
        cropState.offsetX = Math.max(-limit, Math.min(limit, cropState.offsetX + dx));
        cropState.offsetY = Math.max(-limit, Math.min(limit, cropState.offsetY + dy));
        drawCropCanvas(cropCanvas, 280);
    });

    const endDrag = () => {
        cropState.dragging = false;
    };
    cropCanvas.addEventListener("pointerup", endDrag);
    cropCanvas.addEventListener("pointercancel", endDrag);

    document.getElementById("avatarCropZoom")?.addEventListener("input", (e) => {
        cropState.zoom = Number(e.target.value) || 1;
        const lbl = document.getElementById("avatarCropZoomVal");
        if (lbl) lbl.textContent = `${cropState.zoom.toFixed(2)}x`;
        drawCropCanvas(cropCanvas, 280);
    });

    document.getElementById("rotateAvatarCropBtn")?.addEventListener("click", () => {
        cropState.rotationDeg = (cropState.rotationDeg + 90) % 360;
        drawCropCanvas(cropCanvas, 280);
    });

    document.getElementById("resetAvatarCropBtn")?.addEventListener("click", () => {
        cropState.zoom = 1;
        cropState.rotationDeg = 0;
        cropState.offsetX = 0;
        cropState.offsetY = 0;
        const zoomInp = document.getElementById("avatarCropZoom");
        const zoomLbl = document.getElementById("avatarCropZoomVal");
        if (zoomInp) zoomInp.value = "1";
        if (zoomLbl) zoomLbl.textContent = "1.00x";
        drawCropCanvas(cropCanvas, 280);
    });

    document.getElementById("closeAvatarCropModal")?.addEventListener("click", closeAvatarCropModal);
    document.getElementById("cancelAvatarCropBtn")?.addEventListener("click", closeAvatarCropModal);

    document.getElementById("saveCroppedAvatarBtn")?.addEventListener("click", () => {
        if (!cropState.img) return;
        const outCanvas = document.createElement("canvas");
        outCanvas.width = 240;
        outCanvas.height = 240;
        drawCropCanvas(outCanvas, 240);
        const croppedDataUrl = outCanvas.toDataURL("image/jpeg", 0.86);

        profileAvatarOverride = croppedDataUrl;
        renderAvatarElement(document.getElementById("profAvatarPreview"), { ...state.user, avatarDataUrl: croppedDataUrl });
        profileDirty = true;
        setProfileSavePill("Cropped photo ready — click Save Profile Changes", "pill pill-amber");
        closeAvatarCropModal();
        showToast("Cropped photo saved in preview! Now click 'Save Profile Changes' to save it to your account.");
    });
})();

function setProfileSavePill(label, cls = "pill pill-emerald") {
    const pill = document.getElementById("profileSaveStatusPill");
    if (pill) {
        pill.className = cls;
        pill.textContent = label;
    }
}

function collectProfilePayload({ includeAvatar = false } = {}) {
    const payload = {
        fullName: document.getElementById("profName").value,
        phone: document.getElementById("profPhone").value,
        department: document.getElementById("profDept").value,
        academicYear: document.getElementById("profYear").value,
        semester: document.getElementById("profSem").value,
        section: document.getElementById("profSection").value,
        skills: document.getElementById("profSkills").value,
        careerGoal: document.getElementById("profCareer").value,
        hobbies: document.getElementById("profHobbies").value,
        interests: document.getElementById("profInterests").value,
        privacyPublicProfile: document.getElementById("profPrivacyPublic").checked,
        privacyOnlineChallenges: document.getElementById("profPrivacyChallenge").checked
    };
    if (includeAvatar && profileAvatarOverride !== undefined) {
        payload.avatarDataUrl = profileAvatarOverride;
    }
    return payload;
}

async function saveProfileToAccount({ showSuccessToast = false, includeAvatar = false } = {}) {
    clearTimeout(profileSaveTimer);
    profileSaveTimer = null;
    if (!state.user) return;
    setProfileSavePill("Saving...", "pill pill-amber");
    try {
        const res = await apiRequest("/api/auth/profile", {
            method: "PUT",
            body: JSON.stringify(collectProfilePayload({ includeAvatar })),
            keepalive: true
        });
        profileDirty = !includeAvatar && profileAvatarOverride !== undefined;
        if (includeAvatar) {
            profileAvatarOverride = undefined;
        }
        state.user = res.user;
        renderAvatarElement(document.getElementById("sidebarAvatar"), res.user);
        if (includeAvatar || profileAvatarOverride === undefined) {
            renderAvatarElement(document.getElementById("profAvatarPreview"), res.user);
        }
        document.getElementById("sidebarName").textContent = res.user.fullName;
        document.getElementById("sidebarMeta").textContent = `${res.user.department} • ${res.user.semester || res.user.role}`;
        const welcomeSub = document.getElementById("welcomeSubtitle");
        if (welcomeSub) {
            welcomeSub.textContent = `${res.user.collegeName} • ${res.user.department} (${res.user.semester || "Campus Member"}) • ID: ${res.user.studentId || "Registered"}`;
        }
        const aiRec = document.getElementById("aiRecSummary");
        if (aiRec) {
            aiRec.textContent = `Personalized for ${res.user.department} (${res.user.semester || "All"}): Explore campus blocks on the satellite map, branch library shelves, active discussions, and live MCQ challenges.`;
        }
        setProfileSavePill(
            profileDirty ? "Cropped photo ready — click Save Profile Changes" : "Saved to Account ✓",
            profileDirty ? "pill pill-amber" : "pill pill-emerald"
        );
        if (showSuccessToast) {
            showToast(res.message);
            await loadOverview();
        }
    } catch (err) {
        setProfileSavePill("Save failed", "pill pill-rose");
        if (showSuccessToast) showToast(err.message, "error");
    }
}

document.getElementById("profAvatarFile")?.addEventListener("change", async (e) => {
    e.stopPropagation();
    const file = e.target.files?.[0];
    if (!file) return;
    try {
        const img = await loadImageElementFromFile(file);
        openAvatarCropModal(img);
    } catch (err) {
        showToast(err.message || "Could not load selected photo.", "error");
    } finally {
        e.target.value = "";
    }
});

document.getElementById("profAvatarRemoveBtn")?.addEventListener("click", () => {
    profileAvatarOverride = "";
    renderAvatarElement(document.getElementById("profAvatarPreview"), { ...state.user, avatarDataUrl: "" });
    profileDirty = true;
    setProfileSavePill("Photo removal staged — click Save Profile Changes", "pill pill-amber");
    showToast("Photo removal ready. Click 'Save Profile Changes' to apply.");
});

function scheduleProfileAutoSave(e) {
    if (e?.target?.id === "profAvatarFile") return;
    profileDirty = true;
    setProfileSavePill("Saving changes...", "pill pill-amber");
    clearTimeout(profileSaveTimer);
    profileSaveTimer = setTimeout(() => {
        if (profileAvatarOverride === undefined) {
            saveProfileToAccount({ showSuccessToast: false });
        }
    }, 450);
}

document.getElementById("profileForm").addEventListener("input", scheduleProfileAutoSave);
document.getElementById("profileForm").addEventListener("change", scheduleProfileAutoSave);

document.getElementById("profileForm").addEventListener("submit", async (e) => {
    e.preventDefault();
    await saveProfileToAccount({ showSuccessToast: true, includeAvatar: true });
    if (state.user) {
        saveAccountMemory({ profileAvatarUpdatedAt: new Date().toISOString() });
        await flushAccountMemory();
    }
});

function renderProfileMemorySummary() {
    const sumEl = document.getElementById("profileMemorySummary");
    if (!sumEl) return;
    sumEl.innerHTML = "";
    const mem = state.memory || {};
    const notesCount = Array.isArray(mem.savedNotes) ? mem.savedNotes.length : 0;
    const pills = [
        [`Theme: ${mem.theme || "light"}`, "pill pill-sky"],
        [`Last Section: ${mem.activeSection || "overview"}`, "pill pill-cyan"],
        [`Timetable Day: ${mem.timetableDay || "Auto (Today)"}`, "pill pill-emerald"],
        [`Saved Study Notes: ${notesCount}`, "pill pill-amber"]
    ];
    pills.forEach(([txt, cls]) => sumEl.appendChild(el("span", cls, txt)));
}

document.getElementById("resetMemoryPrefsBtn")?.addEventListener("click", async () => {
    try {
        const keptNotes = Array.isArray(state.memory?.savedNotes) ? state.memory.savedNotes : [];
        const res = await apiRequest("/api/campus/memory", {
            method: "PUT",
            body: JSON.stringify({ savedNotes: keptNotes })
        });
        state.memory = res.memory || { savedNotes: keptNotes };
        renderProfileMemorySummary();
        showToast("Workspace layout preferences reset (saved study notes preserved).");
    } catch (err) {
        showToast(err.message, "error");
    }
});

// ---------- ADMIN & STAFF CONSOLE ----------

async function loadAdminConsole() {
    const role = state.user?.role;
    const isAdmin = role === "admin";
    const isFacultyOrAdmin = ["admin", "faculty"].includes(role);

    document.getElementById("expUsersBtn").hidden = !isAdmin;
    document.getElementById("expAuditBtn").hidden = !isAdmin;
    document.getElementById("adminMcqModGrid").hidden = !isFacultyOrAdmin;
    document.getElementById("adminUsersCard").hidden = !isAdmin;
    document.getElementById("adminAuditCard").hidden = !isAdmin;

    if (!isFacultyOrAdmin) {
        showToast("Librarian CSV exports are ready above; manage loans inside Smart Library.", "info");
        return;
    }

    try {
        const data = await apiRequest("/api/admin/overview");

        const flaggedEl = document.getElementById("flaggedPostsList");
        flaggedEl.innerHTML = "";
        if (!data.flaggedPosts.length) {
            flaggedEl.appendChild(el("div", "empty-state", "No flagged community posts."));
        } else {
            data.flaggedPosts.forEach((p) => {
                const row = el("div", "");
                row.style.cssText = "padding:10px; border:1px solid var(--border-soft); border-radius:10px;";
                row.appendChild(el("strong", "", `${p.title} (by ${p.author_name})`));
                const bWrap = el("div", "");
                bWrap.style.cssText = "display:flex; gap:6px; margin-top:6px;";
                ["hide", "restore", "dismiss_flag"].forEach((act) => {
                    const b = el("button", "btn btn-secondary btn-sm", act);
                    b.addEventListener("click", async () => {
                        await apiRequest(`/api/community/posts/${p.id}/moderate`, { method: "PATCH", body: JSON.stringify({ action: act }) });
                        loadAdminConsole();
                    });
                    bWrap.appendChild(b);
                });
                row.appendChild(bWrap);
                flaggedEl.appendChild(row);
            });
        }

        if (isAdmin) {
            const usersEl = document.getElementById("adminUsersList");
            usersEl.innerHTML = "";
            data.users.forEach((u) => {
                const row = el("div", "");
                row.style.cssText = "display:flex; justify-content:space-between; align-items:center; flex-wrap:wrap; gap:8px; padding:8px; border:1px solid var(--border-soft); border-radius:10px;";
                row.appendChild(el("span", "", `${u.fullName} (${u.email}) — ${u.department}`));
                const sel = document.createElement("select");
                ["student", "faculty", "club_leader", "librarian", "admin"].forEach((r) => sel.add(new Option(r, r)));
                sel.value = u.role;
                sel.addEventListener("change", async () => {
                    await apiRequest(`/api/admin/users/${u.id}`, { method: "PATCH", body: JSON.stringify({ role: sel.value }) });
                    showToast(`Updated role for ${u.fullName} to ${sel.value}.`);
                });
                row.appendChild(sel);
                usersEl.appendChild(row);
            });

            const logsEl = document.getElementById("auditLogsList");
            logsEl.innerHTML = "";
            data.auditLogs.forEach((l) => {
                logsEl.appendChild(el("div", "", `[${l.created_at}] ${l.actor_name || "System"} (${l.actor_role || "sys"}): ${l.action} -> ${l.entity_type} (${l.entity_id || ""})`));
            });
        }
    } catch (err) {
        showToast(err.message, "error");
    }
}

document.getElementById("addMcqForm").addEventListener("submit", async (e) => {
    e.preventDefault();
    try {
        await apiRequest("/api/admin/mcqs", {
            method: "POST",
            body: JSON.stringify({
                branchCategory: document.getElementById("mcqCat").value,
                difficulty: document.getElementById("mcqDiff").value,
                questionText: document.getElementById("mcqQ").value,
                options: [
                    document.getElementById("mcqOpt0").value,
                    document.getElementById("mcqOpt1").value,
                    document.getElementById("mcqOpt2").value,
                    document.getElementById("mcqOpt3").value
                ],
                correctIndex: Number(document.getElementById("mcqCorrect").value),
                explanation: document.getElementById("mcqExp").value
            })
        });
        showToast("MCQ added to verified bank!");
        e.target.reset();
    } catch (err) {
        showToast(err.message, "error");
    }
});

// ---------- GLOBAL SEARCH & LOGOUT ----------

const gInput = document.getElementById("globalSearchInput");
const gDrop = document.getElementById("globalSearchDropdown");
let gTimer = null;

gInput.addEventListener("input", () => {
    clearTimeout(gTimer);
    const q = gInput.value.trim();
    if (!q) {
        gDrop.hidden = true;
        return;
    }
    gTimer = setTimeout(async () => {
        const res = await apiRequest(`/api/campus/search?q=${encodeURIComponent(q)}`);
        gDrop.innerHTML = "";
        const sections = [
            ["rooms", "Rooms & Blocks", "rooms", (i) => `${i.name} (${i.block})`],
            ["books", "Library Books", "library", (i) => `${i.title} — ${i.subject}`],
            ["pyqs", "RGPV & Exam PYQs", "pyqs", (i) => `${i.subject_name} (${i.subject_code}, ${i.branch})`],
            ["notices", "Notices", "notices", (i) => `[${i.institution}] ${i.title}`],
            ["posts", "Community", "community", (i) => `${i.title} (${i.group_scope})`],
            ["clubs", "Clubs", "clubs", (i) => `${i.name} — ${i.category}`],
            ["faculty", "Faculty Details", "faculty", (i) => `${i.full_name} (${i.department})`]
        ];
        let count = 0;
        sections.forEach(([key, label, target, formatLabel]) => {
            const list = res.results?.[key] || [];
            if (!list.length) return;
            count += list.length;
            const grp = el("div", "", label);
            grp.style.cssText = "font-size:0.72rem; font-weight:800; color:var(--sky-600); padding:6px 8px 2px;";
            gDrop.appendChild(grp);
            list.forEach((item) => {
                const btn = el("button", "btn btn-ghost btn-sm", formatLabel(item));
                btn.style.cssText = "width:100%; justify-content:flex-start; text-align:left; margin-top:2px;";
                btn.addEventListener("click", () => {
                    gDrop.hidden = true;
                    gInput.value = "";
                    switchSection(target);
                });
                gDrop.appendChild(btn);
            });
        });

        const sug = res.suggestions || {};
        const sugGroups = [
            ["clubs", "Related Club", "clubs", (i) => `${i.name} (${i.category})`],
            ["books", "Related Book", "library", (i) => `${i.title} — ${i.subject}`],
            ["pyqs", "Related RGPV PYQ", "pyqs", (i) => `${i.subject_name} (${i.branch}, ${i.semester})`],
            ["rooms", "Related Block/Room", "rooms", (i) => `${i.name} (${i.block})`],
            ["notices", "Related Notice", "notices", (i) => `[${i.institution}] ${i.title}`],
            ["posts", "Related Community", "community", (i) => i.title]
        ];
        const suggestionRows = [];
        sugGroups.forEach(([key, badge, target, formatLabel]) => {
            (sug[key] || []).forEach((item) => {
                suggestionRows.push({ badge, target, text: formatLabel(item) });
            });
        });

        if (suggestionRows.length) {
            const sugTitle = el(
                "div",
                "",
                count === 0
                    ? `No exact match for "${q}" — Suggested related clubs, books & resources:`
                    : `Suggested related clubs, books & resources for "${q}":`
            );
            sugTitle.style.cssText = "font-size:0.74rem; font-weight:800; color:var(--amber-600, #d97706); padding:8px 8px 4px; border-top:1px solid var(--border-soft); margin-top:4px;";
            gDrop.appendChild(sugTitle);

            suggestionRows.forEach(({ badge, target, text }) => {
                const btn = el("button", "btn btn-ghost btn-sm", `[${badge}] ${text}`);
                btn.style.cssText = "width:100%; justify-content:flex-start; text-align:left; margin-top:2px;";
                btn.addEventListener("click", () => {
                    gDrop.hidden = true;
                    gInput.value = "";
                    switchSection(target);
                });
                gDrop.appendChild(btn);
            });
        } else if (!count) {
            gDrop.appendChild(el("div", "empty-state", `No matches for "${q}".`));
        }
        gDrop.hidden = false;
    }, 180);
});

document.addEventListener("click", (e) => {
    if (!e.target.closest(".global-search-box")) gDrop.hidden = true;
    if (!e.target.closest(".notif-wrap")) document.getElementById("notifDropdown").hidden = true;
    if (!e.target.closest(".history-menu-wrap")) closeAllHistoryPopovers();
});

async function flushAllPendingSaves() {
    await Promise.all([
        flushAccountMemory(),
        profileDirty ? saveProfileToAccount({ showSuccessToast: false }) : Promise.resolve()
    ]);
}

window.addEventListener("pagehide", () => {
    if (Object.keys(pendingMemoryPatch).length) flushAccountMemory();
    if (profileDirty) saveProfileToAccount({ showSuccessToast: false });
});

document.getElementById("logoutBtn").addEventListener("click", async () => {
    sessionStorage.removeItem(SECTION_STORAGE_KEY);
    saveAccountMemory({ activeSection: "overview" });
    await flushAllPendingSaves();
    notifEventSource?.close();
    notifEventSource = null;
    await apiRequest("/api/auth/logout", { method: "POST", skipAuthRedirect: true });
    window.location.href = "/";
});

// Init
assistant = initCampusAssistant();
campusExplorer = initSatelliteCampusExplorer({
    getUser: () => state.user,
    showToast,
    el,
    statusPillClass
});
jnctLocation = initJnctLocationMap();
campusServices = initCampusServices({
    getUser: () => state.user,
    showToast,
    el,
    getMemory: () => state.memory,
    saveMemory: saveAccountMemory
});
skillGames = initSkillGames({
    el,
    showToast,
    onStatsUpdated: loadQuizzes
});
placementHub = initPlacementHub({
    getUser: () => state.user,
    el,
    showToast
});
rgpvHub = initRgpvHub({
    getUser: () => state.user,
    el,
    showToast,
    onNoticesUpdated: loadNotices
});
newsHub = initWorldNewsHub({
    el,
    showToast,
    getMemory: () => state.memory,
    saveMemory: saveAccountMemory
});
initAmbientMotionCanvas();
bind3DTiltEffects();
bindQuizHistoryManagement();
initVideoHeroReel({
    containerId: "dashVideoReel",
    intervalMs: 3000,
    randomizeOrder: true,
    onSceneClick: (jumpSection) => switchSection(jumpSection)
});
document.getElementById("heroAskAiBtn").addEventListener("click", () => assistant?.openChat());
document.getElementById("askPersonalizedAiBtn").addEventListener("click", () => {
    assistant?.askQuestion(`Based on my department (${state.user?.department}) and semester (${state.user?.semester}), recommend relevant library books, rooms/labs, and clubs.`);
});

const initialSection = resolveInitialSection();
applySectionVisibility(initialSection);
sessionStorage.setItem(SECTION_STORAGE_KEY, initialSection);

loadOverview().then(() => {
    if (state.activeSection && state.activeSection !== "overview") {
        loadSectionData(state.activeSection, { includeOverview: false });
    }
});

if (initialSection === "location") {
    jnctLocation?.ensureLoaded();
}
