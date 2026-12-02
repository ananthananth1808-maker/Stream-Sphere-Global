const GROQ_API_URL = "https://api.groq.com/openai/v1/chat/completions";
const GROQ_MODEL = "openai/gpt-oss-20b";
const UPSTREAM_TIMEOUT_MS = 30_000;
const MAX_PROVIDER_MESSAGE_LENGTH = 240;
const SAFE_PROVIDER_IDENTIFIER_PATTERN = /^[a-zA-Z0-9_.-]{1,80}$/;

export class GroqRecommendationError extends Error {
    constructor(code, statusCode, publicMessage, providerStatus, diagnostics = {}) {
        super(publicMessage);
        this.name = "GroqRecommendationError";
        this.code = code;
        this.statusCode = statusCode;
        this.publicMessage = publicMessage;
        this.providerStatus = providerStatus;
        this.diagnostics = diagnostics;
    }
}

const SAFE_PROVIDER_MESSAGES = new Map([
    ["invalid api key", "Invalid API key"],
    ["authentication failed", "Authentication failed"],
    ["model not found", "Model not found"],
    ["rate limit exceeded", "Rate limit exceeded"],
    ["service unavailable", "Service unavailable"],
    ["invalid request", "Invalid request"],
    ["request too large", "Request too large"]
]);

const SAFE_ERROR_NAMES = new Set([
    "AbortError",
    "AggregateError",
    "Error",
    "RangeError",
    "ReferenceError",
    "SyntaxError",
    "TimeoutError",
    "TypeError",
    "URIError"
]);

function safeErrorName(error) {
    const name = error && typeof error.name === "string" ? error.name : "";
    return SAFE_ERROR_NAMES.has(name) ? name : "Error";
}

function logDiagnostic(event, details = {}) {
    console.error(JSON.stringify({ event, ...details }));
}

export function logAiRecommendationsInternalError(error) {
    logDiagnostic("ai_recommendations_internal_error", {
        errorName: safeErrorName(error)
    });
}

function escapeRegExp(value) {
    return value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

function replaceCaseInsensitive(value, search, replacement) {
    if (!search) {
        return value;
    }

    return value.replace(new RegExp(escapeRegExp(search), "gi"), replacement);
}

function getPromptPreferenceValues(prompt) {
    if (typeof prompt !== "string") {
        return [];
    }

    return Array.from(prompt.matchAll(
        /^(?:Genre|Mood|Decade|Language|Preferred length):\s*(.*?)\s*$/gm
    ), match => match[1]).filter(Boolean);
}

function safeProviderIdentifier(value, apiKey, prompt) {
    const normalizedValue = typeof value === "string" ? value.toLowerCase() : "";
    const normalizedPrompt = typeof prompt === "string" ? prompt.toLowerCase() : "";

    if (
        typeof value !== "string" ||
        !SAFE_PROVIDER_IDENTIFIER_PATTERN.test(value) ||
        normalizedValue.includes(apiKey.toLowerCase()) ||
        normalizedPrompt.includes(normalizedValue) ||
        /\b(?:authorization|bearer|cookie|set-cookie)\b/i.test(value) ||
        /^eyJ[A-Za-z0-9_-]*\.[A-Za-z0-9_-]+\.[A-Za-z0-9_-]*$/i.test(value)
    ) {
        return undefined;
    }

    return value.toLowerCase();
}

function safeProviderMessage(value, apiKey, prompt) {
    if (typeof value !== "string") {
        return undefined;
    }

    let message = value.replace(/\s+/g, " ").trim();
    const normalizedPrompt = typeof prompt === "string"
        ? prompt.replace(/\s+/g, " ").trim()
        : "";

    message = replaceCaseInsensitive(message, normalizedPrompt, "[redacted prompt]");
    message = replaceCaseInsensitive(message, apiKey, "[redacted]");
    for (const preference of getPromptPreferenceValues(prompt)) {
        message = replaceCaseInsensitive(message, preference, "[redacted]");
    }

    message = message
        .replace(/\b(?:authorization|cookie|set-cookie)\s*[:=]\s*(?:bearer\s+)?[^\s;,]+/gi, "[redacted credential]")
        .replace(/\bbearer\s+[A-Za-z0-9._~+/-]+=*/gi, "[redacted credential]")
        .replace(/\b(?:jwt|token)\s*[:=]\s*[A-Za-z0-9._~-]+/gi, "[redacted credential]")
        .replace(/\beyJ[A-Za-z0-9_-]*\.[A-Za-z0-9_-]+\.[A-Za-z0-9_-]*/g, "[redacted credential]");

    return SAFE_PROVIDER_MESSAGES.get(message.toLowerCase()) ||
        message.slice(0, MAX_PROVIDER_MESSAGE_LENGTH);
}

async function getSafeProviderDetails(response, apiKey, prompt) {
    try {
        const data = await response.json();
        const providerError = data?.error;
        const type = safeProviderIdentifier(providerError?.type, apiKey, prompt);
        const code = safeProviderIdentifier(providerError?.code, apiKey, prompt);
        const message = safeProviderMessage(providerError?.message, apiKey, prompt);

        return {
            ...(type ? { providerType: type } : {}),
            ...(code ? { providerCode: code } : {}),
            ...(message ? { providerMessage: message } : {})
        };
    } catch (error) {
        return {
            providerErrorBodyInvalid: true,
            providerErrorBodyErrorName: safeErrorName(error)
        };
    }
}

function providerError(status, diagnostics = {}) {
    if (status === 401 || status === 403) {
        return new GroqRecommendationError(
            "authentication",
            502,
            "AI recommendation service is temporarily unavailable.",
            status,
            diagnostics
        );
    }

    if (status === 429) {
        return new GroqRecommendationError(
            "rate_limit",
            429,
            "AI service rate limit reached. Please try again later.",
            status,
            diagnostics
        );
    }

    if (status >= 500 && status < 600) {
        return new GroqRecommendationError(
            "service_unavailable",
            503,
            "AI recommendation service is temporarily unavailable.",
            status,
            diagnostics
        );
    }

    return new GroqRecommendationError(
        "provider_error",
        502,
        "AI recommendation service is temporarily unavailable.",
        status,
        diagnostics
    );
}

function invalidResponseError(code, diagnostics = {}) {
    return new GroqRecommendationError(
        code,
        502,
        "AI returned invalid recommendation data.",
        undefined,
        diagnostics
    );
}

function parseMovieTitles(content) {
    if (typeof content !== "string") {
        throw invalidResponseError("unexpected_model_response", {
            reason: "missing_content"
        });
    }

    let responseData;
    try {
        responseData = JSON.parse(content);
    } catch (error) {
        throw invalidResponseError("invalid_model_json", {
            errorName: safeErrorName(error)
        });
    }

    const movieTitles = responseData?.recommendations;
    if (!Array.isArray(movieTitles)) {
        throw invalidResponseError("unexpected_model_response", {
            reason: "recommendations_not_array"
        });
    }
    if (movieTitles.length !== 10) {
        throw invalidResponseError("unexpected_model_response", {
            reason: "wrong_title_count",
            receivedCount: movieTitles.length
        });
    }
    if (!movieTitles.every(title => typeof title === "string" && title.trim().length > 0)) {
        throw invalidResponseError("unexpected_model_response", {
            reason: "empty_or_non_string_title"
        });
    }

    return movieTitles.map(title => title.trim());
}

export async function fetchGroqRecommendations(
    prompt,
    {
        fetchImpl = globalThis.fetch,
        timeoutMs = UPSTREAM_TIMEOUT_MS
    } = {}
) {
    const apiKey = process.env.GROQ_API_KEY;

    if (typeof apiKey !== "string" || !apiKey.trim()) {
        throw new GroqRecommendationError(
            "not_configured",
            500,
            "AI service is not configured."
        );
    }
    if (typeof fetchImpl !== "function") {
        throw new TypeError("A fetch implementation is required");
    }
    if (!Number.isInteger(timeoutMs) || timeoutMs < 1) {
        throw new TypeError("The Groq upstream timeout must be a positive integer");
    }

    const controller = new AbortController();
    let timeoutId;
    const timeoutPromise = new Promise((_, reject) => {
        timeoutId = setTimeout(() => {
            controller.abort();
            reject(new GroqRecommendationError(
                "timeout",
                504,
                "AI recommendation request timed out.",
                undefined,
                { timeoutMs, errorName: "AbortError" }
            ));
        }, timeoutMs);
    });

    const upstreamRequest = (async () => {
        let response;
        try {
            response = await fetchImpl(GROQ_API_URL, {
                method: "POST",
                headers: {
                    Authorization: `Bearer ${apiKey}`,
                    "Content-Type": "application/json"
                },
                body: JSON.stringify({
                    model: GROQ_MODEL,
                    messages: [
                        {
                            role: "system",
                            content: "Recommend exactly 10 real movies that match the user's preferences. Return only the required JSON object."
                        },
                        {
                            role: "user",
                            content: prompt
                        }
                    ],
                    response_format: {
                        type: "json_schema",
                        json_schema: {
                            name: "movie_recommendations",
                            strict: true,
                            schema: {
                                type: "object",
                                properties: {
                                    recommendations: {
                                        type: "array",
                                        items: { type: "string" }
                                    }
                                },
                                required: ["recommendations"],
                                additionalProperties: false
                            }
                        }
                    }
                }),
                signal: controller.signal
            });
        } catch (error) {
            if (controller.signal.aborted || safeErrorName(error) === "AbortError") {
                throw new GroqRecommendationError(
                    "timeout",
                    504,
                    "AI recommendation request timed out.",
                    undefined,
                    { timeoutMs, errorName: "AbortError" }
                );
            }

            throw new GroqRecommendationError(
                "upstream_error",
                502,
                "AI recommendation service is temporarily unavailable.",
                undefined,
                { errorName: safeErrorName(error) }
            );
        }

        if (!response.ok) {
            throw providerError(
                response.status,
                await getSafeProviderDetails(response, apiKey, prompt)
            );
        }

        let data;
        try {
            data = await response.json();
        } catch (error) {
            throw invalidResponseError("invalid_provider_json", {
                stage: "provider_response",
                errorName: safeErrorName(error)
            });
        }

        return parseMovieTitles(data.choices?.[0]?.message?.content);
    })();

    try {
        return await Promise.race([upstreamRequest, timeoutPromise]);
    } catch (error) {
        if (error instanceof GroqRecommendationError) {
            if (error.code === "timeout") {
                logDiagnostic("groq_timeout", error.diagnostics);
            } else if (error.providerStatus) {
                logDiagnostic("groq_http_error", {
                    httpStatus: error.providerStatus,
                    ...error.diagnostics
                });
            } else if (error.code === "upstream_error") {
                logDiagnostic("groq_transport_error", error.diagnostics);
            } else {
                logDiagnostic("groq_response_error", {
                    code: error.code,
                    ...error.diagnostics
                });
            }
            throw error;
        }
        if (controller.signal.aborted) {
            const timeoutError = new GroqRecommendationError(
                "timeout",
                504,
                "AI recommendation request timed out.",
                undefined,
                { timeoutMs, errorName: "AbortError" }
            );
            logDiagnostic("groq_timeout", timeoutError.diagnostics);
            throw timeoutError;
        }

        const upstreamError = new GroqRecommendationError(
            "upstream_error",
            502,
            "AI recommendation service is temporarily unavailable.",
            undefined,
            { errorName: safeErrorName(error) }
        );
        logDiagnostic("groq_transport_error", upstreamError.diagnostics);
        throw upstreamError;
    } finally {
        clearTimeout(timeoutId);
    }
}
