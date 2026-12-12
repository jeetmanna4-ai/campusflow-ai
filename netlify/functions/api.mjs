import fs from "node:fs";
import http from "node:http";
import path from "node:path";
import { getStore } from "@netlify/blobs";
import { ENV } from "../../src/config/env.js";
import { createApp } from "../../src/app.js";
import { getDb } from "../../src/db/database.js";

const BLOB_STORE_NAME = "campusflow-sqlite";
const BLOB_DB_KEY = "campusflow.db";

let runtimePromise = null;
let syncQueue = Promise.resolve();
let initialBlobPersisted = false;

function getBlobStoreSafe() {
    try {
        return getStore(BLOB_STORE_NAME);
    } catch {
        return null;
    }
}

async function hydrateDbFromBlob() {
    if (!ENV.IS_SERVERLESS) return;
    if (fs.existsSync(ENV.DB_PATH) && fs.statSync(ENV.DB_PATH).size > 0) {
        return;
    }

    const store = getBlobStoreSafe();
    if (!store) return;

    try {
        const existing = await store.get(BLOB_DB_KEY, { type: "arrayBuffer" });
        if (existing && existing.byteLength > 0) {
            fs.mkdirSync(path.dirname(ENV.DB_PATH), { recursive: true });
            fs.writeFileSync(ENV.DB_PATH, Buffer.from(existing));
            initialBlobPersisted = true;
        }
    } catch (err) {
        console.warn("[Netlify Blobs] Initial DB hydration skipped:", err?.message || err);
    }
}

async function persistDbToBlob(force = false) {
    if (!ENV.IS_SERVERLESS) return;
    const store = getBlobStoreSafe();
    if (!store) return;

    const walPath = `${ENV.DB_PATH}-wal`;
    const hasWalData = fs.existsSync(walPath) && fs.statSync(walPath).size > 0;
    if (!force && !hasWalData && initialBlobPersisted) {
        return;
    }

    syncQueue = syncQueue
        .catch(() => {})
        .then(async () => {
            try {
                const db = getDb();
                db.exec("PRAGMA wal_checkpoint(TRUNCATE);");
                if (!fs.existsSync(ENV.DB_PATH)) return;
                const payload = fs.readFileSync(ENV.DB_PATH);
                if (payload.byteLength === 0) return;
                await store.set(BLOB_DB_KEY, payload);
                initialBlobPersisted = true;
            } catch (err) {
                console.warn("[Netlify Blobs] DB sync failed:", err?.message || err);
            }
        });

    await syncQueue;
}

async function ensureRuntime() {
    if (!runtimePromise) {
        runtimePromise = (async () => {
            await hydrateDbFromBlob();
            const app = createApp();
            const server = http.createServer(app);
            await new Promise((resolve, reject) => {
                server.once("error", reject);
                server.listen(0, "127.0.0.1", () => {
                    server.off("error", reject);
                    resolve();
                });
            });
            server.unref();
            const addr = server.address();
            const port = typeof addr === "object" && addr ? addr.port : 0;
            if (!initialBlobPersisted) {
                await persistDbToBlob(true);
            }
            return { port };
        })().catch((err) => {
            runtimePromise = null;
            throw err;
        });
    }
    return runtimePromise;
}

function forwardToLoopback(req, port) {
    return new Promise(async (resolve, reject) => {
        try {
            const url = new URL(req.url);
            const headers = {};
            req.headers.forEach((value, key) => {
                const lower = key.toLowerCase();
                if (lower === "connection" || lower === "content-length" || lower === "transfer-encoding") {
                    return;
                }
                headers[key] = value;
            });

            if (!headers.host && url.host) {
                headers.host = url.host;
            }
            if (!headers["x-forwarded-proto"]) {
                headers["x-forwarded-proto"] = url.protocol === "https:" ? "https" : "http";
            }

            let bodyBuffer = null;
            if (req.method !== "GET" && req.method !== "HEAD") {
                const ab = await req.arrayBuffer();
                if (ab.byteLength > 0) {
                    bodyBuffer = Buffer.from(ab);
                    headers["content-length"] = String(bodyBuffer.byteLength);
                }
            }

            const proxyReq = http.request(
                {
                    host: "127.0.0.1",
                    port,
                    path: `${url.pathname}${url.search}`,
                    method: req.method,
                    headers
                },
                (proxyRes) => {
                    const chunks = [];
                    proxyRes.on("data", (chunk) => chunks.push(chunk));
                    proxyRes.on("end", () => {
                        const resHeaders = new Headers();
                        const raw = proxyRes.rawHeaders || [];
                        for (let i = 0; i < raw.length; i += 2) {
                            const k = raw[i];
                            const v = raw[i + 1];
                            if (!k || v === undefined) continue;
                            if (k.toLowerCase() === "transfer-encoding" || k.toLowerCase() === "connection") {
                                continue;
                            }
                            resHeaders.append(k, v);
                        }

                        const status = proxyRes.statusCode || 200;
                        const noBody = status === 204 || status === 304 || req.method === "HEAD";
                        const body = noBody ? null : Buffer.concat(chunks);
                        resolve(new Response(body, { status, headers: resHeaders }));
                    });
                }
            );

            proxyReq.on("error", reject);
            if (bodyBuffer) {
                proxyReq.write(bodyBuffer);
            }
            proxyReq.end();
        } catch (err) {
            reject(err);
        }
    });
}

export default async (req) => {
    const { port } = await ensureRuntime();
    const response = await forwardToLoopback(req, port);
    const isMutating = req.method !== "GET" && req.method !== "HEAD" && req.method !== "OPTIONS";
    await persistDbToBlob(isMutating);
    return response;
};

export const config = {
    path: "/api/*"
};
