import { create } from "zustand";
import { persist, createJSONStorage } from "zustand/middleware";
import {
  DEFAULT_LOADOUT,
  DEFAULT_SKATER_ID,
  DEFAULT_SLED_ID,
  RACE_CONFIG,
  SKATER_BY_ID,
  SLED_BY_ID,
} from "@snow-me-masti/shared";
import { apiRoutes } from "../lib/api.js";
import { getAuthToken, setAuthToken } from "../lib/auth-token.js";
import { syncSocketAuth } from "../socket/client.js";
import { DEFAULT_KEYBINDS, cloneKeybinds, rebindKey } from "../lib/keybinds.js";
import { DEFAULT_SETTINGS } from "../lib/settings.js";

function sanitizeAccount(response) {
  if (!response) return null;
  const { token: _token, ...account } = response;
  void _token;
  return account;
}

function mergeSettings(raw) {
  const value = raw && typeof raw === "object" ? raw : {};
  return {
    ...DEFAULT_SETTINGS,
    ...value,
    keybinds: cloneKeybinds(value.keybinds || DEFAULT_KEYBINDS),
  };
}

export const useGameStore = create(
  persist(
    (set, get) => ({
      settings: mergeSettings(),
      guestName: "",
      skaterId: DEFAULT_SKATER_ID,
      sledId: DEFAULT_SLED_ID,
      token: getAuthToken(),
      account: null,
      authLoading: Boolean(getAuthToken()),
      authError: null,

      // ---------- Settings ----------
      setSetting: (key, value) => set((state) => ({
        settings: { ...state.settings, [key]: value },
      })),
      updateSettings: (partial) => set((state) => ({
        settings: { ...state.settings, ...partial },
      })),
      resetSettings: () => set((state) => ({
        settings: { ...mergeSettings(), quality: state.settings.quality, fullscreen: state.settings.fullscreen },
      })),
      setKeybind: (actionId, slot, code) => set((state) => ({
        settings: {
          ...state.settings,
          keybinds: rebindKey(state.settings.keybinds, actionId, slot, code),
        },
      })),
      resetKeybinds: () => set((state) => ({
        settings: { ...state.settings, keybinds: cloneKeybinds(DEFAULT_KEYBINDS) },
      })),
      setFullscreen: async (enabled) => {
        try {
          if (enabled) {
            if (!document.fullscreenElement) await document.documentElement.requestFullscreen();
          } else if (document.fullscreenElement) {
            await document.exitFullscreen();
          }
          set((state) => ({
            settings: { ...state.settings, fullscreen: Boolean(document.fullscreenElement) },
          }));
          return { ok: true };
        } catch (error) {
          return { ok: false, message: error?.message || "Fullscreen was blocked by the browser." };
        }
      },

      // ---------- Identity ----------
      setGuestName: (guestName) => set({ guestName: String(guestName || "").slice(0, RACE_CONFIG.MAX_NAME_LENGTH) }),
      setSkaterId: (skaterId) => set({ skaterId: SKATER_BY_ID[skaterId] ? skaterId : DEFAULT_SKATER_ID }),
      setSledId: (sledId) => set({ sledId: SLED_BY_ID[sledId] ? sledId : DEFAULT_SLED_ID }),

      // ---------- Auth ----------
      hydrateAuth: async () => {
        const token = get().token;
        if (!token) {
          set({ authLoading: false, account: null });
          return;
        }
        set({ authLoading: true, authError: null });
        try {
          const account = sanitizeAccount(await apiRoutes.me(token));
          set({ account, authLoading: false });
          if (account?.profile?.displayName) {
            set({ guestName: account.profile.displayName });
          }
        } catch (error) {
          if (error?.status === 401) {
            setAuthToken(null);
            set({ token: null, account: null, authLoading: false, authError: "Your session expired. Sign in again." });
            syncSocketAuth();
          } else {
            set({ authLoading: false, authError: error?.message || "Could not load your profile." });
          }
        }
      },
      login: async ({ identifier, password }) => {
        const response = await apiRoutes.login({ identifier, password });
        setAuthToken(response.token);
        syncSocketAuth();
        const account = sanitizeAccount(response);
        set((state) => ({
          token: response.token,
          account,
          authLoading: false,
          authError: null,
          guestName: account?.profile?.displayName || state.guestName,
        }));
        return account;
      },
      register: async ({ email, username, password }) => {
        const response = await apiRoutes.register({ email, username, password });
        setAuthToken(response.token);
        syncSocketAuth();
        const account = sanitizeAccount(response);
        set((state) => ({
          token: response.token,
          account,
          authLoading: false,
          authError: null,
          guestName: account?.profile?.displayName || username || state.guestName,
        }));
        return account;
      },
      logout: () => {
        setAuthToken(null);
        set({ token: null, account: null, authError: null, authLoading: false });
        syncSocketAuth();
      },
      refreshAccount: async () => {
        if (!get().token) return null;
        try {
          const account = sanitizeAccount(await apiRoutes.me());
          set({ account, authLoading: false });
          return account;
        } catch (error) {
          if (error?.status === 401) get().logout();
          return null;
        }
      },
      patchAccount: (partial) => set((state) => {
        if (!state.account) return {};
        return {
          account: {
            ...state.account,
            ...partial,
            profile: { ...state.account.profile, ...(partial.profile || {}) },
          },
        };
      }),

      // ---------- Shop (server-validated) ----------
      buyItem: async (itemId) => {
        const result = await apiRoutes.buyItem(itemId);
        set((state) => {
          if (!state.account) return {};
          return {
            account: {
              ...state.account,
              profile: { ...state.account.profile, ...(result.profile || {}) },
              inventory: result.inventory || state.account.inventory,
              achievements: result.unlockedAchievements?.length
                ? [
                  ...(state.account.achievements || []),
                  ...result.unlockedAchievements.map((achievementId) => ({ achievementId, unlockedAt: new Date().toISOString() })),
                ]
                : state.account.achievements,
            },
          };
        });
        return result;
      },
      equipItem: async (itemId) => {
        const result = await apiRoutes.equipItem(itemId);
        set((state) => {
          if (!state.account) return {};
          return {
            account: {
              ...state.account,
              profile: { ...state.account.profile, ...(result.profile || {}) },
            },
          };
        });
        return result;
      },
    }),
    {
      name: "snowmasti:game:v2",
      storage: createJSONStorage(() => localStorage),
      version: 2,
      partialize: (state) => ({
        settings: state.settings,
        guestName: state.guestName,
        skaterId: state.skaterId,
        sledId: state.sledId,
      }),
      merge: (persisted, current) => {
        const saved = persisted && typeof persisted === "object" ? persisted : {};
        return {
          ...current,
          ...saved,
          settings: mergeSettings(saved.settings),
          skaterId: SKATER_BY_ID[saved.skaterId] ? saved.skaterId : current.skaterId,
          sledId: SLED_BY_ID[saved.sledId] ? saved.sledId : current.sledId,
        };
      },
    },
  ),
);

/** Display name for racing: account profile wins, otherwise the remembered guest name. */
export function selectRacerName(state) {
  return state.account?.profile?.displayName || state.guestName || "";
}

/** Equipped cosmetic loadout from the signed-in profile, or defaults for guests. */
export function selectLoadout(state) {
  return { ...DEFAULT_LOADOUT, ...(state.account?.profile?.loadout || {}) };
}

/** Loadout actually used in a live room: server room loadout (authoritative in MP) wins. */
export function effectiveLoadout(profileLoadout, roomLoadout) {
  return { ...(profileLoadout || {}), ...(roomLoadout || {}) };
}
