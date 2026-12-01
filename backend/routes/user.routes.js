import express from "express";

export const getSafeUser = userDoc => ({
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

export default function createUserRouter({ authenticateUser }) {
    const router = express.Router();

    router.get('/api/fetch-user', authenticateUser, async (req, res) => {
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

    return router;
}
