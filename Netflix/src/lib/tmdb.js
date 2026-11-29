
const API_KEY = import.meta.env.VITE_TMDB_API_KEY;
const BASE_URL = "https://api.themoviedb.org/3";
const REQUEST_DEDUPE_WINDOW_MS = 1500;
const inFlightRequests = new Map();
export const POSTER_BASE_URL = "https://image.tmdb.org/t/p/w500";
export const BACKDROP_BASE_URL = "https://image.tmdb.org/t/p/original";
export const FALLBACK_POSTER = "https://placehold.co/500x750/141414/ffffff?text=No+Image";
export const FALLBACK_BACKDROP = "https://placehold.co/1920x1080/141414/ffffff?text=No+Image";

export const getTmdbErrorMessage = (error) => {
  if (error?.status === 401 || error?.status === 403) {
    return "TMDB rejected the API credentials. Check the TMDB API key configuration.";
  }
  if (error?.status) {
    return `TMDB returned HTTP ${error.status}. Please try again.`;
  }
  if (error?.name === "TypeError") {
    return "Unable to reach TMDB. Check your internet connection, VPN, proxy, or firewall, then retry.";
  }
  return error?.message || "Unable to load TMDB data.";
};

export const getPosterUrl = (path) =>
  path ? `${POSTER_BASE_URL}/${String(path).replace(/^\/+/, "")}` : FALLBACK_POSTER;

export const getBackdropUrl = (path) =>
  path ? `${BACKDROP_BASE_URL}/${String(path).replace(/^\/+/, "")}` : FALLBACK_BACKDROP;

export const fetchTmdbJson = async (endpoint, options = {}) => {
  try {
    if (!API_KEY) {
      throw new Error("TMDB API Key is missing. Check your .env file.");
    }

    if (typeof endpoint !== "string") {
      throw new Error(
        `Invalid endpoint. Expected string, received: ${typeof endpoint}`
      );
    }

    const params = new URLSearchParams(options.params || {});
    params.set("api_key", API_KEY);
    params.sort();

    const url = `${BASE_URL}/${endpoint.replace(/^\/+/, "")}?${params.toString()}`;

    const existingRequest = inFlightRequests.get(url);
    if (existingRequest) {
      if (options.retry && existingRequest.settled) {
        clearTimeout(existingRequest.cleanupTimer);
        inFlightRequests.delete(url);
      } else {
        return existingRequest.promise;
      }
    }

    console.log("TMDB Request:", url.replace(API_KEY, "HIDDEN"));

    const requestEntry = {
      promise: null,
      settled: false,
      cleanupTimer: null,
    };
    const request = (async () => {
      const response = await fetch(url);

      if (!response.ok) {
        const errorData = await response.json().catch(() => ({}));

        const error = new Error(
          `TMDB Error ${response.status}: ${
            errorData.status_message || response.statusText
          }`
        );
        error.status = response.status;
        throw error;
      }

      return response.json();
    })()
      .catch((error) => {
        console.error("TMDB Fetch Error:", error);
        throw error;
      })
      .finally(() => {
        requestEntry.settled = true;
        requestEntry.cleanupTimer = setTimeout(() => {
          if (inFlightRequests.get(url) === requestEntry) {
            inFlightRequests.delete(url);
          }
        }, REQUEST_DEDUPE_WINDOW_MS);
      });

    requestEntry.promise = request;
    inFlightRequests.set(url, requestEntry);
    return request;
  } catch (error) {
    console.error("TMDB Fetch Error:", error);
    throw error;
  }
};

export default fetchTmdbJson;
