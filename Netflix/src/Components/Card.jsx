import React, { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import {
  fetchTmdbJson,
  getPosterUrl,
  FALLBACK_POSTER,
  getTmdbErrorMessage,
} from "../lib/tmdb";

const Card = ({ title, category, mediaType = "movie", data }) => {
  const [items, setItems] = useState(data || []);
  const [loading, setLoading] = useState(!data);
  const [error, setError] = useState("");
  const [retryAttempt, setRetryAttempt] = useState(0);

  useEffect(() => {
    if (data) {
      setItems(data);
      setLoading(false);
      setError("");
      return;
    }

    let active = true;
    if (!category) {
      setItems([]);
      setLoading(false);
      setError("");
      return () => {
        active = false;
      };
    }

    const load = async () => {
      setLoading(true);
      setError("");
      setItems([]);

      try {
        const endpoint = category?.startsWith("trending/")
          ? category
          : `${mediaType}/${category}`;
        const response = await fetchTmdbJson(endpoint, {
          params: { language: "en-US", page: 1 },
          retry: retryAttempt > 0,
        });
        if (active) setItems(Array.isArray(response?.results) ? response.results : []);
      } catch (err) {
        if (active) setError(getTmdbErrorMessage(err));
      } finally {
        if (active) setLoading(false);
      }
    };

    load();
    return () => {
      active = false;
    };
  }, [category, mediaType, data, retryAttempt]);

  return (
    <section className="mb-8">
      <h2 className="text-xl md:text-2xl font-semibold text-white mb-4">{title}</h2>
      {loading ? (
        <p className="text-gray-400">Loading...</p>
      ) : error ? (
        <div className="text-red-400">
          <p>Unable to load titles.</p>
          <button
            type="button"
            onClick={() => setRetryAttempt((attempt) => attempt + 1)}
            className="mt-3 rounded-sm bg-[#e50914] px-4 py-2 font-semibold text-white hover:bg-red-700"
          >
            Retry
          </button>
        </div>
      ) : items.length === 0 ? (
        <p className="text-gray-500">No titles available.</p>
      ) : (
        <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-5 lg:grid-cols-6 gap-4">
          {items.map((item) => {
            const itemMediaType = item.media_type === "tv" || item.media_type === "movie"
              ? item.media_type
              : mediaType;

            return (
            <Link
              key={`${itemMediaType}-${item.id}`}
              to={`/${itemMediaType}/${item.id}`}
              className="rounded-lg overflow-hidden bg-[#232323] transition-transform duration-300 hover:scale-105"
            >
              <img
                src={getPosterUrl(item.poster_path || item.backdrop_path)}
                alt={item.title || item.name || "Untitled"}
                className="w-full h-64 object-cover"
                onError={(event) => {
                  event.currentTarget.onerror = null;
                  event.currentTarget.src = FALLBACK_POSTER;
                }}
              />
              <div className="p-2">
                <p className="text-sm text-white truncate">{item.title || item.name || "Untitled"}</p>
              </div>
            </Link>
            );
          })}
        </div>
      )}
    </section>
  );
};

export default Card;