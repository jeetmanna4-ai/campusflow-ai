import { ENV } from "../config/env.js";

/**
 * Sends transactional verification & password-reset emails via Resend API when configured.
 * Never logs secrets, passwords, or OTP codes to console.
 */
export async function sendTransactionalEmail({ to, subject, html, text }) {
    if (!ENV.EMAIL_PROVIDER_CONFIGURED) {
        return {
            delivered: false,
            providerConfigured: false
        };
    }

    const response = await fetch("https://api.resend.com/emails", {
        method: "POST",
        headers: {
            "Content-Type": "application/json",
            Authorization: `Bearer ${ENV.RESEND_API_KEY}`
        },
        body: JSON.stringify({
            from: ENV.EMAIL_FROM,
            to: [to],
            subject,
            html,
            text
        })
    });

    if (!response.ok) {
        const errBody = await response.text().catch(() => "");
        throw new Error(`Email delivery failed (${response.status}): ${errBody || "Provider rejected request"}`);
    }

    return {
        delivered: true,
        providerConfigured: true
    };
}

/**
 * Sends SMS OTP via configured HTTPS SMS webhook when SMS_API_KEY & SMS_WEBHOOK_URL are set.
 */
export async function sendSmsOtp({ to, message }) {
    if (!ENV.SMS_PROVIDER_CONFIGURED) {
        return {
            delivered: false,
            providerConfigured: false
        };
    }

    const response = await fetch(ENV.SMS_WEBHOOK_URL, {
        method: "POST",
        headers: {
            "Content-Type": "application/json",
            Authorization: `Bearer ${ENV.SMS_API_KEY}`
        },
        body: JSON.stringify({ to, message })
    });

    if (!response.ok) {
        throw new Error(`SMS provider error (${response.status})`);
    }

    return {
        delivered: true,
        providerConfigured: true
    };
}
