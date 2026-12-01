import express from "express";
import mongoose from "mongoose";
import {
    PROFILE_IMAGE_MAX_LENGTH,
    PROFILE_NAME_MAX_LENGTH
} from "../models/profile.constants.js";

export default function createProfileRouter({ authenticateUser, UserModel }) {
    const router = express.Router();

    router.post('/api/profiles/add', authenticateUser, async (req, res) => {
        const body = req.body;

        if (!body || typeof body !== "object" || Array.isArray(body)) {
            return res.status(400).json({ message: "Invalid profile data" });
        }

        const { name, image } = body;

        if (
            typeof name !== "string" ||
            !name.trim() ||
            name.trim().length > PROFILE_NAME_MAX_LENGTH ||
            (image !== undefined && typeof image !== "string") ||
            (typeof image === "string" && image.length > PROFILE_IMAGE_MAX_LENGTH)
        ) {
            return res.status(400).json({ message: "Invalid profile data" });
        }

        try {
            const result = await UserModel.findOneAndUpdate(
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
            console.error("Profile add error:", error);
            return res.status(500).json({ message: "Internal server error" });
        }
    });

    router.post('/api/profiles/delete', authenticateUser, async (req, res) => {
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
            const result = await UserModel.findOneAndUpdate(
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
            console.error("Profile delete error:", error);
            return res.status(500).json({ message: "Internal server error" });
        }
    });

    return router;
}
