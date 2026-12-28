import { useEffect } from "react";
import AppRoutes from "../routes/AppRoutes.jsx";
import { ToastProvider } from "../components/ToastProvider.jsx";
import { RoomProvider } from "../context/RoomProvider.jsx";
import { useGameStore } from "../store/useGameStore.js";
import { gameAudio } from "../audio/engine.js";

/**
 * App-wide side effects that are not tied to one screen: restoring the JWT
 * account on boot, keeping the Web Audio engine in sync with saved volumes
 * and applying the UI scale preference.
 */
function AppBridge() {
  const settings = useGameStore((state) => state.settings);
  const hydrateAuth = useGameStore((state) => state.hydrateAuth);

  useEffect(() => {
    hydrateAuth();
  }, [hydrateAuth]);

  useEffect(() => {
    gameAudio.setVolumes({
      master: settings.masterVolume,
      music: settings.musicVolume,
      effects: settings.effectsVolume,
    });
  }, [settings.masterVolume, settings.musicVolume, settings.effectsVolume]);

  useEffect(() => {
    document.documentElement.style.setProperty("--ui-scale", String((Number(settings.uiScale) || 100) / 100));
  }, [settings.uiScale]);

  useEffect(() => {
    const unlock = () => {
      const current = useGameStore.getState().settings;
      gameAudio.setVolumes({
        master: current.masterVolume,
        music: current.musicVolume,
        effects: current.effectsVolume,
      });
      gameAudio.startMusic();
    };
    window.addEventListener("pointerdown", unlock, { once: true, passive: true });
    window.addEventListener("keydown", unlock, { once: true });
    return () => {
      window.removeEventListener("pointerdown", unlock);
      window.removeEventListener("keydown", unlock);
    };
  }, []);

  return null;
}

export default function App() {
  return (
    <ToastProvider>
      <RoomProvider>
        <AppBridge />
        <AppRoutes />
      </RoomProvider>
    </ToastProvider>
  );
}
