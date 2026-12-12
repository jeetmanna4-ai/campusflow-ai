const STORAGE_KEY = "campusflow_theme";

const SUN_SVG =
    '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="4"/><path d="M12 2v2"/><path d="M12 20v2"/><path d="m4.93 4.93 1.41 1.41"/><path d="m17.66 17.66 1.41 1.41"/><path d="M2 12h2"/><path d="M20 12h2"/><path d="m6.34 17.66-1.41 1.41"/><path d="m19.07 4.93-1.41 1.41"/></svg>';

const MOON_SVG =
    '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M12 3a6 6 0 0 0 9 9 9 9 0 1 1-9-9Z"/></svg>';

export function setTheme(theme, buttonId = "themeToggleBtn") {
    const normalized = theme === "dark" ? "dark" : "light";
    localStorage.setItem(STORAGE_KEY, normalized);
    applyTheme(normalized, buttonId);
    return normalized;
}

export function initThemeToggle(buttonId = "themeToggleBtn", onThemeChange = null) {
    const saved = localStorage.getItem(STORAGE_KEY) || "light";
    applyTheme(saved, buttonId);

    const btn = document.getElementById(buttonId);
    if (btn) {
        btn.addEventListener("click", () => {
            const current = document.documentElement.getAttribute("data-theme") === "dark" ? "dark" : "light";
            const next = setTheme(current === "dark" ? "light" : "dark", buttonId);
            if (typeof onThemeChange === "function") {
                onThemeChange(next);
            }
        });
    }
}

function applyTheme(theme, buttonId) {
    document.documentElement.setAttribute("data-theme", theme === "dark" ? "dark" : "light");
    const btn = document.getElementById(buttonId);
    if (btn) {
        btn.innerHTML = theme === "dark" ? SUN_SVG : MOON_SVG;
        btn.setAttribute("aria-label", theme === "dark" ? "Switch to Light Mode" : "Switch to Dark Mode");
        btn.title = theme === "dark" ? "Switch to Light Mode" : "Switch to Dark Mode";
    }
}
