import { apiRequest } from "./api.js";

export function initRgpvHub({ getUser, el, showToast, onNoticesUpdated }) {
    function isStaff() {
        return ["admin", "faculty"].includes(getUser?.()?.role);
    }

    function renderNoticeSyncBanner(latestSync) {
        const banner = document.getElementById("noticeLiveSyncMeta");
        if (!banner) return;
        banner.innerHTML = "";
        banner.appendChild(
            el(
                "span",
                latestSync?.status === "Synced" ? "pill pill-emerald" : "pill pill-amber",
                latestSync ? `Live Portals: ${latestSync.status}` : "RGPV • JNCT • LNCT Auto-Sync Ready"
            )
        );
        if (latestSync?.synced_at) {
            banner.appendChild(el("span", "pill pill-sky", `Updated: ${new Date(latestSync.synced_at).toLocaleString()}`));
            banner.appendChild(el("span", "pill", latestSync.details));
        }
    }

    function populateFilterSelect(selectEl, values, defaultLabel) {
        if (!selectEl) return;
        const prev = selectEl.value || "All";
        selectEl.innerHTML = "";
        selectEl.add(new Option(defaultLabel, "All"));
        (values || []).forEach((v) => {
            if (v !== "All") selectEl.add(new Option(v, v));
        });
        if ([...selectEl.options].some((o) => o.value === prev)) {
            selectEl.value = prev;
        }
    }

    async function loadRgpvPyqs() {
        const branch = document.getElementById("pyqBranchSelect")?.value || "All";
        const semester = document.getElementById("pyqSemSelect")?.value || "All";
        const q = (document.getElementById("pyqSearchInput")?.value || "").trim();

        try {
            const params = new URLSearchParams({ branch, semester, q });
            const data = await apiRequest(`/api/notices/rgpv/pyqs?${params.toString()}`);

            populateFilterSelect(document.getElementById("pyqBranchSelect"), data.branches, "All RGPV Branches");
            populateFilterSelect(document.getElementById("pyqSemSelect"), data.semesters, "All Semesters");

            renderPyqCards(data.pyqs || []);

            const addPanel = document.getElementById("addRgpvPyqPanel");
            if (addPanel) addPanel.hidden = !isStaff();
        } catch (err) {
            showToast(err.message, "error");
        }
    }

    function buildPyqCardNode(p, { expandFirstAnswer = false, showActions = true } = {}) {
        const card = el("article", "card-3d card-3d-hover");
        card.style.cssText = "padding:18px; display:flex; flex-direction:column; gap:10px;";

        const top = el("div", "");
        top.style.cssText = "display:flex; justify-content:space-between; align-items:center; flex-wrap:wrap; gap:6px;";
        top.appendChild(el("span", "pill pill-sky", `${p.branch} • ${p.semester}`));
        top.appendChild(el("span", "pill pill-cyan", p.subject_code));
        card.appendChild(top);

        card.appendChild(el("h4", "", `${p.subject_code}: ${p.subject_name}`));

        const sess = el("div", "", `Exam Cycles: ${p.exam_sessions} • ${p.source_type || "RGPV PYQ Archive"}`);
        sess.style.cssText = "font-size:0.78rem; font-weight:700; color:var(--sky-600);";
        card.appendChild(sess);

        if (p.gemini_summary) {
            const sumBox = el("div", "alert alert-info");
            sumBox.style.cssText = "font-size:0.8rem; padding:10px 12px;";
            sumBox.innerHTML = "<strong>RGPV Pattern &amp; Weightage Summary:</strong> ";
            sumBox.appendChild(document.createTextNode(p.gemini_summary));
            card.appendChild(sumBox);
        }

        if (p.unitTopics && p.unitTopics.length) {
            const uHdr = el("strong", "", "Syllabus Units Analyzed:");
            uHdr.style.fontSize = "0.8rem";
            card.appendChild(uHdr);

            const uList = el("ul", "");
            uList.style.cssText = "padding-left:18px; font-size:0.78rem; color:var(--text-muted); display:flex; flex-direction:column; gap:3px;";
            p.unitTopics.forEach((u) => uList.appendChild(el("li", "", u)));
            card.appendChild(uList);
        }

        const qaHeaderRow = el("div", "");
        qaHeaderRow.style.cssText = "display:flex; justify-content:space-between; align-items:center; flex-wrap:wrap; gap:6px;";
        qaHeaderRow.appendChild(el("strong", "", `PYQ Questions & Model Answers (${(p.qaPairs || []).length})`)).style.fontSize = "0.84rem";
        const toggleAllBtn = el("button", "btn btn-ghost btn-sm", expandFirstAnswer ? "Hide Answers" : "Show All Answers");
        toggleAllBtn.type = "button";
        qaHeaderRow.appendChild(toggleAllBtn);
        card.appendChild(qaHeaderRow);

        const qaContainer = el("div", "");
        qaContainer.style.cssText = "display:flex; flex-direction:column; gap:8px;";
        const answerBoxes = [];

        (p.qaPairs || []).forEach((qa, idx) => {
            const item = el("div", "pyq-qa-item");

            const qTop = el("div", "");
            qTop.style.cssText = "display:flex; justify-content:space-between; align-items:flex-start; gap:8px;";
            const qText = el("strong", "", `Q${idx + 1}. ${qa.question}`);
            qText.style.cssText = "font-size:0.82rem; line-height:1.4;";
            qTop.appendChild(qText);

            const showBtn = el("button", "btn btn-secondary btn-sm", expandFirstAnswer && idx === 0 ? "Hide Answer" : "Show Answer");
            showBtn.type = "button";
            showBtn.style.flexShrink = "0";
            qTop.appendChild(showBtn);
            item.appendChild(qTop);

            const metaLine = el("div", "", `${qa.marks || "7 Marks"} • ${qa.session || "RGPV Exam Pattern"}`);
            metaLine.style.cssText = "font-size:0.72rem; color:var(--text-muted); margin-top:3px;";
            item.appendChild(metaLine);

            const ansBox = el("div", "pyq-answer-panel");
            ansBox.hidden = !(expandFirstAnswer && idx === 0);
            const ansLbl = el("div", "", "Model Exam Answer:");
            ansLbl.style.cssText = "font-size:0.75rem; font-weight:800; color:var(--sky-600); margin-bottom:4px;";
            const ansBody = el("div", "", qa.answer || "Solution not yet added.");
            ansBody.style.cssText = "white-space:pre-line; font-size:0.8rem; line-height:1.5; color:var(--text-primary);";
            ansBox.appendChild(ansLbl);
            ansBox.appendChild(ansBody);
            item.appendChild(ansBox);

            answerBoxes.push({ ansBox, showBtn });
            showBtn.addEventListener("click", () => {
                ansBox.hidden = !ansBox.hidden;
                showBtn.textContent = ansBox.hidden ? "Show Answer" : "Hide Answer";
            });

            qaContainer.appendChild(item);
        });
        card.appendChild(qaContainer);

        let allExpanded = false;
        toggleAllBtn.addEventListener("click", () => {
            allExpanded = !allExpanded;
            answerBoxes.forEach(({ ansBox, showBtn }) => {
                ansBox.hidden = !allExpanded;
                showBtn.textContent = allExpanded ? "Hide Answer" : "Show Answer";
            });
            toggleAllBtn.textContent = allExpanded ? "Hide All Answers" : "Show All Answers";
        });

        const foot = el("div", "");
        foot.style.cssText = "display:flex; justify-content:space-between; align-items:center; flex-wrap:wrap; gap:8px; margin-top:auto; padding-top:8px; border-top:1px solid var(--border-soft);";
        const schemeLink = el("a", "btn btn-secondary btn-sm", "RGPV Official Scheme ↗");
        schemeLink.href = p.rgpv_scheme_url || "https://www.rgpv.ac.in/Uni/frm_ViewScheme.aspx";
        schemeLink.target = "_blank";
        schemeLink.rel = "noopener noreferrer";
        foot.appendChild(schemeLink);

        if (showActions) {
            const btnGroup = el("div", "");
            btnGroup.style.cssText = "display:flex; gap:6px; flex-wrap:wrap;";

            const refreshBtn = el("button", "btn btn-ghost btn-sm", "Analyze Q&A via Gemini");
            refreshBtn.type = "button";
            refreshBtn.addEventListener("click", async () => {
                refreshBtn.disabled = true;
                refreshBtn.textContent = "Analyzing...";
                try {
                    const res = await apiRequest("/api/notices/rgpv/pyqs/analyze", {
                        method: "POST",
                        body: JSON.stringify({
                            branch: p.branch,
                            semester: p.semester,
                            subjectCode: p.subject_code,
                            subjectName: p.subject_name,
                            forceRefresh: true
                        })
                    });
                    showToast(`Updated ${res.pyq.subject_code} PYQ Q&A with ${res.geminiUsed ? "Gemini AI" : "RGPV syllabus fallback"}.`);
                    await loadRgpvPyqs();
                } catch (err) {
                    showToast(err.message, "error");
                } finally {
                    refreshBtn.disabled = false;
                    refreshBtn.textContent = "Analyze Q&A via Gemini";
                }
            });
            btnGroup.appendChild(refreshBtn);

            if (isStaff()) {
                const delBtn = el("button", "btn btn-danger btn-sm", "Remove");
                delBtn.type = "button";
                delBtn.addEventListener("click", async () => {
                    await apiRequest(`/api/notices/rgpv/pyqs/${p.id}`, { method: "DELETE" });
                    showToast("RGPV PYQ module deleted.");
                    loadRgpvPyqs();
                });
                btnGroup.appendChild(delBtn);
            }
            foot.appendChild(btnGroup);
        }

        card.appendChild(foot);
        return card;
    }

    function renderPyqCards(pyqs) {
        const grid = document.getElementById("rgpvPyqsGrid");
        if (!grid) return;
        grid.innerHTML = "";

        if (!pyqs.length) {
            grid.appendChild(
                el(
                    "div",
                    "empty-state",
                    "No saved PYQs match this filter yet. Enter the Subject Code, Branch & Semester above and click Send to generate its RGPV PYQ paper & answers!"
                )
            );
            return;
        }

        pyqs.forEach((p) => {
            grid.appendChild(buildPyqCardNode(p, { expandFirstAnswer: false, showActions: true }));
        });
    }

    document.getElementById("rgpvPyqAnalyzerForm")?.addEventListener("submit", async (e) => {
        e.preventDefault();
        const branch = document.getElementById("pyqReqBranch").value;
        const semester = document.getElementById("pyqReqSem").value;
        const subjectCode = document.getElementById("pyqReqCode").value.trim();
        const subjectName = document.getElementById("pyqReqName").value.trim();
        const forceRefresh = Boolean(document.getElementById("pyqReqFreshChk")?.checked);

        if (!subjectCode && !subjectName) {
            showToast("Enter a Subject Code (e.g. CS-501) or Subject Name first.", "error");
            return;
        }

        const btn = document.getElementById("rgpvPyqSendBtn");
        const resultWrap = document.getElementById("rgpvPyqAnalyzedResult");
        btn.disabled = true;
        btn.textContent = "Analyzing RGPV PYQs...";

        try {
            const res = await apiRequest("/api/notices/rgpv/pyqs/analyze", {
                method: "POST",
                body: JSON.stringify({ branch, semester, subjectCode, subjectName, forceRefresh })
            });

            if (resultWrap && res.pyq) {
                resultWrap.hidden = false;
                resultWrap.innerHTML = "";
                const banner = el("div", "alert alert-success");
                banner.style.marginBottom = "12px";
                banner.textContent = `RGPV Paper Ready: ${res.pyq.subject_code} ${res.pyq.subject_name} (${res.pyq.branch} • ${res.pyq.semester}) — Showing ${(res.pyq.qaPairs || []).length} PYQ Questions & Answers.`;
                resultWrap.appendChild(banner);
                resultWrap.appendChild(buildPyqCardNode(res.pyq, { expandFirstAnswer: true, showActions: true }));
            }

            showToast(`Loaded RGPV PYQ paper for ${res.pyq.subject_code}!`);
            await loadRgpvPyqs();
        } catch (err) {
            showToast(err.message, "error");
        } finally {
            btn.disabled = false;
            btn.textContent = "Send & Get PYQ Questions + Answers";
        }
    });

    document.getElementById("syncPyqsGeminiBtn")?.addEventListener("click", async () => {
        const btn = document.getElementById("syncPyqsGeminiBtn");
        btn.disabled = true;
        btn.textContent = "Updating via Gemini AI...";
        try {
            const branch = document.getElementById("pyqBranchSelect")?.value || "All";
            const semester = document.getElementById("pyqSemSelect")?.value || "All";
            const res = await apiRequest("/api/notices/rgpv/pyqs/sync-gemini", {
                method: "POST",
                body: JSON.stringify({ branch, semester })
            });
            showToast(`Updated ${res.syncResult?.updatedCount || 0} RGPV PYQ module(s) with Gemini AI analysis.`);
            await loadRgpvPyqs();
        } catch (err) {
            showToast(err.message, "error");
        } finally {
            btn.disabled = false;
            btn.textContent = "Update PYQs via Gemini AI";
        }
    });

    document.getElementById("syncNoticesNowBtn")?.addEventListener("click", async () => {
        const btn = document.getElementById("syncNoticesNowBtn");
        btn.disabled = true;
        btn.textContent = "Syncing RGPV, JNCT & LNCT...";
        try {
            const res = await apiRequest("/api/notices/live-sync", { method: "POST" });
            showToast(res.syncResult?.details || "Synced notices from RGPV, JNCT, and LNCT Group.");
            if (typeof onNoticesUpdated === "function") await onNoticesUpdated();
        } catch (err) {
            showToast(err.message, "error");
        } finally {
            btn.disabled = false;
            btn.textContent = "Sync Live Notices (RGPV • JNCT • LNCT)";
        }
    });

    document.getElementById("addRgpvPyqForm")?.addEventListener("submit", async (e) => {
        e.preventDefault();
        try {
            const questions = document
                .getElementById("pyqAddQuestions")
                .value.split(/\r?\n/)
                .map((s) => s.trim())
                .filter(Boolean);
            await apiRequest("/api/notices/rgpv/pyqs", {
                method: "POST",
                body: JSON.stringify({
                    branch: document.getElementById("pyqAddBranch").value,
                    semester: document.getElementById("pyqAddSem").value,
                    subjectCode: document.getElementById("pyqAddCode").value,
                    subjectName: document.getElementById("pyqAddName").value,
                    examSessions: document.getElementById("pyqAddSessions").value,
                    rgpvSchemeUrl: document.getElementById("pyqAddUrl").value,
                    importantQuestions: questions
                })
            });
            showToast("RGPV PYQ paper added cleanly!");
            e.target.reset();
            loadRgpvPyqs();
        } catch (err) {
            showToast(err.message, "error");
        }
    });

    ["pyqBranchSelect", "pyqSemSelect", "pyqSearchInput"].forEach((id) => {
        document.getElementById(id)?.addEventListener("input", loadRgpvPyqs);
        document.getElementById(id)?.addEventListener("change", loadRgpvPyqs);
    });

    return { loadRgpvPyqs, renderNoticeSyncBanner };
}
