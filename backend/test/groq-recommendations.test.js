import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";
import {
    fetchGroqRecommendations,
    GroqRecommendationError,
    logAiRecommendationsInternalError
} from "../groq-recommendations.js";

const TEST_API_KEY = "test-only-groq-key";
const movieTitles = [
    "Title 1",
    "Title 2",
    "Title 3",
    "Title 4",
    "Title 5",
    "Title 6",
    "Title 7",
    "Title 8",
    "Title 9",
    "Title 10"
];

async function withGroqApiKey(value, run) {
    const hadApiKey = Object.prototype.hasOwnProperty.call(process.env, "GROQ_API_KEY");
    const originalApiKey = process.env.GROQ_API_KEY;

    if (value === undefined) {
        delete process.env.GROQ_API_KEY;
    } else {
        process.env.GROQ_API_KEY = value;
    }

    try {
        await run();
    } finally {
        if (hadApiKey) {
            process.env.GROQ_API_KEY = originalApiKey;
        } else {
            delete process.env.GROQ_API_KEY;
        }
    }
}

async function captureDiagnostics(run) {
    const originalConsoleError = console.error;
    const entries = [];
    console.error = (...args) => entries.push(args.join(" "));

    let value;
    let error;
    try {
        value = await run();
    } catch (caughtError) {
        error = caughtError;
    } finally {
        console.error = originalConsoleError;
    }

    return {
        value,
        error,
        entries: entries.map((entry) => JSON.parse(entry))
    };
}

function providerResponse(data, status = 200) {
    return {
        ok: status >= 200 && status < 300,
        status,
        async json() {
            return data;
        }
    };
}

function validProviderPayload(titles = movieTitles) {
    return {
        choices: [{
            message: {
                content: JSON.stringify({ recommendations: titles })
            }
        }]
    };
}

const activeServerSource = (await readFile(new URL("../server.js", import.meta.url), "utf8"))
    .replace(/\r\n/g, "\n");

function createActiveRecommendationsHandler(fetchImpl) {
    // Extract the inline handler without importing server.js and starting its database setup.
    const routeStartMarker = "app.post('/api/ai/recommendations', async (req, res) => {\n";
    const routeStart = activeServerSource.indexOf(routeStartMarker);
    const routeEnd = activeServerSource.indexOf("\n});\n\nconst tmdbLimiter", routeStart);

    assert.notEqual(routeStart, -1, "active recommendations handler should exist");
    assert.notEqual(routeEnd, -1, "active recommendations handler should be extractable");

    const handlerBody = activeServerSource.slice(routeStart + routeStartMarker.length, routeEnd);
    const buildHandler = new Function(
        "jwt",
        "User",
        "fetchGroqRecommendations",
        "GroqRecommendationError",
        "logAiRecommendationsInternalError",
        `return async function(req, res) {${handlerBody}\n};`
    );

    return buildHandler(
        {
            verify(token) {
                assert.equal(token, "test-session");
                return { id: "test-user" };
            }
        },
        {
            findById(id) {
                assert.equal(id, "test-user");
                return {
                    select: async () => ({ _id: id })
                };
            }
        },
        (prompt) => fetchGroqRecommendations(prompt, { fetchImpl }),
        GroqRecommendationError,
        logAiRecommendationsInternalError
    );
}

function createRequestRecorder() {
    return {
        statusCode: 200,
        body: undefined,
        status(statusCode) {
            this.statusCode = statusCode;
            return this;
        },
        json(body) {
            this.body = body;
            return this;
        }
    };
}

function createRequest(genre) {
    return {
        cookies: { token: "test-session" },
        body: {
            genre,
            mood: "Thoughtful",
            decade: "1990s",
            language: "English",
            length: "Standard (90-120 min)"
        }
    };
}

test("Groq recommendations use the configured model and structured output", async () => {
    const prompt = "Genre: Drama; Mood: Thoughtful; Decade: 1990s; Language: English; Length: Standard.";
    let capturedRequest;
    let diagnostics;

    await withGroqApiKey(TEST_API_KEY, async () => {
        diagnostics = await captureDiagnostics(() => fetchGroqRecommendations(prompt, {
            fetchImpl: async (url, options) => {
                capturedRequest = { url, options };
                return providerResponse(validProviderPayload());
            }
        }));
    });

    assert.deepEqual(diagnostics.value, movieTitles);
    assert.deepEqual(diagnostics.entries, []);
    assert.equal(capturedRequest.url, "https://api.groq.com/openai/v1/chat/completions");
    assert.equal(capturedRequest.options.method, "POST");
    assert.equal(
        capturedRequest.options.headers.Authorization,
        `Bearer ${TEST_API_KEY}`
    );
    assert.equal(capturedRequest.options.headers["Content-Type"], "application/json");

    const requestBody = JSON.parse(capturedRequest.options.body);
    assert.equal(requestBody.model, "openai/gpt-oss-20b");
    assert.equal(requestBody.messages[1].content, prompt);
    assert.equal(requestBody.response_format.type, "json_schema");
    assert.equal(
        requestBody.response_format.json_schema.schema.properties.recommendations.type,
        "array"
    );
    assert.equal(
        requestBody.response_format.json_schema.schema.properties.recommendations.items.type,
        "string"
    );
});

test("active endpoint forwards every accepted genre and preserves the frontend response", async (t) => {
    const genres = [
        "Action",
        "Comedy",
        "Drama",
        "Horror",
        "Romance",
        "Sci-Fi",
        "Animation"
    ];

    for (const genre of genres) {
        await t.test(genre, async () => {
            let groqRequest;
            let response;
            let diagnostics;

            await withGroqApiKey(TEST_API_KEY, async () => {
                const handler = createActiveRecommendationsHandler(async (url, options) => {
                    groqRequest = { url, options };
                    return providerResponse(validProviderPayload());
                });
                const request = createRequest(genre);
                response = createRequestRecorder();
                diagnostics = await captureDiagnostics(() => handler(request, response));
            });

            assert.deepEqual(diagnostics.entries, []);
            assert.equal(response.statusCode, 200);
            assert.deepEqual(response.body, {
                recommendations: JSON.stringify(movieTitles)
            });

            const requestBody = JSON.parse(groqRequest.options.body);
            const prompt = requestBody.messages[1].content;
            assert.ok(prompt.split(/\r?\n/).includes(`Genre: ${genre}`));
            assert.equal(requestBody.model, "openai/gpt-oss-20b");
        });
    }
});

test("active endpoint handles Groq transport failures consistently for every genre", async (t) => {
    const genres = [
        "Action",
        "Comedy",
        "Drama",
        "Horror",
        "Romance",
        "Sci-Fi",
        "Animation"
    ];

    for (const genre of genres) {
        await t.test(genre, async () => {
            let groqRequest;
            let response;
            let diagnostics;

            await withGroqApiKey(TEST_API_KEY, async () => {
                const handler = createActiveRecommendationsHandler(async (url, options) => {
                    groqRequest = { url, options };
                    throw new TypeError("simulated network failure");
                });
                const request = createRequest(genre);
                response = createRequestRecorder();
                diagnostics = await captureDiagnostics(() => handler(request, response));
            });

            assert.equal(response.statusCode, 502);
            assert.deepEqual(response.body, {
                message: "AI recommendation service is temporarily unavailable."
            });
            assert.deepEqual(diagnostics.entries, [{
                event: "groq_transport_error",
                errorName: "TypeError"
            }]);

            const requestBody = JSON.parse(groqRequest.options.body);
            assert.ok(requestBody.messages[1].content.split(/\r?\n/).includes(`Genre: ${genre}`));
        });
    }
});

test("missing Groq API key returns a safe configuration error without fetching", async () => {
    let fetchCalled = false;
    let diagnostics;

    await withGroqApiKey(undefined, async () => {
        diagnostics = await captureDiagnostics(() =>
            fetchGroqRecommendations("recommend movies", {
                fetchImpl: async () => {
                    fetchCalled = true;
                }
            })
        );
    });

    assert.ok(diagnostics.error instanceof GroqRecommendationError);
    assert.equal(diagnostics.error.code, "not_configured");
    assert.equal(diagnostics.error.statusCode, 500);
    assert.equal(diagnostics.error.publicMessage, "AI service is not configured.");
    assert.equal(fetchCalled, false);
});

test("Groq authentication failures are sanitized", async (t) => {
    for (const status of [401, 403]) {
        await t.test(`logs sanitized details for HTTP ${status}`, async () => {
            let diagnostics;
            await withGroqApiKey(TEST_API_KEY, async () => {
                diagnostics = await captureDiagnostics(() =>
                    fetchGroqRecommendations("recommend movies", {
                        fetchImpl: async () => providerResponse({
                            error: {
                                code: "invalid_api_key",
                                message: "Invalid API Key"
                            }
                        }, status)
                    })
                );
            });

            assert.ok(diagnostics.error instanceof GroqRecommendationError);
            assert.equal(diagnostics.error.code, "authentication");
            assert.equal(diagnostics.error.statusCode, 502);
            assert.equal(diagnostics.error.providerStatus, status);
            assert.deepEqual(diagnostics.entries, [{
                event: "groq_http_error",
                httpStatus: status,
                providerCode: "invalid_api_key",
                providerMessage: "Invalid API key"
            }]);
            assert.ok(!JSON.stringify(diagnostics.entries).includes(TEST_API_KEY));
        });
    }
});

test("Groq provider diagnostics redact sensitive values from provider messages", async () => {
    const privatePrompt = "private movie preferences prompt";
    let diagnostics;

    await withGroqApiKey(TEST_API_KEY, async () => {
        diagnostics = await captureDiagnostics(() =>
            fetchGroqRecommendations(privatePrompt, {
                fetchImpl: async () => providerResponse({
                    error: {
                        code: "invalid_api_key",
                        message: `Invalid API Key: ${TEST_API_KEY}; ${privatePrompt}`
                    }
                }, 403)
            })
        );
    });

    assert.equal(diagnostics.error.statusCode, 502);
    assert.deepEqual(diagnostics.entries, [{
        event: "groq_http_error",
        httpStatus: 403,
        providerCode: "invalid_api_key",
        providerMessage: "Invalid API Key: [redacted]; [redacted prompt]"
    }]);
    assert.ok(!JSON.stringify(diagnostics.entries).includes(TEST_API_KEY));
    assert.ok(!JSON.stringify(diagnostics.entries).includes(privatePrompt));
});

test("Groq HTTP 400 diagnostics parse and sanitize provider error details", async () => {
    const privatePrompt = [
        "Genre: Horror",
        "Mood: Scared",
        "Decade: 1990s",
        "Language: English",
        "Preferred length: Standard (90-120 min)"
    ].join("\n");
    const privateCookie = "session-cookie-value";
    const privateJwt = "eyJhbGciOiJub25lIn0.eyJzdWIiOiIxMjMifQ.signature";
    let diagnostics;

    await withGroqApiKey(TEST_API_KEY, async () => {
        diagnostics = await captureDiagnostics(() =>
            fetchGroqRecommendations(privatePrompt, {
                fetchImpl: async () => providerResponse({
                    error: {
                        type: "invalid_request_error",
                        code: "json_validate_failed",
                        message: `Invalid request: ${privatePrompt}; Authorization: Bearer ${TEST_API_KEY}; Cookie: ${privateCookie}; token ${privateJwt}; ${"detail ".repeat(80)}`
                    }
                }, 400)
            })
        );
    });

    assert.ok(diagnostics.error instanceof GroqRecommendationError);
    assert.equal(diagnostics.error.providerStatus, 400);
    assert.equal(diagnostics.entries[0].event, "groq_http_error");
    assert.equal(diagnostics.entries[0].httpStatus, 400);
    assert.equal(diagnostics.entries[0].providerType, "invalid_request_error");
    assert.equal(diagnostics.entries[0].providerCode, "json_validate_failed");
    assert.equal(typeof diagnostics.entries[0].providerMessage, "string");
    assert.ok(diagnostics.entries[0].providerMessage.length <= 240);
    for (const sensitiveValue of [
        privatePrompt,
        "Horror",
        "Scared",
        TEST_API_KEY,
        privateCookie,
        privateJwt
    ]) {
        assert.ok(!JSON.stringify(diagnostics.entries).includes(sensitiveValue));
    }
});

test("Groq rate limits and provider failures map to safe statuses", async (t) => {
    const cases = [
        { providerStatus: 429, statusCode: 429, code: "rate_limit" },
        { providerStatus: 503, statusCode: 503, code: "service_unavailable" }
    ];

    for (const errorCase of cases) {
        await t.test(`maps HTTP ${errorCase.providerStatus}`, async () => {
            let diagnostics;
            await withGroqApiKey(TEST_API_KEY, async () => {
                diagnostics = await captureDiagnostics(() =>
                    fetchGroqRecommendations("recommend movies", {
                        fetchImpl: async () => providerResponse({}, errorCase.providerStatus)
                    })
                );
            });

            assert.equal(diagnostics.error.code, errorCase.code);
            assert.equal(diagnostics.error.statusCode, errorCase.statusCode);
            assert.deepEqual(diagnostics.entries, [{
                event: "groq_http_error",
                httpStatus: errorCase.providerStatus
            }]);
        });
    }
});

test("Groq request timeout returns a gateway timeout", async () => {
    let diagnostics;
    await withGroqApiKey(TEST_API_KEY, async () => {
        diagnostics = await captureDiagnostics(() =>
            fetchGroqRecommendations("recommend movies", {
                timeoutMs: 15,
                fetchImpl: (_url, { signal }) => new Promise((resolve, reject) => {
                    if (signal.aborted) {
                        reject(new Error("Aborted"));
                        return;
                    }
                    signal.addEventListener("abort", () => reject(new Error("Aborted")), {
                        once: true
                    });
                })
            })
        );
    });

    assert.equal(diagnostics.error.code, "timeout");
    assert.equal(diagnostics.error.statusCode, 504);
    assert.deepEqual(diagnostics.entries, [{
        event: "groq_timeout",
        timeoutMs: 15,
        errorName: "AbortError"
    }]);
});

test("Groq invalid JSON and incorrect recommendation counts are rejected", async (t) => {
    await t.test("rejects malformed JSON content", async () => {
        let diagnostics;
        await withGroqApiKey(TEST_API_KEY, async () => {
            diagnostics = await captureDiagnostics(() =>
                fetchGroqRecommendations("recommend movies", {
                    fetchImpl: async () => providerResponse({
                        choices: [{ message: { content: "not JSON" } }]
                    })
                })
            );
        });

        assert.equal(diagnostics.error.code, "invalid_model_json");
        assert.equal(diagnostics.error.statusCode, 502);
        assert.deepEqual(diagnostics.entries, [{
            event: "groq_response_error",
            code: "invalid_model_json",
            errorName: "SyntaxError"
        }]);
    });

    await t.test("rejects a response with fewer than ten titles", async () => {
        let diagnostics;
        await withGroqApiKey(TEST_API_KEY, async () => {
            diagnostics = await captureDiagnostics(() =>
                fetchGroqRecommendations("recommend movies", {
                    fetchImpl: async () => providerResponse(
                        validProviderPayload(movieTitles.slice(0, 9))
                    )
                })
            );
        });

        assert.equal(diagnostics.error.code, "unexpected_model_response");
        assert.deepEqual(diagnostics.entries, [{
            event: "groq_response_error",
            code: "unexpected_model_response",
            reason: "wrong_title_count",
            receivedCount: 9
        }]);
    });

    await t.test("rejects empty titles", async () => {
        let diagnostics;
        await withGroqApiKey(TEST_API_KEY, async () => {
            diagnostics = await captureDiagnostics(() =>
                fetchGroqRecommendations("recommend movies", {
                    fetchImpl: async () => providerResponse(
                        validProviderPayload(["", ...movieTitles.slice(1)])
                    )
                })
            );
        });

        assert.equal(diagnostics.error.code, "unexpected_model_response");
        assert.deepEqual(diagnostics.entries, [{
            event: "groq_response_error",
            code: "unexpected_model_response",
            reason: "empty_or_non_string_title"
        }]);
    });
});

test("Groq response parsing and transport failures log safe diagnostics", async (t) => {
    await t.test("logs provider JSON parsing errors", async () => {
        let diagnostics;
        await withGroqApiKey(TEST_API_KEY, async () => {
            diagnostics = await captureDiagnostics(() =>
                fetchGroqRecommendations("recommend movies", {
                    fetchImpl: async () => ({
                        ok: true,
                        status: 200,
                        async json() {
                            throw new SyntaxError(`invalid body ${TEST_API_KEY}`);
                        }
                    })
                })
            );
        });

        assert.equal(diagnostics.error.code, "invalid_provider_json");
        assert.deepEqual(diagnostics.entries, [{
            event: "groq_response_error",
            code: "invalid_provider_json",
            stage: "provider_response",
            errorName: "SyntaxError"
        }]);
        assert.ok(!JSON.stringify(diagnostics.entries).includes(TEST_API_KEY));
    });

    await t.test("logs transport error names but not messages", async () => {
        const privatePrompt = "private user preference prompt";
        let diagnostics;
        await withGroqApiKey(TEST_API_KEY, async () => {
            diagnostics = await captureDiagnostics(() =>
                fetchGroqRecommendations(privatePrompt, {
                    fetchImpl: async () => {
                        throw new TypeError(`${TEST_API_KEY} ${privatePrompt}`);
                    }
                })
            );
        });

        assert.equal(diagnostics.error.statusCode, 502);
        assert.deepEqual(diagnostics.entries, [{
            event: "groq_transport_error",
            errorName: "TypeError"
        }]);
        assert.ok(!JSON.stringify(diagnostics.entries).includes(TEST_API_KEY));
        assert.ok(!JSON.stringify(diagnostics.entries).includes(privatePrompt));
    });

    await t.test("logs unexpected internal errors without their messages", async () => {
        const privateMessage = `${TEST_API_KEY} and private user data`;
        const sensitiveError = new Error(privateMessage);
        sensitiveError.name = TEST_API_KEY;
        const diagnostics = await captureDiagnostics(async () => {
            logAiRecommendationsInternalError(sensitiveError);
        });

        assert.deepEqual(diagnostics.entries, [{
            event: "ai_recommendations_internal_error",
            errorName: "Error"
        }]);
        assert.ok(!JSON.stringify(diagnostics.entries).includes(privateMessage));
        assert.ok(!JSON.stringify(diagnostics.entries).includes(TEST_API_KEY));
    });
});
