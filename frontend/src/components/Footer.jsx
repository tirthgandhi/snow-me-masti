import { Link } from "react-router-dom";
import { ArrowUpRight, Mountain } from "lucide-react";

export default function Footer() {
  return (
    <footer className="site-footer">
      <div className="footer-main">
        <Link className="brand" to="/">
          <span className="brand-mark"><Mountain size={20} /></span>
          <span className="brand-wordmark">SNOW ME <b>MASTI</b></span>
        </Link>
        <p>Ride Fast. Slide Hard. Have Masti!</p>
        <div className="footer-links">
          <Link to="/routes">Routes</Link>
          <Link to="/rooms">Find a room</Link>
          <Link to="/leaderboard">Leaderboard</Link>
          <Link to="/login">Player login <ArrowUpRight size={14} /></Link>
        </div>
      </div>
      <div className="footer-bottom">
        <span>© {new Date().getFullYear()} SNOW ME MASTI</span>
        <span>Built for the love of the downhill.</span>
      </div>
    </footer>
  );
}
