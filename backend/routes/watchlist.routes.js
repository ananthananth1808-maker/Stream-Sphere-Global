import express from "express";
import { WATCHLIST_MAX_ITEMS } from "../models/watchlist.constants.js";

const effectiveProfileId = profileId =>
    profileId &&
    profileId !== "null" &&
    profileId !== "undefined"
        ? profileId
        : null;

const findProfile = (user, profileId) =>
    user.profiles?.find(p => String(p._id) === String(profileId));

const containsMovie = (watchlist, movieId) =>
    watchlist.some(movie => String(movie.id) === String(movieId));

const movieIdVariants = movieId => {
    const idString = String(movieId);
    const variants = [movieId, idString];

    if (typeof movieId === "string") {
        const numericId = Number(movieId);

        if (Number.isFinite(numericId) && String(numericId) === idString) {
            variants.push(numericId);
        }
    }

    return [...new Set(variants)];
};

const buildAddFilter = (userId, profile, idVariants) => {
    const noDuplicateMovie = {
        $not: {
            $elemMatch: {
                id: { $in: idVariants }
            }
        }
    };

    if (profile) {
        return {
            _id: userId,
            profiles: {
                $elemMatch: {
                    _id: profile._id,
                    "watchlist.99": { $exists: false },
                    watchlist: noDuplicateMovie
                }
            }
        };
    }

    return {
        _id: userId,
        "watchlist.99": { $exists: false },
        watchlist: noDuplicateMovie
    };
};

const buildInitializeFilter = (userId, profile) => {
    const emptyWatchlist = {
        watchlist: null,
        "watchlist.0": { $exists: false }
    };

    return profile
        ? {
            _id: userId,
            profiles: {
                $elemMatch: {
                    _id: profile._id,
                    ...emptyWatchlist
                }
            }
        }
        : {
            _id: userId,
            ...emptyWatchlist
        };
};

const buildAddUpdate = (profile, movie) => profile
    ? { $push: { "profiles.$.watchlist": movie } }
    : { $push: { watchlist: movie } };

const buildInitializeUpdate = (profile, movie) => profile
    ? { $set: { "profiles.$.watchlist": [movie] } }
    : { $set: { watchlist: [movie] } };

const readCurrentWatchlist = async (UserModel, userId, profileId) => {
    const user = await UserModel.findById(userId).select("watchlist profiles");

    if (!user) {
        return { status: "missing-user" };
    }

    if (profileId) {
        const profile = findProfile(user, profileId);

        if (!profile) {
            return { status: "missing-profile" };
        }

        return {
            status: "found",
            rawWatchlist: profile.watchlist,
            watchlist: profile.watchlist || []
        };
    }

    return {
        status: "found",
        rawWatchlist: user.watchlist,
        watchlist: user.watchlist || []
    };
};

export default function createWatchlistRouter({ authenticateUser, UserModel }) {
    const router = express.Router();

    router.post('/api/watchlist/add', authenticateUser, async (req, res) => {
        try {
            if (req.body === undefined) {
                const hasRequestBody =
                    Boolean(req.get("transfer-encoding")) ||
                    Number(req.get("content-length") || 0) > 0;

                if (hasRequestBody && req.is("application/json") === false) {
                    return res.status(415).json({
                        message: "Content-Type must be application/json"
                    });
                }

                return res.status(400).json({
                    message: "Valid movie details and movie ID are required"
                });
            }

            if (!req.body || typeof req.body !== "object" || Array.isArray(req.body)) {
                return res.status(400).json({
                    message: "Valid movie details and movie ID are required"
                });
            }

            const { movie, profileId } = req.body;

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

            if (Buffer.byteLength(JSON.stringify(movie), "utf8") > 50000) {
                return res.status(400).json({
                    message: "Movie data is too large"
                });
            }

            const selectedProfileId = effectiveProfileId(profileId);
            const profile = selectedProfileId
                ? findProfile(req.user, selectedProfileId)
                : null;

            if (selectedProfileId && !profile) {
                return res.status(404).json({
                    message: "Profile not found"
                });
            }

            const initialWatchlist = (profile
                ? profile.watchlist
                : req.user.watchlist) || [];

            if (containsMovie(initialWatchlist, movie.id)) {
                return res.status(200).json({
                    message: "Movie already in watchlist"
                });
            }

            const idVariants = movieIdVariants(movie.id);
            let targetWatchlist = profile
                ? profile.watchlist
                : req.user.watchlist;

            for (let attempt = 0; attempt < 3; attempt += 1) {
                let result = null;

                if (targetWatchlist === null || targetWatchlist === undefined) {
                    result = await UserModel.findOneAndUpdate(
                        buildInitializeFilter(req.user._id, profile),
                        buildInitializeUpdate(profile, movie),
                        { new: true, runValidators: true }
                    );
                } else {
                    result = await UserModel.findOneAndUpdate(
                        buildAddFilter(req.user._id, profile, idVariants),
                        buildAddUpdate(profile, movie),
                        { new: true, runValidators: true }
                    );
                }

                if (result) {
                    return res.status(200).json({
                        message: "Added to watchlist"
                    });
                }

                const current = await readCurrentWatchlist(
                    UserModel,
                    req.user._id,
                    selectedProfileId
                );

                if (current.status === "missing-user") {
                    return res.status(401).json({ message: "User not found" });
                }

                if (current.status === "missing-profile") {
                    return res.status(404).json({ message: "Profile not found" });
                }

                if (containsMovie(current.watchlist, movie.id)) {
                    return res.status(200).json({
                        message: "Movie already in watchlist"
                    });
                }

                if (current.watchlist.length >= WATCHLIST_MAX_ITEMS) {
                    return res.status(409).json({
                        message: "Watchlist limit reached"
                    });
                }

                targetWatchlist = current.rawWatchlist;
            }

            throw new Error("Watchlist changed repeatedly while adding movie");
        } catch (error) {
            console.error("Add watchlist error:", error);

            return res.status(500).json({
                message: "Failed to add movie to watchlist"
            });
        }
    });

    router.post('/api/watchlist/remove', authenticateUser, async (req, res) => {
        try {
            const body = req.body;

            if (!body || typeof body !== "object" || Array.isArray(body)) {
                return res.status(400).json({
                    message: "Invalid watchlist removal data"
                });
            }

            if (!Object.prototype.hasOwnProperty.call(body, "profileId")) {
                return res.status(400).json({
                    message: "Profile ID is required"
                });
            }

            const { movieId, profileId } = body;

            if (profileId !== null && profileId !== undefined && typeof profileId !== "string") {
                return res.status(400).json({
                    message: "Invalid profile ID"
                });
            }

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

            const selectedProfileId = effectiveProfileId(profileId);

            if (selectedProfileId) {
                const profile = findProfile(req.user, selectedProfileId);

                if (!profile) {
                    return res.status(404).json({
                        message: "Profile not found"
                    });
                }

                profile.watchlist = profile.watchlist || [];

                const originalLength = profile.watchlist.length;
                profile.watchlist = profile.watchlist.filter(
                    movie => String(movie.id) !== String(movieId)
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
                    movie => String(movie.id) !== String(movieId)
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

    router.get('/api/watchlist', authenticateUser, async (req, res) => {
        try {
            const { profileId } = req.query;
            const selectedProfileId = effectiveProfileId(profileId);

            if (selectedProfileId) {
                const profile = findProfile(req.user, selectedProfileId);

                if (!profile) {
                    return res.status(404).json({
                        message: "Profile not found"
                    });
                }

                return res.status(200).json({
                    watchlist: profile.watchlist || []
                });
            }

            return res.status(200).json({
                watchlist: req.user.watchlist || []
            });
        } catch (error) {
            console.error("Watchlist fetch error:", error.message);

            return res.status(500).json({
                message: "Failed to fetch watchlist"
            });
        }
    });

    return router;
}
