import crypto from "crypto";

/**
 * Hashes a secret using Argon2id (built-in Node.js crypto).
 * Stored format: `argon2id$<saltHex>$<hashHex>`
 */
export function hashPassword(password) {
    const salt = crypto.randomBytes(16);
    const derived = crypto.argon2Sync("argon2id", {
        message: password,
        nonce: salt,
        parallelism: 1,
        memory: 19456,
        passes: 2,
        tagLength: 32
    });
    return `argon2id$${salt.toString("hex")}$${derived.toString("hex")}`;
}

/**
 * Constant-time password/token verification supporting Argon2id and legacy scrypt hashes.
 */
export function verifyPassword(password, storedHash) {
    if (typeof password !== "string" || typeof storedHash !== "string") {
        return false;
    }

    if (storedHash.startsWith("argon2id$")) {
        const parts = storedHash.split("$");
        if (parts.length !== 3) return false;
        const [, saltHex, expectedHex] = parts;
        if (!saltHex || !expectedHex) return false;

        const saltBuf = Buffer.from(saltHex, "hex");
        const expectedBuf = Buffer.from(expectedHex, "hex");
        const derivedBuf = crypto.argon2Sync("argon2id", {
            message: password,
            nonce: saltBuf,
            parallelism: 1,
            memory: 19456,
            passes: 2,
            tagLength: 32
        });

        if (derivedBuf.length !== expectedBuf.length) return false;
        return crypto.timingSafeEqual(derivedBuf, expectedBuf);
    }

    // Legacy scrypt format fallback (`salt:hash`)
    const parts = storedHash.split(":");
    if (parts.length !== 2) return false;
    const [salt, expectedHex] = parts;
    if (!salt || !expectedHex) return false;

    const derivedBuf = crypto.scryptSync(password, salt, 64);
    const expectedBuf = Buffer.from(expectedHex, "hex");
    if (derivedBuf.length !== expectedBuf.length) return false;
    return crypto.timingSafeEqual(derivedBuf, expectedBuf);
}
