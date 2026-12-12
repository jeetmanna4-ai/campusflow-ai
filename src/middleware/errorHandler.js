export function notFoundApiHandler(req, res) {
    return res.status(404).json({
        success: false,
        error: `Endpoint not found: ${req.method} ${req.originalUrl}`
    });
}

export function globalErrorHandler(err, req, res, _next) {
    console.error("--------------------------------");
    console.error("SERVER ERROR:", err?.message || err);
    console.error("--------------------------------");

    const status = Number(err?.statusCode) || 500;
    const isJsonParseError = err?.type === "entity.parse.failed";

    return res.status(isJsonParseError ? 400 : status).json({
        success: false,
        error: isJsonParseError
            ? "Invalid JSON request body."
            : err?.message || "An unexpected server error occurred."
    });
}
