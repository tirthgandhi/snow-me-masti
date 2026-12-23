import { motion, useReducedMotion } from "framer-motion";
import { ArrowDown, ArrowRight, ArrowUpRight, ChevronRight, Compass, MoveUpRight, Shield, Snowflake, Sparkles, Trophy, Users, Zap } from "lucide-react";
import { Link } from "react-router-dom";
import Navbar from "../components/Navbar.jsx";
import Footer from "../components/Footer.jsx";
import RouteCard from "../components/RouteCard.jsx";
import HeroPreview from "../game/HeroPreview.jsx";
import { Button, Badge } from "../components/ui.jsx";
import { routes } from "../data/game-data.js";

const features = [
  { icon: Users, number: "01", title: "Race with your crew", body: "Bring up to ten riders together. Make a room, share a code, and meet at the starting line." },
  { icon: Compass, number: "02", title: "Find your line", body: "Six distinct mountain routes, each with its own hazards, shortcuts, and winter personality." },
  { icon: Shield, number: "03", title: "Earn every place", body: "Fair starts and validated finish results are the foundation of every close race." },
];

export default function LandingPage() {
  const reduceMotion = useReducedMotion();
  return (
    <div className="landing-page">
      <section className="landing-hero">
        <div className="landing-backdrop" />
        <Navbar overlay />
        <div className="hero-grid">
          <motion.div
            className="hero-copy"
            initial={reduceMotion ? false : { opacity: 0, y: 18 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.6 }}
          >
            <Badge className="season-badge"><span className="pulse-dot" /> SEASON ZERO · EARLY ACCESS PREVIEW</Badge>
            <h1>RIDE THE SNOW.<br /><span>RULE THE RACE.</span></h1>
            <p className="hero-description">
              Find your line through the winter wild. Rally your crew, pick your sled, and make every run count.
            </p>
            <div className="hero-actions">
              <Button as="link" to="/register" size="large">Play now <MoveUpRight size={17} /></Button>
              <Button as="link" to="/routes" variant="outline" size="large"><Compass size={17} /> Explore routes</Button>
            </div>
            <div className="hero-proof">
              <div className="proof-avatars" aria-hidden="true"><i>FR</i><i>IP</i><i>PH</i><i>+7</i></div>
              <span><b>Built for your crew</b><small>Up to 10 riders per room</small></span>
              <span className="proof-divider" />
              <span className="proof-weather"><Snowflake size={18} /> Always winter somewhere</span>
            </div>
          </motion.div>
          <motion.div
            className="hero-visual"
            initial={reduceMotion ? false : { opacity: 0, scale: 0.98 }}
            animate={{ opacity: 1, scale: 1 }}
            transition={{ duration: 0.85, delay: 0.15 }}
          >
            <img className="hero-mountain-image" src="/mountain-hero.svg" alt="" />
            <div className="hero-visual-vignette" />
            <div className="hero-preview-stage"><HeroPreview /></div>
            <div className="hero-coordinate">46° 51′ N&nbsp; · &nbsp;09° 31′ E</div>
            <div className="hero-snow-line" />
            <div className="hero-run-card">
              <span className="run-card-icon"><Zap size={18} /></span>
              <div><small>UP NEXT · ROUTE 04</small><b>Snowfall Valley</b></div>
              <ArrowUpRight size={17} />
            </div>
            <div className="hero-run-stat"><strong>01</strong><span>WINTER<br />STARTS HERE</span></div>
          </motion.div>
        </div>
        <a href="#discover" className="scroll-cue"><span>SCROLL TO DISCOVER</span><ArrowDown size={15} /></a>
        <div className="hero-bottom-note"><span>SNOW ME MASTI</span><span>RIDE FAST. SLIDE HARD. HAVE MASTI.</span></div>
      </section>

      <section className="intro-strip" id="discover">
        <span className="intro-line" />
        <p>THIS ISN'T A RACE AGAINST THE CLOCK.<br /><b>IT'S A RACE AGAINST YOUR FRIENDS.</b></p>
        <span className="intro-stamp"><Snowflake size={20} /> MADE FOR THE MOUNTAIN</span>
      </section>

      <section className="section-wrap feature-section">
        <div className="section-heading-row">
          <div>
            <p className="eyebrow">THE MOUNTAIN IS CALLING</p>
            <h2>Good runs.<br /><span>Better stories.</span></h2>
          </div>
          <p className="section-intro">From your first glide to the final photo finish, SNOW ME MASTI brings the crew together for one more run.</p>
        </div>
        <div className="feature-grid">
          {features.map(({ icon: Icon, number, title, body }) => (
            <article className="feature-item" key={number}>
              <div className="feature-top"><span className="feature-icon"><Icon size={20} /></span><span>{number} / 03</span></div>
              <h3>{title}</h3>
              <p>{body}</p>
              <span className="feature-rule" />
            </article>
          ))}
        </div>
      </section>

      <section className="section-wrap maps-section">
        <div className="section-heading-row">
          <div><p className="eyebrow">PICK YOUR PLAYGROUND</p><h2>Six ways down.<br /><span>Zero easy wins.</span></h2></div>
          <Link to="/routes" className="text-link">All routes <ArrowRight size={16} /></Link>
        </div>
        <div className="featured-routes">
          {routes.slice(0, 3).map((route) => <RouteCard key={route.id} route={route} />)}
        </div>
      </section>

      <section className="section-wrap style-section">
        <div className="style-art">
          <div className="style-orbit style-orbit-one" />
          <div className="style-orbit style-orbit-two" />
          <div className="style-avatar"><span className="avatar-helmet" /><span className="avatar-face" /><span className="avatar-body" /></div>
          <div className="style-tag style-tag-top"><Sparkles size={15} /> YOUR LOOK, YOUR LINE</div>
          <div className="style-tag style-tag-bottom"><span className="style-color-dots"><i /><i /><i /></span> FROST RUNNER · SET 01</div>
        </div>
        <div className="style-copy">
          <p className="eyebrow">SHOW UP IN STYLE</p>
          <h2>Make the mountain<br />look <span>twice.</span></h2>
          <p>Pick a rider. Tune your sled. Bring a little main-character energy to the starting line.</p>
          <Button as="link" to="/customize/character" variant="outline">Explore your look <ChevronRight size={17} /></Button>
        </div>
      </section>

      <section className="cta-band">
        <div className="cta-copy">
          <Badge tone="blue"><Trophy size={13} /> YOUR CREW IS WAITING</Badge>
          <h2>One more run?<br /><span>Always.</span></h2>
          <p>Grab the crew. The mountain isn't going to race itself.</p>
        </div>
        <div className="cta-action">
          <Button as="link" to="/rooms/create" size="large">Create a room <ArrowRight size={17} /></Button>
          <Link to="/rooms/join">Got a room code? Join here <ArrowUpRight size={14} /></Link>
        </div>
        <div className="cta-snowflake"><Snowflake size={180} strokeWidth={0.55} /></div>
      </section>
      <Footer />
    </div>
  );
}
