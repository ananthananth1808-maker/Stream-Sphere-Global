import assert from "node:assert/strict";
import { createServer, request as httpRequest } from "node:http";
import test from "node:test";
import express from "express";
import { corsErrorHandler, createCorsMiddleware } from "../cors-policy.js";

function request(server, { method = "GET", headers = {} } = {}) {
    const address = server.address();
    return new Promise((resolve, reject) => {
        const req = httpRequest({
            host: "127.0.0.1",
            port: address.port,
            path: "/probe",
            method,
            headers
        }, (res) => {
            let body = "";
            res.setEncoding("utf8");
            res.on("data", (chunk) => {
                body += chunk;
            });
            res.on("end", () => {
                resolve({ status: res.statusCode, headers: res.headers, body });
            });
        });
        req.on("error", reject);
        req.end();
    });
}

async function withTestServer(options, run) {
    const app = express();
    app.use(createCorsMiddleware(options));
    app.use(corsErrorHandler);
    app.get("/probe", (req, res) => res.status(200).json({ ok: true }));
    app.post("/probe", (req, res) => res.status(200).json({ ok: true }));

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

test("CORS policy", async (t) => {
    await t.test("allows the configured frontend origin with credentials", async () => {
        await withTestServer({
            clientUrl: "https://frontend.example",
            nodeEnv: "production"
        }, async (server) => {
            const response = await request(server, {
                headers: { Origin: "https://frontend.example" }
            });

            assert.equal(response.status, 200);
            assert.equal(response.headers["access-control-allow-origin"], "https://frontend.example");
            assert.equal(response.headers["access-control-allow-credentials"], "true");
        });
    });

    await t.test("allows localhost origins only in development", async () => {
        await withTestServer({
            clientUrl: "https://frontend.example",
            nodeEnv: "development"
        }, async (server) => {
            const response = await request(server, {
                headers: { Origin: "http://localhost:5174" }
            });
            assert.equal(response.status, 200);
            assert.equal(response.headers["access-control-allow-origin"], "http://localhost:5174");
        });

        await withTestServer({
            clientUrl: "https://frontend.example",
            nodeEnv: "production"
        }, async (server) => {
            const response = await request(server, {
                headers: { Origin: "http://localhost:5174" }
            });
            assert.equal(response.status, 403);
            assert.deepEqual(JSON.parse(response.body), { message: "Origin not allowed" });
        });
    });

    await t.test("keeps requests without an Origin header working", async () => {
        await withTestServer({
            clientUrl: "https://frontend.example",
            nodeEnv: "production"
        }, async (server) => {
            const response = await request(server);
            assert.equal(response.status, 200);
        });
    });

    await t.test("answers preflight with only the required methods and header", async () => {
        await withTestServer({
            clientUrl: "https://frontend.example",
            nodeEnv: "production"
        }, async (server) => {
            const response = await request(server, {
                method: "OPTIONS",
                headers: {
                    Origin: "https://frontend.example",
                    "Access-Control-Request-Method": "POST",
                    "Access-Control-Request-Headers": "Content-Type"
                }
            });

            assert.equal(response.status, 204);
            assert.equal(response.headers["access-control-allow-credentials"], "true");
            assert.equal(response.headers["access-control-allow-headers"], "Content-Type");
            assert.match(response.headers["access-control-allow-methods"], /\bGET\b/);
            assert.match(response.headers["access-control-allow-methods"], /\bPOST\b/);
            assert.doesNotMatch(response.headers["access-control-allow-methods"], /\bPUT\b/);
        });
    });

    await t.test("does not allow unconfigured request headers", async () => {
        await withTestServer({
            clientUrl: "https://frontend.example",
            nodeEnv: "production"
        }, async (server) => {
            const response = await request(server, {
                method: "OPTIONS",
                headers: {
                    Origin: "https://frontend.example",
                    "Access-Control-Request-Method": "POST",
                    "Access-Control-Request-Headers": "X-Custom-Header"
                }
            });

            assert.equal(response.status, 204);
            assert.equal(response.headers["access-control-allow-headers"], "Content-Type");
            assert.doesNotMatch(response.headers["access-control-allow-headers"], /X-Custom-Header/i);
        });
    });

    await t.test("rejects untrusted origins with a generic response", async () => {
        await withTestServer({
            clientUrl: "https://frontend.example",
            nodeEnv: "production"
        }, async (server) => {
            const response = await request(server, {
                headers: { Origin: "https://untrusted.example" }
            });

            assert.equal(response.status, 403);
            assert.deepEqual(JSON.parse(response.body), { message: "Origin not allowed" });
            assert.equal(response.body.includes("Not allowed by CORS"), false);
            assert.equal(response.headers["access-control-allow-origin"], undefined);
            assert.equal(response.headers["access-control-allow-credentials"], undefined);
        });
    });
});
