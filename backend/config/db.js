import mongoose from "mongoose";

export async function connectToDB() {
    try {
        const uri = process.env.MONGO_URI;
        if (!uri) {
            console.log("MONGO_URI is not set. Did dotenv load .env from the backend folder?");
            process.exit(1);
        }
        console.log("Connecting to MongoDB...");
        const conn = await mongoose.connect(uri, {
            family: 4, // Force IPv4 to avoid TLS handshake issues on some dual-stack networks
        });
        console.log("SUCCESS: MongoDB connected", conn.connection.host);
    } catch (error) {
        console.error("CRITICAL: MongoDB Connection Error");
        console.error("- Message:", error.message);
        if (error.message.includes("SSL routines")) {
            console.error("- Suggested Fix: This is an SSL/TLS error. Please ensure your IP address is whitelisted in MongoDB Atlas Network Access (0.0.0.0/0).");
        }
        process.exit(1);
    }
}