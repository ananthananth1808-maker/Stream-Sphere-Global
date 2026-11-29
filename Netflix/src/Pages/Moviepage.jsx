import React from 'react'
import { useEffect } from 'react'
import { useParams } from 'react-router-dom';
import { useState } from 'react';
import { Play, Bookmark } from 'lucide-react';
import { Link } from 'react-router-dom';
import useAuthStore from '../store/authstore';
import { fetchTmdbJson, getPosterUrl, getBackdropUrl, FALLBACK_POSTER } from '../lib/tmdb';

const Moviepage = () => {
  const { type = "movie", id } = useParams();
  const [movie, setMovie] = useState(null);
  const [recommendations, setRecommendations] = useState([]);
  const [trailerKey, setTrailerKey] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const { watchlist, addToWatchlist, removeFromWatchlist } = useAuthStore();
  useEffect(() => {
    const category = type === "tv" ? "tv" : "movie";
    let active = true;
    setLoading(true);
    setError("");

    Promise.allSettled([
      fetchTmdbJson(`${category}/${id}`, { params: { language: "en-US" } }),
      fetchTmdbJson(`${category}/${id}/recommendations`, { params: { language: "en-US", page: 1 } }),
      fetchTmdbJson(`${category}/${id}/videos`, { params: { language: "en-US" } }),
    ]).then(([detailsResult, recommendedResult, videosResult]) => {
      if (!active) return;
      if (detailsResult.status === "rejected") {
        setError(detailsResult.reason?.message || "Unable to load title details.");
        setLoading(false);
        return;
      }
      setMovie(detailsResult.value);
      if (recommendedResult.status === "fulfilled") {
        setRecommendations(recommendedResult.value.results || []);
      }
      if (videosResult.status === "fulfilled") {
        const trailer = videosResult.value.results?.find((vid) => vid.type === "Trailer" && vid.site === "YouTube")
          || videosResult.value.results?.find((vid) => vid.site === "YouTube");
        setTrailerKey(trailer?.key || null);
      }
      setLoading(false);
    }).finally(() => {
      if (active) setLoading(false);
    });

    return () => { active = false; };
  }, [id, type]);
  if (loading) {
    return (
      <div className='flex items-center justify-center h-screen'>
        <span className='text-xl text-red-500' >Loading...</span>
      </div>
    );
  }
  if (error || !movie) {
    return (
      <div className='flex items-center justify-center h-screen'>
        <span className='text-xl text-red-500'>TMDB: {error || "Title unavailable."}</span>
      </div>
    );
  }

  return (
    <div className='min-h-screen bg-[#181818] text-white'>
      <div className='relative h-[60vh]' style={{ backgroundImage: `url(${getBackdropUrl(movie.backdrop_path || movie.poster_path)})`, backgroundSize: 'cover', backgroundPosition: 'center' }}>
        <div className='absolute inset-0 bg-gradient-to-t from-[#181818] via-transparent to-transparent'></div>
        <div className='absolute bottom-0 left-0 right-0 p-8 flex gap-6'>
          <img src={getPosterUrl(movie.poster_path)} alt={movie.title || movie.name}
            className='rounded-lg shadow-lg w-40 md:w-48 hidden md:block flex-shrink-0'
            onError={(event) => { event.currentTarget.onerror = null; event.currentTarget.src = FALLBACK_POSTER; }} />
          <div className='flex-1 flex flex-col justify-end pb-4 min-w-0'>
            <h1 className='text-3xl md:text-5xl font-bold mb-4 text-white break-words'>{movie.title || movie.name}</h1>
            <div className='flex items-center gap-4 mb-4'>
              <span className='text-yellow-400 text-lg'>⭐ {movie.vote_average?.toFixed(1)}</span>
              <span>{movie.release_date || movie.first_air_date}</span>
              <span>{movie.runtime || movie.episode_run_time?.[0]} min</span>
            </div>
            <div className='flex flex-wrap gap-2 mb-6'>
              {movie.genres && movie.genres.map((genre) => (
                <span key={genre.id} className='px-3 py-1 border border-white rounded-full text-sm'>{genre.name}</span>
              ))}
            </div>
            <p className='max-w-3xl text-gray-200 mb-6 leading-relaxed'>{movie.overview}</p>
            <div className="flex gap-4">
              {trailerKey && (
                <Link to={`https://www.youtube.com/watch?v=${trailerKey}`} target="_blank" rel="noreferrer">
                  <button className="flex items-center gap-2 bg-white hover:bg-gray-200 text-[#e50914] font-bold py-3 px-8 rounded-full cursor-pointer w-fit"><Play className="w-5 h-5" />Watch Now</button>
                </Link>
              )}
              <button
                onClick={() => {
                  const isSaved = watchlist.some(m => String(m.id) === String(movie.id));
                  if (isSaved) {
                    removeFromWatchlist(movie.id);
                  } else {
                    addToWatchlist(movie);
                  }
                }}
                className='flex items-center gap-2 bg-[#333] hover:bg-[#444] text-white font-bold py-3 px-8 rounded-full cursor-pointer w-fit border border-gray-500'
              >
                <Bookmark className={`${watchlist.some(m => String(m.id) === String(movie.id)) ? 'fill-red-600 text-red-600' : ''} w-5 h-5`} />
                {watchlist.some(m => String(m.id) === String(movie.id)) ? 'Saved' : 'My List'}
              </button>
            </div>
          </div>
        </div>
      </div>
      <div className="p-8">
        <h2 className="text-2xl font-semibold mb:4">Details</h2>
        <div className="bg-[23232323] rounded-lg shadow-lg p-6 flex flex-col
          md:flex-row gap-8">
          <div className="flex-1">
            <ul className="text-grey-300 space-y-3">
              <li className='flex-1'>
                <span className='font-semibold text-white '> Status: </span>
                <span className='ml-2'>{movie.status}</span>
              </li>
              <li>
                <span className='font-semibold text-white'>Release Date: </span>
                <span className='ml-2'>{movie.release_date || movie.first_air_date}</span>
              </li>
              <li>
                <span className='font-semibold text-white'>Original language: </span>
                <span className='ml-2'>{movie.original_language?.toUpperCase()}</span>
              </li>
              <li>
                <span className='font-semibold text-white'>Runtime: </span>
                <span className='ml-2'>{movie.runtime || movie.episode_run_time?.[0]} min</span>
              </li>
              <li >
                <span className='font-semibold text-white'>Spoken Languages: </span>
                <span>{movie.spoken_languages && movie.spoken_languages.length > 0 ? movie.spoken_languages
                  .map((lang) => lang.english_name).join(",") : "N/A"}</span>
              </li>
            </ul>
          </div>
          <div className='flex-1'>
            <h3 className='font-semibold text-white mb-2 '>Tagline</h3>
            <p className='italic text-grey-400 mb-6 '>{movie.tagline || "N/A"}</p>
            <h3 className='font-semibold text-white mb-2 '>Overview</h3>
            <p className='text-grey-200 '>{movie.overview}</p>
          </div>
        </div>
        <div>

        </div>
      </div>
      {recommendations.length > 0 && (
        <div className="p-8">
          <h2 className="text-2xl font-semibold mb-4">you might also like...</h2>
          <div className='grid grid-cols-2 md:grid-cols-5 gap-4'>
            {recommendations.slice(0, 10).map((rec) => (
              <div key={rec.id} className="mb-4 flex gap-4 bg-[#232323] overflow-hidden rounded-lg shadow-lg">
                <Link to={`/${type === 'tv' ? 'tv' : 'movie'}/${rec.id}`}>
                  <img className='w-48 h-48 object-cover' src={getPosterUrl(rec.poster_path)} alt={rec.title || rec.name}
                    onError={(event) => { event.currentTarget.onerror = null; event.currentTarget.src = FALLBACK_POSTER; }} />
                  <div className='p-2'>
                    <h3 className='text-sm font-semibold'>{rec.title || rec.name}</h3>
                    <span className='text-xs text-grey-400'>
                      {(rec.release_date || rec.first_air_date)?.slice(0, 4)}
                    </span>
                  </div>
                </Link>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  )
}

export default Moviepage