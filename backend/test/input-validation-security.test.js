import assert from "node:assert/strict";
import { after, before, describe, it } from "node:test";
import express from "express";
import createAuthRouter from "../routes/auth.routes.js";
import createContactSubmissionRouter from "../routes/contact-submission.routes.js";
import createProfileRouter from "../routes/profile.routes.js";
import createWatchlistRouter from "../routes/watchlist.routes.js";

const userId = "test-user";
const maliciousValue = { $ne: null };
const requests = {
    userLookups: [],
    userCreates: [],
    profileUpdates: [],
    watchlistUpdates: [],
    contactConstructions: 0,
    contactSaves: 0
};

const UserModel = {
    async findOne(filter) {
        requests.userLookups.push(filter);
        return null;
    },
    async create(user) {
        requests.userCreates.push(user);
        return user;
    },
    async findOneAndUpdate(filter, update, options) {
        requests.profileUpdates.push({ filter, update, options });
        requests.watchlistUpdates.push({ filter, update, options });
        return null;
    }
};

class ContactModel {
    constructor(data) {
        requests.contactConstructions += 1;
        this.data = data;
    }

    async save() {
        requests.contactSaves += 1;
    }
}

const app = express();
app.use(express.json());
app.use(createAuthRouter({
    UserModel,
    signupLimiter: (_req, _res, next) => next(),
    loginLimiter: (_req, _res, next) => next(),
    jwtSecret: () => "test-only-secret",
    nodeEnv: () => "test"
}));
app.use(createContactSubmissionRouter({
    ContactModel,
    contactLimiter: (_req, _res, next) => next()
}));
app.use(createProfileRouter({
    authenticateUser(req, _res, next) {
        req.user = { _id: userId, profiles: [], watchlist: [] };
        next();
    },
    UserModel
}));
app.use(createWatchlistRouter({
    authenticateUser(req, _res, next) {
        req.user = {
            _id: userId,
            profiles: [],
            watchlist: [],
            markModified() {},
            async save() {
                requests.watchlistUpdates.push({ saved: true });
            }
        };
        next();
    },
    UserModel
}));

let server;
let baseUrl;

before(async () => {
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
});

const postJson = async (path, body) => fetch(`${baseUrl}${path}`, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify(body)
});

describe("input validation and NoSQL-injection regressions", { concurrency: false }, () => {
    it("rejects operator-shaped signup string fields before database access", async () => {
        for (const field of ["username", "email", "password"]) {
            const body = {
                username: "test-user",
                email: "test@example.com",
                password: "valid-password"
            };
            body[field] = maliciousValue;

            const response = await postJson("/api/signup", body);

            assert.equal(response.status, 400, `${field} should be rejected`);
        }

        assert.equal(requests.userLookups.length, 0);
        assert.equal(requests.userCreates.length, 0);
    });

    it("rejects operator-shaped login identifiers and password before database access", async () => {
        for (const field of ["email", "username", "password"]) {
            const body = { [field]: maliciousValue };
            if (field !== "password") {
                body.password = "valid-password";
            }

            const response = await postJson("/api/login", body);
            assert.equal(response.status, 400, `${field} should be rejected`);
        }

        assert.equal(requests.userLookups.length, 0);
    });

    it("rejects object and array values in every contact field without constructing or saving a contact", async () => {
        const fields = ["name", "email", "subject", "message"];

        for (const field of fields) {
            for (const invalidValue of [maliciousValue, ["unexpected"]]) {
                const body = {
                    name: "Test Name",
                    email: "test@example.com",
                    subject: "Test subject",
                    message: "Test message"
                };
                body[field] = invalidValue;

                const response = await postJson("/api/contact", body);
                assert.equal(response.status, 400, `${field} should reject non-string values`);
            }
        }

        assert.equal(requests.contactConstructions, 0);
        assert.equal(requests.contactSaves, 0);
    });

    it("rejects malformed profile bodies, names, and IDs before database updates", async () => {
        const invalidAddBodies = [
            [],
            { name: maliciousValue },
            { name: ["unexpected"] },
            { name: "   " },
            { name: "Valid name", image: maliciousValue }
        ];

        for (const body of invalidAddBodies) {
            const response = await postJson("/api/profiles/add", body);
            assert.equal(response.status, 400);
        }

        for (const body of [
            [],
            { profileId: maliciousValue },
            { profileId: ["507f1f77bcf86cd799439011"] },
            { profileId: "not-an-object-id" }
        ]) {
            const response = await postJson("/api/profiles/delete", body);
            assert.equal(response.status, 400);
        }

        assert.equal(requests.profileUpdates.length, 0);
    });

    it("safely handles non-string watchlist profileId query values without database access", async () => {
        const response = await fetch(
            `${baseUrl}/api/watchlist?profileId=first&profileId=second`
        );

        assert.equal(response.status, 404);
        assert.deepEqual(await response.json(), { message: "Profile not found" });
        assert.equal(requests.watchlistUpdates.length, 0);
    });

    it("rejects malformed movie IDs and movie shapes without database updates", async () => {
        for (const movie of [
            { id: maliciousValue },
            { id: ["123"] },
            { id: "1.5" },
            { id: "" },
            ["123"]
        ]) {
            const response = await postJson("/api/watchlist/add", { movie });
            assert.equal(response.status, 400);
        }

        assert.equal(requests.watchlistUpdates.length, 0);
        assert.equal(requests.profileUpdates.length, 0);
    });

    it("keeps attacker-shaped movie properties inside the fixed watchlist update value", async () => {
        const captured = [];
        UserModel.findOneAndUpdate = async (filter, update, options) => {
            captured.push({ filter, update, options });
            return { _id: userId };
        };
        const movie = {
            id: 123,
            title: "Test movie",
            $set: { role: "admin" },
            $where: "malicious expression"
        };

        const response = await postJson("/api/watchlist/add", { movie });

        assert.equal(response.status, 200);
        assert.deepEqual(
            Object.keys(captured[0].filter).sort(),
            ["_id", "watchlist", "watchlist.99"]
        );
        assert.equal(captured[0].filter._id, userId);
        assert.deepEqual(Object.keys(captured[0].update), ["$push"]);
        assert.deepEqual(captured[0].update.$push.watchlist, movie);
        assert.deepEqual(captured[0].options, { new: true, runValidators: true });
    });
});
