import dotenv from "dotenv";
import crypto from "crypto";
import fs from "fs";
import os from "os";
import path from "path";
import { fileURLToPath } from "url";

const envFilePath = fileURLToPath(import.meta.url);
const envDirPath = path.dirname(envFilePath);
const candidateRoot = path.resolve(envDirPath, "../..");
const ROOT_DIR = fs.existsSync(path.join(candidateRoot, "public"))
    ? candidateRoot
    : process.cwd();
const IS_SERVERLESS = Boolean(
    process.env.NETLIFY ||
    process.env.AWS_LAMBDA_FUNCTION_NAME ||
    process.env.LAMBDA_TASK_ROOT
);

const envResult = dotenv.config({
    path: path.join(ROOT_DIR, ".env"),
    override: true
});

if (envResult.error && !process.env.GEMINI_API_KEY) {
    console.error("ERROR: Unable to load .env file and GEMINI_API_KEY is not set in environment.");
    process.exit(1);
}

const GEMINI_API_KEY = process.env.GEMINI_API_KEY?.trim();
const GEMINI_MODEL = (process.env.GEMINI_MODEL || "gemini-3.5-flash-lite").trim();
const PORT = Number(process.env.PORT) || 3000;
const HOST = process.env.HOST?.trim() || "0.0.0.0";
const NODE_ENV = process.env.NODE_ENV?.trim() || "development";

if (!GEMINI_API_KEY) {
    console.error("ERROR: GEMINI_API_KEY is missing in environment configuration.");
    process.exit(1);
}

const SESSION_SECRET =
    process.env.SESSION_SECRET?.trim() ||
    crypto.randomBytes(32).toString("hex");

const CORS_ORIGINS = (process.env.CORS_ORIGIN || "")
    .split(",")
    .map((s) => s.trim())
    .filter(Boolean);

const GOOGLE_CLIENT_ID = process.env.GOOGLE_CLIENT_ID?.trim() || "";
const GOOGLE_CLIENT_SECRET = process.env.GOOGLE_CLIENT_SECRET?.trim() || "";
const GOOGLE_CALLBACK_URL = process.env.GOOGLE_CALLBACK_URL?.trim() || "";

const RESEND_API_KEY = process.env.RESEND_API_KEY?.trim() || "";
const EMAIL_FROM = process.env.EMAIL_FROM?.trim() || "";

const SMS_API_KEY = process.env.SMS_API_KEY?.trim() || "";
const SMS_WEBHOOK_URL = process.env.SMS_WEBHOOK_URL?.trim() || "";

export const ENV = Object.freeze({
    ROOT_DIR,
    IS_SERVERLESS,
    DB_PATH:
        process.env.DB_PATH?.trim() ||
        (IS_SERVERLESS
            ? path.join(os.tmpdir(), "campusflow.db")
            : path.join(ROOT_DIR, "data", "campusflow.db")),
    PORT,
    HOST,
    NODE_ENV,
    IS_PRODUCTION: NODE_ENV === "production",
    FORCE_HTTPS: process.env.FORCE_HTTPS === "true" || (NODE_ENV === "production" && process.env.ALLOW_HTTP !== "true"),
    CORS_ORIGINS,
    GEMINI_API_KEY,
    GEMINI_MODEL,
    SESSION_SECRET,
    SESSION_COOKIE_NAME: "campusflow_session",
    SESSION_TTL_MS: 8 * 60 * 60 * 1000,
    GOOGLE_CLIENT_ID,
    GOOGLE_CLIENT_SECRET,
    GOOGLE_CALLBACK_URL,
    GOOGLE_OAUTH_CONFIGURED: Boolean(GOOGLE_CLIENT_ID && GOOGLE_CLIENT_SECRET),
    RESEND_API_KEY,
    EMAIL_FROM,
    EMAIL_PROVIDER_CONFIGURED: Boolean(RESEND_API_KEY && EMAIL_FROM),
    SMS_API_KEY,
    SMS_WEBHOOK_URL,
    SMS_PROVIDER_CONFIGURED: Boolean(SMS_API_KEY && SMS_WEBHOOK_URL)
});
