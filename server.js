import os from "os";
import { ENV } from "./src/config/env.js";
import { createApp } from "./src/app.js";
import { startRgpvAutoSyncScheduler } from "./src/services/rgpvSyncService.js";
import { startNewsAutoSyncScheduler } from "./src/services/worldNewsService.js";

const app = createApp();

function getLanUrls(port) {
    const urls = [];
    const nets = os.networkInterfaces();
    for (const name of Object.keys(nets)) {
        for (const net of nets[name] || []) {
            if (net.family === "IPv4" && !net.internal) {
                urls.push(`http://${net.address}:${port}`);
            }
        }
    }
    return urls;
}

app.listen(ENV.PORT, ENV.HOST, () => {
    const lanUrls = getLanUrls(ENV.PORT);
    console.log("-----------------------------------");
    console.log(" CampusFlow AI - Smart Campus");
    console.log("-----------------------------------");
    console.log(` Bind Address: ${ENV.HOST}:${ENV.PORT} (${ENV.NODE_ENV})`);
    console.log(` Local URL: http://localhost:${ENV.PORT}`);
    if (lanUrls.length > 0) {
        console.log(` Mobile Wi-Fi URL: ${lanUrls[0]}`);
    }
    console.log(` SQLite DB: ${ENV.DB_PATH}`);
    console.log(` Gemini Model: ${ENV.GEMINI_MODEL}`);
    console.log(" Auth & RBAC: ENABLED (Argon2id + HttpOnly + Verified Accounts)");
    console.log(` Force HTTPS: ${ENV.FORCE_HTTPS ? "ENABLED" : "OFF (enable behind reverse proxy or FORCE_HTTPS=true)"}`);
    console.log("-----------------------------------");
    startRgpvAutoSyncScheduler();
    startNewsAutoSyncScheduler();
});
