import express from "express";

export function createJsonBodyParser() {
    return express.json({ limit: "100kb" });
}

export function jsonBodyParserErrorHandler(error, req, res, next) {
    if (error?.type === "entity.parse.failed") {
        return res.status(400).json({ message: "Malformed JSON request" });
    }

    if (error?.type === "entity.too.large") {
        return res.status(413).json({ message: "Request body too large" });
    }

    if (error?.type === "charset.unsupported" || error?.type === "encoding.unsupported") {
        return res.status(415).json({ message: "Unsupported request encoding" });
    }

    return next(error);
}
