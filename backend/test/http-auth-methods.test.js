import assert from "node:assert/strict";
import { after, before, describe, it } from "node:test";
import cookieParser from "cookie-parser";
import express from "express";
import jwt from "jsonwebtoken";
import createContactsRouter from "../routes/contacts.routes.js";
import createProfileRouter from "../routes/profile.routes.js";
import createUserRouter from "../routes/user.routes.js";
import createWatchlistRouter from "../routes/watchlist.routes.js";
import {
    createAuthenticateUser,
    requireAdmin
} from "../middleware/auth.middleware.js";

const JWT_SECRET = "test-only-secret-for-route-auth-tests";
const now = Math.floor(Date.now() / 1000);
const profileAId = "507f191e810c19729de860ea";
const profileBId = "507f191e810c19729de860eb";

const clone = value => JSON.parse(JSON.stringify(value));

const initialUsers = {
    "user-a": {
        _id: "user-a",
        username: "test-user-a",
        email: "user-a@example.invalid",
        password: "test-hash-a",
        role: "user",
        watchlist: [{ id: 101, title: "User A movie" }],
        profiles: [{
            _id: profileAId,
            name: "A profile",
            image: "a.png",
            watchlist: [{ id: 102, title: "A profile movie" }]
        }]
    },
    "user-b": {
        _id: "user-b",
        username: "test-user-b",
        email: "user-b@example.invalid",
        password: "test-hash-b",
        role: "user",
        watchlist: [{ id: 201, title: "User B movie" }],
        profiles: [{
            _id: profileBId,
            name: "B profile",
            image: "b.png",
            watchlist: [{ id: 202, title: "B profile movie" }]
        }]
    },
    "admin-user": {
        _id: "admin-user",
        username: "test-admin",
        email: "admin@example.invalid",
        password: "test-admin-hash",
        role: "admin",
        watchlist: [],
        profiles: []
    }
};

const makeToken = (id, jti, exp = now + 3600) =>
    jwt.sign({ id, jti, exp }, JWT_SECRET);

const tokenFor = id => makeToken(id, `jti-${id}`);

function createHarness() {
    const users = clone(initialUsers);
    const revokedJtis = new Set(["revoked-jti"]);
    const counters = {
        findById: 0,
        profileUpdates: 0,
        contactFind: 0,
        userSaves: 0
    };
    const UserModel = {
        findById(id) {
            counters.findById += 1;
            return {
                async select(projection) {
                    assert.equal(projection, "-password");
                    const stored = users[String(id)];
                    if (!stored) {
                        return null;
                    }

                    const user = clone(stored);
                    user.markModified = () => {};
                    user.save = async function save() {
                        counters.userSaves += 1;
                        users[String(id)] = {
                            ...this,
                            markModified: undefined,
                            save: undefined
                        };
                    };
                    return user;
                }
            };
        },
        async findOneAndUpdate(filter, update) {
            counters.profileUpdates += 1;
            const user = users[String(filter._id)];
            if (!user || !filter["profiles._id"]) {
                return null;
            }

            const targetId = String(filter["profiles._id"]);
            const index = user.profiles.findIndex(
                profile => String(profile._id) === targetId
            );
            if (index === -1) {
                return null;
            }

            assert.ok(update.$pull?.profiles?._id);
            user.profiles.splice(index, 1);
            return clone(user);
        }
    };
    const RevokedTokenModel = {
        async exists({ jti }) {
            return revokedJtis.has(jti) ? { jti } : null;
        }
    };
    const contacts = [{
        _id: "contact-test-1",
        name: "Test Sender",
        email: "sender@example.invalid",
        subject: "Test subject",
        message: "Synthetic test message",
        status: "unread",
        createdAt: "2026-01-01T00:00:00.000Z"
    }];
    const ContactModel = {
        find() {
            counters.contactFind += 1;
            return {
                sort(sortSpec) {
                    assert.deepEqual(sortSpec, { createdAt: -1 });
                    return this;
                },
                async lean() {
                    return clone(contacts);
                }
            };
        }
    };
    const authenticateUser = createAuthenticateUser({
        UserModel,
        RevokedTokenModel,
        jwtSecret: () => JWT_SECRET
    });

    const app = express();
    app.use(cookieParser());
    app.use(express.json());
    app.use(createUserRouter({ authenticateUser }));
    app.use(createWatchlistRouter({ authenticateUser, UserModel }));
    app.use(createProfileRouter({ authenticateUser, UserModel }));
    app.use(createContactsRouter({
        authenticateUser,
        requireAdmin,
        ContactModel
    }));

    const server = app.listen(0, "127.0.0.1");

    return new Promise((resolve, reject) => {
        server.once("error", reject);
        server.once("listening", () => {
            const address = server.address();
            resolve({
                users,
                counters,
                revokedJtis,
                async request(method, path, { token, body } = {}) {
                    const headers = {};
                    if (token) {
                        headers.Cookie = `token=${token}`;
                    }
                    if (body !== undefined) {
                        headers["Content-Type"] = "application/json";
                    }

                    const response = await fetch(
                        `http://127.0.0.1:${address.port}${path}`,
                        {
                            method,
                            headers,
                            ...(body === undefined
                                ? {}
                                : { body: JSON.stringify(body) })
                        }
                    );
                    const text = await response.text();
                    let parsedBody = text;
                    try {
                        parsedBody = JSON.parse(text);
                    } catch {
                        // Express's default not-found response is HTML.
                    }
                    return { status: response.status, body: parsedBody };
                },
                async close() {
                    await new Promise((closeResolve, closeReject) => {
                        server.close(error =>
                            error ? closeReject(error) : closeResolve()
                        );
                    });
                }
            });
        });
    });
}

describe("HTTP authentication, authorization, and method regressions", {
    concurrency: false
}, () => {
    let harness;

    before(async () => {
        harness = await createHarness();
    });

    after(async () => {
        if (harness) {
            await harness.close();
        }
    });

    it("rejects a missing authentication cookie with 401", async () => {
        const result = await harness.request("GET", "/api/fetch-user");
        assert.equal(result.status, 401);
        assert.deepEqual(result.body, { message: "Authentication required" });
    });

    it("rejects an invalid JWT with 401", async () => {
        const result = await harness.request("GET", "/api/fetch-user", {
            token: "not-a-valid-jwt"
        });
        assert.equal(result.status, 401);
        assert.deepEqual(result.body, {
            message: "Invalid or expired authentication token"
        });
    });

    it("rejects an expired JWT with 401", async () => {
        const result = await harness.request("GET", "/api/fetch-user", {
            token: makeToken("user-a", "expired-jti", now - 60)
        });
        assert.equal(result.status, 401);
        assert.deepEqual(result.body, {
            message: "Invalid or expired authentication token"
        });
    });

    it("rejects a revoked JWT with 401", async () => {
        const result = await harness.request("GET", "/api/fetch-user", {
            token: makeToken("user-a", "revoked-jti")
        });
        assert.equal(result.status, 401);
        assert.deepEqual(result.body, {
            message: "Invalid or expired authentication token"
        });
    });

    it("allows a valid user JWT and excludes password and profile watchlists", async () => {
        const result = await harness.request("GET", "/api/fetch-user", {
            token: tokenFor("user-a")
        });

        assert.equal(result.status, 200);
        assert.equal(result.body.user._id, "user-a");
        assert.equal(result.body.user.profiles[0]._id, profileAId);
        assert.equal("password" in result.body.user, false);
        assert.equal("watchlist" in result.body.user.profiles[0], false);
        assert.equal("password" in harness.users["user-a"], true);
    });

    it("requires authentication and admin role for contacts", async () => {
        const anonymous = await harness.request("GET", "/api/contacts");
        assert.equal(anonymous.status, 401);
        assert.equal(harness.counters.contactFind, 0);

        const normalUser = await harness.request("GET", "/api/contacts", {
            token: tokenFor("user-a")
        });
        assert.equal(normalUser.status, 403);
        assert.equal(harness.counters.contactFind, 0);

        const admin = await harness.request("GET", "/api/contacts", {
            token: tokenFor("admin-user")
        });
        assert.equal(admin.status, 200);
        assert.equal(harness.counters.contactFind, 1);
        assert.deepEqual(admin.body[0], {
            _id: "contact-test-1",
            name: "Test Sender",
            email: "sender@example.invalid",
            subject: "Test subject",
            message: "Synthetic test message",
            status: "unread",
            createdAt: "2026-01-01T00:00:00.000Z"
        });
        for (const field of ["password", "passwordHash", "token", "jwt", "apiKey"]) {
            assert.equal(field in admin.body[0], false);
        }
    });

    it("does not expose another account's profiles or watchlist by changing profileId", async () => {
        const fetchUser = await harness.request("GET", "/api/fetch-user", {
            token: tokenFor("user-a")
        });
        assert.equal(fetchUser.status, 200);
        assert.equal(
            fetchUser.body.user.profiles.some(profile => profile._id === profileBId),
            false
        );

        const watchlist = await harness.request(
            "GET",
            `/api/watchlist?profileId=${profileBId}`,
            { token: tokenFor("user-a") }
        );
        assert.equal(watchlist.status, 404);
        assert.deepEqual(watchlist.body, { message: "Profile not found" });
        assert.equal(
            JSON.stringify(watchlist.body).includes("User B profile movie"),
            false
        );
    });

    it("does not delete another account's profile or modify either account", async () => {
        const beforeA = clone(harness.users["user-a"]);
        const beforeB = clone(harness.users["user-b"]);
        const result = await harness.request(
            "POST",
            "/api/profiles/delete",
            {
                token: tokenFor("user-a"),
                body: { profileId: profileBId }
            }
        );

        assert.equal(result.status, 404);
        assert.deepEqual(result.body, { message: "Profile not found" });
        assert.deepEqual(harness.users["user-a"], beforeA);
        assert.deepEqual(harness.users["user-b"], beforeB);
        assert.equal(harness.counters.profileUpdates, 1);
    });

    it("does not remove entries from another account's profile watchlist", async () => {
        const beforeA = clone(harness.users["user-a"]);
        const beforeB = clone(harness.users["user-b"]);
        const result = await harness.request(
            "POST",
            "/api/watchlist/remove",
            {
                token: tokenFor("user-a"),
                body: { movieId: 202, profileId: profileBId }
            }
        );

        assert.equal(result.status, 404);
        assert.deepEqual(result.body, { message: "Profile not found" });
        assert.deepEqual(harness.users["user-a"], beforeA);
        assert.deepEqual(harness.users["user-b"], beforeB);
        assert.equal(harness.counters.userSaves, 0);
    });

    it("returns 404 for unsupported methods without invoking route middleware or handlers", async () => {
        const before = { ...harness.counters };

        const put = await harness.request("PUT", "/api/fetch-user", {
            token: tokenFor("user-a")
        });
        const patch = await harness.request("PATCH", "/api/watchlist", {
            token: tokenFor("user-a")
        });
        const remove = await harness.request("DELETE", "/api/profiles/delete", {
            token: tokenFor("user-a"),
            body: { profileId: profileAId }
        });

        assert.equal(put.status, 404);
        assert.equal(patch.status, 404);
        assert.equal(remove.status, 404);
        assert.deepEqual(harness.counters, before);
    });
});
