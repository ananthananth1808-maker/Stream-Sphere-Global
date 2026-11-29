import axios from "axios";

export async function getAIRecommendation(preferences) {
    try {
        const response = await axios.post(
            "/api/ai/recommendations",
            preferences,
            { withCredentials: true }
        );

        return response.data.recommendations;
    } catch (error) {
        console.error(
            "AI Recommendation Error:",
            error.response?.data || error.message
        );

        return {
            error:
                error.response?.data?.message ||
                "Failed to get AI recommendations."
        };
    }
}