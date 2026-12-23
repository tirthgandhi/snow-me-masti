import { useState } from "react";
import { Link, NavLink } from "react-router-dom";
import { Menu, Mountain, X } from "lucide-react";
import { Button } from "./ui.jsx";

const links = [
  { to: "/routes", label: "Routes" },
  { to: "/rooms", label: "Find a room" },
  { to: "/leaderboard", label: "Leaderboard" },
];

export default function Navbar({ overlay = false }) {
  const [open, setOpen] = useState(false);
  return (
    <header className={`site-header ${overlay ? "site-header-overlay" : ""}`}>
      <div className="header-inner">
        <Link className="brand" to="/" aria-label="Snow Me Masti home" onClick={() => setOpen(false)}>
          <span className="brand-mark"><Mountain size={20} strokeWidth={2.2} /></span>
          <span className="brand-wordmark">SNOW ME <b>MASTI</b></span>
        </Link>
        <nav className={`primary-nav ${open ? "primary-nav-open" : ""}`} aria-label="Main navigation">
          {links.map((link) => (
            <NavLink
              key={link.to}
              to={link.to}
              onClick={() => setOpen(false)}
              className={({ isActive }) => `nav-link ${isActive ? "nav-link-active" : ""}`}
            >
              {link.label}
            </NavLink>
          ))}
          <div className="mobile-nav-actions">
            <Button as="link" to="/login" variant="ghost" onClick={() => setOpen(false)}>Log in</Button>
            <Button as="link" to="/register" size="small" onClick={() => setOpen(false)}>Play now</Button>
          </div>
        </nav>
        <div className="header-actions">
          <Link to="/login" className="nav-login">Log in</Link>
          <Button as="link" to="/register" size="small" className="header-cta">Play now <span aria-hidden="true">↗</span></Button>
        </div>
        <button
          className="icon-button mobile-menu-button"
          aria-label={open ? "Close navigation" : "Open navigation"}
          aria-expanded={open}
          onClick={() => setOpen((value) => !value)}
        >
          {open ? <X size={22} /> : <Menu size={22} />}
        </button>
      </div>
    </header>
  );
}
