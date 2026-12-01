import assert from "node:assert/strict";
import { after, before, describe, it } from "node:test";
import express from "express";
import mongoose from "mongoose";
import createProfileRouter from "../routes/profile.routes.js";

const userId = new mongoose.Types.ObjectId("507f1f77bcf86cd799439011");
const profileId = "507f191e810c19729de860ea";

describe("profile routes database failures", { concurrency: false }, () => {
    let server;
    let baseUrl;
    let testUserModel;

    before(async () => {
        const app = express();
        app.use(express.json());
        testUserModel = {
            async findOneAndUpdate() {
                throw new Error("No test database operation should run");
            }
        };
        app.use(createProfileRouter({
            authenticateUser(req, _res, next) {
                req.user = { _id: userId };
                next();
            },
            UserModel: testUserModel
        }));

        server = app.listen(0, "127.0.0.1");
        await new Promise((resolve, reject) => {
            server.once("listening", resolve);
            server.once("error", reject);
        });

        const address = server.address();
        baseUrl = `http://127.0.0.1:${address.port}`;
    });

    after(async () => {
        if (server) {
            await new Promise((resolve, reject) => {
                server.close(error => error ? reject(error) : resolve());
            });
        }
    });

    it("returns a generic 500 and logs the add-route error", async t => {
        const databaseError = new Error("synthetic add database failure");
        const findOneAndUpdate = t.mock.method(
            testUserModel,
            "findOneAndUpdate",
            async () => {
                throw databaseError;
            }
        );
        const consoleError = t.mock.method(console, "error", () => {});

        const response = await fetch(`${baseUrl}/api/profiles/add`, {
            method: "POST",
            headers: { "content-type": "application/json" },
            body: JSON.stringify({ name: "  Test Profile  ", image: "test-image" })
        });

        assert.equal(response.status, 500);
        assert.deepEqual(await response.json(), { message: "Internal server error" });
        assert.equal(findOneAndUpdate.mock.callCount(), 1);
        assert.deepEqual(findOneAndUpdate.mock.calls[0].arguments, [
            {
                _id: userId,
                "profiles.3": { $exists: false }
            },
            { $push: { profiles: { name: "Test Profile", image: "test-image" } } },
            { new: true, runValidators: true }
        ]);
        assert.equal(consoleError.mock.callCount(), 1);
        assert.equal(consoleError.mock.calls[0].arguments[0], "Profile add error:");
        assert.equal(consoleError.mock.calls[0].arguments[1], databaseError);
    });

    it("returns a generic 500 and logs the delete-route error", async t => {
        const databaseError = new Error("synthetic delete database failure");
        const findOneAndUpdate = t.mock.method(
            testUserModel,
            "findOneAndUpdate",
            async () => {
                throw databaseError;
            }
        );
        const consoleError = t.mock.method(console, "error", () => {});

        const response = await fetch(`${baseUrl}/api/profiles/delete`, {
            method: "POST",
            headers: { "content-type": "application/json" },
            body: JSON.stringify({ profileId })
        });

        assert.equal(response.status, 500);
        assert.deepEqual(await response.json(), { message: "Internal server error" });
        assert.equal(findOneAndUpdate.mock.callCount(), 1);
        const id = new mongoose.Types.ObjectId(profileId);
        assert.deepEqual(findOneAndUpdate.mock.calls[0].arguments, [
            {
                _id: userId,
                "profiles._id": id
            },
            { $pull: { profiles: { _id: id } } },
            { new: true, runValidators: true }
        ]);
        assert.equal(consoleError.mock.callCount(), 1);
        assert.equal(consoleError.mock.calls[0].arguments[0], "Profile delete error:");
        assert.equal(consoleError.mock.calls[0].arguments[1], databaseError);
    });
});
