import express from "express";
import path from "node:path";
import { fileURLToPath } from "node:url";

const FRONTEND_DIST_DIR = fileURLToPath(
    new URL("../Netflix/dist/", import.meta.url)
);

const FRONTEND_ROUTES = new Set([
    "/",
    "/movies",
    "/tvshows",
    "/new-popular",
    "/search",
    "/mylist",
    "/profiles",
    "/signin",
    "/signup",
    "/ai-recommendation",
    "/faq",
    "/help",
    "/privacy",
    "/terms",
    "/contact",
    "/admin/contacts",
    "/speedtest"
]);

const STATIC_ASSET_PREFIXES = [
    "/assets",
    "/fonts",
    "/icons",
    "/images",
    "/img",
    "/media",
    "/scripts",
    "/static",
    "/styles"
];

function decodePathname(pathname) {
    try {
        let decodedPathname = decodeURIComponent(pathname);

        while (/%[0-9a-f]{2}/i.test(decodedPathname)) {
            const nextPathname = decodeURIComponent(decodedPathname);
            if (nextPathname === decodedPathname) {
                break;
            }
            decodedPathname = nextPathname;
        }

        return decodedPathname;
    } catch {
        return null;
    }
}

function isApiPath(pathname) {
    const normalizedPath = pathname
        .replace(/\\/g, "/")
        .replace(/\/+/g, "/")
        .toLowerCase();

    return normalizedPath === "/api" || normalizedPath.startsWith("/api/");
}

function explicitlyAcceptsHtml(acceptHeader = "") {
    return acceptHeader.split(",").some((mediaRange) => {
        const [mediaType, ...parameters] = mediaRange.split(";");
        if (mediaType.trim().toLowerCase() !== "text/html") {
            return false;
        }

        const qualityParameter = parameters.find((parameter) =>
            /^q\s*=/i.test(parameter.trim())
        );
        if (!qualityParameter) {
            return true;
        }

        const quality = Number(qualityParameter.trim().slice(qualityParameter.indexOf("=") + 1));
        return Number.isFinite(quality) && quality > 0 && quality <= 1;
    });
}

function isStaticAssetPath(pathname) {
    return STATIC_ASSET_PREFIXES.some((prefix) =>
        pathname === prefix || pathname.startsWith(`${prefix}/`)
    );
}

function isFrontendRoute(pathname) {
    const normalizedPath = pathname.toLowerCase();

    return FRONTEND_ROUTES.has(normalizedPath) ||
        /^\/(?:movie|tv)\/[^/]+$/.test(normalizedPath);
}

export default function createFrontendRouter({
    distDir = FRONTEND_DIST_DIR
} = {}) {
    const router = express.Router();
    const resolvedDistDir = path.resolve(distDir);
    const indexPath = path.join(resolvedDistDir, "index.html");

    router.use((req, res, next) => {
        const decodedPathname = decodePathname(req.path);
        if (!decodedPathname || isApiPath(decodedPathname)) {
            return next("router");
        }

        res.locals.frontendPathname = decodedPathname;
        return next();
    });

    router.use(express.static(resolvedDistDir, {
        index: false,
        fallthrough: true
    }));

    router.get(/.*/, (req, res, next) => {
        const pathname = res.locals.frontendPathname;
        const normalizedPath = pathname.length > 1
            ? pathname.replace(/\/+$/, "")
            : pathname;

        if (
            !explicitlyAcceptsHtml(req.get("accept")) ||
            isStaticAssetPath(normalizedPath.toLowerCase()) ||
            (!isFrontendRoute(normalizedPath) && path.extname(normalizedPath) !== "")
        ) {
            return next();
        }

        return res.sendFile(indexPath, (error) => {
            if (error) {
                next(error);
            }
        });
    });

    return router;
}
