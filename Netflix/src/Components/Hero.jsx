import { Bookmark, Play, Search } from "lucide-react"
import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import useAuthStore from "../store/authstore";
import {
  fetchTmdbJson,
  getBackdropUrl,
  FALLBACK_BACKDROP,
  getTmdbErrorMessage,
} from "../lib/tmdb";

const Hero = ({ mediaType = "movie" }) => {
  const [movie, setMovie] = useState(null);
  const [error, setError] = useState("");
  const [retryAttempt, setRetryAttempt] = useState(0);
  const { watchlist, addToWatchlist, removeFromWatchlist } = useAuthStore();

  useEffect(() => {
    let active = true;
    const fetchPath = mediaType === "tv" ? "tv/popular" : "movie/upcoming";

    const loadFeaturedTitle = async () => {
      try {
        const res = await fetchTmdbJson(fetchPath, {
          params: {
            language: 'en-US',
            page: 1,
          },
          retry: retryAttempt > 0,
        });
        if (!active) return;
        if (Array.isArray(res?.results) && res.results.length > 0) {
          const randomIndex = Math.floor(Math.random() * res.results.length);
          setMovie(res.results[randomIndex]);
        } else {
          setError(`${mediaType === "tv" ? "TV shows" : "Movies"} returned no featured titles. Please retry.`);
        }
      } catch (err) {
        if (active) setError(getTmdbErrorMessage(err));
      }
    };

    loadFeaturedTitle();

    return () => {
      active = false;
    };
  }, [mediaType, retryAttempt]);

  const handleWatchlist = () => {
    if (!movie) return;
    const isSaved = (watchlist || []).some(m => String(m.id) === String(movie.id));
    if (isSaved) {
      removeFromWatchlist(movie.id);
    } else {
      addToWatchlist(movie);
    }
  };

  if (!movie) {
    return (
      <div className="h-[70vh] w-full bg-[#141414] rounded-2xl flex flex-col items-center justify-center gap-4">
        <span className={error ? "text-red-400" : "text-gray-600"}>
          {error ? "Unable to load the featured title." : "Loading..."}
        </span>
        {error && (
          <button
            type="button"
            onClick={() => {
              setError("");
              setRetryAttempt((attempt) => attempt + 1);
            }}
            className="rounded-sm bg-[#e50914] px-5 py-2 font-semibold text-white hover:bg-red-700"
          >
            Retry
          </button>
        )}
      </div>
    );
  }

  const isSaved = (watchlist || []).some(m => String(m.id) === String(movie.id));

  return (
    <div className="text-white relative">
      <div className="absolute inset-0 bg-gradient-to-b from-black/70 via-transparent to-black/40 z-10 pointer-events-none"></div>
      <img
        src={getBackdropUrl(movie.backdrop_path)}
        alt={movie.title || movie.name}
        className="w-full rounded-2xl h-[70vh] object-center object-cover relative z-0"
        onError={(e) => {
          e.target.onerror = null;
          e.target.src = FALLBACK_BACKDROP;
        }}
      />
      <div className="flex space-x-2 md:space-x-4 absolute bottom-3 left-4 md:bottom-8 md:left-10 font-medium z-20">
        <button
          onClick={handleWatchlist}
          className='flex justify-center items-center bg-white hover:bg-gray-200 text-[#e50914] py-3 px-4 rounded-full cursor-pointer text-sm md:text-base'
        >
          <Bookmark className={`${isSaved ? 'fill-[#e50914]' : ''} mr-2 w-4 h-5 md:w-5 md:h-5`} />
          {isSaved ? 'Saved' : 'Save for Later'}
        </button>
        <Link to={`/${mediaType}/${movie.id}`}>
          <button className="flex justify-center items-center bg-white hover:bg-gray-200 text-[#e50914] py-3 px-4 rounded-full cursor-pointer text-sm md:text-base"><Play className="mr-2 w-4 h-5 md:w-5 md:h-5" />Watch Now</button>
        </Link>
      </div>
    </div>
  );
}

export default Hero