import assert from "node:assert/strict";
import { createServer, request as httpRequest } from "node:http";
import express from "express";
import rateLimit from "express-rate-limit";
import test from "node:test";
import createTmdbRouter from "../routes/tmdb.routes.js";

const TEST_API_KEY = "test-only-tmdb-key";

function createLimiter(max = 100) {
    return rateLimit({
        windowMs: 60 * 1000,
        max,
        standardHeaders: false,
        legacyHeaders: false,
        message: { message: "Too many TMDB requests" }
    });
}

function request(server, { method = "GET", path: requestPath } = {}) {
    const address = server.address();

    return new Promise((resolve, reject) => {
        const req = httpRequest({
            host: "127.0.0.1",
            port: address.port,
            path: requestPath,
            method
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

async function withServer({
    fetchImpl,
    maxRequests = 100,
    upstreamTimeoutMs = 8000
}, run) {
    const app = express();
    app.use("/api/tmdb", createTmdbRouter({
        tmdbLimiter: createLimiter(maxRequests),
        fetchImpl,
        upstreamTimeoutMs
    }));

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

async function withApiKey(value, run) {
    const hadApiKey = Object.prototype.hasOwnProperty.call(process.env, "TMDB_API_KEY");
    const originalApiKey = process.env.TMDB_API_KEY;

    if (value === undefined) {
        delete process.env.TMDB_API_KEY;
    } else {
        process.env.TMDB_API_KEY = value;
    }

    try {
        await run();
    } finally {
        if (hadApiKey) {
            process.env.TMDB_API_KEY = originalApiKey;
        } else {
            delete process.env.TMDB_API_KEY;
        }
    }
}

function jsonResponse(data, status = 200) {
    return {
        ok: status >= 200 && status < 300,
        status,
        async json() {
            return data;
        }
    };
}

test("TMDB proxy allows only the configured endpoint families", async () => {
    const endpoints = [
        "/movie/now_playing",
        "/movie/top_rated",
        "/movie/popular",
        "/movie/upcoming",
        "/tv/airing_today",
        "/tv/on_the_air",
        "/tv/popular",
        "/tv/top_rated",
        "/trending/movie/day",
        "/trending/tv/day",
        "/search/multi?query=arrival",
        "/search/movie?query=arrival",
        "/movie/123",
        "/tv/123",
        "/movie/123/recommendations",
        "/tv/123/recommendations",
        "/movie/123/videos",
        "/tv/123/videos"
    ];
    const responseData = {
        page: 1,
        results: [{ id: 123, title: "Test title" }],
        total_pages: 1,
        total_results: 1
    };
    const requestedUrls = [];

    await withApiKey(TEST_API_KEY, async () => {
        await withServer({
            fetchImpl: async (url, options) => {
                requestedUrls.push({ url: new URL(url), options });
                return jsonResponse(responseData);
            }
        }, async (server) => {
            for (const endpoint of endpoints) {
                const response = await request(server, {
                    path: `/api/tmdb${endpoint}`
                });
                assert.equal(response.status, 200);
                assert.ok(!response.body.includes(TEST_API_KEY));
                assert.deepEqual(JSON.parse(response.body), responseData);
            }
        });
    });

    assert.equal(requestedUrls.length, endpoints.length);
    for (const { url, options } of requestedUrls) {
        assert.equal(url.origin, "https://api.themoviedb.org");
        assert.ok(url.pathname.startsWith("/3/"));
        assert.equal(url.searchParams.get("api_key"), TEST_API_KEY);
        assert.equal(options.method, "GET");
        assert.equal(options.redirect, "error");
    }
});

test("TMDB proxy forwards the frontend popular request path and query parameters", async () => {
    let requestedUrl;

    await withApiKey(TEST_API_KEY, async () => {
        await withServer({
            fetchImpl: async (url) => {
                requestedUrl = new URL(url);
                return jsonResponse({ page: 1, results: [] });
            }
        }, async (server) => {
            const response = await request(server, {
                path: "/api/tmdb/movie/popular?language=en-US&page=1"
            });

            assert.equal(response.status, 200);
            assert.deepEqual(JSON.parse(response.body), { page: 1, results: [] });
        });
    });

    assert.equal(requestedUrl.origin, "https://api.themoviedb.org");
    assert.equal(requestedUrl.pathname, "/3/movie/popular");
    assert.equal(requestedUrl.searchParams.get("language"), "en-US");
    assert.equal(requestedUrl.searchParams.get("page"), "1");
    assert.equal(requestedUrl.searchParams.get("api_key"), TEST_API_KEY);
});

test("TMDB proxy rejects unsupported endpoints, traversal, and invalid IDs", async () => {
    let upstreamCalls = 0;
    const invalidPaths = [
        "/admin/config",
        "/movie/123/credits",
        "/movie/0",
        "/movie/not-a-number",
        "/tv/1234567890123",
        "/movie/%2e%2e/popular"
    ];

    await withApiKey(TEST_API_KEY, async () => {
        await withServer({
            fetchImpl: async () => {
                upstreamCalls += 1;
                return jsonResponse({});
            }
        }, async (server) => {
            for (const invalidPath of invalidPaths) {
                const response = await request(server, {
                    path: `/api/tmdb${invalidPath}`
                });
                assert.equal(response.status, 404, invalidPath);
            }
        });
    });

    assert.equal(upstreamCalls, 0);
});

test("TMDB proxy validates query parameters and rejects unsupported methods", async () => {
    let upstreamCalls = 0;
    const invalidQueries = [
        "/movie/popular?unexpected=value",
        "/movie/popular?api_key=browser-supplied",
        "/movie/popular?page=0",
        "/movie/popular?page=",
        "/movie/popular?page=501",
        "/movie/popular?language=EN-us",
        "/movie/popular?language=",
        "/search/movie",
        "/search/multi?query=%20%20",
        "/search/movie?query=title&query=other",
        "/search/movie?query=title&include_adult=yes",
        "/movie/123/videos?page=1"
    ];

    await withApiKey(TEST_API_KEY, async () => {
        await withServer({
            fetchImpl: async () => {
                upstreamCalls += 1;
                return jsonResponse({});
            }
        }, async (server) => {
            for (const invalidQuery of invalidQueries) {
                const response = await request(server, {
                    path: `/api/tmdb${invalidQuery}`
                });
                assert.equal(response.status, 400, invalidQuery);
            }

            for (const method of ["POST", "PUT", "DELETE"]) {
                const response = await request(server, {
                    method,
                    path: "/api/tmdb/movie/popular"
                });
                assert.equal(response.status, 405, method);
                assert.equal(response.headers.allow, "GET");
            }
        });
    });

    assert.equal(upstreamCalls, 0);
});

test("TMDB proxy reports missing configuration without contacting TMDB", async () => {
    let upstreamCalls = 0;

    await withApiKey(undefined, async () => {
        await withServer({
            fetchImpl: async () => {
                upstreamCalls += 1;
                return jsonResponse({});
            }
        }, async (server) => {
            const response = await request(server, {
                path: "/api/tmdb/movie/popular"
            });
            assert.equal(response.status, 503);
            assert.deepEqual(JSON.parse(response.body), {
                message: "TMDB service is not configured"
            });
        });
    });

    assert.equal(upstreamCalls, 0);
});

test("TMDB proxy sanitizes upstream errors and never logs or returns the key", async () => {
    const originalConsole = {
        log: console.log,
        warn: console.warn,
        error: console.error
    };
    const logOutput = [];
    const responses = [];

    console.log = (...args) => logOutput.push(args.join(" "));
    console.warn = (...args) => logOutput.push(args.join(" "));
    console.error = (...args) => logOutput.push(args.join(" "));

    try {
        await withApiKey(TEST_API_KEY, async () => {
            await withServer({
                fetchImpl: async () => jsonResponse({
                    status_message: `Upstream failed: ${TEST_API_KEY}`
                }, 401)
            }, async (server) => {
                responses.push(await request(server, {
                    path: "/api/tmdb/movie/popular"
                }));
            });

            await withServer({
                fetchImpl: async () => {
                    throw new Error(`Network failure: ${TEST_API_KEY}`);
                }
            }, async (server) => {
                responses.push(await request(server, {
                    path: "/api/tmdb/movie/popular"
                }));
            });
        });
    } finally {
        console.log = originalConsole.log;
        console.warn = originalConsole.warn;
        console.error = originalConsole.error;
    }

    assert.deepEqual(responses.map((response) => response.status), [401, 502]);
    assert.ok(responses.every((response) => !response.body.includes(TEST_API_KEY)));
    assert.ok(logOutput.every((line) => !line.includes(TEST_API_KEY)));
    assert.equal(logOutput.length, 0);
});

test("TMDB proxy aborts timed-out upstream requests", async () => {
    await withApiKey(TEST_API_KEY, async () => {
        await withServer({
            upstreamTimeoutMs: 15,
            fetchImpl: (_url, { signal }) => new Promise((resolve, reject) => {
                if (signal.aborted) {
                    reject(new Error("Aborted"));
                    return;
                }
                signal.addEventListener("abort", () => reject(new Error("Aborted")), {
                    once: true
                });
            })
        }, async (server) => {
            const response = await request(server, {
                path: "/api/tmdb/movie/popular"
            });
            assert.equal(response.status, 504);
            assert.deepEqual(JSON.parse(response.body), {
                message: "TMDB request timed out"
            });
            assert.ok(!response.body.includes(TEST_API_KEY));
        });
    });
});

test("TMDB proxy rate limits requests", async () => {
    let upstreamCalls = 0;

    await withApiKey(TEST_API_KEY, async () => {
        await withServer({
            maxRequests: 2,
            fetchImpl: async () => {
                upstreamCalls += 1;
                return jsonResponse({});
            }
        }, async (server) => {
            const responses = [];
            for (let index = 0; index < 3; index += 1) {
                responses.push(await request(server, {
                    path: "/api/tmdb/movie/popular"
                }));
            }

            assert.deepEqual(responses.map((response) => response.status), [200, 200, 429]);
        });
    });

    assert.equal(upstreamCalls, 2);
});
