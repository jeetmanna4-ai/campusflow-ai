import { apiRequest } from "./api.js";

function cleanPlainLine(str) {
    return String(str || "")
        .replace(/\*\*+/g, "")
        .replace(/__/g, "")
        .replace(/`/g, "")
        .replace(/^\s*#{1,6}\s*/, "")
        .trim();
}

function parsePipeRecord(line) {
    const clean = line.replace(/^\s*[-•*]\s*/, "").trim();
    if (!clean.includes("|")) return null;
    const parts = clean.split("|").map((p) => p.trim()).filter(Boolean);
    const kv = [];
    for (const part of parts) {
        const colonIdx = part.indexOf(":");
        if (colonIdx > 0 && colonIdx < 32) {
            kv.push({
                label: cleanPlainLine(part.slice(0, colonIdx)),
                value: cleanPlainLine(part.slice(colonIdx + 1))
            });
        } else {
            kv.push({ label: "", value: cleanPlainLine(part) });
        }
    }
    return kv.length >= 2 ? kv : null;
}

function renderFormattedAssistantMessage(container, rawText) {
    container.innerHTML = "";
    const text = cleanPlainLine(rawText).replace(/\r\n/g, "\n");
    if (!text) {
        container.textContent = "No response received.";
        return;
    }

    const lines = text.split("\n");
    const sections = [];
    let currentSection = { title: "", items: [] };

    const pushCurrent = () => {
        if (currentSection.title || currentSection.items.length > 0) {
            sections.push(currentSection);
        }
    };

    for (const rawLine of lines) {
        const line = cleanPlainLine(rawLine);
        if (!line) continue;

        const secMatch = line.match(/^\[SECTION:\s*(.+?)\]$/i);
        if (secMatch) {
            pushCurrent();
            currentSection = { title: cleanPlainLine(secMatch[1]), items: [] };
            continue;
        }

        // Detect plain standalone headings like "Room Availability:"
        if (!line.startsWith("-") && /^[A-Za-z0-9 &/()-]{3,55}:$/.test(line)) {
            pushCurrent();
            currentSection = { title: line.slice(0, -1).trim(), items: [] };
            continue;
        }

        currentSection.items.push(line);
    }
    pushCurrent();

    const wrapper = document.createElement("div");
    wrapper.className = "ai-structured-reply";

    sections.forEach((sec) => {
        const secBox = document.createElement("div");
        secBox.className = "ai-section";

        if (sec.title) {
            const h = document.createElement("div");
            h.className = "ai-section-title";
            h.textContent = sec.title;
            secBox.appendChild(h);
        }

        let currentList = null;
        const flushList = () => {
            if (currentList) {
                secBox.appendChild(currentList);
                currentList = null;
            }
        };

        sec.items.forEach((item) => {
            const kvList = parsePipeRecord(item);
            if (kvList && kvList.some((p) => p.label.toLowerCase().includes("room name"))) {
                flushList();
                const card = document.createElement("div");
                card.className = "ai-room-card";

                const fieldsByName = new Map(kvList.map((f) => [f.label.toLowerCase(), f.value]));
                const titleVal = fieldsByName.get("room name") || kvList[0]?.value || "Room";
                const codeVal = fieldsByName.get("room code") || "";

                const top = document.createElement("div");
                top.className = "ai-room-top";
                const nameEl = document.createElement("strong");
                nameEl.textContent = codeVal ? `${titleVal} (${codeVal})` : titleVal;
                top.appendChild(nameEl);

                const statusVal = fieldsByName.get("current status") || fieldsByName.get("status") || "";
                if (statusVal) {
                    const st = document.createElement("span");
                    const lower = statusVal.toLowerCase();
                    st.className = `pill ${lower.includes("avail") ? "pill-emerald" : lower.includes("occup") ? "pill-rose" : lower.includes("sched") ? "pill-amber" : ""}`;
                    st.textContent = statusVal;
                    top.appendChild(st);
                }
                card.appendChild(top);

                const details = document.createElement("div");
                details.className = "ai-room-grid";
                [
                    ["Room Name", fieldsByName.get("room name")],
                    ["Room Code", fieldsByName.get("room code")],
                    ["Building", fieldsByName.get("building")],
                    ["Floor", fieldsByName.get("floor")],
                    ["Capacity", fieldsByName.get("capacity")],
                    ["Current Status", statusVal],
                    ["Information Source", fieldsByName.get("information source") || fieldsByName.get("source")]
                ].forEach(([lbl, val]) => {
                    if (!val) return;
                    const row = document.createElement("div");
                    row.className = "ai-kv-line";
                    const k = document.createElement("span");
                    k.className = "ai-kv-key";
                    k.textContent = `${lbl}: `;
                    const v = document.createElement("span");
                    v.textContent = val;
                    row.appendChild(k);
                    row.appendChild(v);
                    details.appendChild(row);
                });
                card.appendChild(details);
                secBox.appendChild(card);
                return;
            }

            if (kvList) {
                flushList();
                const card = document.createElement("div");
                card.className = "ai-record-card";
                kvList.forEach(({ label, value }) => {
                    const row = document.createElement("div");
                    row.className = "ai-kv-line";
                    if (label) {
                        const k = document.createElement("span");
                        k.className = "ai-kv-key";
                        k.textContent = `${label}: `;
                        row.appendChild(k);
                    }
                    const v = document.createElement("span");
                    v.textContent = value;
                    row.appendChild(v);
                    card.appendChild(row);
                });
                secBox.appendChild(card);
                return;
            }

            if (/^\s*[-•*]\s+/.test(item) || /^\d+\.\s+/.test(item)) {
                if (!currentList) {
                    currentList = document.createElement("ul");
                    currentList.className = "ai-bullet-list";
                }
                const li = document.createElement("li");
                li.textContent = item.replace(/^\s*(?:[-•*]|\d+\.)\s+/, "").trim();
                currentList.appendChild(li);
                return;
            }

            flushList();
            const p = document.createElement("p");
            p.className = "ai-para";
            p.textContent = item;
            secBox.appendChild(p);
        });

        flushList();
        wrapper.appendChild(secBox);
    });

    container.appendChild(wrapper);
}

export function initCampusAssistant() {
    const chatToggle = document.getElementById("chatToggle");
    const chatWindow = document.getElementById("chatWindow");
    const closeChat = document.getElementById("closeChat");
    const clearChatBtn = document.getElementById("clearChatBtn");
    const chatForm = document.getElementById("chatForm");
    const promptInput = document.getElementById("prompt");
    const sendButton = document.getElementById("send");
    const micButton = document.getElementById("chatMicBtn");
    const voiceStatusBar = document.getElementById("voiceStatusBar");
    const voiceStatusText = document.getElementById("voiceStatusText");
    const chatMessages = document.getElementById("chatMessages");
    const suggestionChips = document.querySelectorAll(".chat-chip");

    const conversationHistory = [];
    let isSending = false;
    let historyLoaded = false;
    let recognition = null;
    let isListening = false;
    let speechPrefixText = "";

    // Assistant MUST remain closed when the website first opens
    chatWindow.hidden = true;
    chatToggle.hidden = false;

    async function loadSavedHistory() {
        if (historyLoaded) return;
        historyLoaded = true;
        try {
            const res = await apiRequest("/api/ai/history", { skipAuthRedirect: true });
            const messages = Array.isArray(res.messages) ? res.messages : [];
            if (!messages.length) return;

            chatMessages.innerHTML = "";
            const banner = document.createElement("div");
            banner.className = "pill pill-emerald";
            banner.style.cssText = "align-self:center; font-size:0.72rem;";
            banner.textContent = `Restored ${messages.length} saved message(s) from your account memory`;
            chatMessages.appendChild(banner);

            messages.forEach((m) => {
                const role = m.role === "user" ? "user" : "model";
                conversationHistory.push({ role, text: m.content });
                appendMessage(m.content, role === "user" ? "user-message" : "bot-message", role !== "user");
            });
        } catch {
            // Non-blocking: keep default welcome message if history is unavailable
        }
    }

    loadSavedHistory();

    function stopVoiceRecognition() {
        if (recognition && isListening) {
            try {
                recognition.stop();
            } catch {
                // Ignore already stopped state
            }
        }
        isListening = false;
        if (micButton) {
            micButton.classList.remove("is-listening");
            micButton.setAttribute("aria-pressed", "false");
            micButton.title = "Click to speak into Gemini Assistant";
        }
        if (voiceStatusBar) voiceStatusBar.hidden = true;
    }

    function toggleVoiceInput() {
        const SpeechRec = window.SpeechRecognition || window.webkitSpeechRecognition;
        if (!SpeechRec) {
            appendMessage(
                "Voice input is not supported in this browser or non-secure context. Use Chrome/Edge on localhost or HTTPS, or type your question directly.",
                "error-message",
                false
            );
            return;
        }

        if (isListening) {
            stopVoiceRecognition();
            return;
        }

        if (!recognition) {
            recognition = new SpeechRec();
            recognition.lang = "en-IN";
            recognition.interimResults = true;
            recognition.maxAlternatives = 1;
            recognition.continuous = false;

            recognition.onstart = () => {
                isListening = true;
                speechPrefixText = promptInput.value.trim();
                if (micButton) {
                    micButton.classList.add("is-listening");
                    micButton.setAttribute("aria-pressed", "true");
                    micButton.title = "Listening... Click to stop";
                }
                if (voiceStatusBar && voiceStatusText) {
                    voiceStatusText.textContent = "Listening... Speak clearly (your words appear in the box below)";
                    voiceStatusBar.hidden = false;
                }
            };

            recognition.onresult = (event) => {
                let transcript = "";
                for (let i = 0; i < event.results.length; i += 1) {
                    transcript += event.results[i][0]?.transcript || "";
                }
                const combined = [speechPrefixText, transcript.trim()].filter(Boolean).join(" ");
                promptInput.value = combined;
                promptInput.focus();
            };

            recognition.onerror = (event) => {
                const reason =
                    event.error === "not-allowed"
                        ? "Microphone permission was denied. Please allow microphone access in your browser."
                        : event.error === "no-speech"
                            ? "No speech detected. Tap the mic and try speaking again."
                            : `Voice input error: ${event.error || "unavailable"}`;
                if (event.error !== "aborted") {
                    appendMessage(reason, "error-message", false);
                }
                stopVoiceRecognition();
            };

            recognition.onend = () => {
                stopVoiceRecognition();
                promptInput.focus();
            };
        }

        try {
            recognition.start();
        } catch {
            stopVoiceRecognition();
        }
    }

    micButton?.addEventListener("click", toggleVoiceInput);

    function openChat(prefill = "") {
        chatWindow.hidden = false;
        chatToggle.hidden = true;
        if (prefill) promptInput.value = prefill;
        promptInput.focus();
    }

    function hideChat() {
        stopVoiceRecognition();
        chatWindow.hidden = true;
        chatToggle.hidden = false;
    }

    function appendMessage(text, cls, structured = false) {
        const div = document.createElement("div");
        div.className = `message ${cls}`;
        if (structured) {
            renderFormattedAssistantMessage(div, text);
        } else {
            div.textContent = text;
        }
        chatMessages.appendChild(div);
        chatMessages.scrollTop = chatMessages.scrollHeight;
        return div;
    }

    async function sendPrompt(rawText) {
        stopVoiceRecognition();
        const clean = rawText.trim();
        if (!clean || isSending) return;

        isSending = true;
        sendButton.disabled = true;
        promptInput.value = "";

        appendMessage(clean, "user-message", false);

        const loadingEl = document.createElement("div");
        loadingEl.className = "message bot-message";
        const sp = document.createElement("span");
        sp.className = "spinner";
        sp.style.marginRight = "8px";
        const lbl = document.createElement("span");
        lbl.textContent = "Gemini is thinking...";
        loadingEl.appendChild(sp);
        loadingEl.appendChild(lbl);
        chatMessages.appendChild(loadingEl);
        chatMessages.scrollTop = chatMessages.scrollHeight;

        try {
            const data = await apiRequest("/api/ask", {
                method: "POST",
                body: JSON.stringify({ prompt: clean, history: conversationHistory })
            });

            const answerText = data.answer || "No response received.";
            loadingEl.className = "message bot-message";
            renderFormattedAssistantMessage(loadingEl, answerText);

            conversationHistory.push({ role: "user", text: clean });
            conversationHistory.push({ role: "model", text: answerText });
        } catch (err) {
            loadingEl.className = "message error-message";
            loadingEl.textContent = `Gemini error: ${err.message}`;
        } finally {
            isSending = false;
            sendButton.disabled = false;
            promptInput.focus();
            chatMessages.scrollTop = chatMessages.scrollHeight;
        }
    }

    chatToggle.addEventListener("click", () => openChat());
    closeChat.addEventListener("click", hideChat);

    clearChatBtn.addEventListener("click", async () => {
        conversationHistory.length = 0;
        chatMessages.innerHTML = "";
        try {
            await apiRequest("/api/ai/history", { method: "DELETE" });
        } catch {
            // Best-effort clear on server
        }
        appendMessage(
            "[SECTION: CampusFlow AI Ready]\n- Ask about room availability, library books, notices, clubs, faculty, or engineering concepts.",
            "bot-message",
            true
        );
    });

    suggestionChips.forEach((chip) => {
        chip.addEventListener("click", () => {
            if (chip.dataset.prompt) sendPrompt(chip.dataset.prompt);
        });
    });

    chatForm.addEventListener("submit", (e) => {
        e.preventDefault();
        sendPrompt(promptInput.value);
    });

    return {
        openChat,
        askQuestion(q) {
            openChat();
            sendPrompt(q);
        }
    };
}
