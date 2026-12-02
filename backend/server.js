import dns from "node:dns";

dns.setDefaultResultOrder("ipv4first");
import express from "express";
import mongoose from "mongoose";
import rateLimit from "express-rate-limit";
import { connectToDB } from "./config/db.js";
import dotenv from "dotenv";
import User from "./models/user.model.js";
import Contact from "./models/contact.model.js";
import RevokedToken from "./models/revoked-token.model.js";
import { createAuthenticateUser, requireAdmin } from "./middleware/auth.middleware.js";
import createContactsRouter from "./routes/contacts.routes.js";
import createContactSubmissionRouter from "./routes/contact-submission.routes.js";
import createAuthRouter from "./routes/auth.routes.js";
import createProfileRouter from "./routes/profile.routes.js";
import createUserRouter from "./routes/user.routes.js";
import createWatchlistRouter from "./routes/watchlist.routes.js";
import {
    createJsonBodyParser,
    jsonBodyParserErrorHandler
} from "./json-body-parser.js";
import jwt from "jsonwebtoken";
import cookieParser from "cookie-parser";
import { createCorsMiddleware, corsErrorHandler } from "./cors-policy.js";
import createSecurityHeadersMiddleware from "./security-headers.js";
import createFrontendRouter from "./frontend-serving.js";

dotenv.config({ path: new URL("./.env", import.meta.url) });
console.log(
    "Gemini key loaded:",
    Boolean(process.env.GEMINI_API_KEY)
);
const app = express();
app.use(cookieParser());
app.use(createSecurityHeadersMiddleware({ nodeEnv: process.env.NODE_ENV }));
app.use("/api", createCorsMiddleware({
    clientUrl: process.env.CLIENT_URL,
    nodeEnv: process.env.NODE_ENV
}));
app.use("/api", corsErrorHandler);

app.use(createJsonBodyParser());
app.use(jsonBodyParserErrorHandler);
const PORT = process.env.PORT || 3000;

// AI RECOMMENDATION - Secure Gemini API endpoint
app.post('/api/ai/recommendation', async (req, res) => {
    try {
        // Require an authenticated user
        const token = req.cookies.token;

        if (!token) {
            return res.status(401).json({
                message: "Authentication required"
            });
        }

        let decoded;

        try {
            decoded = jwt.verify(token, process.env.JWT_SECRET);
        } catch {
            return res.status(401).json({
                message: "Invalid or expired session"
            });
        }

        const user = await User.findById(decoded.id).select('_id');

        if (!user) {
            return res.status(401).json({
                message: "User not found"
            });
        }

        const { prompt } = req.body;

        if (
            typeof prompt !== 'string' ||
            !prompt.trim() ||
            prompt.length > 4000
        ) {
            return res.status(400).json({
                message: "Invalid recommendation prompt"
            });
        }

        const apiKey = process.env.GEMINI_API_KEY;

        if (!apiKey) {
            console.error("Gemini API key is not configured");
            return res.status(500).json({
                message: "AI service is not configured"
            });
        }

        const response = await fetch(
            `https://generativelanguage.googleapis.com/v1beta/models/gemini-3.8-flash:generateContent}`,
            {
                method: 'POST',
                headers: {
                    'Content-Type': 'application/json'
                },
                body: JSON.stringify({
                    contents: [
                        {
                            parts: [{ text: prompt }]
                        }
                    ]
                }),
                signal: AbortSignal.timeout(30000)
            }
        );

        const data = await response.json();

        if (!response.ok) {
            console.error(
                "Gemini API error:",
                response.status,
                data.error?.message
            );

            return res.status(502).json({
                message: "AI recommendation service is temporarily unavailable"
            });
        }

        const generatedText =
            data.candidates?.[0]?.content?.parts?.[0]?.text;

        if (!generatedText) {
            return res.status(502).json({
                message: "AI returned an empty response"
            });
        }

        return res.status(200).json({
            text: generatedText
        });

    } catch (error) {
        console.error("AI recommendation error:", error.message);

        return res.status(500).json({
            message: "Failed to generate recommendations"
        });
    }
});

const authenticateUser = createAuthenticateUser({
    UserModel: User,
    RevokedTokenModel: RevokedToken,
    jwtSecret: () => process.env.JWT_SECRET
});

const signupLimiter = rateLimit({
    windowMs: 15 * 60 * 1000,
    max: 5,
    message: {
        message: "Too many signup attempts. Please try again after 15 minutes."
    },
    standardHeaders: true,
    legacyHeaders: false
});

const loginLimiter = rateLimit({
    windowMs: 15 * 60 * 1000,
    max: 10,
    skipSuccessfulRequests: true,
    message: {
        message: "Too many login attempts. Please try again after 15 minutes."
    },
    standardHeaders: true,
    legacyHeaders: false
});

app.use(createAuthRouter({
    UserModel: User,
    signupLimiter,
    loginLimiter,
    jwtSecret: () => process.env.JWT_SECRET,
    nodeEnv: () => process.env.NODE_ENV
}));



app.use(createUserRouter({ authenticateUser }));


app.post('/api/logout', async (req, res) => {
    try {
        const token = req.cookies?.token;

        res.clearCookie('token', {
            httpOnly: true,
            secure: process.env.NODE_ENV === 'production',
            sameSite: 'lax',
            path: '/'
        });

        if (token) {
            let decoded;

            try {
                decoded = jwt.verify(token, process.env.JWT_SECRET);
            } catch (error) {
                if (!(error instanceof jwt.JsonWebTokenError)) {
                    throw error;
                }
            }

            if (typeof decoded?.jti === "string" && typeof decoded.exp === "number") {
                await RevokedToken.updateOne(
                    { jti: decoded.jti },
                    {
                        $setOnInsert: {
                            jti: decoded.jti,
                            expiresAt: new Date(decoded.exp * 1000)
                        }
                    },
                    { upsert: true }
                );
            }
        }

        return res.status(200).json({
            message: "Logged out successfully"
        });

    } catch (error) {
        console.error("Logout error:", error);

        return res.status(500).json({
            message: "Logout failed"
        });
    }
});

// WATCHLIST ROUTES
app.use(createWatchlistRouter({
    authenticateUser,
    UserModel: User
}));

// PROFILE ROUTES
app.use(createProfileRouter({
    authenticateUser,
    UserModel: User
}));

const contactLimiter = rateLimit({
    windowMs: 15 * 60 * 1000, // 15 minutes
    max: 5, // Maximum 5 requests
    message: {
        message: "Too many contact requests. Please try again after 15 minutes."
    },
    standardHeaders: true,
    legacyHeaders: false
});

app.use(createContactsRouter({
    authenticateUser,
    requireAdmin,
    ContactModel: Contact
}));


app.use(createContactSubmissionRouter({
    ContactModel: Contact,
    contactLimiter
}));


// AI MOVIE RECOMMENDATIONS - SERVER-SIDE GEMINI API
app.post('/api/ai/recommendations', async (req, res) => {
    // Require a logged-in user
    const { token } = req.cookies;

    if (!token) {
        return res.status(401).json({
            message: "Authentication required."
        });
    }

    try {
        const decoded = jwt.verify(token, process.env.JWT_SECRET);

        const user = await User.findById(decoded.id).select("_id");

        if (!user) {
            return res.status(401).json({
                message: "User not found."
            });
        }

        // Validate preferences
        const { genre, mood, decade, language, length } = req.body;

        const allowed = {
            genre: ["Action", "Comedy", "Drama", "Horror", "Romance", "Sci-Fi", "Animation"],
            mood: ["Excited", "Relaxed", "Thoughtful", "Scared", "Inspired", "Romantic"],
            decade: ["2020s", "2010s", "2000s", "1990s", "Older"],
            language: ["English", "Korean", "Spanish", "French", "Other"],
            length: ["Short (<90 min)", "Standard (90-120 min)", "Long (>120 min)"]
        };

        const preferences = { genre, mood, decade, language, length };

        for (const field of Object.keys(allowed)) {
            if (!allowed[field].includes(preferences[field])) {
                return res.status(400).json({
                    message: `Invalid ${field} preference.`
                });
            }
        }

        // Confirm server-side Gemini key exists
        if (!process.env.GEMINI_API_KEY) {
            console.error("Gemini API key is missing from backend environment.");
            return res.status(500).json({
                message: "AI service is not configured."
            });
        }

        // Construct prompt on the backend
        const prompt = `
Recommend exactly 10 real movies using these preferences:

Genre: ${genre}
Mood: ${mood}
Decade: ${decade}
Language: ${language}
Preferred length: ${length}

Return only a valid JSON array containing 10 movie titles as strings.
Do not include explanations, markdown, or code blocks.
`;

        // Call Gemini from the backend
        const geminiResponse = await fetch(
            "https://generativelanguage.googleapis.com/v1beta/models/gemini-2.5-flash:generateContent?key=" +
            encodeURIComponent(process.env.GEMINI_API_KEY),
            {
                method: "POST",
                headers: {
                    "Content-Type": "application/json"
                },
                body: JSON.stringify({
                    contents: [
                        {
                            parts: [{ text: prompt }]
                        }
                    ],
                    generationConfig: {
                        responseMimeType: "application/json"
                    }
                })
            }
        );

        const data = await geminiResponse.json();

        if (!geminiResponse.ok) {
            console.error("Gemini API error:", geminiResponse.status);
            return res.status(502).json({
                message: "Gemini service is temporarily unavailable."
            });
        }

        const generatedText =
            data.candidates?.[0]?.content?.parts?.[0]?.text;

        if (!generatedText) {
            return res.status(502).json({
                message: "Gemini returned an empty response."
            });
        }

        // Validate Gemini JSON response
        let movieTitles;

        try {
            movieTitles = JSON.parse(generatedText);
        } catch {
            return res.status(502).json({
                message: "Gemini returned invalid recommendation data."
            });
        }

        if (
            !Array.isArray(movieTitles) ||
            movieTitles.length !== 10 ||
            !movieTitles.every(
                title => typeof title === "string" && title.trim().length > 0
            )
        ) {
            return res.status(502).json({
                message: "Gemini returned an unexpected recommendation format."
            });
        }

        return res.status(200).json({
            recommendations: JSON.stringify(movieTitles)
        });

    } catch (error) {
        if (
            error.name === "JsonWebTokenError" ||
            error.name === "TokenExpiredError"
        ) {
            return res.status(401).json({
                message: "Invalid or expired session."
            });
        }

        console.error("AI recommendation error:", error.message);

        return res.status(500).json({
            message: "Failed to generate recommendations."
        });
    }
});

if (process.env.NODE_ENV === "production") {
    app.use(createFrontendRouter());
}



async function startServer() {
    try {
        await connectToDB();

        app.listen(PORT, "0.0.0.0", () => {
            console.log(`Server is running on http://127.0.0.1:${PORT}`);
        });
    } catch (error) {
        console.error("Server startup failed:", error.message);
        process.exit(1);
    }
}

startServer();
