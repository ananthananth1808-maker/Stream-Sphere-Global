import React from "react";
import { Link } from "react-router-dom";
import useAuthStore from "../store/authstore";
import { getPosterUrl, FALLBACK_POSTER } from "../lib/tmdb";

const MyList = () => {
    const { watchlist, watchlistLoading, fetchWatchlist } = useAuthStore();

    React.useEffect(() => {
        fetchWatchlist();
    }, [fetchWatchlist]);

    if (watchlistLoading) {
        return (
            <div className="flex justify-center items-center h-screen bg-black">
                <div className="animate-spin rounded-full h-12 w-12 border-t-2 border-red-600"></div>
            </div>
        );
    }

    return (
        <div className="min-h-screen bg-black text-white p-8 pt-24">
            <h1 className="text-3xl font-bold mb-8">My List</h1>

            {watchlist && watchlist.length > 0 ? (
                <div className="grid grid-cols-2 md:grid-cols-4 lg:grid-cols-6 gap-6">
                    {watchlist.map((movie) => (
                        <Link
                            key={movie.id}
                            to={`/movie/${movie.id}`}
                            className="group relative overflow-hidden rounded-lg transition-transform duration-300 hover:scale-105"
                        >
                            <img
                                src={getPosterUrl(movie.poster_path || movie.backdrop_path)}
                                alt={movie.title || movie.name}
                                className="w-full h-auto"
                                onError={(event) => { event.currentTarget.onerror = null; event.currentTarget.src = FALLBACK_POSTER; }}
                            />
                            <div className="absolute inset-0 bg-black/0 bg-opacity-0 group-hover:bg-opacity-60 transition-opacity duration-300 flex items-center justify-center p-4">
                                <p className="text-sm font-semibold opacity-0 group-hover:opacity-100 text-center">
                                    {movie.title || movie.name}
                                </p>
                            </div>
                        </Link>
                    ))}
                </div>
            ) : (
                <div className="text-center py-20">
                    <p className="text-xl text-gray-500 mb-6">You haven't added any movies to your list yet.</p>
                    <Link to="/" className="bg-[#e50914] px-6 py-2 rounded font-semibold hover:bg-red-700 transition-colors">
                        Browse Movies
                    </Link>
                </div>
            )}
        </div>
    );
};

export default MyList;
