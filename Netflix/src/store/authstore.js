import { create } from "zustand";
import axios from "axios";

axios.defaults.withCredentials = true;

const API_URL = "/api";
const AUTH_INVALIDATION_KEY = "stream-sphere:auth-invalidation";
let authGeneration = 0;
let authBroadcastChannel = null;

const getStoredProfileId = () => {
  if (typeof window === 'undefined') {
    return null;
  }

  try {
    const profileId = window.localStorage.getItem('selectedProfileId');
    return profileId && profileId !== "[object Object]" ? profileId : null;
  } catch (error) {
    console.error("Unable to read selected profile:", error);
    return null;
  }
};

const invalidateForUnauthorized = (error, get, requestGeneration) => {
  if (error?.response?.status !== 401) {
    return false;
  }

  if (requestGeneration === authGeneration) {
    get().invalidateSession({ broadcast: true });
  }
  return true;
};

export const useAuthStore = create((set, get) => ({
  user: null,
  watchlist: [],
  authLoading: true,
  watchlistLoading: false,
  error: null,
  selectedProfileId: getStoredProfileId(),

  invalidateSession: ({ broadcast = false } = {}) => {
    authGeneration += 1;
    set({
      user: null,
      watchlist: [],
      selectedProfileId: null,
      authLoading: false,
      watchlistLoading: false,
      error: null,
    });

    if (typeof window === 'undefined') {
      return;
    }

    try {
      window.localStorage.removeItem('selectedProfileId');
    } catch (error) {
      console.error("Unable to clear selected profile:", error);
    }

    if (broadcast) {
      try {
        window.localStorage.setItem(
          AUTH_INVALIDATION_KEY,
          `${Date.now()}-${Math.random()}`
        );
      } catch (storageError) {
        if (!authBroadcastChannel) {
          console.error("Unable to synchronize authentication state across tabs:", storageError);
          return;
        }

        try {
          authBroadcastChannel.postMessage({ type: AUTH_INVALIDATION_KEY });
        } catch (channelError) {
          console.error("Unable to synchronize authentication state across tabs:", channelError);
        }
      }
    }
  },

  selectProfile: (profileId) => {
    const idStr = profileId ? String(profileId) : null;
    set({ selectedProfileId: idStr });
    try {
      if (idStr && idStr !== "null") {
        window.localStorage.setItem('selectedProfileId', idStr);
      } else {
        window.localStorage.removeItem('selectedProfileId');
      }
    } catch (error) {
      console.error("Unable to persist selected profile:", error);
    }
    get().fetchWatchlist();
  },

  // WATCHLIST METHODS
  fetchWatchlist: async () => {
    const requestGeneration = authGeneration;
    const { selectedProfileId, user } = get();
    if (!user) {
      set({ watchlist: [], watchlistLoading: false });
      return;
    }

    set({ watchlistLoading: true });
    try {
      const response = await axios.get(`${API_URL}/watchlist`, {
        params: { profileId: selectedProfileId }
      });
      if (requestGeneration !== authGeneration) {
        return;
      }
      set({ watchlist: response.data.watchlist || [], watchlistLoading: false });
    } catch (err) {
      if (requestGeneration !== authGeneration) {
        return;
      }
      if (!invalidateForUnauthorized(err, get, requestGeneration)) {
        console.error("Error fetching watchlist:", err);
      }
      set({ watchlist: [], watchlistLoading: false });
    }
  },

  addToWatchlist: async (movie) => {
    if (!get().user) {
      return;
    }
    const requestGeneration = authGeneration;
    const { selectedProfileId } = get();
    try {
      await axios.post(`${API_URL}/watchlist/add`, { movie, profileId: selectedProfileId });
      if (requestGeneration !== authGeneration) {
        return;
      }
      set((state) => ({ watchlist: [...state.watchlist, movie] }));
    } catch (err) {
      if (requestGeneration !== authGeneration) {
        return;
      }
      if (!invalidateForUnauthorized(err, get, requestGeneration)) {
        console.error("Error adding to watchlist:", err);
      }
    }
  },

  removeFromWatchlist: async (movieId) => {
    if (!get().user) {
      return;
    }
    const requestGeneration = authGeneration;
    const { selectedProfileId } = get();
    try {
      await axios.post(`${API_URL}/watchlist/remove`, { movieId, profileId: selectedProfileId });
      if (requestGeneration !== authGeneration) {
        return;
      }
      set((state) => ({
        watchlist: state.watchlist.filter((m) => String(m.id) !== String(movieId)),
      }));
    } catch (err) {
      if (requestGeneration !== authGeneration) {
        return;
      }
      if (!invalidateForUnauthorized(err, get, requestGeneration)) {
        console.error("Error removing from watchlist:", err);
      }
    }
  },

  // PROFILE METHODS
  addProfile: async (name, image) => {
    if (!get().user) {
      return;
    }
    const requestGeneration = authGeneration;
    try {
      const response = await axios.post(`${API_URL}/profiles/add`, { name, image });
      if (requestGeneration !== authGeneration) {
        return;
      }
      set((state) => ({
        user: { ...state.user, profiles: response.data.profiles }
      }));
      return response.data.profiles;
    } catch (err) {
      if (requestGeneration !== authGeneration) {
        return;
      }
      if (!invalidateForUnauthorized(err, get, requestGeneration)) {
        console.error("Error adding profile:", err);
      }
    }
  },

  deleteProfile: async (profileId) => {
    if (!get().user) {
      return;
    }
    const requestGeneration = authGeneration;
    try {
      const response = await axios.post(`${API_URL}/profiles/delete`, { profileId });
      if (requestGeneration !== authGeneration) {
        return;
      }
      set((state) => ({
        user: { ...state.user, profiles: response.data.profiles }
      }));
      return response.data.profiles;
    } catch (err) {
      if (requestGeneration !== authGeneration) {
        return;
      }
      if (!invalidateForUnauthorized(err, get, requestGeneration)) {
        console.error("Error deleting profile:", err);
      }
    }
  },

  // SIGN UP
  signup: async (username, email, password) => {
    const requestGeneration = ++authGeneration;
    set({ authLoading: true, error: null });
    try {
      const response = await axios.post(`${API_URL}/signup`, {
        username,
        email,
        password,
      });

      if (requestGeneration !== authGeneration) {
        return false;
      }

      set({
        user: response.data.userDoc,
        authLoading: false,
      });
      get().fetchWatchlist();
      return true;
    } catch (err) {
      if (requestGeneration !== authGeneration) {
        return false;
      }
      set({
        error: err.response?.data?.message || err.message,
        authLoading: false,
      });
      throw err;
    }
  },

  // SIGN IN
  signin: async (email, password) => {
    const requestGeneration = ++authGeneration;
    set({ authLoading: true, error: null });
    try {
      const response = await axios.post(`${API_URL}/login`, {
        email,
        password,
      });

      if (requestGeneration !== authGeneration) {
        return false;
      }

      set({
        user: response.data.userDoc,
        authLoading: false,
      });
      get().fetchWatchlist();
      return true;
    } catch (err) {
      if (requestGeneration !== authGeneration) {
        return false;
      }
      set({
        error: err.response?.data?.message || err.message,
        authLoading: false,
      });
      throw err;
    }
  },

  // CHECK AUTH STATE
  checkAuth: async () => {
    const requestGeneration = ++authGeneration;
    set({ authLoading: true });
    try {
      const response = await axios.get(`${API_URL}/fetch-user`);
      if (requestGeneration !== authGeneration) {
        return;
      }
      set({ user: response.data.user, authLoading: false });
      get().fetchWatchlist();
    } catch (err) {
      if (requestGeneration !== authGeneration) {
        return;
      }
      if (err?.response?.status === 401) {
        get().invalidateSession({ broadcast: true });
      } else {
        console.error("Error checking authentication:", err);
        get().invalidateSession();
      }
    }
  },

  // LOG OUT
  logout: async () => {
    get().invalidateSession({ broadcast: true });
    try {
      await axios.post(`${API_URL}/logout`);
      return true;
    } catch (err) {
      console.error("Logout failed:", err);
      return false;
    }
  },
}));

const handleAuthStorage = (event) => {
  if (event.key === AUTH_INVALIDATION_KEY && event.newValue) {
    useAuthStore.getState().invalidateSession();
  }
};

const handleAuthBroadcast = (event) => {
  if (event.data?.type === AUTH_INVALIDATION_KEY) {
    useAuthStore.getState().invalidateSession();
  }
};

if (typeof window !== 'undefined') {
  window.addEventListener('storage', handleAuthStorage);
  if (typeof BroadcastChannel !== 'undefined') {
    try {
      authBroadcastChannel = new BroadcastChannel(AUTH_INVALIDATION_KEY);
      authBroadcastChannel.addEventListener('message', handleAuthBroadcast);
    } catch (error) {
      console.error("Unable to initialize cross-tab authentication channel:", error);
    }
  }
  if (import.meta.hot) {
    import.meta.hot.dispose(() => {
      window.removeEventListener('storage', handleAuthStorage);
      authBroadcastChannel?.removeEventListener('message', handleAuthBroadcast);
      authBroadcastChannel?.close();
      authBroadcastChannel = null;
    });
  }
}

export default useAuthStore;
