import { create } from "zustand";
import axios from "axios";

axios.defaults.withCredentials = true;

const API_URL = "/api";

export const useAuthStore = create((set, get) => ({
  user: null,
  watchlist: [],
  authLoading: false,
  watchlistLoading: false,
  error: null,
  selectedProfileId: (typeof window !== 'undefined' && localStorage.getItem('selectedProfileId') && localStorage.getItem('selectedProfileId') !== "[object Object]") ? localStorage.getItem('selectedProfileId') : null,

  selectProfile: (profileId) => {
    const idStr = profileId ? String(profileId) : null;
    set({ selectedProfileId: idStr });
    if (idStr && idStr !== "null") {
      localStorage.setItem('selectedProfileId', idStr);
    } else {
      localStorage.removeItem('selectedProfileId');
    }
    get().fetchWatchlist();
  },

  // WATCHLIST METHODS
  fetchWatchlist: async () => {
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
      set({ watchlist: response.data.watchlist || [], watchlistLoading: false });
    } catch (err) {
      if (err?.response?.status !== 401) {
        console.error("Error fetching watchlist:", err);
      }
      set({ watchlist: [], watchlistLoading: false });
    }
  },

  addToWatchlist: async (movie) => {
    const { selectedProfileId } = get();
    try {
      await axios.post(`${API_URL}/watchlist/add`, { movie, profileId: selectedProfileId });
      set((state) => ({ watchlist: [...state.watchlist, movie] }));
    } catch (err) {
      console.error("Error adding to watchlist:", err);
    }
  },

  removeFromWatchlist: async (movieId) => {
    const { selectedProfileId } = get();
    try {
      await axios.post(`${API_URL}/watchlist/remove`, { movieId, profileId: selectedProfileId });
      set((state) => ({
        watchlist: state.watchlist.filter((m) => String(m.id) !== String(movieId)),
      }));
    } catch (err) {
      console.error("Error removing from watchlist:", err);
    }
  },

  // PROFILE METHODS
  addProfile: async (name, image) => {
    try {
      const response = await axios.post(`${API_URL}/profiles/add`, { name, image });
      set((state) => ({
        user: { ...state.user, profiles: response.data.profiles }
      }));
      return response.data.profiles;
    } catch (err) {
      console.error("Error adding profile:", err);
    }
  },

  deleteProfile: async (profileId) => {
    try {
      const response = await axios.post(`${API_URL}/profiles/delete`, { profileId });
      set((state) => ({
        user: { ...state.user, profiles: response.data.profiles }
      }));
      return response.data.profiles;
    } catch (err) {
      console.error("Error deleting profile:", err);
    }
  },

  // SIGN UP
  signup: async (username, email, password) => {
    set({ authLoading: true, error: null });
    try {
      const response = await axios.post(`${API_URL}/signup`, {
        username,
        email,
        password,
      });

      set({
        user: response.data.userDoc,
        authLoading: false,
      });
      get().fetchWatchlist();
    } catch (err) {
      set({
        error: err.response?.data?.message || err.message,
        authLoading: false,
      });
      throw err;
    }
  },

  // SIGN IN
  signin: async (email, password) => {
    set({ authLoading: true, error: null });
    try {
      const response = await axios.post(`${API_URL}/login`, {
        email,
        password,
      });

      set({
        user: response.data.userDoc,
        authLoading: false,
      });
      get().fetchWatchlist();
    } catch (err) {
      set({
        error: err.response?.data?.message || err.message,
        authLoading: false,
      });
      throw err;
    }
  },

  // CHECK AUTH STATE
  checkAuth: async () => {
    set({ authLoading: true });
    try {
      const response = await axios.get(`${API_URL}/fetch-user`);
      set({ user: response.data.user, authLoading: false });
      get().fetchWatchlist();
    } catch (err) {
      set({ user: null, authLoading: false });
    }
  },

  // LOG OUT
  logout: async () => {
    try {
      await axios.post(`${API_URL}/logout`);
      localStorage.removeItem('selectedProfileId');
      set({ user: null, watchlist: [], selectedProfileId: null });
    } catch (err) {
      console.error("Logout failed:", err);
    }
  },
}));

export default useAuthStore;
