import { randomUUID } from "node:crypto";
import express from "express";
import bcryptjs from "bcryptjs";
import jwt from "jsonwebtoken";
import { getSafeUser } from "./user.routes.js";

export default function createAuthRouter({
    UserModel,
    signupLimiter,
    loginLimiter,
    jwtSecret,
    nodeEnv
}) {
    const router = express.Router();

    router.post('/api/signup', signupLimiter, async (req, res) => {
        try {
            const { username, email, password } = req.body || {};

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

            if (!cleanUsername || !cleanEmail || !password) {
                return res.status(400).json({
                    message: "All fields are required"
                });
            }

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

            const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

            if (!emailRegex.test(cleanEmail)) {
                return res.status(400).json({
                    message: "Please enter a valid email address"
                });
            }

            const emailExists = await UserModel.findOne({
                email: cleanEmail
            });

            if (emailExists) {
                return res.status(400).json({
                    message: "Email already registered"
                });
            }

            const usernameExists = await UserModel.findOne({
                username: cleanUsername
            });

            if (usernameExists) {
                return res.status(400).json({
                    message: "Username already taken"
                });
            }

            const hashedPassword = await bcryptjs.hash(password, 10);

            const userDoc = await UserModel.create({
                username: cleanUsername,
                email: cleanEmail,
                password: hashedPassword
            });

            const token = jwt.sign(
                { id: userDoc._id, jti: randomUUID() },
                jwtSecret(),
                { expiresIn: '7d' }
            );

            res.cookie('token', token, {
                httpOnly: true,
                secure: nodeEnv() === 'production',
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

    router.post('/api/login', loginLimiter, async (req, res) => {
        try {
            const { email, username, password } = req.body || {};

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

            if (!jwtSecret()) {
                console.error("JWT_SECRET is missing");
                return res.status(500).json({
                    message: "Login service is unavailable"
                });
            }

            const normalizedIdentifier = identifier.toLowerCase();

            const userDoc = await UserModel.findOne({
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

            const isPasswordValid = await bcryptjs.compare(
                password,
                userDoc.password
            );

            if (!isPasswordValid) {
                return res.status(401).json({
                    message: "Invalid credentials"
                });
            }

            const token = jwt.sign(
                { id: userDoc._id, jti: randomUUID() },
                jwtSecret(),
                { expiresIn: '7d' }
            );

            res.cookie('token', token, {
                httpOnly: true,
                secure: nodeEnv() === 'production',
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

    return router;
}
