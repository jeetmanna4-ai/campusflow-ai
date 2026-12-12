import { apiRequest, resolveApiUrl } from "./api.js";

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
            const [data] = await Promise.all([
                apiRequest(`/api/notices/rgpv/pyqs?${params.toString()}`),
                loadPyqPdfs()
            ]);

            populateFilterSelect(document.getElementById("pyqBranchSelect"), data.branches, "All RGPV Branches");
            populateFilterSelect(document.getElementById("pyqSemSelect"), data.semesters, "All Semesters");

            renderPyqCards(data.pyqs || []);

            const addPanel = document.getElementById("addRgpvPyqPanel");
            if (addPanel) addPanel.hidden = !isStaff();
        } catch (err) {
            showToast(err.message, "error");
        }
    }

    function switchPyqViewMode(mode = "pdfs") {
        const pdfPane = document.getElementById("pyqPdfPane");
        const qaPane = document.getElementById("pyqQaPane");
        const pdfBtn = document.getElementById("pyqModePdfBtn");
        const qaBtn = document.getElementById("pyqModeQaBtn");
        const showPdf = mode === "pdfs";
        if (pdfPane) pdfPane.hidden = !showPdf;
        if (qaPane) qaPane.hidden = showPdf;
        if (pdfBtn) pdfBtn.className = `btn btn-sm ${showPdf ? "btn-primary" : "btn-secondary"}`;
        if (qaBtn) qaBtn.className = `btn btn-sm ${showPdf ? "btn-secondary" : "btn-primary"}`;
    }

    function setPdfViewerPane(mode = "read") {
        const readBtn = document.getElementById("pyqPdfModeReadBtn");
        const nativeBtn = document.getElementById("pyqPdfModeNativeBtn");
        const readBody = document.getElementById("pyqPdfReadableBody");
        const frame = document.getElementById("pyqPdfViewerFrame");
        const isRead = mode === "read";
        if (readBody) readBody.hidden = !isRead;
        if (frame) frame.hidden = isRead;
        if (readBtn) readBtn.className = `btn btn-sm ${isRead ? "btn-primary" : "btn-secondary"}`;
        if (nativeBtn) nativeBtn.className = `btn btn-sm ${isRead ? "btn-secondary" : "btn-primary"}`;
    }

    function openPdfViewerModal(pdf) {
        const modal = document.getElementById("pyqPdfViewerModal");
        const frame = document.getElementById("pyqPdfViewerFrame");
        const readBody = document.getElementById("pyqPdfReadableBody");
        const dlBtn = document.getElementById("pyqPdfModalDownloadBtn");
        const titleEl = document.getElementById("pyqPdfModalTitle");
        const yearPill = document.getElementById("pyqPdfModalYearPill");
        if (!modal || !frame) return;

        const inlineUrl = resolveApiUrl(`/api/notices/rgpv/pyqs/pdfs/${encodeURIComponent(pdf.id)}/download?inline=1`);
        const downloadUrl = resolveApiUrl(`/api/notices/rgpv/pyqs/pdfs/${encodeURIComponent(pdf.id)}/download`);
        frame.src = inlineUrl;
        if (dlBtn) {
            dlBtn.href = downloadUrl;
            dlBtn.setAttribute("download", `RGPV-${pdf.subject_code}-${pdf.exam_year}.pdf`);
        }
        if (titleEl) titleEl.textContent = pdf.title || `${pdf.subject_code} ${pdf.subject_name}`;
        if (yearPill) yearPill.textContent = `Exam Year: ${pdf.exam_year} (${pdf.exam_session})`;

        const questions = Array.isArray(pdf.questions) ? pdf.questions : [];
        if (readBody) {
            readBody.innerHTML = "";
            const headerBox = el("div", "alert alert-info");
            headerBox.innerHTML = `<strong>RGPV Question Paper (${pdf.exam_year} • ${pdf.exam_session})</strong><br>${pdf.subject_code} — ${pdf.subject_name} | Branch: ${pdf.branch} | ${pdf.semester} | Time: 3 Hours | Max Marks: 70`;
            readBody.appendChild(headerBox);

            if (!questions.length) {
                const info = el("div", "empty-state", "This is an uploaded PDF document. Click 'Native PDF View' above or 'Download PDF' to read all pages.");
                readBody.appendChild(info);
            } else {
                questions.forEach((q, idx) => {
                    const qCard = el("div", "pyq-qa-item");
                    const qTop = el("div", "");
                    qTop.style.cssText = "display:flex; justify-content:space-between; align-items:flex-start; gap:8px;";
                    qTop.appendChild(el("strong", "", `Q.${idx + 1} ${q.question}`));
                    qTop.appendChild(el("span", "pill pill-sky", `${q.unit || `Unit ${(idx % 5) + 1}`} • ${q.marks || "7 Marks"}`));
                    qCard.appendChild(qTop);

                    if (q.answer) {
                        const ansToggle = el("button", "btn btn-ghost btn-sm", "Show Model Answer");
                        ansToggle.type = "button";
                        ansToggle.style.marginTop = "6px";
                        const ansDiv = el("div", "pyq-answer-panel", q.answer);
                        ansDiv.hidden = true;
                        ansToggle.addEventListener("click", () => {
                            ansDiv.hidden = !ansDiv.hidden;
                            ansToggle.textContent = ansDiv.hidden ? "Show Model Answer" : "Hide Model Answer";
                        });
                        qCard.appendChild(ansToggle);
                        qCard.appendChild(ansDiv);
                    }
                    readBody.appendChild(qCard);
                });
            }
        }

        setPdfViewerPane(questions.length > 0 ? "read" : "native");
        modal.hidden = false;
    }

    async function loadPyqPdfs() {
        const branch = document.getElementById("pyqPdfBranchSelect")?.value || "All";
        const semester = document.getElementById("pyqPdfSemSelect")?.value || "All";
        const year = document.getElementById("pyqPdfYearSelect")?.value || "All";
        const q = (document.getElementById("pyqPdfSearchInput")?.value || "").trim();

        try {
            const params = new URLSearchParams({ branch, semester, year, q });
            const data = await apiRequest(`/api/notices/rgpv/pyqs/pdfs?${params.toString()}`);

            populateFilterSelect(document.getElementById("pyqPdfBranchSelect"), data.branches, "All Branches");
            populateFilterSelect(document.getElementById("pyqPdfSemSelect"), data.semesters, "All Semesters");
            populateFilterSelect(document.getElementById("pyqPdfYearSelect"), data.years, "All Exam Years");

            const grid = document.getElementById("rgpvPyqPdfsGrid");
            if (!grid) return;
            grid.innerHTML = "";

            const pdfs = data.pdfs || [];
            const devTools = document.getElementById("pyqPdfDeveloperTools");
            if (devTools) devTools.hidden = !isStaff();

            if (!pdfs.length) {
                grid.appendChild(
                    el(
                        "div",
                        "empty-state",
                        "No question paper PDFs uploaded yet. This section will be updated by the developer once college permission is granted."
                    )
                );
                return;
            }

            pdfs.forEach((p) => {
                const card = el("article", "card-3d card-3d-hover");
                card.style.cssText = "padding:16px; display:flex; flex-direction:column; gap:8px;";

                const top = el("div", "");
                top.style.cssText = "display:flex; justify-content:space-between; align-items:center; flex-wrap:wrap; gap:6px;";
                top.appendChild(el("span", "pill pill-cyan", `Year: ${p.exam_year} • ${p.exam_session}`));
                top.appendChild(el("span", "pill pill-sky", `${p.branch} • ${p.semester}`));
                card.appendChild(top);

                card.appendChild(el("h4", "", `${p.subject_code}: ${p.subject_name}`));
                card.appendChild(el("div", "", `${p.title}`)).style.cssText = "font-size:0.82rem; font-weight:600; color:var(--text-secondary);";
                card.appendChild(el("div", "", `Source: ${p.source_type} • Uploaded by: ${p.uploaded_by || "System"}`)).style.cssText = "font-size:0.76rem; color:var(--text-muted);";

                const actions = el("div", "");
                actions.style.cssText = "display:flex; gap:8px; flex-wrap:wrap; margin-top:auto; padding-top:6px;";

                const viewBtn = el("button", "btn btn-primary btn-sm", "Open & Read PDF");
                viewBtn.type = "button";
                viewBtn.addEventListener("click", () => openPdfViewerModal(p));
                actions.appendChild(viewBtn);

                const dlLink = el("a", "btn btn-secondary btn-sm", `Download PDF (${p.exam_year})`);
                dlLink.href = resolveApiUrl(`/api/notices/rgpv/pyqs/pdfs/${encodeURIComponent(p.id)}/download`);
                dlLink.setAttribute("download", `RGPV-${p.subject_code}-${p.exam_year}.pdf`);
                actions.appendChild(dlLink);

                if (!p.hasUploadedPdf && p.questionCount > 0) {
                    const solLink = el("a", "btn btn-ghost btn-sm", "Download + Solutions PDF");
                    solLink.href = resolveApiUrl(`/api/notices/rgpv/pyqs/pdfs/${encodeURIComponent(p.id)}/download?solutions=1`);
                    solLink.setAttribute("download", `RGPV-${p.subject_code}-${p.exam_year}-Solutions.pdf`);
                    actions.appendChild(solLink);
                }

                card.appendChild(actions);
                grid.appendChild(card);
            });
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

    ["pyqPdfBranchSelect", "pyqPdfSemSelect", "pyqPdfYearSelect", "pyqPdfSearchInput"].forEach((id) => {
        document.getElementById(id)?.addEventListener("input", loadPyqPdfs);
        document.getElementById(id)?.addEventListener("change", loadPyqPdfs);
    });

    document.getElementById("generatePyqPdfForm")?.addEventListener("submit", async (e) => {
        e.preventDefault();
        const btn = document.getElementById("pdfGenBtn");
        btn.disabled = true;
        btn.textContent = "Generating PDF...";
        try {
            const res = await apiRequest("/api/notices/rgpv/pyqs/pdfs/generate", {
                method: "POST",
                body: JSON.stringify({
                    branch: document.getElementById("pdfGenBranch").value,
                    semester: document.getElementById("pdfGenSem").value,
                    examYear: Number(document.getElementById("pdfGenYear").value),
                    subjectCode: document.getElementById("pdfGenCode").value,
                    subjectName: document.getElementById("pdfGenName").value
                })
            });
            showToast(`Created ${res.pdfRecord?.subject_code} (${res.pdfRecord?.exam_year}) PDF!`);
            e.target.reset();
            await loadPyqPdfs();
            if (res.pdfRecord) openPdfViewerModal(res.pdfRecord);
        } catch (err) {
            showToast(err.message, "error");
        } finally {
            btn.disabled = false;
            btn.textContent = "Create & Save Question Paper PDF";
        }
    });

    document.getElementById("uploadPyqPdfForm")?.addEventListener("submit", async (e) => {
        e.preventDefault();
        const fileInput = document.getElementById("pdfUpFile");
        const file = fileInput?.files?.[0];
        if (!file) {
            showToast("Select a .pdf file first.", "error");
            return;
        }
        if (file.size > 2.5 * 1024 * 1024) {
            showToast("PDF size must be 2.5 MB or smaller.", "error");
            return;
        }
        const btn = document.getElementById("pdfUpBtn");
        btn.disabled = true;
        btn.textContent = "Uploading PDF...";
        try {
            const fileBase64 = await new Promise((resolve, reject) => {
                const reader = new FileReader();
                reader.onload = () => resolve(String(reader.result || ""));
                reader.onerror = () => reject(new Error("Could not read PDF file."));
                reader.readAsDataURL(file);
            });
            const res = await apiRequest("/api/notices/rgpv/pyqs/pdfs/upload", {
                method: "POST",
                body: JSON.stringify({
                    branch: document.getElementById("pdfUpBranch").value,
                    semester: document.getElementById("pdfUpSem").value,
                    examYear: Number(document.getElementById("pdfUpYear").value),
                    subjectCode: document.getElementById("pdfUpCode").value,
                    subjectName: document.getElementById("pdfUpName").value,
                    fileBase64
                })
            });
            showToast(`Uploaded ${res.pdfRecord?.subject_code} (${res.pdfRecord?.exam_year}) PDF cleanly!`);
            e.target.reset();
            await loadPyqPdfs();
        } catch (err) {
            showToast(err.message, "error");
        } finally {
            btn.disabled = false;
            btn.textContent = "Upload PYQ PDF to Archive";
        }
    });

    document.getElementById("pyqModePdfBtn")?.addEventListener("click", () => switchPyqViewMode("pdfs"));
    document.getElementById("pyqModeQaBtn")?.addEventListener("click", () => switchPyqViewMode("qa"));
    document.getElementById("pyqPdfModeReadBtn")?.addEventListener("click", () => setPdfViewerPane("read"));
    document.getElementById("pyqPdfModeNativeBtn")?.addEventListener("click", () => setPdfViewerPane("native"));

    document.getElementById("closePyqPdfModalBtn")?.addEventListener("click", () => {
        const m = document.getElementById("pyqPdfViewerModal");
        const f = document.getElementById("pyqPdfViewerFrame");
        if (f) f.src = "about:blank";
        if (m) m.hidden = true;
    });
    document.getElementById("pyqPdfViewerModal")?.addEventListener("click", (e) => {
        if (e.target.id === "pyqPdfViewerModal") {
            const f = document.getElementById("pyqPdfViewerFrame");
            if (f) f.src = "about:blank";
            e.target.hidden = true;
        }
    });

    return { loadRgpvPyqs, renderNoticeSyncBanner };
}
