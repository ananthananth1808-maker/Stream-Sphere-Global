import helmet from "helmet";

const securityHeaderOptions = {
    contentSecurityPolicy: {
        directives: {
            imgSrc: [
                "'self'",
                "data:",
                "https://image.tmdb.org",
                "https://placehold.co"
            ]
        }
    }
};

export default function createSecurityHeadersMiddleware({ nodeEnv }) {
    if (nodeEnv === "production") {
        return helmet(securityHeaderOptions);
    }

    return helmet({
        ...securityHeaderOptions,
        strictTransportSecurity: false
    });
}
