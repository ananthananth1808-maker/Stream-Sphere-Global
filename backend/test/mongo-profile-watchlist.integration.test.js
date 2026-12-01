import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import fs from "node:fs";
import { after, before, describe, it } from "node:test";
import { fileURLToPath } from "node:url";
import cookieParser from "cookie-parser";
import dotenv from "dotenv";
import express from "express";
import jwt from "jsonwebtoken";
import mongoose from "mongoose";
import RevokedToken from "../models/revoked-token.model.js";
import User from "../models/user.model.js";
import { createAuthenticateUser } from "../middleware/auth.middleware.js";
import createProfileRouter from "../routes/profile.routes.js";
import createWatchlistRouter from "../routes/watchlist.routes.js";

const EXPECTED_DATABASE = "stream_sphere_test";
const TEST_JWT_SECRET = "integration-test-only-jwt-secret";
const environmentPath = fileURLToPath(new URL("../.env", import.meta.url));
const fileEnvironment = fs.existsSync(environmentPath)
    ? dotenv.parse(fs.readFileSync(environmentPath))
    : {};
const mongoTestUri = process.env.MONGO_TEST_URI ?? fileEnvironment.MONGO_TEST_URI;

const getDatabaseNameFromUri = uri => {
    const parsed = new URL(uri);
    const pathDatabase = decodeURIComponent(
        parsed.pathname.replace(/^\/+/, "").split("/")[0] || ""
    );
    return parsed.searchParams.get("dbName") || pathDatabase;
};

if (!mongoTestUri || getDatabaseNameFromUri(mongoTestUri) !== EXPECTED_DATABASE) {
    throw new Error(
        "MongoDB integration tests aborted: MONGO_TEST_URI must target stream_sphere_test."
    );
}

const createdUserIds = [];
const runId = randomUUID();
let userCounter = 0;
let server;
let baseUrl;
let connectedDatabaseName;
let requestBarrier;

const realAuthenticateUser = createAuthenticateUser({
    UserModel: User,
    RevokedTokenModel: RevokedToken,
    jwtSecret: () => TEST_JWT_SECRET
});

const authenticateUser = (req, res, next) =>
    realAuthenticateUser(req, res, async () => {
        const barrier = requestBarrier;
        if (barrier) {
            await barrier();
        }
        return next();
    });

const createBarrier = expectedRequests => {
    let arrived = 0;
    let release;
    const allArrived = new Promise(resolve => {
        release = resolve;
    });
    const timeout = setTimeout(() => {
        release();
    }, 15000);

    return async () => {
        arrived += 1;
        if (arrived >= expectedRequests) {
            clearTimeout(timeout);
            release();
        }
        await allArrived;
    };
};

const createUser = async ({ profiles = [], watchlist = [] } = {}) => {
    const _id = new mongoose.Types.ObjectId();
    createdUserIds.push(_id);
    userCounter += 1;

    return User.create({
        _id,
        username: `integration-${runId}-${userCounter}`,
        email: `integration-${runId}-${userCounter}@example.invalid`,
        password: "integration-test-only-hash",
        role: "user",
        profiles,
        watchlist
    });
};

const tokenFor = userId => jwt.sign(
    { id: String(userId), jti: randomUUID() },
    TEST_JWT_SECRET,
    { expiresIn: "1h" }
);

const request = (userId, method, path, body) => fetch(`${baseUrl}${path}`, {
    method,
    headers: {
        cookie: `token=${tokenFor(userId)}`,
        ...(body === undefined ? {} : { "content-type": "application/json" })
    },
    ...(body === undefined ? {} : { body: JSON.stringify(body) })
});

const rawUser = userId => User.collection.findOne({ _id: userId });

const jsonSnapshot = async userId =>
    JSON.parse(JSON.stringify(await rawUser(userId)));

const movie = id => ({
    id,
    title: `Integration test movie ${String(id)}`
});

before(async () => {
    try {
        await mongoose.connect(mongoTestUri, {
            serverSelectionTimeoutMS: 10000
        });
    } catch {
        throw new Error(
            "MongoDB integration tests could not connect to the verified test database."
        );
    }

    connectedDatabaseName = mongoose.connection.db?.databaseName;
    if (connectedDatabaseName !== EXPECTED_DATABASE) {
        await mongoose.disconnect();
        throw new Error(
            "MongoDB integration tests stopped because the connected database did not match the approved test database."
        );
    }

    const app = express();
    app.use(cookieParser());
    app.use(express.json());
    app.use(createProfileRouter({ authenticateUser, UserModel: User }));
    app.use(createWatchlistRouter({ authenticateUser, UserModel: User }));

    server = app.listen(0, "127.0.0.1");
    await new Promise((resolve, reject) => {
        server.once("listening", resolve);
        server.once("error", reject);
    });
    baseUrl = `http://127.0.0.1:${server.address().port}`;
});

after(async () => {
    if (server) {
        await new Promise((resolve, reject) => {
            server.close(error => error ? reject(error) : resolve());
        });
    }

    try {
        if (createdUserIds.length && mongoose.connection.readyState === 1) {
            await User.deleteMany({ _id: { $in: createdUserIds } });
        }
    } finally {
        if (mongoose.connection.readyState !== 0) {
            await mongoose.disconnect();
        }
    }
});

describe("real MongoDB profile and watchlist route integration", {
    concurrency: false
}, () => {
    it("connects only to the independently verified test database", () => {
        assert.equal(connectedDatabaseName, EXPECTED_DATABASE);
    });

    it("creates a profile and persists Mongoose-cast profile data", async () => {
        const user = await createUser();
        const response = await request(user._id, "POST", "/api/profiles/add", {
            name: "  Kids  ",
            image: "kids-poster.jpg"
        });

        assert.equal(response.status, 200);
        assert.deepEqual(await response.json().then(body => ({
            message: body.message,
            profileCount: body.profiles.length
        })), {
            message: "Profile added",
            profileCount: 1
        });

        const saved = await User.findById(user._id).lean();
        assert.equal(saved.profiles[0].name, "Kids");
        assert.equal(saved.profiles[0].image, "kids-poster.jpg");
        assert.ok(saved.profiles[0]._id instanceof mongoose.Types.ObjectId);
    });

    it("rejects invalid profile data without changing the user document", async () => {
        const user = await createUser({
            profiles: [{ name: "Existing", watchlist: [] }]
        });
        const beforeState = await jsonSnapshot(user._id);
        const response = await request(user._id, "POST", "/api/profiles/add", {
            name: { $ne: null }
        });

        assert.equal(response.status, 400);
        assert.deepEqual(await jsonSnapshot(user._id), beforeState);
    });

    it("enforces the four-profile maximum with a real $exists query", async () => {
        const user = await createUser({
            profiles: Array.from({ length: 4 }, (_value, index) => ({
                name: `Profile ${index + 1}`,
                watchlist: []
            }))
        });
        const response = await request(user._id, "POST", "/api/profiles/add", {
            name: "Over the limit"
        });

        assert.equal(response.status, 409);
        assert.equal((await User.findById(user._id).lean()).profiles.length, 4);
    });

    it("deletes only the selected profile using the cast ObjectId filter", async () => {
        const user = await createUser({
            profiles: [
                { name: "Keep", watchlist: [] },
                { name: "Delete", watchlist: [] }
            ]
        });
        const before = await User.findById(user._id).lean();
        const keepId = before.profiles[0]._id.toString();
        const deleteId = before.profiles[1]._id.toString();
        const response = await request(user._id, "POST", "/api/profiles/delete", {
            profileId: deleteId
        });

        assert.equal(response.status, 200);
        const afterDelete = await User.findById(user._id).lean();
        assert.deepEqual(afterDelete.profiles.map(profile => profile._id.toString()), [keepId]);
        assert.equal(afterDelete.profiles.some(profile => profile._id.toString() === deleteId), false);
    });

    it("prevents one user from reading or modifying another user's profile watchlist", async () => {
        const owner = await createUser({
            profiles: [{ name: "Owner profile", watchlist: [movie(101)] }],
            watchlist: [movie(102)]
        });
        const other = await createUser({
            profiles: [{ name: "Other profile", watchlist: [movie(201)] }],
            watchlist: [movie(202)]
        });
        const ownerProfileId = (await User.findById(owner._id).lean()).profiles[0]._id;
        const otherProfileId = (await User.findById(other._id).lean()).profiles[0]._id;
        const beforeOwner = await jsonSnapshot(owner._id);
        const beforeOther = await jsonSnapshot(other._id);

        const read = await request(
            owner._id,
            "GET",
            `/api/watchlist?profileId=${otherProfileId}`
        );
        const deleteProfile = await request(owner._id, "POST", "/api/profiles/delete", {
            profileId: otherProfileId.toString()
        });
        const addToOtherProfile = await request(owner._id, "POST", "/api/watchlist/add", {
            movie: movie(301),
            profileId: otherProfileId.toString()
        });
        const removeFromOtherProfile = await request(owner._id, "POST", "/api/watchlist/remove", {
            movieId: 201,
            profileId: otherProfileId.toString()
        });

        assert.equal(read.status, 404);
        assert.equal(deleteProfile.status, 404);
        assert.equal(addToOtherProfile.status, 404);
        assert.equal(removeFromOtherProfile.status, 404);
        assert.deepEqual(await jsonSnapshot(owner._id), beforeOwner);
        assert.deepEqual(await jsonSnapshot(other._id), beforeOther);
        assert.notEqual(ownerProfileId.toString(), otherProfileId.toString());
    });

    it("adds a movie, rejects its duplicate, and removes it from the legacy watchlist", async () => {
        const user = await createUser();
        const add = await request(user._id, "POST", "/api/watchlist/add", {
            movie: movie(401)
        });
        const duplicate = await request(user._id, "POST", "/api/watchlist/add", {
            movie: movie("401")
        });

        assert.equal(add.status, 200);
        assert.deepEqual(await add.json(), { message: "Added to watchlist" });
        assert.equal(duplicate.status, 200);
        assert.deepEqual(await duplicate.json(), {
            message: "Movie already in watchlist"
        });
        assert.equal((await rawUser(user._id)).watchlist.length, 1);

        const remove = await request(user._id, "POST", "/api/watchlist/remove", {
            movieId: 401,
            profileId: null
        });
        assert.equal(remove.status, 200);
        assert.deepEqual(await remove.json(), { message: "Removed from watchlist" });
        assert.deepEqual((await rawUser(user._id)).watchlist, []);
    });

    it("uses the positional update for one profile without changing another profile", async () => {
        const user = await createUser({
            profiles: [
                { name: "First", watchlist: [] },
                { name: "Second", watchlist: [] }
            ]
        });
        const profiles = (await User.findById(user._id).lean()).profiles;
        const firstId = profiles[0]._id.toString();
        const response = await request(user._id, "POST", "/api/watchlist/add", {
            movie: movie(501),
            profileId: firstId
        });

        assert.equal(response.status, 200);
        const savedProfiles = (await User.findById(user._id).lean()).profiles;
        assert.deepEqual(savedProfiles[0].watchlist, [movie(501)]);
        assert.deepEqual(savedProfiles[1].watchlist, []);
    });

    it("rejects malformed movie data without changing the stored watchlist", async () => {
        const user = await createUser({ watchlist: [movie(601)] });
        const beforeState = await jsonSnapshot(user._id);
        const response = await request(user._id, "POST", "/api/watchlist/add", {
            movie: { id: { $gt: 0 }, title: "Malformed" }
        });

        assert.equal(response.status, 400);
        assert.deepEqual(await jsonSnapshot(user._id), beforeState);
    });

    it("initializes missing and null legacy/profile watchlists using real $exists filters", async () => {
        for (const fieldState of ["missing", "null"]) {
            for (const target of ["legacy", "profile"]) {
                const user = await createUser({
                    profiles: target === "profile"
                        ? [{ name: "Profile target", watchlist: [] }]
                        : []
                });
                const profileId = target === "profile"
                    ? (await User.findById(user._id).lean()).profiles[0]._id.toString()
                    : null;
                const path = target === "profile"
                    ? "profiles.0.watchlist"
                    : "watchlist";

                if (fieldState === "missing") {
                    await User.collection.updateOne(
                        { _id: user._id },
                        { $unset: { [path]: "" } }
                    );
                } else {
                    await User.collection.updateOne(
                        { _id: user._id },
                        { $set: { [path]: null } }
                    );
                }

                const beforeRaw = await rawUser(user._id);
                if (target === "legacy") {
                    assert.equal(
                        Object.prototype.hasOwnProperty.call(beforeRaw, "watchlist"),
                        fieldState !== "missing"
                    );
                    if (fieldState === "null") {
                        assert.equal(beforeRaw.watchlist, null);
                    }
                } else {
                    const beforeProfile = beforeRaw.profiles[0];
                    assert.equal(
                        Object.prototype.hasOwnProperty.call(beforeProfile, "watchlist"),
                        fieldState !== "missing"
                    );
                    if (fieldState === "null") {
                        assert.equal(beforeProfile.watchlist, null);
                    }
                }

                const response = await request(user._id, "POST", "/api/watchlist/add", {
                    movie: movie(701),
                    ...(profileId ? { profileId } : {})
                });
                assert.equal(response.status, 200);

                const afterRaw = await rawUser(user._id);
                const savedWatchlist = target === "profile"
                    ? afterRaw.profiles[0].watchlist
                    : afterRaw.watchlist;
                assert.deepEqual(savedWatchlist, [movie(701)]);
            }
        }
    });

    it("enforces the 100-movie limit against the real collection", async () => {
        const user = await createUser({
            watchlist: Array.from({ length: 100 }, (_value, index) => movie(index + 1))
        });
        const response = await request(user._id, "POST", "/api/watchlist/add", {
            movie: movie(1001)
        });

        assert.equal(response.status, 409);
        assert.deepEqual(await response.json(), { message: "Watchlist limit reached" });
        assert.equal((await rawUser(user._id)).watchlist.length, 100);
    });

    it("uses atomic $not/$elemMatch/$in matching to prevent concurrent duplicates", async () => {
        const user = await createUser();
        requestBarrier = createBarrier(2);
        let responses;
        try {
            responses = await Promise.all([
                request(user._id, "POST", "/api/watchlist/add", {
                    movie: movie(1101)
                }),
                request(user._id, "POST", "/api/watchlist/add", {
                    movie: movie("1101")
                })
            ]);
        } finally {
            requestBarrier = null;
        }

        assert.deepEqual(responses.map(response => response.status), [200, 200]);
        const bodies = await Promise.all(responses.map(response => response.json()));
        assert.deepEqual(
            bodies.map(body => body.message).sort(),
            ["Added to watchlist", "Movie already in watchlist"].sort()
        );
        assert.equal((await rawUser(user._id)).watchlist.length, 1);
    });

    it("uses atomic $exists limits to prevent concurrent additions exceeding 100", async () => {
        const user = await createUser({
            watchlist: Array.from({ length: 99 }, (_value, index) => movie(index + 1))
        });
        requestBarrier = createBarrier(2);
        let responses;
        try {
            responses = await Promise.all([
                request(user._id, "POST", "/api/watchlist/add", {
                    movie: movie(1201)
                }),
                request(user._id, "POST", "/api/watchlist/add", {
                    movie: movie(1202)
                })
            ]);
        } finally {
            requestBarrier = null;
        }

        assert.deepEqual(responses.map(response => response.status).sort(), [200, 409]);
        const savedWatchlist = (await rawUser(user._id)).watchlist;
        assert.equal(savedWatchlist.length, 100);
        assert.equal(savedWatchlist.filter(item => [1201, 1202].includes(item.id)).length, 1);
    });
});
