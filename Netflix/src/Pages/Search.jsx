import React, { useEffect, useState } from "react";
import { useSearchParams, Link } from "react-router-dom";
import {
    fetchTmdbJson,
    getPosterUrl,
    FALLBACK_POSTER,
    getTmdbErrorMessage,
} from "../lib/tmdb";

const Search = () => {
    const [searchParams] = useSearchParams();
    const query = (searchParams.get("q") || "").trim();
    const [results, setResults] = useState([]);
    const [isLoading, setIsLoading] = useState(false);
    const [error, setError] = useState("");
    const [retryAttempt, setRetryAttempt] = useState(0);

    useEffect(() => {
        let active = true;

        const loadResults = async () => {
            if (!query) {
                setResults([]);
                setError("");
                setIsLoading(false);
                return;
            }

            setIsLoading(true);
            setError("");
            setResults([]);

            try {
                const data = await fetchTmdbJson("search/multi", {
                    params: { query, include_adult: "false", language: "en-US", page: 1 },
                    retry: retryAttempt > 0,
                });
                if (!active) return;
                const searchResults = Array.isArray(data?.results) ? data.results : [];
                setResults(searchResults.filter(
                    (item) => item.media_type === "movie" || item.media_type === "tv"
                ));
            } catch (fetchError) {
                if (!active) return;
                setError(getTmdbErrorMessage(fetchError));
            } finally {
                if (active) setIsLoading(false);
            }
        };

        loadResults();
        return () => {
            active = false;
        };
    }, [query, retryAttempt]);

    return (
        <div className="min-h-screen bg-black text-white p-8 pt-24">
            <h1 className="text-2xl font-bold mb-6">
                {query ? (
                    <>Results for: <span className="text-gray-400 italic">"{query}"</span></>
                ) : (
                    "Search titles"
                )}
            </h1>

            {isLoading ? (
                <div className="flex justify-center items-center h-64">
                    <div className="animate-spin rounded-full h-12 w-12 border-t-2 border-red-600"></div>
                </div>
            ) : error ? (
                <div className="text-center py-20">
                    <p className="text-xl text-red-400">Unable to load search results.</p>
                    <button
                        type="button"
                        onClick={() => setRetryAttempt((attempt) => attempt + 1)}
                        className="mt-5 rounded-sm bg-[#e50914] px-5 py-2 font-semibold text-white hover:bg-red-700"
                    >
                        Retry
                    </button>
                </div>
            ) : results.length > 0 ? (
                <div className="grid grid-cols-2 md:grid-cols-4 lg:grid-cols-6 gap-6">
                    {results.map((item) => (
                        <Link
                            key={`${item.media_type}-${item.id}`}
                            to={`/${item.media_type}/${item.id}`}
                            className="group relative overflow-hidden rounded-lg transition-transform duration-300 hover:scale-105"
                        >
                            <img
                                src={getPosterUrl(item.poster_path || item.backdrop_path)}
                                alt={item.title || item.name || "Untitled"}
                                className="w-full h-auto rounded-lg shadow-lg"
                                onError={(e) => {
                                    e.target.onerror = null;
                                    e.target.src = FALLBACK_POSTER;
                                }}
                            />
                           <div className="absolute inset-0 flex items-center justify-center bg-black/0 p-4 transition-colors duration-300 group-hover:bg-black/60">
    <p className="text-center text-sm font-semibold text-white opacity-0 transition-opacity duration-300 group-hover:opacity-100">
        {item.title || item.name || "Untitled"}
    </p>
</div>
                        </Link>
                    ))}
                </div>
            ) : !query ? (
                <div className="text-center py-20">
                    <p className="text-xl text-gray-500">Enter a title to search for movies and TV shows.</p>
                </div>
            ) : (
                <div className="text-center py-20">
                    <p className="text-xl text-gray-500">No results found for "{query}".</p>
                </div>
            )}
        </div>
    );
};

export default Search;
