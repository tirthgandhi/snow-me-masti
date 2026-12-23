import AppRoutes from "../routes/AppRoutes.jsx";
import { ToastProvider } from "../components/ToastProvider.jsx";

export default function App() {
  return <ToastProvider><AppRoutes /></ToastProvider>;
}
