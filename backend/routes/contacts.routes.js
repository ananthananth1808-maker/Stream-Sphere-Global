import express from "express";

export default function createContactsRouter({
    authenticateUser,
    requireAdmin,
    ContactModel
}) {
    const router = express.Router();

    router.get(
        '/api/contacts',
        authenticateUser,
        requireAdmin,
        async (_req, res) => {
            try {
                const contacts = await ContactModel.find()
                    .sort({ createdAt: -1 })
                    .lean();

                return res.status(200).json(contacts);
            } catch (error) {
                console.error("Fetch contacts error:", error);

                return res.status(500).json({
                    message: "Failed to fetch contacts"
                });
            }
        }
    );

    return router;
}
