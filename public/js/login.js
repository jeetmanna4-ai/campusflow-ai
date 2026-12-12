import { apiRequest } from "./api.js";
import { initThemeToggle } from "./theme.js";
import { bind3DTiltEffects, initAmbientMotionCanvas, initVideoHeroReel } from "./motionStage.js";

initThemeToggle("themeToggleBtn");
initAmbientMotionCanvas();
bind3DTiltEffects();
initVideoHeroReel({ containerId: "loginVideoReel", intervalMs: 3000 });

const authAlert = document.getElementById("authAlert");
const tabButtons = document.querySelectorAll(".auth-tab-btn");
const tabPanes = document.querySelectorAll(".auth-tab-pane");

let pendingAvatarDataUrl = "";

function showAlert(msg, type = "error") {
    authAlert.className = `alert ${type === "success" ? "alert-success" : type === "info" ? "alert-info" : "alert-error"}`;
    authAlert.textContent = msg;
    authAlert.hidden = false;
}

function hideAlert() {
    authAlert.hidden = true;
    authAlert.textContent = "";
}

function switchTab(tabName) {
    hideAlert();
    tabButtons.forEach((btn) => btn.classList.toggle("active", btn.dataset.authTab === tabName));
    tabPanes.forEach((pane) => {
        pane.hidden = pane.id !== `tab-${tabName}`;
    });
}

tabButtons.forEach((btn) => {
    btn.addEventListener("click", () => switchTab(btn.dataset.authTab));
});

let providerState = {
    googleOAuthConfigured: false,
    smsProviderConfigured: false,
    emailProviderConfigured: false,
    isProduction: false
};

const params = new URLSearchParams(window.location.search);
if (params.get("verify_error")) {
    showAlert(params.get("verify_error"), "error");
} else if (params.get("oauth_error")) {
    showAlert(params.get("oauth_error"), "error");
} else {
    apiRequest("/api/auth/me", { skipAuthRedirect: true })
        .then((me) => {
            if (me?.user?.id) {
                window.location.replace("/dashboard");
            }
        })
        .catch(() => {});
}

apiRequest("/api/auth/providers", { skipAuthRedirect: true })
    .then((cfg) => {
        providerState = { ...providerState, ...cfg };
        const badge = document.getElementById("oauthModeBadge");
        badge.textContent = cfg.googleOAuthConfigured ? "Email + Google OAuth Active" : "Email Verified Access";

        const googleDesc = document.getElementById("googleOAuthStatusDesc");
        const googleBtn = document.getElementById("googleOAuthStartBtn");
        const quickGoogleBtn = document.getElementById("quickGoogleBtn");

        if (cfg.googleOAuthConfigured) {
            googleDesc.textContent = "Sign in or register securely with your verified Google account via OAuth 2.0.";
            googleBtn.disabled = false;
            quickGoogleBtn.disabled = false;
        } else {
            googleDesc.textContent = "Google OAuth 2.0 is disabled on this server until GOOGLE_CLIENT_ID and GOOGLE_CLIENT_SECRET are configured in .env.";
            googleBtn.disabled = true;
            quickGoogleBtn.title = "Google OAuth is not configured on this server";
        }
    })
    .catch(() => {});

function bindPasswordToggle(btnId, inputId) {
    const btn = document.getElementById(btnId);
    const input = document.getElementById(inputId);
    if (!btn || !input) return;
    btn.addEventListener("click", () => {
        input.type = input.type === "password" ? "text" : "password";
    });
}

bindPasswordToggle("toggleLoginPwd", "loginPassword");
bindPasswordToggle("toggleFacultyPwd", "facLoginPassword");

document.getElementById("goToRegisterBtn")?.addEventListener("click", () => switchTab("register-email"));

document.getElementById("quickGoogleBtn").addEventListener("click", () => {
    if (providerState.googleOAuthConfigured) {
        window.location.href = "/api/auth/google";
    } else {
        switchTab("google");
    }
});

document.getElementById("googleOAuthStartBtn").addEventListener("click", () => {
    if (providerState.googleOAuthConfigured) {
        window.location.href = "/api/auth/google";
    } else {
        showAlert("Google Sign-In is disabled because OAuth credentials are not configured.", "error");
    }
});

function openEmailVerifyPrompt(email, localPreviewCode, emailProviderConfigured) {
    switchTab("signin");
    const box = document.getElementById("emailVerifyBox");
    const hint = document.getElementById("emailVerifyHint");
    document.getElementById("verifyEmailAddr").value = email;
    document.getElementById("verifyEmailCode").value = "";
    hint.textContent = emailProviderConfigured
        ? "Check your inbox (and spam folder) for the 6-digit verification code or verification link."
        : localPreviewCode
            ? `No email gateway is configured on this local server. Enter this verification code to activate your account: ${localPreviewCode}`
            : "Enter the 6-digit verification code issued for your account.";
    box.hidden = false;
}

function attachLoginHandler({ formId, identifierId, passwordId, submitBtnId, defaultLabel, portal }) {
    const form = document.getElementById(formId);
    if (!form) return;
    form.addEventListener("submit", async (e) => {
        e.preventDefault();
        hideAlert();

        const identifier = document.getElementById(identifierId).value.trim();
        const password = document.getElementById(passwordId).value;
        const btn = document.getElementById(submitBtnId);

        btn.disabled = true;
        btn.innerHTML = '<span class="spinner"></span> Signing in...';

        try {
            const payload = portal ? { identifier, password, portal } : { identifier, password };
            const res = await apiRequest("/api/auth/login", {
                method: "POST",
                skipAuthRedirect: true,
                body: JSON.stringify(payload)
            });
            sessionStorage.removeItem("campusflow_active_section");
            showAlert(res.message || "Signed in! Redirecting...", "success");
            setTimeout(() => {
                window.location.href = "/dashboard";
            }, 280);
        } catch (err) {
            if (err.data?.requiresEmailVerification) {
                openEmailVerifyPrompt(err.data.email, err.data.localVerificationPreview, err.data.emailProviderConfigured);
                showAlert("Email verification required. Enter the 6-digit code below.", "info");
            } else {
                showAlert(err.message, "error");
            }
            btn.disabled = false;
            btn.textContent = defaultLabel;
        }
    });
}

attachLoginHandler({
    formId: "loginForm",
    identifierId: "loginIdentifier",
    passwordId: "loginPassword",
    submitBtnId: "loginSubmitBtn",
    defaultLabel: "Sign In to CampusFlow AI"
});

attachLoginHandler({
    formId: "facultyLoginForm",
    identifierId: "facLoginIdentifier",
    passwordId: "facLoginPassword",
    submitBtnId: "facLoginSubmitBtn",
    defaultLabel: "Faculty Sign In",
    portal: "faculty"
});

document.getElementById("openFacForgotPwdBtn")?.addEventListener("click", () => {
    switchTab("signin");
    const forgotBox = document.getElementById("forgotPwdBox");
    if (forgotBox) forgotBox.hidden = false;
    document.getElementById("forgotEmail")?.focus();
});

document.getElementById("confirmEmailVerifyBtn").addEventListener("click", async () => {
    const email = document.getElementById("verifyEmailAddr").value.trim();
    const code = document.getElementById("verifyEmailCode").value.trim();
    try {
        const res = await apiRequest("/api/auth/verify-email", {
            method: "POST",
            skipAuthRedirect: true,
            body: JSON.stringify({ email, code })
        });
        sessionStorage.removeItem("campusflow_active_section");
        showAlert(res.message, "success");
        setTimeout(() => {
            window.location.href = "/dashboard";
        }, 300);
    } catch (err) {
        showAlert(err.message, "error");
    }
});

document.getElementById("resendVerifyBtn")?.addEventListener("click", async () => {
    const email = document.getElementById("verifyEmailAddr").value.trim();
    try {
        const res = await apiRequest("/api/auth/resend-verification", {
            method: "POST",
            skipAuthRedirect: true,
            body: JSON.stringify({ email })
        });
        openEmailVerifyPrompt(email, res.localVerificationPreview, res.emailProviderConfigured);
        showAlert(res.message, "info");
    } catch (err) {
        showAlert(err.message, "error");
    }
});

document.getElementById("openForgotPwdBtn").addEventListener("click", () => {
    const box = document.getElementById("forgotPwdBox");
    box.hidden = !box.hidden;
});

document.getElementById("requestResetBtn").addEventListener("click", async () => {
    const email = document.getElementById("forgotEmail").value.trim();
    try {
        const res = await apiRequest("/api/auth/forgot-password", {
            method: "POST",
            skipAuthRedirect: true,
            body: JSON.stringify({ email })
        });
        document.getElementById("resetStep2").hidden = false;
        if (res.localResetPreview) {
            showAlert(`${res.message} Verification code: ${res.localResetPreview}`, "info");
        } else {
            showAlert(res.message, "info");
        }
    } catch (err) {
        showAlert(err.message, "error");
    }
});

document.getElementById("confirmResetBtn").addEventListener("click", async () => {
    const email = document.getElementById("forgotEmail").value.trim();
    const code = document.getElementById("resetCode").value.trim();
    const newPassword = document.getElementById("resetNewPwd").value;
    try {
        const res = await apiRequest("/api/auth/reset-password", {
            method: "POST",
            skipAuthRedirect: true,
            body: JSON.stringify({ email, code, newPassword })
        });
        document.getElementById("forgotPwdBox").hidden = true;
        sessionStorage.removeItem("campusflow_active_section");
        showAlert(res.message, "success");
    } catch (err) {
        showAlert(err.message, "error");
    }
});

document.getElementById("regAvatar").addEventListener("change", (e) => {
    const file = e.target.files?.[0];
    if (!file) {
        pendingAvatarDataUrl = "";
        return;
    }
    if (!["image/png", "image/jpeg", "image/webp"].includes(file.type)) {
        showAlert("Profile photo must be PNG, JPEG, or WebP.", "error");
        e.target.value = "";
        return;
    }
    if (file.size > 300 * 1024) {
        showAlert("Profile photo must be 300KB or smaller.", "error");
        e.target.value = "";
        return;
    }
    const reader = new FileReader();
    reader.onload = () => {
        pendingAvatarDataUrl = String(reader.result || "");
        document.getElementById("regAvatarPreview").src = pendingAvatarDataUrl;
    };
    reader.readAsDataURL(file);
});

document.getElementById("registerEmailForm").addEventListener("submit", async (e) => {
    e.preventDefault();
    hideAlert();

    const btn = document.getElementById("regEmailBtn");
    btn.disabled = true;
    btn.innerHTML = '<span class="spinner"></span> Creating Account...';

    const payload = {
        fullName: document.getElementById("regName").value.trim(),
        email: document.getElementById("regEmail").value.trim(),
        password: document.getElementById("regPassword").value,
        studentId: document.getElementById("regStudentId").value.trim(),
        phone: document.getElementById("regPhone").value.trim(),
        collegeName: document.getElementById("regCollege").value.trim(),
        department: document.getElementById("regDept").value,
        academicYear: document.getElementById("regYear").value,
        semester: document.getElementById("regSemester").value,
        section: document.getElementById("regSection").value.trim(),
        admissionYear: document.getElementById("regAdmYear").value.trim(),
        skills: document.getElementById("regSkills").value,
        hobbies: document.getElementById("regHobbies").value,
        interests: document.getElementById("regInterests").value,
        careerGoal: document.getElementById("regCareer").value,
        clubsInterest: document.getElementById("regClubs").value,
        avatarDataUrl: pendingAvatarDataUrl
    };

    try {
        const res = await apiRequest("/api/auth/register/email", {
            method: "POST",
            skipAuthRedirect: true,
            body: JSON.stringify(payload)
        });
        openEmailVerifyPrompt(res.email, res.localVerificationPreview, res.emailProviderConfigured);
        sessionStorage.removeItem("campusflow_active_section");
        showAlert(res.message, "success");
    } catch (err) {
        showAlert(err.message, "error");
    } finally {
        btn.disabled = false;
        btn.textContent = "Create Account & Send Verification Code";
    }
});

