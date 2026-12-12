import fs from "node:fs";
import http from "node:http";
import path from "node:path";
import { getStore } from "@netlify/blobs";
import { ENV } from "../../src/config/env.js";
import { createApp } from "../../src/app.js";
import { getDb, resetDbConnection } from "../../src/db/database.js";

const BLOB_STORE_NAME = "campusflow-sqlite";
const BLOB_DB_KEY = "campusflow.db";

let runtimePromise = null;
let requestMutex = Promise.resolve();
let syncedBlobEtag = null;
let localRev = 0;

function getBlobStoreSafe() {
    try {
        return getStore({ name: BLOB_STORE_NAME, consistency: "strong" });
    } catch {
        return null;
    }
}

function removeWalSidecars(dbPath) {
    for (const suffix of ["-wal", "-shm"]) {
        try {
            fs.rmSync(`${dbPath}${suffix}`, { force: true });
        } catch {
            // Ignore missing or locked sidecar cleanup
        }
    }
}

async function syncDbFromBlobIfUpdated() {
    if (!ENV.IS_SERVERLESS) return;
    const store = getBlobStoreSafe();
    if (!store) return;

    try {
        const meta = await store.getMetadata(BLOB_DB_KEY, { consistency: "strong" });
        const hasLocalDb = fs.existsSync(ENV.DB_PATH) && fs.statSync(ENV.DB_PATH).size > 0;
        if (!meta?.etag) return;

        const remoteRev = Number(meta?.metadata?.rev || 0);
        if (hasLocalDb && syncedBlobEtag && meta.etag === syncedBlobEtag) {
            return;
        }
        if (hasLocalDb && localRev > 0 && remoteRev > 0 && remoteRev <= localRev) {
            return;
        }

        const entry = await store.getWithMetadata(BLOB_DB_KEY, {
            type: "arrayBuffer",
            consistency: "strong"
        });
        if (!entry || !entry.data || entry.data.byteLength === 0) return;

        resetDbConnection();
        removeWalSidecars(ENV.DB_PATH);
        fs.mkdirSync(path.dirname(ENV.DB_PATH), { recursive: true });
        fs.writeFileSync(ENV.DB_PATH, Buffer.from(entry.data));
        syncedBlobEtag = entry.etag || meta.etag;
        const downloadedRev = Number(entry?.metadata?.rev || remoteRev || 0);
        if (downloadedRev > localRev) {
            localRev = downloadedRev;
        }
    } catch (err) {
        console.warn("[Netlify Blobs] DB sync-in skipped:", err?.message || err);
    }
}

async function persistDbToBlob(force = false) {
    if (!ENV.IS_SERVERLESS) return;
    const store = getBlobStoreSafe();
    if (!store) return;

    const walPath = `${ENV.DB_PATH}-wal`;
    const hasWalData = fs.existsSync(walPath) && fs.statSync(walPath).size > 0;
    if (!force && !hasWalData && syncedBlobEtag) {
        return;
    }

    try {
        const db = getDb();
        db.exec("PRAGMA wal_checkpoint(TRUNCATE);");
        if (!fs.existsSync(ENV.DB_PATH)) return;
        const payload = fs.readFileSync(ENV.DB_PATH);
        if (payload.byteLength === 0) return;
        localRev += 1;
        const result = await store.set(BLOB_DB_KEY, payload, {
            metadata: { rev: String(localRev), updatedAt: Date.now() }
        });
        if (result?.etag) {
            syncedBlobEtag = result.etag;
        }
    } catch (err) {
        console.warn("[Netlify Blobs] DB sync-out failed:", err?.message || err);
    }
}

async function ensureRuntime() {
    await syncDbFromBlobIfUpdated();
    if (!runtimePromise) {
        runtimePromise = (async () => {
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
            if (!syncedBlobEtag) {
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
            headers.connection = "close";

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
                    headers,
                    agent: false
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

function runSerialized(fn) {
    const next = requestMutex.catch(() => {}).then(fn);
    requestMutex = next.catch(() => {});
    return next;
}

export default async (req) => {
    return runSerialized(async () => {
        const { port } = await ensureRuntime();
        const response = await forwardToLoopback(req, port);
        const isMutating = req.method !== "GET" && req.method !== "HEAD" && req.method !== "OPTIONS";
        await persistDbToBlob(isMutating);
        return response;
    });
};

export const config = {
    path: "/api/*"
};
