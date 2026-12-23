import { Route, Routes } from "react-router-dom";
import AppLayout from "../layouts/AppLayout.jsx";
import AuthPage from "../pages/AuthPage.jsx";
import CreateRoomPage from "../pages/CreateRoomPage.jsx";
import CustomizationPage from "../pages/CustomizationPage.jsx";
import DashboardPage from "../pages/DashboardPage.jsx";
import ExploreRoutesPage from "../pages/ExploreRoutesPage.jsx";
import GameplayPage from "../pages/GameplayPage.jsx";
import JoinRoomPage from "../pages/JoinRoomPage.jsx";
import LandingPage from "../pages/LandingPage.jsx";
import LeaderboardPage from "../pages/LeaderboardPage.jsx";
import LobbyPage from "../pages/LobbyPage.jsx";
import NotFoundPage from "../pages/NotFoundPage.jsx";
import ProfilePage from "../pages/ProfilePage.jsx";
import PublicRoomsPage from "../pages/PublicRoomsPage.jsx";
import RaceHistoryPage from "../pages/RaceHistoryPage.jsx";
import RaceResultsPage from "../pages/RaceResultsPage.jsx";

export default function AppRoutes() {
  return (
    <Routes>
      <Route path="/" element={<LandingPage />} />
      <Route path="/login" element={<AuthPage mode="login" />} />
      <Route path="/register" element={<AuthPage mode="register" />} />
      <Route path="/forgot-password" element={<AuthPage mode="forgot" />} />
      <Route element={<AppLayout />}>
        <Route path="/routes" element={<ExploreRoutesPage />} />
        <Route path="/dashboard" element={<DashboardPage />} />
        <Route path="/profile" element={<ProfilePage />} />
        <Route path="/rooms/create" element={<CreateRoomPage />} />
        <Route path="/rooms/join" element={<JoinRoomPage />} />
        <Route path="/rooms" element={<PublicRoomsPage />} />
        <Route path="/lobby/:roomCode" element={<LobbyPage />} />
        <Route path="/customize/character" element={<CustomizationPage kind="character" />} />
        <Route path="/customize/sled" element={<CustomizationPage kind="sled" />} />
        <Route path="/leaderboard" element={<LeaderboardPage />} />
        <Route path="/history" element={<RaceHistoryPage />} />
      </Route>
      <Route path="/game/:roomCode" element={<GameplayPage />} />
      <Route path="/results/:raceId" element={<RaceResultsPage />} />
      <Route path="*" element={<NotFoundPage />} />
    </Routes>
  );
}
