import express from "express";

const TMDB_API_BASE_URL = "https://api.themoviedb.org/3/";
const UPSTREAM_TIMEOUT_MS = 8000;

const FIXED_ENDPOINTS = new Set([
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
    "/search/multi",
    "/search/movie"
]);

const PAGINATED_ENDPOINTS = FIXED_ENDPOINTS;

function isAllowedEndpoint(pathname) {
    if (FIXED_ENDPOINTS.has(pathname)) {
        return true;
    }

    return /^\/(?:movie|tv)\/[1-9]\d{0,11}(?:\/(?:recommendations|videos))?$/.test(pathname);
}

function getAllowedQueryParameters(pathname) {
    const allowed = new Set(["language"]);
    const isSearch = pathname === "/search/multi" || pathname === "/search/movie";

    if (PAGINATED_ENDPOINTS.has(pathname) || /\/recommendations$/.test(pathname)) {
        allowed.add("page");
    }

    if (isSearch) {
        allowed.add("query");
        allowed.add("include_adult");
    }

    return allowed;
}

function validateQueryParameters(pathname, searchParams) {
    const allowedParameters = getAllowedQueryParameters(pathname);

    for (const [name] of searchParams) {
        if (!allowedParameters.has(name) || searchParams.getAll(name).length !== 1) {
            return false;
        }
    }

    const language = searchParams.get("language");
    if (language !== null && !/^[a-z]{2}(?:-[A-Z]{2})?$/.test(language)) {
        return false;
    }

    const page = searchParams.get("page");
    if (page !== null && (!/^[1-9]\d{0,2}$/.test(page) || Number(page) > 500)) {
        return false;
    }

    const query = searchParams.get("query");
    if (
        (pathname === "/search/multi" || pathname === "/search/movie") &&
        (
            !query ||
            query.trim().length === 0 ||
            query.length > 200 ||
            /[\u0000-\u001f\u007f]/.test(query)
        )
    ) {
        return false;
    }

    const includeAdult = searchParams.get("include_adult");
    if (includeAdult !== null && includeAdult !== "true" && includeAdult !== "false") {
        return false;
    }

    return true;
}

export default function createTmdbRouter({
    tmdbLimiter,
    fetchImpl = globalThis.fetch,
    upstreamTimeoutMs = UPSTREAM_TIMEOUT_MS
} = {}) {
    if (typeof tmdbLimiter !== "function") {
        throw new TypeError("A TMDB rate limiter is required");
    }
    if (typeof fetchImpl !== "function") {
        throw new TypeError("A fetch implementation is required");
    }
    if (!Number.isInteger(upstreamTimeoutMs) || upstreamTimeoutMs < 1) {
        throw new TypeError("The TMDB upstream timeout must be a positive integer");
    }

    const router = express.Router();

    router.use(tmdbLimiter, async (req, res) => {
        if (req.method !== "GET") {
            res.set("Allow", "GET");
            return res.status(405).json({ message: "Method not allowed" });
        }

        const rawPath = (req.url || "").split("?", 1)[0];
        if (
            !rawPath.startsWith("/") ||
            rawPath.startsWith("//") ||
            rawPath.includes("%") ||
            rawPath.includes("\\") ||
            rawPath.includes("//")
        ) {
            return res.status(404).json({ message: "TMDB endpoint not found" });
        }

        if (!isAllowedEndpoint(rawPath)) {
            return res.status(404).json({ message: "TMDB endpoint not found" });
        }

        const requestUrl = new URL(req.url, "http://localhost");
        if (!validateQueryParameters(rawPath, requestUrl.searchParams)) {
            return res.status(400).json({ message: "Invalid TMDB query parameters" });
        }

        const apiKey = process.env.TMDB_API_KEY;
        if (typeof apiKey !== "string" || !apiKey.trim()) {
            return res.status(503).json({ message: "TMDB service is not configured" });
        }

        const upstreamUrl = new URL(rawPath.slice(1), TMDB_API_BASE_URL);
        upstreamUrl.searchParams.set("api_key", apiKey);
        for (const [name, value] of requestUrl.searchParams) {
            upstreamUrl.searchParams.set(name, value);
        }

        const controller = new AbortController();
        let timeoutId;
        const timeoutPromise = new Promise((_, reject) => {
            timeoutId = setTimeout(() => {
                controller.abort();
                reject(new Error("TMDB upstream timeout"));
            }, upstreamTimeoutMs);
        });

        try {
            const upstreamRequest = (async () => {
                const upstreamResponse = await fetchImpl(upstreamUrl, {
                    method: "GET",
                    redirect: "error",
                    signal: controller.signal
                });

                if (!upstreamResponse.ok) {
                    return {
                        status: upstreamResponse.status >= 400 && upstreamResponse.status < 600
                            ? upstreamResponse.status
                            : 502
                    };
                }

                return {
                    status: 200,
                    data: await upstreamResponse.json()
                };
            })();

            const result = await Promise.race([upstreamRequest, timeoutPromise]);
            if (result.status !== 200) {
                return res.status(result.status).json({ message: "TMDB request failed" });
            }

            return res.status(200).json(result.data);
        } catch {
            if (controller.signal.aborted) {
                return res.status(504).json({ message: "TMDB request timed out" });
            }

            return res.status(502).json({ message: "Unable to reach TMDB" });
        } finally {
            clearTimeout(timeoutId);
        }
    });

    return router;
}
