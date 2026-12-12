import { apiRequest } from "./api.js";

export function initPlacementHub({ getUser, el, showToast }) {
    let activeTab = "placements";

    function isStaff() {
        return ["admin", "faculty"].includes(getUser()?.role);
    }

    async function loadPlacementHub() {
        const q = (document.getElementById("plcSearchInput")?.value || "").trim();
        const branch = document.getElementById("plcBranchSelect")?.value || "All";
        const year = document.getElementById("plcYearSelect")?.value || "All";
        const driveType = document.getElementById("plcDriveSelect")?.value || "All";
        const mentorshipOnly = Boolean(document.getElementById("plcMentorOnlyChk")?.checked);

        try {
            const params = new URLSearchParams({ q, branch, year, driveType, mentorshipOnly: String(mentorshipOnly) });
            const data = await apiRequest(`/api/placement?${params.toString()}`);
            const summary = data.summary || {};

            const statsEl = document.getElementById("placementSummaryCards");
            if (statsEl) {
                statsEl.innerHTML = "";
                [
                    ["Placement Records", summary.totalPlacementRecords || 0, "pill-sky", "Recorded Drives"],
                    ["Recruiting Companies", summary.uniqueRecruiters || 0, "pill-cyan", "Partner Recruiters"],
                    ["Alumni Network", summary.totalAlumniMembers || 0, "pill-emerald", "Registered Alumni"],
                    ["Active Mentors", summary.activeAlumniMentors || 0, "pill-amber", "1-on-1 Guidance"]
                ].forEach(([lbl, val, cls, sub]) => {
                    const c = el("div", "card-3d card-3d-hover stat-card");
                    c.appendChild(el("span", `pill ${cls}`, lbl));
                    c.appendChild(el("strong", "", String(val)));
                    const s = el("small", "", sub);
                    s.style.color = "var(--text-muted)";
                    c.appendChild(s);
                    statsEl.appendChild(c);
                });
            }

            const yrSel = document.getElementById("plcYearSelect");
            if (yrSel) {
                const prev = yrSel.value || "All";
                const years = activeTab === "placements" ? summary.academicYears || [] : summary.graduationYears || [];
                yrSel.innerHTML = '<option value="All">All Years / Batches</option>';
                years.forEach((y) => yrSel.add(new Option(y, y)));
                if ([...yrSel.options].some((o) => o.value === prev)) yrSel.value = prev;
            }

            renderPlacementsList(data.placements || []);
            renderAlumniList(data.alumni || []);

            const adminPanel = document.getElementById("placementAdminPanel");
            if (adminPanel) adminPanel.hidden = !isStaff();
        } catch (err) {
            showToast(err.message, "error");
        }
    }

    function renderPlacementsList(records) {
        const list = document.getElementById("placementRecordsGrid");
        if (!list) return;
        list.innerHTML = "";

        if (!records.length) {
            list.appendChild(el("div", "empty-state", "No placement records match your filters."));
            return;
        }

        records.forEach((rec) => {
            const card = el("article", "card-3d card-3d-hover");
            card.style.cssText = "padding:18px; display:flex; flex-direction:column; gap:8px;";

            const top = el("div", "");
            top.style.cssText = "display:flex; justify-content:space-between; align-items:center; flex-wrap:wrap; gap:6px;";
            top.appendChild(el("span", "pill pill-sky", `${rec.branch} • ${rec.academic_year}`));
            top.appendChild(el("span", "pill pill-cyan", rec.drive_type));
            card.appendChild(top);

            card.appendChild(el("h4", "", `${rec.company_name}`));
            const roleEl = el("div", "", `${rec.role_title} — ${rec.student_name}`);
            roleEl.style.cssText = "font-size:0.88rem; font-weight:700; color:var(--sky-600);";
            card.appendChild(roleEl);

            const meta = el("div", "", `Roll No: ${rec.roll_no || "Not listed"} • Package: ${rec.package_lpa} • Drive Date: ${rec.drive_date || "TBA"}`);
            meta.style.cssText = "font-size:0.79rem; color:var(--text-secondary);";
            card.appendChild(meta);

            if (rec.notes) {
                const notes = el("p", "", rec.notes);
                notes.style.cssText = "font-size:0.8rem; color:var(--text-muted);";
                card.appendChild(notes);
            }

            const foot = el("div", "");
            foot.style.cssText = "display:flex; justify-content:space-between; align-items:center; flex-wrap:wrap; gap:6px; margin-top:auto;";
            foot.appendChild(el("span", rec.verification_status.includes("Official") ? "pill pill-emerald" : "pill pill-amber", rec.verification_status));

            if (isStaff()) {
                const delBtn = el("button", "btn btn-danger btn-sm", "Remove");
                delBtn.type = "button";
                delBtn.addEventListener("click", async () => {
                    await apiRequest(`/api/placement/records/${rec.id}`, { method: "DELETE" });
                    showToast("Placement record deleted.");
                    loadPlacementHub();
                });
                foot.appendChild(delBtn);
            }
            card.appendChild(foot);
            list.appendChild(card);
        });
    }

    function renderAlumniList(alumni) {
        const list = document.getElementById("alumniMembersGrid");
        if (!list) return;
        list.innerHTML = "";

        if (!alumni.length) {
            list.appendChild(el("div", "empty-state", "No alumni members match your filters."));
            return;
        }

        alumni.forEach((a) => {
            const card = el("article", "card-3d card-3d-hover");
            card.style.cssText = "padding:18px; display:flex; flex-direction:column; gap:8px;";

            const top = el("div", "");
            top.style.cssText = "display:flex; justify-content:space-between; align-items:center; flex-wrap:wrap; gap:6px;";
            top.appendChild(el("span", "pill pill-sky", `Batch ${a.graduation_year} • ${a.branch}`));
            top.appendChild(el("span", a.mentorship_available ? "pill pill-emerald" : "pill", a.mentorship_available ? "Mentor Available" : "Alumni Member"));
            card.appendChild(top);

            card.appendChild(el("h4", "", a.full_name));
            const work = el("div", "", `${a.designation} at ${a.current_company} (${a.city})`);
            work.style.cssText = "font-size:0.86rem; font-weight:700; color:var(--sky-600);";
            card.appendChild(work);

            const exp = el("div", "", `Expertise: ${a.expertise}`);
            exp.style.cssText = "font-size:0.8rem; color:var(--text-secondary);";
            card.appendChild(exp);

            if (a.bio) {
                const bio = el("p", "", a.bio);
                bio.style.cssText = "font-size:0.79rem; color:var(--text-muted);";
                card.appendChild(bio);
            }

            const foot = el("div", "");
            foot.style.cssText = "display:flex; justify-content:space-between; align-items:center; flex-wrap:wrap; gap:6px; margin-top:auto;";
            foot.appendChild(el("span", "pill pill-amber", a.verification_status));

            const btns = el("div", "");
            btns.style.cssText = "display:flex; gap:6px; flex-wrap:wrap;";
            if (a.mentorship_available) {
                const reqBtn = el("button", "btn btn-primary btn-sm", "Request Mentorship");
                reqBtn.type = "button";
                reqBtn.addEventListener("click", async () => {
                    reqBtn.disabled = true;
                    try {
                        const res = await apiRequest(`/api/placement/alumni/${a.id}/request-mentorship`, {
                            method: "POST",
                            body: JSON.stringify({ topic: `${getUser()?.department || "Campus"} Career & Placement Guidance` })
                        });
                        showToast(res.message);
                    } catch (err) {
                        showToast(err.message, "error");
                        reqBtn.disabled = false;
                    }
                });
                btns.appendChild(reqBtn);
            }
            if (isStaff()) {
                const delBtn = el("button", "btn btn-danger btn-sm", "Remove");
                delBtn.type = "button";
                delBtn.addEventListener("click", async () => {
                    await apiRequest(`/api/placement/alumni/${a.id}`, { method: "DELETE" });
                    showToast("Alumni member removed.");
                    loadPlacementHub();
                });
                btns.appendChild(delBtn);
            }
            foot.appendChild(btns);
            card.appendChild(foot);
            list.appendChild(card);
        });
    }

    document.querySelectorAll(".plc-view-btn").forEach((btn) => {
        btn.addEventListener("click", () => {
            activeTab = btn.dataset.view;
            document.querySelectorAll(".plc-view-btn").forEach((b) => {
                b.className = b === btn ? "btn btn-primary btn-sm plc-view-btn" : "btn btn-ghost btn-sm plc-view-btn";
            });
            const pGrid = document.getElementById("placementRecordsGrid");
            const aGrid = document.getElementById("alumniMembersGrid");
            if (pGrid) pGrid.hidden = activeTab !== "placements";
            if (aGrid) aGrid.hidden = activeTab !== "alumni";
        });
    });

    ["plcSearchInput", "plcBranchSelect", "plcYearSelect", "plcDriveSelect", "plcMentorOnlyChk"].forEach((id) => {
        document.getElementById(id)?.addEventListener("input", loadPlacementHub);
        document.getElementById(id)?.addEventListener("change", loadPlacementHub);
    });

    document.getElementById("addPlacementForm")?.addEventListener("submit", async (e) => {
        e.preventDefault();
        try {
            await apiRequest("/api/placement/records", {
                method: "POST",
                body: JSON.stringify({
                    studentName: document.getElementById("plcAddStudent").value,
                    rollNo: document.getElementById("plcAddRoll").value,
                    branch: document.getElementById("plcAddBranch").value,
                    academicYear: document.getElementById("plcAddYear").value,
                    companyName: document.getElementById("plcAddCompany").value,
                    roleTitle: document.getElementById("plcAddRole").value,
                    packageLpa: document.getElementById("plcAddPackage").value,
                    driveType: document.getElementById("plcAddDrive").value,
                    notes: document.getElementById("plcAddNotes").value,
                    verificationStatus: "Official Placement Cell Record"
                })
            });
            showToast("Placement record added.");
            e.target.reset();
            loadPlacementHub();
        } catch (err) {
            showToast(err.message, "error");
        }
    });

    document.getElementById("addAlumniForm")?.addEventListener("submit", async (e) => {
        e.preventDefault();
        try {
            await apiRequest("/api/placement/alumni", {
                method: "POST",
                body: JSON.stringify({
                    fullName: document.getElementById("aluAddName").value,
                    graduationYear: document.getElementById("aluAddBatch").value,
                    branch: document.getElementById("aluAddBranch").value,
                    currentCompany: document.getElementById("aluAddCompany").value,
                    designation: document.getElementById("aluAddDesig").value,
                    city: document.getElementById("aluAddCity").value,
                    expertise: document.getElementById("aluAddExpertise").value,
                    mentorshipAvailable: document.getElementById("aluAddMentor").checked,
                    bio: document.getElementById("aluAddBio").value,
                    verificationStatus: "Verified Alumni Member"
                })
            });
            showToast("Alumni member added.");
            e.target.reset();
            loadPlacementHub();
        } catch (err) {
            showToast(err.message, "error");
        }
    });

    return { loadPlacementHub };
}
