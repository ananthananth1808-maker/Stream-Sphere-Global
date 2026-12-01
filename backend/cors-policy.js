import cors from "cors";

const CORS_ORIGIN_DENIED = "CORS_ORIGIN_DENIED";
const DEVELOPMENT_ORIGINS = [
    "http://localhost:5174",
    "http://127.0.0.1:5174",
    "http://localhost:5175",
    "http://127.0.0.1:5175"
];

export function createCorsMiddleware({ clientUrl, nodeEnv }) {
    const allowedOrigins = [clientUrl].filter(Boolean);
    if (nodeEnv === "development") {
        allowedOrigins.push(...DEVELOPMENT_ORIGINS);
    }

    return cors({
        origin(origin, callback) {
            console.log("Incoming request from origin:", origin);
            if (!origin || allowedOrigins.includes(origin)) {
                return callback(null, true);
            }

            console.log("CORS REJECTED for origin:", origin);
            const error = new Error("Not allowed by CORS");
            error.code = CORS_ORIGIN_DENIED;
            return callback(error);
        },
        credentials: true,
        methods: ["GET", "HEAD", "POST"],
        allowedHeaders: ["Content-Type"]
    });
}

export function corsErrorHandler(error, req, res, next) {
    if (error && error.code === CORS_ORIGIN_DENIED) {
        return res.status(403).json({ message: "Origin not allowed" });
    }

    return next(error);
}
