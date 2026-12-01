
import mongoose from "mongoose";

export async function connectToDB() {
    try {
        const isTestMode = process.env.NODE_ENV === "test";

        const uri = isTestMode
            ? process.env.MONGO_TEST_URI
            : process.env.MONGO_URI;

        const expectedDatabase = isTestMode
            ? "stream_sphere_test"
            : "netflix";

        if (!uri) {
            throw new Error(
                isTestMode
                    ? "MONGO_TEST_URI is not set"
                    : "MONGO_URI is not set"
            );
        }

        console.log(
            `Connecting to MongoDB (${isTestMode ? "TEST" : "PRODUCTION"} mode)...`
        );

        const conn = await mongoose.connect(uri, {
            family: 4,
        });

        const actualDatabase = conn.connection.db.databaseName;

        if (actualDatabase !== expectedDatabase) {
            await mongoose.disconnect();
            throw new Error(
                `Database mismatch! Expected ${expectedDatabase}, got ${actualDatabase}`
            );
        }

        console.log(
            `SUCCESS: MongoDB connected to ${actualDatabase}`,
            conn.connection.host
        );

    } catch (error) {
        console.error("CRITICAL: MongoDB Connection Error");
        console.error("- Message:", error.message);
        await mongoose.disconnect().catch(() => {});
        process.exit(1);
    }
}
