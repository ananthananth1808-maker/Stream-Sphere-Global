import jwt from "jsonwebtoken";

export function createAuthenticateUser({ UserModel, RevokedTokenModel, jwtSecret }) {
    return async (req, res, next) => {
        try {
            const token = req.cookies?.token;

            if (!token) {
                return res.status(401).json({
                    message: "Authentication required"
                });
            }

            const decoded = jwt.verify(token, jwtSecret());

            if (typeof decoded.jti !== "string") {
                return res.status(401).json({
                    message: "Invalid or expired authentication token"
                });
            }

            const revokedToken = await RevokedTokenModel.exists({ jti: decoded.jti });

            if (revokedToken) {
                return res.status(401).json({
                    message: "Invalid or expired authentication token"
                });
            }

            const user = await UserModel.findById(decoded.id).select("-password");

            if (!user) {
                return res.status(401).json({
                    message: "User not found"
                });
            }

            req.user = user;
            return next();
        } catch {
            return res.status(401).json({
                message: "Invalid or expired authentication token"
            });
        }
    };
}

export function requireAdmin(req, res, next) {
    if (!req.user || req.user.role !== "admin") {
        return res.status(403).json({
            message: "Access denied. Admin privileges required."
        });
    }

    return next();
}
