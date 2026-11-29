const { GoogleGenerativeAI } = require("@google/generative-ai");
const dotenv = require("dotenv");
const path = require("path");

dotenv.config({ path: path.join(__dirname, "../Netflix/.env.local") });

const apiKey = process.env.VITE_GOOGLE_GENAI_API_KEY;

async function listModels() {
    console.log("Using API Key:", apiKey ? "Present" : "Missing");
    if (!apiKey) return;

    try {
        // Use fetch directly to avoid SDK issues
        const url = `https://generativelanguage.googleapis.com/v1beta/models?key=${apiKey}`;
        const response = await fetch(url);
        const data = await response.json();

        console.log("Status:", response.status);
        if (data.models) {
            console.log("Available Models:");
            data.models.forEach(m => console.log("- " + m.name));
        } else {
            console.log("No models returned. Response:", JSON.stringify(data, null, 2));
        }
    } catch (error) {
        console.error("Error:", error);
    }
}

listModels();
