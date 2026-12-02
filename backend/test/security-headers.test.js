import assert from "node:assert/strict";
import { createServer, request as httpRequest } from "node:http";
import test from "node:test";
import express from "express";
import createSecurityHeadersMiddleware from "../security-headers.js";

function request(server) {
    const address = server.address();
    return new Promise((resolve, reject) => {
        const req = httpRequest({
            host: "127.0.0.1",
            port: address.port,
            path: "/",
            method: "GET"
        }, (res) => {
            res.resume();
            res.on("end", () => resolve(res.headers));
        });
        req.on("error", reject);
        req.end();
    });
}

async function withSecurityHeaders(nodeEnv, run) {
    const app = express();
    app.use(createSecurityHeadersMiddleware({ nodeEnv }));
    app.get("/", (req, res) => res.status(200).send("ok"));

    const server = createServer(app);
    await new Promise((resolve, reject) => {
        server.once("error", reject);
        server.listen(0, "127.0.0.1", resolve);
    });

    try {
        await run(server);
    } finally {
        await new Promise((resolve, reject) => {
            server.close((error) => error ? reject(error) : resolve());
        });
    }
}

test("Helmet security headers", async (t) => {
    await t.test("keeps default security headers and HSTS in production", async () => {
        await withSecurityHeaders("production", async (server) => {
            const headers = await request(server);

            assert.match(headers["content-security-policy"], /default-src 'self'/);
            assert.match(
                headers["content-security-policy"],
                /img-src 'self' data: https:\/\/image\.tmdb\.org https:\/\/placehold\.co/
            );
            assert.match(headers["content-security-policy"], /script-src 'self'/);
            assert.match(headers["content-security-policy"], /object-src 'none'/);
            assert.doesNotMatch(headers["content-security-policy"], /img-src[^;]*\*/);
            assert.equal(headers["strict-transport-security"], "max-age=31536000; includeSubDomains");
            assert.equal(headers["x-content-type-options"], "nosniff");
            assert.equal(headers["x-frame-options"], "SAMEORIGIN");
            assert.equal(headers["referrer-policy"], "no-referrer");
        });
    });

    await t.test("keeps other defaults but omits HSTS outside production", async () => {
        await withSecurityHeaders("development", async (server) => {
            const headers = await request(server);

            assert.match(headers["content-security-policy"], /default-src 'self'/);
            assert.equal(headers["strict-transport-security"], undefined);
            assert.equal(headers["x-content-type-options"], "nosniff");
            assert.equal(headers["x-frame-options"], "SAMEORIGIN");
            assert.equal(headers["referrer-policy"], "no-referrer");
        });
    });
});
