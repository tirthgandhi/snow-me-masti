import { Outlet } from "react-router-dom";
import Navbar from "../components/Navbar.jsx";
import Footer from "../components/Footer.jsx";

export default function AppLayout() {
  return (
    <div className="app-frame">
      <Navbar />
      <main className="app-main"><Outlet /></main>
      <Footer />
    </div>
  );
}
