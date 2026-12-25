import AppRoutes from "../routes/AppRoutes.jsx";
import { ToastProvider } from "../components/ToastProvider.jsx";
import { RoomProvider } from "../context/RoomProvider.jsx";

export default function App() {
  return (
    <ToastProvider>
      <RoomProvider>
        <AppRoutes />
      </RoomProvider>
    </ToastProvider>
  );
}
