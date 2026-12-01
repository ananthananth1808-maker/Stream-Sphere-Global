import helmet from "helmet";

export default function createSecurityHeadersMiddleware({ nodeEnv }) {
    if (nodeEnv === "production") {
        return helmet();
    }

    return helmet({ strictTransportSecurity: false });
}
