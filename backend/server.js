import dns from "node:dns";

dns.setDefaultResultOrder("ipv4first");
import express from "express";
import helmet from "helmet";
import mongoose from "mongoose";
import rateLimit from "express-rate-limit";
import { connectToDB } from "./config/db.js";
import dotenv from "dotenv";
import User from "./models/user.model.js";
import Contact from "./models/contact.model.js";
import bcryptjs from "bcryptjs";
import jwt from "jsonwebtoken";
import cookieParser from "cookie-parser";
import cors from "cors";
import nodemailer from "nodemailer";

dotenv.config({ path: new URL("./.env", import.meta.url) });
console.log(
    "Gemini key loaded:",
    Boolean(process.env.GEMINI_API_KEY)
);
const app = express();
app.use(cookieParser());
app.use(helmet());
const allowedOrigins = [process.env.CLIENT_URL, "http://localhost:5174", "http://127.0.0.1:5174", "http://localhost:5175", "http://127.0.0.1:5175"];
app.use(cors({
    origin: function (origin, callback) {
        console.log("Incoming request from origin:", origin);
        if (!origin || allowedOrigins.indexOf(origin) !== -1) {
            callback(null, true);
        } else {
            console.log("CORS REJECTED for origin:", origin);
            callback(new Error('Not allowed by CORS'));
        }
    },
    credentials: true
}));


app.use(express.json({ limit: "100kb" }));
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

// AUTHENTICATION MIDDLEWARE
const authenticateUser = async (req, res, next) => {
    try {
        const token = req.cookies?.token;

        if (!token) {
            return res.status(401).json({
                message: "Authentication required"
            });
        }

        const decoded = jwt.verify(token, process.env.JWT_SECRET);

        const user = await User.findById(decoded.id).select("-password");

        if (!user) {
            return res.status(401).json({
                message: "User not found"
            });
        }

        req.user = user;
        next();

    } catch (error) {
        return res.status(401).json({
            message: "Invalid or expired authentication token"
        });
    }
};

// ADMIN AUTHORIZATION MIDDLEWARE
const requireAdmin = (req, res, next) => {
    if (!req.user || req.user.role !== "admin") {
        return res.status(403).json({
            message: "Access denied. Admin privileges required."
        });
    }

    next();
};

//Middlewares
// Return user information without exposing password hashes

// Return only required user information
const getSafeUser = (userDoc) => ({
    _id: userDoc._id,
    username: userDoc.username,
    email: userDoc.email,
    role: userDoc.role || "user",

    profiles: (userDoc.profiles || []).map(profile => ({
        _id: profile._id,
        name: profile.name,
        image: profile.image
    }))
});

app.get('/', (req, res) => {
    res.send("Hello World!");
});

app.post('/api/signup', async (req, res) => {
    try {
        const { username, email, password } = req.body || {};

        // Validate input types
        if (
            typeof username !== "string" ||
            typeof email !== "string" ||
            typeof password !== "string"
        ) {
            return res.status(400).json({
                message: "All fields are required"
            });
        }

        const cleanUsername = username.trim();
        const cleanEmail = email.trim().toLowerCase();

        // Required fields
        if (!cleanUsername || !cleanEmail || !password) {
            return res.status(400).json({
                message: "All fields are required"
            });
        }

        // Length validation
        if (
            cleanUsername.length > 30 ||
            cleanEmail.length > 254 ||
            password.length < 8 ||
            password.length > 128
        ) {
            return res.status(400).json({
                message: "Invalid username, email, or password length"
            });
        }

        // Email validation
        const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

        if (!emailRegex.test(cleanEmail)) {
            return res.status(400).json({
                message: "Please enter a valid email address"
            });
        }

        // Check existing email
        const emailExists = await User.findOne({
            email: cleanEmail
        });

        if (emailExists) {
            return res.status(400).json({
                message: "Email already registered"
            });
        }

        // Check existing username
        const usernameExists = await User.findOne({
            username: cleanUsername
        });

        if (usernameExists) {
            return res.status(400).json({
                message: "Username already taken"
            });
        }

        const hashedPassword = await bcryptjs.hash(password, 10);

        const userDoc = await User.create({
            username: cleanUsername,
            email: cleanEmail,
            password: hashedPassword
            // Never accept role from req.body
        });

        const token = jwt.sign(
            { id: userDoc._id },
            process.env.JWT_SECRET,
            { expiresIn: '7d' }
        );

        res.cookie('token', token, {
            httpOnly: true,
            secure: process.env.NODE_ENV === 'production',
            sameSite: 'lax'
        });

        return res.status(201).json({
            userDoc: getSafeUser(userDoc),
            message: "User registered successfully"
        });

    } catch (error) {
        console.error("Signup error:", error);

        return res.status(500).json({
            message: "Registration failed. Please try again later."
        });
    }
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

app.post('/api/login', loginLimiter, async (req, res) => {
    try {
        const { email, username, password } = req.body || {};

        // Accept either email or username
        const identifier =
            typeof email === "string" && email.trim()
                ? email.trim()
                : typeof username === "string"
                    ? username.trim()
                    : "";

        if (!identifier || typeof password !== "string" || !password) {
            return res.status(400).json({
                message: "Email/username and password are required"
            });
        }

        if (password.length > 128 || identifier.length > 254) {
            return res.status(400).json({
                message: "Invalid login details"
            });
        }

        // Check JWT secret configuration
        if (!process.env.JWT_SECRET) {
            console.error("JWT_SECRET is missing");
            return res.status(500).json({
                message: "Login service is unavailable"
            });
        }

        const normalizedIdentifier = identifier.toLowerCase();

        const userDoc = await User.findOne({
            $or: [
                { email: normalizedIdentifier },
                { username: identifier }
            ]
        });

        if (!userDoc) {
            return res.status(401).json({
                message: "Invalid credentials"
            });
        }

        // Asynchronous password comparison
        const isPasswordValid = await bcryptjs.compare(
            password,
            userDoc.password
        );

        if (!isPasswordValid) {
            return res.status(401).json({
                message: "Invalid credentials"
            });
        }

        // Generate JWT
        const token = jwt.sign(
            { id: userDoc._id },
            process.env.JWT_SECRET,
            { expiresIn: '7d' }
        );

        // Secure authentication cookie
        res.cookie('token', token, {
            httpOnly: true,
            secure: process.env.NODE_ENV === 'production',
            sameSite: 'lax',
            maxAge: 7 * 24 * 60 * 60 * 1000,
            path: '/'
        });

        console.log(`Login successful for ${userDoc.email}`);

        return res.status(200).json({
            userDoc: getSafeUser(userDoc),
            message: "Login successfully"
        });

    } catch (error) {
        console.error("Login error:", error);

        return res.status(500).json({
            message: "Login failed. Please try again later."
        });
    }
});



app.get('/api/fetch-user', authenticateUser, async (req, res) => {
    try {
        return res.status(200).json({
            user: getSafeUser(req.user)
        });
    } catch (error) {
        console.error("Error fetching user:", error.message);

        return res.status(500).json({
            message: "Failed to fetch user"
        });
    }
});


app.post('/api/logout', async (req, res) => {
    try {
        res.clearCookie('token', {
            httpOnly: true,
            secure: process.env.NODE_ENV === 'production',
            sameSite: 'lax',
            path: '/'
        });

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

app.post('/api/watchlist/add', authenticateUser, async (req, res) => {
    try {
        const { movie, profileId } = req.body;

        // Validate movie object
        if (
            !movie ||
            typeof movie !== "object" ||
            Array.isArray(movie) ||
            !["string", "number"].includes(typeof movie.id) ||
            String(movie.id).trim() === "" ||
            !/^\d+$/.test(String(movie.id))
        ) {
            return res.status(400).json({
                message: "Valid movie details and movie ID are required"
            });
        }

        // Prevent excessively large movie payloads
        if (Buffer.byteLength(JSON.stringify(movie), "utf8") > 50000) {
            return res.status(400).json({
                message: "Movie data is too large"
            });
        }

        const effectiveProfileId =
            profileId &&
            profileId !== "null" &&
            profileId !== "undefined"
                ? profileId
                : null;

        if (effectiveProfileId) {
            // Only find profiles belonging to the logged-in user
            const profile = req.user.profiles?.find(
                p => String(p._id) === String(effectiveProfileId)
            );

            if (!profile) {
                return res.status(404).json({
                    message: "Profile not found"
                });
            }

            profile.watchlist = profile.watchlist || [];

            const exists = profile.watchlist.some(
                m => String(m.id) === String(movie.id)
            );

            if (exists) {
                return res.status(200).json({
                    message: "Movie already in watchlist"
                });
            }

            profile.watchlist.push(movie);
            req.user.markModified('profiles');

        } else {
            req.user.watchlist = req.user.watchlist || [];

            const exists = req.user.watchlist.some(
                m => String(m.id) === String(movie.id)
            );

            if (exists) {
                return res.status(200).json({
                    message: "Movie already in watchlist"
                });
            }

            req.user.watchlist.push(movie);
        }

        await req.user.save();

        return res.status(200).json({
            message: "Added to watchlist"
        });

    } catch (error) {
        console.error("Add watchlist error:", error);

        return res.status(500).json({
            message: "Failed to add movie to watchlist"
        });
    }
});



app.post('/api/watchlist/remove', authenticateUser, async (req, res) => {
    try {
        const { movieId, profileId } = req.body;

        // Validate movie ID
        if (
            movieId === undefined ||
            movieId === null ||
            !["string", "number"].includes(typeof movieId) ||
            String(movieId).trim() === "" ||
            !/^\d+$/.test(String(movieId))
        ) {
            return res.status(400).json({
                message: "Valid movie ID is required"
            });
        }

        const effectiveProfileId =
            profileId &&
            profileId !== "null" &&
            profileId !== "undefined"
                ? profileId
                : null;

        if (effectiveProfileId) {
            // Only access profiles belonging to the logged-in user
            const profile = req.user.profiles?.find(
                p => String(p._id) === String(effectiveProfileId)
            );

            if (!profile) {
                return res.status(404).json({
                    message: "Profile not found"
                });
            }

            profile.watchlist = profile.watchlist || [];

            const originalLength = profile.watchlist.length;

            profile.watchlist = profile.watchlist.filter(
                m => String(m.id) !== String(movieId)
            );

            if (profile.watchlist.length === originalLength) {
                return res.status(404).json({
                    message: "Movie not found in watchlist"
                });
            }

            req.user.markModified('profiles');

        } else {
            req.user.watchlist = req.user.watchlist || [];

            const originalLength = req.user.watchlist.length;

            req.user.watchlist = req.user.watchlist.filter(
                m => String(m.id) !== String(movieId)
            );

            if (req.user.watchlist.length === originalLength) {
                return res.status(404).json({
                    message: "Movie not found in watchlist"
                });
            }
        }

        await req.user.save();

        return res.status(200).json({
            message: "Removed from watchlist"
        });

    } catch (error) {
        console.error("Remove watchlist error:", error);

        return res.status(500).json({
            message: "Failed to remove movie from watchlist"
        });
    }
});



app.get('/api/watchlist', authenticateUser, async (req, res) => {
    try {
        const { profileId } = req.query;

        let watchlist = [];

        const effectiveProfileId =
            profileId &&
            profileId !== "null" &&
            profileId !== "undefined"
                ? profileId
                : null;

        if (effectiveProfileId) {
            // Only search profiles belonging to the logged-in user
            const profile = req.user.profiles?.find(
                p => String(p._id) === String(effectiveProfileId)
            );

            if (!profile) {
                return res.status(404).json({
                    message: "Profile not found"
                });
            }

            watchlist = profile.watchlist || [];

        } else {
            watchlist = req.user.watchlist || [];
        }

        return res.status(200).json({ watchlist });

    } catch (error) {
        console.error("Watchlist fetch error:", error.message);

        return res.status(500).json({
            message: "Failed to fetch watchlist"
        });
    }
});

// PROFILE ROUTES
app.post('/api/profiles/add', authenticateUser, async (req, res) => {
    const body = req.body;

    if (!body || typeof body !== "object" || Array.isArray(body)) {
        return res.status(400).json({ message: "Invalid profile data" });
    }

    const { name, image } = body;

    if (
        typeof name !== "string" ||
        !name.trim() ||
        (image !== undefined && typeof image !== "string")
    ) {
        return res.status(400).json({ message: "Invalid profile data" });
    }

    try {
        const result = await User.findOneAndUpdate(
            {
                _id: req.user._id,
                "profiles.3": { $exists: false }
            },
            {
                $push: {
                    profiles: {
                        name: name.trim(),
                        ...(image === undefined ? {} : { image })
                    }
                }
            },
            { new: true, runValidators: true }
        );

        if (!result) {
            return res.status(409).json({ message: "Profile limit reached" });
        }

        return res.status(200).json({ message: "Profile added", profiles: result.profiles });
    } catch (error) {
        return res.status(500).json({ message: error.message });
    }
});

app.post('/api/profiles/delete', authenticateUser, async (req, res) => {
    const body = req.body;

    if (!body || typeof body !== "object" || Array.isArray(body)) {
        return res.status(400).json({ message: "Invalid profile ID" });
    }

    const { profileId } = body;

    if (typeof profileId !== "string" || !mongoose.isObjectIdOrHexString(profileId)) {
        return res.status(400).json({ message: "Invalid profile ID" });
    }

    try {
        const id = new mongoose.Types.ObjectId(profileId);
        const result = await User.findOneAndUpdate(
            {
                _id: req.user._id,
                "profiles._id": id
            },
            { $pull: { profiles: { _id: id } } },
            { new: true, runValidators: true }
        );

        if (!result) {
            return res.status(404).json({ message: "Profile not found" });
        }

        return res.status(200).json({ message: "Profile deleted", profiles: result.profiles });
    } catch (error) {
        return res.status(500).json({ message: error.message });
    }
});

// Contact form email endpoint
const escapeHtml = (value = "") => {
    return String(value)
        .replace(/&/g, "&amp;")
        .replace(/</g, "&lt;")
        .replace(/>/g, "&gt;")
        .replace(/"/g, "&quot;")
        .replace(/'/g, "&#39;");
};
const contactLimiter = rateLimit({
    windowMs: 15 * 60 * 1000, // 15 minutes
    max: 5, // Maximum 5 requests
    message: {
        message: "Too many contact requests. Please try again after 15 minutes."
    },
    standardHeaders: true,
    legacyHeaders: false
});

app.post('/api/contact', contactLimiter, async (req, res) => {
    try {
        const { name, email, subject, message } = req.body || {};

        // Validate required fields and data types
        if (
            typeof name !== "string" ||
            typeof email !== "string" ||
            typeof subject !== "string" ||
            typeof message !== "string"
        ) {
            return res.status(400).json({
                message: "All fields are required"
            });
        }

        // Normalize input
        const cleanName = name.trim();
        const cleanEmail = email.trim().toLowerCase();
        const cleanSubject = subject.trim();
        const cleanMessage = message.trim();

        // Validate empty fields
        if (!cleanName || !cleanEmail || !cleanSubject || !cleanMessage) {
            return res.status(400).json({
                message: "All fields are required"
            });
        }

        // Validate field lengths
        if (
            cleanName.length > 80 ||
            cleanEmail.length > 254 ||
            cleanSubject.length > 120 ||
            cleanMessage.length > 3000
        ) {
            return res.status(400).json({
                message: "One or more fields exceed the allowed length"
            });
        }

        // Validate email format
        const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

        if (!emailRegex.test(cleanEmail)) {
            return res.status(400).json({
                message: "Please enter a valid email address"
            });
        }

        // Escape user input before inserting into HTML
        const safeName = escapeHtml(cleanName);
        const safeEmail = escapeHtml(cleanEmail);
        const safeSubject = escapeHtml(cleanSubject);
        const safeMessage = escapeHtml(cleanMessage).replace(/\r?\n/g, "<br>");

        // Save validated data to MongoDB
        const newContact = new Contact({
            name: cleanName,
            email: cleanEmail,
            subject: cleanSubject,
            message: cleanMessage
        });

        await newContact.save();

        // Send emails if credentials are configured
        if (
            process.env.EMAIL_USER &&
            process.env.EMAIL_PASS &&
            process.env.EMAIL_PASS !== 'your_gmail_app_password_here'
        ) {
            try {
                const transporter = nodemailer.createTransport({
                    service: 'gmail',
                    auth: {
                        user: process.env.EMAIL_USER,
                        pass: process.env.EMAIL_PASS
                    }
                });

                const safeMailSubject = cleanSubject.replace(/[\r\n]/g, " ");

                const adminMailOptions = {
                    from: process.env.EMAIL_USER,
                    to: 'abishek1245raj@gmail.com',
                    subject: `Stream Sphere Contact: ${safeMailSubject}`,
                    html: `
                        <h2>New Contact Form Submission</h2>
                        <p><strong>Name:</strong> ${safeName}</p>
                        <p><strong>Email:</strong> ${safeEmail}</p>
                        <p><strong>Subject:</strong> ${safeSubject}</p>
                        <p><strong>Message:</strong></p>
                        <p>${safeMessage}</p>
                    `
                };

                const userMailOptions = {
                    from: process.env.EMAIL_USER,
                    to: cleanEmail,
                    subject: 'Thank you for contacting Stream Sphere',
                    html: `
                        <h2>Thank you for reaching out!</h2>
                        <p>Dear ${safeName},</p>
                        <p>We have received your message and will get back to you soon.</p>
                        <p><strong>Your message:</strong></p>
                        <p>${safeMessage}</p>
                        <br>
                        <p>Best regards,<br>Stream Sphere Team</p>
                    `
                };

                await transporter.sendMail(adminMailOptions);
                await transporter.sendMail(userMailOptions);

                return res.status(200).json({
                    message: "Message sent successfully! We'll get back to you soon."
                });

            } catch (emailError) {
                console.error("Email sending failed:", emailError);

                return res.status(200).json({
                    message: "Message received! We'll get back to you soon."
                });
            }
        }

        return res.status(200).json({
            message: "Message received! We'll get back to you soon."
        });

    } catch (error) {
        console.error("Contact form error:", error);

        return res.status(500).json({
            message: "Failed to send message. Please try again later."
        });
    }
});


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


app.listen(PORT, "0.0.0.0", () => {
    connectToDB();
    console.log(`Server is running on http://127.0.0.1:${PORT}`);
});
