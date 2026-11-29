import dotenv from 'dotenv';
import fetch from 'node-fetch';

dotenv.config({ path: '../Netflix/.env.local' });

const apiKey = process.env.VITE_GOOGLE_GENAI_API_KEY;

async function testKey() {
    console.log("Testing API Key:", apiKey ? "Present" : "Missing");
    if (!apiKey) return;

    const url = `https://generativelanguage.googleapis.com/v1beta/models/gemini-1.5-flash:generateContent?key=${apiKey}`;

    try {
        const response = await fetch(url, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
                contents: [{ parts: [{ text: "Hello" }] }]
            })
        });

        const data = await response.json();
        console.log("Response Status:", response.status);
        console.log("Response Body:", JSON.stringify(data, null, 2));
    } catch (error) {
        console.error("Fetch Error:", error);
    }
}

testKey();
