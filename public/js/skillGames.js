import { apiRequest } from "./api.js";

export function initSkillGames({ el, showToast, onStatsUpdated }) {
    let activeRound = null;
    let activeAnswers = {};
    let selectedLeftFormulaId = null;
    let gameTimerId = null;
    let elapsedSeconds = 0;

    function stopTimer() {
        if (gameTimerId) {
            clearInterval(gameTimerId);
            gameTimerId = null;
        }
    }

    function formatDuration(secs) {
        const s = Math.max(0, Math.floor(secs));
        const mm = String(Math.floor(s / 60)).padStart(2, "0");
        const ss = String(s % 60).padStart(2, "0");
        return `${mm}:${ss}`;
    }

    function startTimer(displayEl) {
        stopTimer();
        elapsedSeconds = 0;
        if (displayEl) displayEl.textContent = "00:00";
        gameTimerId = setInterval(() => {
            elapsedSeconds += 1;
            if (displayEl) displayEl.textContent = formatDuration(elapsedSeconds);
        }, 1000);
    }

    async function loadGamesHub() {
        const grid = document.getElementById("skillGamesCatalogGrid");
        const capPill = document.getElementById("skillGamesCapPill");
        const recentWrap = document.getElementById("skillGamesRecentList");
        if (!grid) return;

        try {
            const data = await apiRequest("/api/quizzes/games/catalog");
            if (capPill) {
                const used = data.rewardedGamesToday || 0;
                const cap = data.dailyRewardCap || 5;
                capPill.textContent = `Daily Game Rewards: ${used} / ${cap} Claimed Today`;
                capPill.className = used >= cap ? "pill pill-amber" : "pill pill-emerald";
            }

            grid.innerHTML = "";
            (data.games || []).forEach((game) => {
                const card = el("article", "card-3d card-3d-hover skill-game-card");

                const topRow = el("div", "");
                topRow.style.cssText = "display:flex; justify-content:space-between; align-items:center; gap:8px;";
                const titleWrap = el("div", "");
                titleWrap.style.cssText = "display:flex; align-items:center; gap:8px;";
                const iconSpan = el("span", "skill-game-icon", game.icon);
                titleWrap.appendChild(iconSpan);
                titleWrap.appendChild(el("h4", "", game.title));
                topRow.appendChild(titleWrap);
                topRow.appendChild(el("span", "pill pill-cyan", game.badge));
                card.appendChild(topRow);

                const desc = el("p", "", game.description);
                desc.style.cssText = "font-size:0.82rem; color:var(--text-secondary); line-height:1.45;";
                card.appendChild(desc);

                const statRow = el("div", "skill-game-stats");
                statRow.appendChild(el("span", "pill", `Played: ${game.stats?.playedCount || 0}`));
                statRow.appendChild(el("span", "pill pill-sky", `Best: ${game.stats?.bestAccuracy || 0}%`));
                statRow.appendChild(el("span", "pill pill-emerald", game.rewardSummary));
                card.appendChild(statRow);

                const controls = el("div", "grid-2");
                controls.style.gap = "8px";

                const subjSel = document.createElement("select");
                subjSel.className = "skill-game-select";
                (game.subjects || ["All Subjects"]).forEach((s) => subjSel.add(new Option(s, s)));

                const diffSel = document.createElement("select");
                diffSel.className = "skill-game-select";
                ["Easy", "Medium", "Hard"].forEach((d) => {
                    const opt = new Option(`${d} Mode`, d);
                    if (d === "Medium") opt.selected = true;
                    diffSel.add(opt);
                });

                controls.appendChild(subjSel);
                controls.appendChild(diffSel);
                card.appendChild(controls);

                const playBtn = el("button", "btn btn-primary btn-sm", `Play ${game.mechanics}`);
                playBtn.type = "button";
                playBtn.style.marginTop = "auto";
                playBtn.addEventListener("click", () => launchGame(game.id, subjSel.value, diffSel.value, playBtn));
                card.appendChild(playBtn);

                grid.appendChild(card);
            });

            if (recentWrap) {
                recentWrap.innerHTML = "";
                const recents = data.recentSessions || [];
                if (!recents.length) {
                    recentWrap.appendChild(el("div", "empty-state", "Play any of the 6 interactive knowledge games above to track your accuracy & earn credits!"));
                } else {
                    const nameByType = new Map((data.games || []).map((g) => [g.id, g.title]));
                    recents.forEach((r) => {
                        const row = el("div", "lb-row");
                        const left = el("div", "");
                        left.appendChild(el("strong", "", nameByType.get(r.game_type) || r.game_type));
                        const meta = el("div", "", `${r.subject} • ${r.difficulty} • ${r.correct_count}/${r.total_items} correct (${r.accuracy_pct}%)`);
                        meta.style.cssText = "font-size:0.78rem; color:var(--text-muted);";
                        left.appendChild(meta);
                        row.appendChild(left);

                        const right = el("div", "");
                        right.style.cssText = "display:flex; gap:6px; align-items:center;";
                        right.appendChild(el("span", "pill pill-sky", `${r.score}/${r.max_score} pts`));
                        const crVal = Number(r.credits_awarded || 0);
                        const crLabel = crVal > 0 ? `+${crVal} cr` : crVal < 0 ? `${crVal} cr` : "0 cr";
                        const crCls = crVal > 0 ? "pill pill-emerald" : crVal < 0 ? "pill pill-rose" : "pill";
                        right.appendChild(el("span", crCls, crLabel));
                        row.appendChild(right);
                        recentWrap.appendChild(row);
                    });
                }
            }
        } catch (err) {
            showToast(err.message, "error");
        }
    }

    async function launchGame(gameType, subject, difficulty, triggerBtn) {
        if (triggerBtn) triggerBtn.disabled = true;
        try {
            const res = await apiRequest("/api/quizzes/games/start", {
                method: "POST",
                body: JSON.stringify({ gameType, subject, difficulty })
            });
            activeRound = res.round;
            activeAnswers = {};
            selectedLeftFormulaId = null;
            renderPlayStage(activeRound);
        } catch (err) {
            showToast(err.message, "error");
        } finally {
            if (triggerBtn) triggerBtn.disabled = false;
        }
    }

    function renderPlayStage(round) {
        const stage = document.getElementById("skillGamePlayStage");
        if (!stage) return;
        stage.hidden = false;
        stage.innerHTML = "";

        const header = el("div", "");
        header.style.cssText = "display:flex; justify-content:space-between; align-items:center; flex-wrap:wrap; gap:10px; margin-bottom:14px; padding-bottom:10px; border-bottom:1px solid var(--border-soft);";

        const titleSide = el("div", "");
        const pillWrap = el("div", "");
        pillWrap.style.cssText = "display:flex; gap:6px; flex-wrap:wrap; margin-bottom:4px;";
        pillWrap.appendChild(el("span", "pill pill-cyan", `${round.gameMeta.icon} ${round.gameMeta.badge}`));
        pillWrap.appendChild(el("span", "pill pill-sky", `${round.subject} • ${round.difficulty}`));
        titleSide.appendChild(pillWrap);
        titleSide.appendChild(el("h3", "", round.gameMeta.title));
        header.appendChild(titleSide);

        const rightSide = el("div", "");
        rightSide.style.cssText = "display:flex; align-items:center; gap:8px;";
        const timerBadge = el("span", "pill pill-amber", "00:00");
        const exitBtn = el("button", "btn btn-ghost btn-sm", "Exit Game");
        exitBtn.type = "button";
        exitBtn.addEventListener("click", () => {
            stopTimer();
            stage.hidden = true;
            stage.innerHTML = "";
            activeRound = null;
        });
        rightSide.appendChild(timerBadge);
        rightSide.appendChild(exitBtn);
        header.appendChild(rightSide);
        stage.appendChild(header);

        const body = el("div", "");
        if (round.gameType === "formula_match") {
            renderFormulaMatchBoard(body, round);
        } else if (round.gameType === "word_scramble") {
            renderWordScrambleBoard(body, round);
        } else if (round.gameType === "complexity_duel") {
            renderComplexityBoard(body, round);
        } else if (round.gameType === "logic_circuit") {
            renderLogicCircuitBoard(body, round);
        } else if (round.gameType === "sequence_solver") {
            renderSequenceBoard(body, round);
        } else {
            renderBugHunterBoard(body, round);
        }
        stage.appendChild(body);

        const footer = el("div", "");
        footer.style.cssText = "display:flex; justify-content:space-between; align-items:center; flex-wrap:wrap; gap:10px; margin-top:16px; padding-top:12px; border-top:1px solid var(--border-soft);";
        const statusNote = el("span", "", `Complete all ${round.totalItems} items and submit for verified explanation & credit calculation.`);
        statusNote.style.cssText = "font-size:0.82rem; color:var(--text-secondary);";
        const submitBtn = el("button", "btn btn-primary", "Submit Answers & Verify");
        submitBtn.type = "button";
        submitBtn.addEventListener("click", () => submitActiveGame(submitBtn, stage));
        footer.appendChild(statusNote);
        footer.appendChild(submitBtn);
        stage.appendChild(footer);

        startTimer(timerBadge);
        stage.scrollIntoView({ behavior: "smooth", block: "nearest" });
    }

    function renderFormulaMatchBoard(container, round) {
        const guide = el("p", "", "Step 1: Click a Concept/Law on the left. Step 2: Click its matching Formula/Principle on the right to link them.");
        guide.style.cssText = "font-size:0.84rem; color:var(--text-secondary); margin-bottom:12px;";
        container.appendChild(guide);

        const board = el("div", "pair-board");
        const leftCol = el("div", "pair-col");
        leftCol.appendChild(el("strong", "", "Concepts & Laws"));
        const rightCol = el("div", "pair-col");
        rightCol.appendChild(el("strong", "", "Formulas & Principles"));

        const colorTags = ["#0284c7", "#0891b2", "#059669", "#7c3aed", "#d97706"];

        function refreshBoardStyles() {
            const leftIds = round.leftTerms.map((x) => x.id);
            leftCol.querySelectorAll(".pair-chip").forEach((btn) => {
                const lid = btn.dataset.id;
                const pairedRight = activeAnswers[lid];
                const idx = leftIds.indexOf(lid);
                btn.classList.toggle("active", selectedLeftFormulaId === lid);
                btn.classList.toggle("paired", Boolean(pairedRight));
                const tag = btn.querySelector(".pair-num");
                if (pairedRight) {
                    tag.textContent = `#${idx + 1}`;
                    tag.style.background = colorTags[idx % colorTags.length];
                    tag.hidden = false;
                } else {
                    tag.hidden = true;
                }
            });

            rightCol.querySelectorAll(".pair-chip").forEach((btn) => {
                const rid = btn.dataset.matchId;
                const linkedLeftId = Object.keys(activeAnswers).find((k) => activeAnswers[k] === rid);
                const idx = linkedLeftId ? leftIds.indexOf(linkedLeftId) : -1;
                btn.classList.toggle("paired", idx >= 0);
                const tag = btn.querySelector(".pair-num");
                if (idx >= 0) {
                    tag.textContent = `#${idx + 1}`;
                    tag.style.background = colorTags[idx % colorTags.length];
                    tag.hidden = false;
                } else {
                    tag.hidden = true;
                }
            });
        }

        round.leftTerms.forEach((item) => {
            const btn = document.createElement("button");
            btn.type = "button";
            btn.className = "pair-chip";
            btn.dataset.id = item.id;
            const num = el("span", "pair-num", "");
            num.hidden = true;
            btn.appendChild(num);
            const txt = el("span", "", `${item.term} (${item.subject})`);
            btn.appendChild(txt);
            btn.addEventListener("click", () => {
                if (activeAnswers[item.id] && selectedLeftFormulaId !== item.id) {
                    delete activeAnswers[item.id];
                }
                selectedLeftFormulaId = selectedLeftFormulaId === item.id ? null : item.id;
                refreshBoardStyles();
            });
            leftCol.appendChild(btn);
        });

        round.rightFormulas.forEach((f) => {
            const btn = document.createElement("button");
            btn.type = "button";
            btn.className = "pair-chip";
            btn.dataset.matchId = f.matchId;
            const num = el("span", "pair-num", "");
            num.hidden = true;
            btn.appendChild(num);
            btn.appendChild(el("code", "", f.formula));
            btn.addEventListener("click", () => {
                if (!selectedLeftFormulaId) {
                    const existing = Object.keys(activeAnswers).find((k) => activeAnswers[k] === f.matchId);
                    if (existing) {
                        delete activeAnswers[existing];
                        refreshBoardStyles();
                    } else {
                        showToast("Select a concept on the left first.", "info");
                    }
                    return;
                }
                Object.keys(activeAnswers).forEach((k) => {
                    if (activeAnswers[k] === f.matchId) delete activeAnswers[k];
                });
                activeAnswers[selectedLeftFormulaId] = f.matchId;
                selectedLeftFormulaId = null;
                refreshBoardStyles();
            });
            rightCol.appendChild(btn);
        });

        board.appendChild(leftCol);
        board.appendChild(rightCol);
        container.appendChild(board);
    }

    function renderWordScrambleBoard(container, round) {
        const list = el("div", "");
        list.style.cssText = "display:flex; flex-direction:column; gap:14px;";
        round.items.forEach((item, idx) => {
            const card = el("div", "building-meta-box");
            card.style.padding = "14px";

            const top = el("div", "");
            top.style.cssText = "display:flex; justify-content:space-between; align-items:center; flex-wrap:wrap; gap:6px; margin-bottom:6px;";
            top.appendChild(el("strong", "", `Word #${idx + 1} • ${item.subject} (${item.length} letters)`));
            const hintBtn = el("button", "btn btn-ghost btn-sm", "Show First Letter Hint");
            hintBtn.type = "button";
            top.appendChild(hintBtn);
            card.appendChild(top);

            const clue = el("p", "", `Clue: ${item.clue}`);
            clue.style.cssText = "font-size:0.84rem; color:var(--text-secondary); margin-bottom:10px;";
            card.appendChild(clue);

            const inp = document.createElement("input");
            inp.type = "text";
            inp.className = "quiz-short-input";
            inp.placeholder = `Type ${item.length}-letter engineering term or tap tiles below...`;
            inp.style.textTransform = "uppercase";
            inp.addEventListener("input", () => {
                activeAnswers[item.id] = inp.value.trim().toUpperCase();
            });

            const tilesWrap = el("div", "scramble-tiles");
            item.scrambled.split("").forEach((ch) => {
                const tile = el("button", "scramble-tile", ch);
                tile.type = "button";
                tile.addEventListener("click", () => {
                    if (tile.classList.contains("used")) return;
                    tile.classList.add("used");
                    inp.value = (inp.value + ch).toUpperCase();
                    activeAnswers[item.id] = inp.value.trim();
                });
                tilesWrap.appendChild(tile);
            });

            const clearBtn = el("button", "btn btn-ghost btn-sm", "Reset Tiles");
            clearBtn.type = "button";
            clearBtn.addEventListener("click", () => {
                inp.value = "";
                activeAnswers[item.id] = "";
                tilesWrap.querySelectorAll(".scramble-tile").forEach((t) => t.classList.remove("used"));
            });

            hintBtn.addEventListener("click", () => {
                hintBtn.textContent = `Starts with: ${item.hintLetter}`;
                hintBtn.disabled = true;
            });

            card.appendChild(tilesWrap);
            const inputRow = el("div", "");
            inputRow.style.cssText = "display:flex; gap:8px; align-items:center; margin-top:8px;";
            inputRow.appendChild(inp);
            inputRow.appendChild(clearBtn);
            card.appendChild(inputRow);
            list.appendChild(card);
        });
        container.appendChild(list);
    }

    function renderComplexityBoard(container, round) {
        const list = el("div", "");
        list.style.cssText = "display:flex; flex-direction:column; gap:14px;";
        round.items.forEach((item, idx) => {
            const card = el("div", "building-meta-box");
            card.style.padding = "14px";
            card.appendChild(el("strong", "", `${idx + 1}. ${item.title} (${item.subject})`));

            const pre = document.createElement("pre");
            pre.className = "code-block-game";
            pre.textContent = item.snippet;
            card.appendChild(pre);

            const qEl = el("p", "", item.question);
            qEl.style.cssText = "font-weight:700; font-size:0.88rem; margin:8px 0;";
            card.appendChild(qEl);

            const optsGrid = el("div", "grid-2");
            optsGrid.style.gap = "8px";
            item.options.forEach((opt, optIdx) => {
                const btn = el("button", "quiz-option-btn", opt);
                btn.type = "button";
                btn.addEventListener("click", () => {
                    activeAnswers[item.id] = optIdx;
                    optsGrid.querySelectorAll(".quiz-option-btn").forEach((b) => b.classList.remove("selected"));
                    btn.classList.add("selected");
                });
                optsGrid.appendChild(btn);
            });
            card.appendChild(optsGrid);
            list.appendChild(card);
        });
        container.appendChild(list);
    }

    function renderLogicCircuitBoard(container, round) {
        const list = el("div", "");
        list.style.cssText = "display:flex; flex-direction:column; gap:14px;";
        round.items.forEach((item, idx) => {
            const card = el("div", "building-meta-box");
            card.style.padding = "14px";
            card.appendChild(el("strong", "", `${idx + 1}. ${item.title} (${item.subject})`));

            const diagram = el("div", "circuit-stage");
            const inpRow = el("div", "circuit-row");
            Object.entries(item.diagram.inputs || {}).forEach(([k, v]) => {
                inpRow.appendChild(el("span", "circuit-node input", `${k} = ${v}`));
            });
            diagram.appendChild(inpRow);
            diagram.appendChild(el("span", "circuit-arrow", "→"));
            const gateWrap = el("div", "circuit-row");
            (item.diagram.gates || []).forEach((g) => {
                gateWrap.appendChild(el("span", "circuit-node gate", g));
            });
            diagram.appendChild(gateWrap);
            diagram.appendChild(el("span", "circuit-arrow", "→"));
            diagram.appendChild(el("span", "circuit-node output", "Y = ?"));
            card.appendChild(diagram);

            const lbl = el("p", "", item.question);
            lbl.style.cssText = "font-weight:700; font-size:0.88rem; margin:8px 0;";
            card.appendChild(lbl);

            const inp = document.createElement("input");
            inp.type = "text";
            inp.className = "quiz-short-input";
            inp.placeholder = item.placeholder || "Enter output value...";
            inp.addEventListener("input", () => {
                activeAnswers[item.id] = inp.value.trim();
            });
            card.appendChild(inp);
            list.appendChild(card);
        });
        container.appendChild(list);
    }

    function renderSequenceBoard(container, round) {
        const list = el("div", "");
        list.style.cssText = "display:flex; flex-direction:column; gap:14px;";
        round.items.forEach((item, idx) => {
            const card = el("div", "building-meta-box");
            card.style.padding = "14px";
            card.appendChild(el("strong", "", `${idx + 1}. ${item.title} (${item.subject})`));

            const promptBox = el("div", "code-block-game", item.prompt);
            promptBox.style.fontSize = "0.95rem";
            card.appendChild(promptBox);

            const inp = document.createElement("input");
            inp.type = "text";
            inp.className = "quiz-short-input";
            inp.placeholder = "Enter exact numeric answer...";
            inp.addEventListener("input", () => {
                activeAnswers[item.id] = inp.value.trim();
            });
            card.appendChild(inp);
            list.appendChild(card);
        });
        container.appendChild(list);
    }

    function renderBugHunterBoard(container, round) {
        const list = el("div", "");
        list.style.cssText = "display:flex; flex-direction:column; gap:14px;";
        round.items.forEach((item, idx) => {
            const card = el("div", "building-meta-box");
            card.style.padding = "14px";
            const hdr = el("div", "");
            hdr.style.cssText = "display:flex; justify-content:space-between; align-items:center; gap:6px; margin-bottom:8px;";
            hdr.appendChild(el("strong", "", `${idx + 1}. ${item.title}`));
            hdr.appendChild(el("span", "pill pill-sky", item.language));
            card.appendChild(hdr);

            const codeBox = el("div", "code-block-game");
            codeBox.style.padding = "6px 0";
            (item.lines || []).forEach((lineText) => {
                const row = el("button", "code-line-row", lineText);
                row.type = "button";
                row.addEventListener("click", () => {
                    codeBox.querySelectorAll(".code-line-row").forEach((r) => r.classList.remove("inspected"));
                    row.classList.add("inspected");
                });
                codeBox.appendChild(row);
            });
            card.appendChild(codeBox);

            const qEl = el("p", "", item.question);
            qEl.style.cssText = "font-weight:700; font-size:0.88rem; margin:8px 0;";
            card.appendChild(qEl);

            const optsWrap = el("div", "");
            optsWrap.style.cssText = "display:flex; flex-direction:column; gap:6px;";
            item.options.forEach((opt, optIdx) => {
                const btn = el("button", "quiz-option-btn", opt);
                btn.type = "button";
                btn.addEventListener("click", () => {
                    activeAnswers[item.id] = optIdx;
                    optsWrap.querySelectorAll(".quiz-option-btn").forEach((b) => b.classList.remove("selected"));
                    btn.classList.add("selected");
                });
                optsWrap.appendChild(btn);
            });
            card.appendChild(optsWrap);
            list.appendChild(card);
        });
        container.appendChild(list);
    }

    async function submitActiveGame(submitBtn, stage) {
        if (!activeRound) return;
        submitBtn.disabled = true;
        submitBtn.textContent = "Verifying...";
        stopTimer();

        try {
            const res = await apiRequest(`/api/quizzes/games/${activeRound.sessionId}/submit`, {
                method: "POST",
                body: JSON.stringify({
                    answers: activeAnswers,
                    durationSeconds: elapsedSeconds
                })
            });
            const result = res.result;
            renderGameResults(stage, result);
            if (typeof onStatsUpdated === "function") {
                onStatsUpdated();
            }
            loadGamesHub();
        } catch (err) {
            showToast(err.message, "error");
            submitBtn.disabled = false;
            submitBtn.textContent = "Submit Answers & Verify";
        }
    }

    function renderGameResults(stage, result) {
        stage.innerHTML = "";

        const top = el("div", "");
        top.style.cssText = "display:flex; justify-content:space-between; align-items:center; flex-wrap:wrap; gap:10px; margin-bottom:14px;";
        top.appendChild(el("h3", "", `${result.gameTitle} — Verified Results`));

        const statsStrip = el("div", "");
        statsStrip.style.cssText = "display:flex; gap:8px; flex-wrap:wrap;";
        const gInfo = result.reward?.gradeInfo;
        if (gInfo) {
            statsStrip.appendChild(el("span", `pill ${gInfo.cls || "pill-sky"}`, `Grade ${gInfo.grade} • ${gInfo.label}`));
        }
        statsStrip.appendChild(el("span", "pill pill-sky", `Score: ${result.score}/${result.maxScore}`));
        statsStrip.appendChild(el("span", result.accuracyPct >= 50 ? "pill pill-emerald" : "pill pill-rose", `Accuracy: ${result.accuracyPct}%`));
        statsStrip.appendChild(el("span", "pill", `Time: ${formatDuration(result.durationSeconds)}`));
        const crEarned = Number(result.reward?.creditsEarned || 0);
        const crBadgeText = crEarned > 0 ? `+${crEarned} Credits Won` : crEarned < 0 ? `${crEarned} Credits Deducted` : "0 Credits";
        const crBadgeCls = crEarned > 0 ? "pill pill-emerald" : crEarned < 0 ? "pill pill-rose" : "pill pill-amber";
        statsStrip.appendChild(el("span", crBadgeCls, crBadgeText));
        top.appendChild(statsStrip);
        stage.appendChild(top);

        if (result.reward?.isLoss) {
            const lossNote = el(
                "div",
                "alert alert-error",
                crEarned < 0
                    ? `Grade ${gInfo?.grade || "F"} (${result.accuracyPct}% < 50% pass threshold): ${Math.abs(crEarned)} credit(s) deducted based on your balance and ${result.reward.potentialWinCredits} cr win stake. Updated Balance: ${result.reward.lifetimeCredits} cr.`
                    : `Grade ${gInfo?.grade || "F"} (${result.accuracyPct}% < 50% pass threshold): Marked as a loss (0 credits deducted since balance is 0 cr).`
            );
            lossNote.style.marginBottom = "12px";
            stage.appendChild(lossNote);
            showToast(crEarned < 0 ? `${crEarned} credits deducted (Grade ${gInfo?.grade || "F"})` : "Game lost (0 cr balance)", "error");
        } else if (result.reward?.dailyCapReached) {
            const capNote = el("div", "alert alert-info", `Daily reward cap (${result.reward.dailyCap}/${result.reward.dailyCap}) reached for Skill Games today — accuracy & practice score still recorded!`);
            capNote.style.marginBottom = "12px";
            stage.appendChild(capNote);
        } else if (crEarned > 0) {
            showToast(`Grade ${gInfo?.grade || "A"}! Earned +${crEarned} credits from ${result.gameTitle}!`);
        }

        const reviewList = el("div", "");
        reviewList.style.cssText = "display:flex; flex-direction:column; gap:10px;";
        (result.review || []).forEach((item, i) => {
            const box = el("div", `game-review-row ${item.isCorrect ? "correct" : "wrong"}`);
            const hdr = el("div", "");
            hdr.style.cssText = "display:flex; justify-content:space-between; align-items:center; gap:8px; flex-wrap:wrap;";
            hdr.appendChild(el("strong", "", `${i + 1}. ${item.label}`));
            hdr.appendChild(el("span", item.isCorrect ? "pill pill-emerald" : "pill pill-rose", item.isCorrect ? "Correct" : "Incorrect"));
            box.appendChild(hdr);

            const ansLine = el("div", "", `Your Answer: ${item.userAnswer}  |  Correct Answer: ${item.correctAnswer}`);
            ansLine.style.cssText = "font-size:0.83rem; font-weight:600; margin-top:4px;";
            box.appendChild(ansLine);

            const expLine = el("p", "", item.explanation);
            expLine.style.cssText = "font-size:0.8rem; color:var(--text-secondary); margin-top:4px;";
            box.appendChild(expLine);
            reviewList.appendChild(box);
        });
        stage.appendChild(reviewList);

        const actions = el("div", "");
        actions.style.cssText = "display:flex; gap:10px; flex-wrap:wrap; margin-top:14px;";
        const playAgainBtn = el("button", "btn btn-primary btn-sm", "Play Another Round");
        playAgainBtn.type = "button";
        playAgainBtn.addEventListener("click", () => launchGame(result.gameType, "All Subjects", result.difficulty, playAgainBtn));
        const closeBtn = el("button", "btn btn-secondary btn-sm", "Back to Game Hub");
        closeBtn.type = "button";
        closeBtn.addEventListener("click", () => {
            stage.hidden = true;
            stage.innerHTML = "";
        });
        actions.appendChild(playAgainBtn);
        actions.appendChild(closeBtn);
        stage.appendChild(actions);
    }

    return { loadGamesHub };
}
