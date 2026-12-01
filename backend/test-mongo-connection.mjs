
import "dotenv/config";
import mongoose from "mongoose";

const uri = process.env.MONGO_TEST_URI;

if (!uri) {
    throw new Error("MONGO_TEST_URI is missing from .env");
}

try {
    await mongoose.connect(uri, {
        serverSelectionTimeoutMS: 10000
    });

    const databaseName = mongoose.connection.db.databaseName;

    console.log("Connected database:", databaseName);

    if (databaseName !== "stream_sphere_test") {
        throw new Error("Wrong database selected!");
    }

    await mongoose.connection.db.admin().ping();

    console.log("MongoDB test connection: SUCCESS");
} catch (error) {
    console.error("MongoDB test connection: FAILED");
    console.error(error.message);
    process.exitCode = 1;
} finally {
    await mongoose.disconnect();
}
