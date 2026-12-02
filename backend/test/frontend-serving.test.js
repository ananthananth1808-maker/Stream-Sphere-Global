import assert from "node:assert/strict";
import { createServer, request as httpRequest } from "node:http";
import { mkdtemp, mkdir, rm, writeFile } from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import express from "express";
import test from "node:test";
import { corsErrorHandler, createCorsMiddleware } from "../cors-policy.js";
import createContactSubmissionRouter from "../routes/contact-submission.routes.js";
import createFrontendRouter from "../frontend-serving.js";

function request(server, { method = "GET", path: requestPath, headers = {}, body } = {}) {
    const address = server.address();

    return new Promise((resolve, reject) => {
        const req = httpRequest({
            host: "127.0.0.1",
            port: address.port,
            path: requestPath,
            method,
            headers
        }, (res) => {
            let responseBody = "";
            res.setEncoding("utf8");
            res.on("data", (chunk) => {
                responseBody += chunk;
            });
            res.on("end", () => {
                resolve({
                    status: res.statusCode,
                    headers: res.headers,
                    body: responseBody
                });
            });
        });

        req.on("error", reject);
        if (body) {
            req.write(body);
        }
        req.end();
    });
}

test("production frontend routing", async (t) => {
    const distDir = await mkdtemp(path.join(os.tmpdir(), "stream-sphere-dist-"));
    const originalEmailUser = process.env.EMAIL_USER;
    const originalEmailPass = process.env.EMAIL_PASS;
    const hadEmailUser = Object.prototype.hasOwnProperty.call(process.env, "EMAIL_USER");
    const hadEmailPass = Object.prototype.hasOwnProperty.call(process.env, "EMAIL_PASS");
    const indexHtml = "<!doctype html><html><body>Stream Sphere test app</body></html>";
    const savedContacts = [];
    let server;

    try {
        await mkdir(path.join(distDir, "assets"), { recursive: true });
        await writeFile(path.join(distDir, "index.html"), indexHtml);
        await writeFile(path.join(distDir, "assets", "app.js"), "window.testAsset = true;");
        await writeFile(path.join(distDir, "assets", "app.css"), "body { color: white; }");

        delete process.env.EMAIL_USER;
        delete process.env.EMAIL_PASS;

        class FakeContactModel {
            constructor(values) {
                Object.assign(this, values);
            }

            async save() {
                savedContacts.push({
                    name: this.name,
                    email: this.email,
                    subject: this.subject,
                    message: this.message
                });
            }
        }

        const app = express();
        app.use("/api", createCorsMiddleware({
            clientUrl: "https://frontend.example",
            nodeEnv: "production"
        }));
        app.use("/api", corsErrorHandler);
        app.use(express.json());
        app.get("/api/probe", (req, res) => res.status(200).json({ ok: true }));
        app.use(createContactSubmissionRouter({
            ContactModel: FakeContactModel,
            contactLimiter: (req, res, next) => next()
        }));
        app.use(createFrontendRouter({ distDir }));

        server = createServer(app);
        await new Promise((resolve, reject) => {
            server.once("error", reject);
            server.listen(0, "127.0.0.1", resolve);
        });

        await t.test("serves every configured React Router route", async () => {
            const routes = [
                "/",
                "/movie/123",
                "/tv/123",
                "/movies",
                "/tvshows",
                "/new-popular",
                "/search",
                "/mylist",
                "/profiles",
                "/signin",
                "/signup",
                "/Ai-Recommendation",
                "/faq",
                "/help",
                "/privacy",
                "/terms",
                "/contact",
                "/admin/contacts",
                "/speedtest"
            ];

            for (const route of routes) {
                const response = await request(server, {
                    path: route,
                    headers: { Accept: "text/html" }
                });
                assert.equal(response.status, 200);
                assert.equal(response.body, indexHtml);
            }
        });

        await t.test("serves existing static assets", async () => {
            const existingAsset = await request(server, {
                path: "/assets/app.js",
                headers: {
                    Accept: "*/*",
                    Origin: "https://stream-sphere-qpdj.onrender.com"
                }
            });
            assert.equal(existingAsset.status, 200);
            assert.equal(existingAsset.body, "window.testAsset = true;");
            assert.match(existingAsset.headers["content-type"], /^text\/javascript\b/);

            const existingStylesheet = await request(server, {
                path: "/assets/app.css",
                headers: {
                    Accept: "text/css",
                    Origin: "https://stream-sphere-qpdj.onrender.com"
                }
            });
            assert.equal(existingStylesheet.status, 200);
            assert.equal(existingStylesheet.body, "body { color: white; }");
            assert.match(existingStylesheet.headers["content-type"], /^text\/css\b/);
        });

        await t.test("keeps CORS origin restrictions on API routes", async () => {
            const response = await request(server, {
                path: "/api/probe",
                headers: { Origin: "https://untrusted.example" }
            });
            assert.equal(response.status, 403);
            assert.deepEqual(JSON.parse(response.body), { message: "Origin not allowed" });
        });

        await t.test("does not use a wildcard Accept header as HTML navigation", async () => {
            for (const assetPath of [
                "/fonts/missing",
                "/images/missing",
                "/assets/missing",
                "/missing.css",
                "/missing.png"
            ]) {
                const response = await request(server, {
                    path: assetPath,
                    headers: { Accept: "*/*" }
                });
                assert.equal(response.status, 404, assetPath);
                assert.notEqual(response.body, indexHtml, assetPath);
            }
        });

        await t.test("serves HTML navigation only when text/html has non-zero quality", async () => {
            for (const acceptHeader of ["text/html", "text/html;q=0.5"]) {
                const response = await request(server, {
                    path: "/contact",
                    headers: { Accept: acceptHeader }
                });
                assert.equal(response.status, 200, acceptHeader);
                assert.equal(response.body, indexHtml, acceptHeader);
            }

            for (const acceptHeader of ["*/*", "text/html;q=0", "application/xhtml+xml"]) {
                const response = await request(server, {
                    path: "/contact",
                    headers: { Accept: acceptHeader }
                });
                assert.equal(response.status, 404, acceptHeader);
                assert.notEqual(response.body, indexHtml, acceptHeader);
            }
        });

        await t.test("does not use the frontend fallback for extensionless font paths with HTML Accept", async () => {
            for (const assetPath of ["/fonts/missing", "/fonts/missing.woff2"]) {
                const response = await request(server, {
                    path: assetPath,
                    headers: { Accept: "text/html" }
                });
                assert.equal(response.status, 404, assetPath);
                assert.notEqual(response.body, indexHtml, assetPath);
            }
        });

        await t.test("preserves dynamic routes with dotted IDs", async () => {
            for (const route of ["/movie/123", "/tv/456", "/movie/123.456"]) {
                const response = await request(server, {
                    path: route,
                    headers: { Accept: "text/html" }
                });
                assert.equal(response.status, 200, route);
                assert.equal(response.body, indexHtml, route);
            }
        });

        await t.test("uses the frontend fallback for unknown HTML routes", async () => {
            for (const route of ["/unknown/missing", "/random/path"]) {
                const response = await request(server, {
                    path: route,
                    headers: { Accept: "text/html" }
                });
                assert.equal(response.status, 200, route);
                assert.equal(response.body, indexHtml, route);
            }

            for (const assetPath of ["/missing.css", "/missing.png"]) {
                const response = await request(server, {
                    path: assetPath,
                    headers: { Accept: "text/html" }
                });
                assert.equal(response.status, 404, assetPath);
                assert.notEqual(response.body, indexHtml, assetPath);
            }
        });

        await t.test("query strings do not prevent valid frontend routing", async () => {
            const response = await request(server, {
                path: "/contact?source=test",
                headers: { Accept: "text/html" }
            });
            assert.equal(response.status, 200);
            assert.equal(response.body, indexHtml);
        });

        await t.test("does not use the frontend fallback for unknown API routes", async () => {
            const response = await request(server, {
                path: "/api/not-a-route",
                headers: { Accept: "text/html" }
            });
            assert.equal(response.status, 404);
            assert.notEqual(response.body, indexHtml);
            assert.match(response.body, /Cannot GET/);
        });

        await t.test("does not use the frontend fallback for encoded API paths", async () => {
            for (const apiPath of [
                "/api%2Funknown/movie",
                "/api%2funknown/movie",
                "/api%252Funknown/movie"
            ]) {
                const response = await request(server, {
                    path: apiPath,
                    headers: { Accept: "text/html" }
                });
                assert.equal(response.status, 404, apiPath);
                assert.notEqual(response.body, indexHtml, apiPath);
            }
        });

        await t.test("does not use the frontend fallback for malformed percent encoding", async () => {
            for (const malformedPath of ["/api%ZZ/unknown/movie", "/movie/%ZZ"]) {
                const response = await request(server, {
                    path: malformedPath,
                    headers: { Accept: "text/html" }
                });
                assert.equal(response.status, 404, malformedPath);
                assert.notEqual(response.body, indexHtml, malformedPath);
            }
        });

        await t.test("routes contact submissions to the existing contact router", async () => {
            const body = JSON.stringify({
                name: "Test Sender",
                email: "sender@example.invalid",
                subject: "Test subject",
                message: "Synthetic test message"
            });
            const response = await request(server, {
                method: "POST",
                path: "/api/contact",
                headers: {
                    "Content-Type": "application/json",
                    "Content-Length": Buffer.byteLength(body)
                },
                body
            });

            assert.equal(response.status, 200);
            assert.equal(savedContacts.length, 1);
            assert.deepEqual(savedContacts[0], {
                name: "Test Sender",
                email: "sender@example.invalid",
                subject: "Test subject",
                message: "Synthetic test message"
            });
        });

        await t.test("serves a HEAD request for a frontend route without a body", async () => {
            const response = await request(server, {
                method: "HEAD",
                path: "/contact",
                headers: { Accept: "text/html" }
            });
            assert.equal(response.status, 200);
            assert.equal(response.body, "");
        });
    } finally {
        if (server?.listening) {
            await new Promise((resolve, reject) => {
                server.close((error) => error ? reject(error) : resolve());
            });
        }

        if (hadEmailUser) {
            process.env.EMAIL_USER = originalEmailUser;
        } else {
            delete process.env.EMAIL_USER;
        }
        if (hadEmailPass) {
            process.env.EMAIL_PASS = originalEmailPass;
        } else {
            delete process.env.EMAIL_PASS;
        }

        await rm(distDir, { recursive: true, force: true });
    }
});
