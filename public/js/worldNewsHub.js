import { apiRequest } from "./api.js";

function formatRelativeNewsTime(iso) {
    if (!iso) return "Live";
    const dt = new Date(iso);
    if (Number.isNaN(dt.getTime())) return "Live";
    const diffSec = Math.max(0, Math.round((Date.now() - dt.getTime()) / 1000));
    if (diffSec < 60) return `${diffSec}s ago`;
    const diffMin = Math.round(diffSec / 60);
    if (diffMin < 60) return `${diffMin}m ago`;
    const diffHr = Math.round(diffMin / 60);
    if (diffHr < 24) return `${diffHr}h ago`;
    return dt.toLocaleDateString(undefined, { month: "short", day: "numeric" });
}

export function initWorldNewsHub({ el, showToast, getMemory, saveMemory } = {}) {
    const state = {
        scope: "world", // 'world' (Overworld News) | 'india' (Only India News)
        category: "All",
        q: "",
        loading: false,
        syncing: false,
        data: null
    };

    const scopeWorldBtn = document.getElementById("newsScopeWorldBtn");
    const scopeIndiaBtn = document.getElementById("newsScopeIndiaBtn");
    const syncBtn = document.getElementById("newsSyncNowBtn");
    const liveStatusEl = document.getElementById("newsLiveStatusText");
    const searchInput = document.getElementById("newsSearchInput");
    const categoryBar = document.getElementById("newsCategoryBar");
    const briefingCard = document.getElementById("newsBriefingCard");
    const gridEl = document.getElementById("newsArticlesGrid");
    const webSearchForm = document.getElementById("newsWebSearchForm");
    const webSearchInput = document.getElementById("newsWebSearchInput");
    const webSearchBtn = document.getElementById("newsWebSearchBtn");
    const autoOpenTopCheck = document.getElementById("newsAutoOpenTopCheck");
    const webResultsEl = document.getElementById("newsWebSearchResults");
    const exampleChipsWrap = document.getElementById("newsSearchExamples");

    function updateScopeButtons() {
        if (scopeWorldBtn) {
            scopeWorldBtn.classList.toggle("active", state.scope === "world");
        }
        if (scopeIndiaBtn) {
            scopeIndiaBtn.classList.toggle("active", state.scope === "india");
        }
    }

    function renderBriefing(data) {
        if (!briefingCard) return;
        briefingCard.innerHTML = "";
        const b = data?.briefing;
        if (!b) {
            briefingCard.appendChild(
                el("div", "empty-state", "Click 'Sync Latest News (Gemini AI)' to fetch live Overworld & India updates.")
            );
            return;
        }

        const header = el("div", "");
        header.style.cssText = "display:flex; justify-content:space-between; align-items:center; flex-wrap:wrap; gap:8px; margin-bottom:8px;";
        const titleWrap = el("div", "");
        titleWrap.style.cssText = "display:flex; align-items:center; gap:8px; flex-wrap:wrap;";
        titleWrap.appendChild(
            el("span", `pill ${b.geminiActive ? "pill-emerald" : "pill-sky"}`, b.geminiActive ? "Gemini AI Briefing Active" : "Live Wire Briefing")
        );
        titleWrap.appendChild(
            el("span", "pill pill-cyan", state.scope === "india" ? "Only India (A–Z)" : "Overworld Global (A–Z)")
        );
        header.appendChild(titleWrap);
        const tsEl = el("span", "", `Synced ${formatRelativeNewsTime(b.syncedAt)} • ${b.syncStatus || ""}`);
        tsEl.style.cssText = "font-size:0.76rem; color:var(--text-muted);";
        header.appendChild(tsEl);
        briefingCard.appendChild(header);

        const h3 = el("h3", "", b.headline || "Live News Summary");
        h3.style.cssText = "margin:0 0 6px 0; font-size:1.05rem;";
        briefingCard.appendChild(h3);

        const overview = el("p", "", b.overview || "");
        overview.style.cssText = "margin:0 0 10px 0; font-size:0.88rem; color:var(--text-secondary); line-height:1.52;";
        briefingCard.appendChild(overview);

        if (Array.isArray(b.highlights) && b.highlights.length) {
            const list = el("ul", "news-highlights-list");
            b.highlights.forEach((h) => {
                const li = el("li", "", h);
                list.appendChild(li);
            });
            briefingCard.appendChild(list);
        }
    }

    function renderCategories(data) {
        if (!categoryBar) return;
        const categories = data?.categories || ["All"];
        const counts = data?.countsByCategory || {};
        categoryBar.innerHTML = "";

        categories.forEach((cat) => {
            const count = counts[cat] ?? 0;
            const btn = el("button", `filter-pill ${state.category === cat ? "active" : ""}`, `${cat} (${count})`);
            btn.type = "button";
            btn.addEventListener("click", () => {
                state.category = cat;
                load({ background: false });
            });
            categoryBar.appendChild(btn);
        });
    }

    function renderArticles(data) {
        if (!gridEl) return;
        gridEl.innerHTML = "";
        const items = data?.articles || [];
        if (!items.length) {
            gridEl.appendChild(
                el(
                    "div",
                    "empty-state",
                    state.q
                        ? `No live articles matched "${state.q}" in this category. Try "All" or clear search.`
                        : "Fetching live A–Z stories... Click Refresh if needed."
                )
            );
            return;
        }

        items.forEach((item) => {
            const card = el("article", "news-article-card card-3d");

            const metaTop = el("div", "");
            metaTop.style.cssText = "display:flex; justify-content:space-between; align-items:center; flex-wrap:wrap; gap:6px; margin-bottom:6px;";
            metaTop.appendChild(el("span", "pill pill-sky", item.category)).style.fontSize = "0.72rem";
            const timeSpan = el("span", "", `${item.source_name} • ${formatRelativeNewsTime(item.published_at)}`);
            timeSpan.style.cssText = "font-size:0.74rem; color:var(--text-muted); font-weight:600;";
            metaTop.appendChild(timeSpan);
            card.appendChild(metaTop);

            const titleEl = el("h4", "", item.title);
            titleEl.style.cssText = "margin:0 0 6px 0; font-size:0.95rem; line-height:1.38;";
            card.appendChild(titleEl);

            const summaryEl = el("p", "", item.summary);
            summaryEl.style.cssText = "margin:0 0 10px 0; font-size:0.82rem; color:var(--text-secondary); line-height:1.48; flex:1;";
            card.appendChild(summaryEl);

            const aiBox = el("div", "news-ai-insight-box");
            if (item.ai_insight && item.ai_insight.trim()) {
                aiBox.hidden = false;
                aiBox.textContent = item.ai_insight;
            } else {
                aiBox.hidden = true;
            }
            card.appendChild(aiBox);

            const actions = el("div", "");
            actions.style.cssText = "display:flex; justify-content:space-between; align-items:center; flex-wrap:wrap; gap:8px; margin-top:8px;";

            const analyzeBtn = el("button", "btn btn-secondary btn-sm", item.ai_insight ? "Gemini Insight Ready" : "Analyze with Gemini");
            analyzeBtn.type = "button";
            analyzeBtn.addEventListener("click", async () => {
                analyzeBtn.disabled = true;
                const orig = analyzeBtn.textContent;
                analyzeBtn.textContent = "Analyzing...";
                try {
                    const res = await apiRequest(`/api/news/${encodeURIComponent(item.id)}/analyze`, {
                        method: "POST"
                    });
                    aiBox.textContent = res.analysis || "No extra insight available.";
                    aiBox.hidden = false;
                    item.ai_insight = res.analysis || "";
                    analyzeBtn.textContent = res.geminiUsed ? "Gemini Insight Ready" : "Summary Ready";
                } catch (err) {
                    showToast(err.message || "Could not analyze article.", "error");
                    analyzeBtn.textContent = orig;
                } finally {
                    analyzeBtn.disabled = false;
                }
            });

            const extLink = document.createElement("a");
            extLink.href = item.source_url || "#";
            extLink.target = "_blank";
            extLink.rel = "noopener noreferrer";
            extLink.className = "btn btn-ghost btn-sm";
            extLink.textContent = "Read Source ↗";

            actions.appendChild(analyzeBtn);
            actions.appendChild(extLink);
            card.appendChild(actions);

            gridEl.appendChild(card);
        });
    }

    function updateStatusTicker() {
        if (!liveStatusEl) return;
        const count = state.data?.totalInScope ?? 0;
        const label = state.scope === "india" ? "Only India" : "Overworld";
        if (state.syncing) {
            liveStatusEl.textContent = `Refreshing latest ${label} news via Gemini AI & live wires...`;
        } else {
            const syncedAt = state.data?.briefing?.syncedAt;
            const when = syncedAt ? formatRelativeNewsTime(syncedAt) : "ready";
            liveStatusEl.textContent = `${label}: ${count} stories • Updated ${when} • Click Refresh Latest News anytime`;
        }
    }

    async function load({ background = false } = {}) {
        if (state.loading && background) return;
        state.loading = true;
        updateScopeButtons();
        try {
            const params = new URLSearchParams({
                scope: state.scope,
                category: state.category,
                q: state.q
            });
            const res = await apiRequest(`/api/news?${params.toString()}`);
            state.data = res;
            renderBriefing(res);
            renderCategories(res);
            renderArticles(res);
            updateStatusTicker();
        } catch (err) {
            if (!background) showToast(err.message || "Failed to load live news.", "error");
        } finally {
            state.loading = false;
        }
    }

    async function syncNow({ quiet = false } = {}) {
        if (state.syncing) return;
        state.syncing = true;
        if (syncBtn) {
            syncBtn.disabled = true;
            syncBtn.textContent = "Refreshing Latest News...";
        }
        updateStatusTicker();
        try {
            await apiRequest("/api/news/sync", {
                method: "POST",
                body: JSON.stringify({ scope: "all", activeScope: state.scope })
            });
            await load({ background: true });
            if (!quiet) {
                showToast(
                    `Refreshed ${state.scope === "india" ? "Only India" : "Overworld"} A–Z news (${state.data?.totalInScope || 0} latest stories).`,
                    "success"
                );
            }
        } catch (err) {
            if (!quiet) showToast(err.message || "Manual refresh failed.", "error");
        } finally {
            state.syncing = false;
            if (syncBtn) {
                syncBtn.disabled = false;
                syncBtn.innerHTML = "&#8635; Refresh Latest News";
            }
            updateStatusTicker();
        }
    }

    function setActiveViewing(isVisible) {
        if (!isVisible) return;

        // Restore preferred news scope if saved in account memory
        const memScope = getMemory?.()?.newsScope;
        if (memScope === "india" || memScope === "world") {
            state.scope = memScope;
        }
        load({ background: false });
    }

    scopeWorldBtn?.addEventListener("click", () => {
        if (state.scope === "world") return;
        state.scope = "world";
        state.category = "All";
        saveMemory?.({ newsScope: "world" });
        load({ background: false });
    });

    scopeIndiaBtn?.addEventListener("click", () => {
        if (state.scope === "india") return;
        state.scope = "india";
        state.category = "All";
        saveMemory?.({ newsScope: "india" });
        load({ background: false });
    });

    syncBtn?.addEventListener("click", () => syncNow({ quiet: false }));

    let searchTimer = null;
    searchInput?.addEventListener("input", () => {
        clearTimeout(searchTimer);
        searchTimer = setTimeout(() => {
            state.q = searchInput.value.trim();
            load({ background: true });
        }, 180);
    });

    function renderWebSearchResults(res) {
        if (!webResultsEl) return;
        webResultsEl.innerHTML = "";
        webResultsEl.hidden = false;

        const answerCard = el("div", "news-direct-answer-card");
        const topRow = el("div", "");
        topRow.style.cssText = "display:flex; justify-content:space-between; align-items:center; flex-wrap:wrap; gap:8px;";
        const leftMeta = el("div", "");
        leftMeta.style.cssText = "display:flex; gap:6px; align-items:center; flex-wrap:wrap;";
        leftMeta.appendChild(
            el("span", `pill ${res.geminiUsed ? "pill-emerald" : "pill-sky"}`, res.geminiUsed ? "Gemini Live Web Answer" : "Live News Web Match")
        );
        leftMeta.appendChild(el("strong", "", `Results for "${res.query}"`)).style.fontSize = "0.92rem";
        topRow.appendChild(leftMeta);

        const closeBtn = el("button", "btn btn-ghost btn-sm", "Clear Search");
        closeBtn.type = "button";
        closeBtn.addEventListener("click", () => {
            webResultsEl.hidden = true;
            webResultsEl.innerHTML = "";
            if (webSearchInput) webSearchInput.value = "";
        });
        topRow.appendChild(closeBtn);
        answerCard.appendChild(topRow);

        const ansText = el("p", "", res.directAnswer || "");
        ansText.style.cssText = "margin:0; font-size:0.87rem; line-height:1.54; color:var(--text-primary);";
        answerCard.appendChild(ansText);

        const launchRow = el("div", "");
        launchRow.style.cssText = "display:flex; gap:8px; flex-wrap:wrap; align-items:center;";
        if (res.topResult?.sourceUrl) {
            const topSiteLink = document.createElement("a");
            topSiteLink.href = res.topResult.sourceUrl;
            topSiteLink.target = "_blank";
            topSiteLink.rel = "noopener noreferrer";
            topSiteLink.className = "btn btn-primary btn-sm";
            topSiteLink.textContent = `Open Top Website (${res.topResult.sourceName}) ↗`;
            launchRow.appendChild(topSiteLink);
        }
        if (res.googleNewsSearchUrl) {
            const gNewsLink = document.createElement("a");
            gNewsLink.href = res.googleNewsSearchUrl;
            gNewsLink.target = "_blank";
            gNewsLink.rel = "noopener noreferrer";
            gNewsLink.className = "btn btn-secondary btn-sm";
            gNewsLink.textContent = "Browse Full Web News Results ↗";
            launchRow.appendChild(gNewsLink);
        }
        answerCard.appendChild(launchRow);
        webResultsEl.appendChild(answerCard);

        if (!res.results?.length) {
            webResultsEl.appendChild(el("div", "empty-state", "No direct RSS articles matched; click Browse Full Web News Results above to open web results."));
            return;
        }

        const cardsGrid = el("div", "news-web-results-grid");
        res.results.forEach((item) => {
            const card = el("div", "news-web-site-card");
            const head = el("div", "");
            head.style.cssText = "display:flex; justify-content:space-between; align-items:center; flex-wrap:wrap; gap:6px;";
            head.appendChild(el("span", "pill pill-sky", item.sourceName || "News Website")).style.fontSize = "0.71rem";
            head.appendChild(el("span", "", formatRelativeNewsTime(item.publishedAt))).style.fontSize = "0.72rem";
            card.appendChild(head);

            const title = el("strong", "", item.title);
            title.style.cssText = "font-size:0.86rem; line-height:1.36; color:var(--text-primary);";
            card.appendChild(title);

            const sum = el("p", "", item.summary || "");
            sum.style.cssText = "margin:0; font-size:0.78rem; color:var(--text-secondary); line-height:1.42; flex:1;";
            card.appendChild(sum);

            const linksRow = el("div", "");
            linksRow.style.cssText = "display:flex; gap:8px; flex-wrap:wrap; align-items:center; margin-top:4px;";
            const openSite = document.createElement("a");
            openSite.href = item.sourceUrl || "#";
            openSite.target = "_blank";
            openSite.rel = "noopener noreferrer";
            openSite.className = "btn btn-primary btn-sm";
            openSite.textContent = "Open Website ↗";
            linksRow.appendChild(openSite);

            if (item.sourceHomepage) {
                const homeLink = document.createElement("a");
                homeLink.href = item.sourceHomepage;
                homeLink.target = "_blank";
                homeLink.rel = "noopener noreferrer";
                homeLink.className = "btn btn-ghost btn-sm";
                homeLink.textContent = "Publisher Site";
                linksRow.appendChild(homeLink);
            }
            card.appendChild(linksRow);
            cardsGrid.appendChild(card);
        });
        webResultsEl.appendChild(cardsGrid);
    }

    async function runLiveTopicSearch(queryText, { autoOpenPopup = null } = {}) {
        const cleanQ = String(queryText || "").trim();
        if (!cleanQ) return;
        if (webSearchBtn) {
            webSearchBtn.disabled = true;
            webSearchBtn.textContent = "Searching Live Web...";
        }
        try {
            const res = await apiRequest("/api/news/search", {
                method: "POST",
                body: JSON.stringify({ query: cleanQ, scope: state.scope })
            });
            renderWebSearchResults(res);
            const targetUrl = res.topResult?.sourceUrl || res.googleNewsSearchUrl;
            if (autoOpenPopup && targetUrl) {
                autoOpenPopup.location.href = targetUrl;
            }
        } catch (err) {
            if (autoOpenPopup && !autoOpenPopup.closed) {
                autoOpenPopup.close();
            }
            showToast(err.message || "Failed to search live news.", "error");
        } finally {
            if (webSearchBtn) {
                webSearchBtn.disabled = false;
                webSearchBtn.textContent = "Search & Find Websites";
            }
        }
    }

    webSearchForm?.addEventListener("submit", (e) => {
        e.preventDefault();
        const q = webSearchInput?.value?.trim();
        if (!q) return;
        // Pre-open tab synchronously when user opts into auto-opening top news website
        let popup = null;
        if (autoOpenTopCheck?.checked) {
            popup = window.open("about:blank", "_blank");
        }
        runLiveTopicSearch(q, { autoOpenPopup: popup });
    });

    exampleChipsWrap?.querySelectorAll(".news-example-chip").forEach((chip) => {
        chip.addEventListener("click", () => {
            const q = chip.dataset.q || chip.textContent;
            if (webSearchInput) webSearchInput.value = q;
            let popup = null;
            if (autoOpenTopCheck?.checked) {
                popup = window.open("about:blank", "_blank");
            }
            runLiveTopicSearch(q, { autoOpenPopup: popup });
        });
    });

    return {
        load,
        syncNow,
        setActiveViewing
    };
}
