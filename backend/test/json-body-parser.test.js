import assert from "node:assert/strict";
import { createServer, request as httpRequest } from "node:http";
import test from "node:test";
import express from "express";
import {
    createJsonBodyParser,
    jsonBodyParserErrorHandler
} from "../json-body-parser.js";

function postJson(server, body) {
    const address = server.address();
    return new Promise((resolve, reject) => {
        const req = httpRequest({
            host: "127.0.0.1",
            port: address.port,
            path: "/parse",
            method: "POST",
            headers: {
                "Content-Type": "application/json"
            }
        }, (res) => {
            let responseBody = "";
            res.setEncoding("utf8");
            res.on("data", (chunk) => {
                responseBody += chunk;
            });
            res.on("end", () => {
                resolve({
                    status: res.statusCode,
                    contentType: res.headers["content-type"],
                    body: responseBody
                });
            });
        });

        req.on("error", reject);
        req.end(body);
    });
}

async function withParserApp(run) {
    const app = express();
    app.use(createJsonBodyParser());
    app.use(jsonBodyParserErrorHandler);
    app.post("/parse", (req, res) => res.status(200).json({ ok: true }));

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

test("JSON body parser errors", async (t) => {
    await t.test("returns a generic 400 for malformed JSON", async () => {
        await withParserApp(async (server) => {
            const response = await postJson(server, '{"broken":');

            assert.equal(response.status, 400);
            assert.match(response.contentType, /^application\/json/);
            assert.deepEqual(JSON.parse(response.body), {
                message: "Malformed JSON request"
            });
        });
    });

    await t.test("returns a generic 413 for bodies over 100 KB", async () => {
        await withParserApp(async (server) => {
            const body = JSON.stringify({ payload: "x".repeat(100 * 1024) });
            const response = await postJson(server, body);

            assert.equal(response.status, 413);
            assert.match(response.contentType, /^application\/json/);
            assert.deepEqual(JSON.parse(response.body), {
                message: "Request body too large"
            });
        });
    });
});
