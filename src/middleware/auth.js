import { getSessionFromRequest } from "../services/authService.js";

export function requireAuthApi(req, res, next) {
    const session = getSessionFromRequest(req);
    if (!session) {
        return res.status(401).json({
            success: false,
            error: "Authentication required. Please sign in to CampusFlow AI."
        });
    }

    req.user = session.user;
    req.student = session.user; // Backward compatibility alias
    req.sessionId = session.sessionId;
    return next();
}

export function requireAuthPage(req, res, next) {
    const session = getSessionFromRequest(req);
    if (!session) {
        return res.redirect("/");
    }

    req.user = session.user;
    req.student = session.user;
    req.sessionId = session.sessionId;
    return next();
}

export function requireRoles(...allowedRoles) {
    return (req, res, next) => {
        if (!req.user) {
            return res.status(401).json({
                success: false,
                error: "Authentication required."
            });
        }

        if (!allowedRoles.includes(req.user.role)) {
            return res.status(403).json({
                success: false,
                error: `Access denied. Requires one of roles: ${allowedRoles.join(", ")}.`
            });
        }

        return next();
    };
}
