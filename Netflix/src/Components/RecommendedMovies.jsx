import React, { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { fetchTmdbJson, getPosterUrl, FALLBACK_POSTER } from "../lib/tmdb";

const RecommendedMovies = ({ movieTitles }) => {

    const [movies, setMovies] = useState([]);
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState("");

    // ✅ Fetch single movie
    const fetchMovie = async (title) => {
        try {
            const data = await fetchTmdbJson("search/movie", {
                params: { query: title, include_adult: "false", language: "en-US", page: 1 },
            });
            return data.results?.[0] || null;

        } catch (error) {
            throw error;
        }
    };

    // ✅ Load all movies
    useEffect(() => {
        const loadMovies = async () => {
            if (!movieTitles || movieTitles.length === 0) {
                setLoading(false);
                return;
            }

            setLoading(true);

            try {
                const results = await Promise.allSettled(
                    movieTitles.map((title) => fetchMovie(title))
                );

                const successfulMovies = results
                    .filter((result) => result.status === "fulfilled")
                    .map((result) => result.value)
                    .filter(Boolean);
                const failures = results.filter((result) => result.status === "rejected");
                setMovies(successfulMovies);
                setError(successfulMovies.length === 0 && failures.length > 0
                    ? failures[0].reason?.message || "Unable to load recommendations."
                    : "");
            } finally {
                setLoading(false);
            }
        };

        loadMovies();
    }, [movieTitles]);

    // ✅ Loading UI
    if (loading) {
        return (
            <p className="text-white text-center py-10">
                Loading recommendations...
            </p>
        );
    }

    if (error) {
        return <p className="text-red-400 text-center py-10">Unable to load recommendations.</p>;
    }

    return (
        <div className="grid grid-cols-2 md:grid-cols-5 gap-4">
            {movies.map((movie) => {

                const imagePath = movie.poster_path || movie.backdrop_path;

                return (
                    <Link
                        to={`/movie/${movie.id}`}
                        key={movie.id}
                        className="bg-[#232323] rounded-lg overflow-hidden transition-transform duration-300 hover:scale-105"
                    >
                        <img
                            src={getPosterUrl(imagePath)}
                            className="w-full h-48 object-cover"
                            alt={movie.title}
                            onError={(e) => {
                                e.target.onerror = null;
                                e.target.src = FALLBACK_POSTER;
                            }}
                        />

                        <div className="p-2">
                            <h3 className="text-sm font-semibold text-white truncate">
                                {movie.title}
                            </h3>

                            <p className="text-xs text-gray-400">
                                {movie.release_date
                                    ? movie.release_date.slice(0, 4)
                                    : "N/A"}
                            </p>
                        </div>
                    </Link>
                );
            })}
        </div>
    );
};

export default RecommendedMovies;