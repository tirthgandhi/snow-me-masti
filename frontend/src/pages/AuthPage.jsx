import { useState } from "react";
import { Link, useLocation, useNavigate } from "react-router-dom";
import { ArrowLeft, ArrowRight, Eye, EyeOff, LockKeyhole, Snowflake } from "lucide-react";
import { api } from "../services/api.js";
import { DEMO_MODE } from "../data/game-data.js";
import { useToast } from "../hooks/useToast.js";
import { Button, TextField } from "../components/ui.jsx";

const copy = {
  login: {
    eyebrow: "GOOD TO HAVE YOU BACK",
    title: "Your next run\nstarts here.",
    description: "Log in to meet your crew at the starting line.",
    submit: "Log in",
  },
  register: {
    eyebrow: "THE MOUNTAIN IS YOURS",
    title: "Make your\nfirst tracks.",
    description: "Create your rider and save a spot in the starting gate.",
    submit: "Create account",
  },
  forgot: {
    eyebrow: "IT HAPPENS",
    title: "Let's get you\nback out there.",
    description: "Enter the email on your account. We'll send a reset link if one is configured.",
    submit: "Send reset link",
  },
};

export default function AuthPage({ mode = "login" }) {
  const [form, setForm] = useState({ username: "", email: "", password: "", confirmPassword: "" });
  const [passwordVisible, setPasswordVisible] = useState(false);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);
  const toast = useToast();
  const navigate = useNavigate();
  const location = useLocation();
  const details = copy[mode];

  const update = (event) => {
    setError("");
    setForm((value) => ({ ...value, [event.target.name]: event.target.value }));
  };

  async function submit(event) {
    event.preventDefault();
    setError("");
    if (mode === "register" && form.password !== form.confirmPassword) {
      setError("Those passwords don't match yet.");
      return;
    }
    setLoading(true);
    try {
      if (DEMO_MODE) {
        toast.notify(mode === "forgot" ? "Demo reset request received." : "Demo sign-in complete. Welcome to the mountain!", "success");
        navigate("/dashboard");
        return;
      }
      if (mode === "forgot") {
        await api.post("/auth/forgot-password", { email: form.email });
        toast.notify("If that email belongs to an account, a reset link is on its way.", "success");
      } else if (mode === "register") {
        await api.post("/auth/register", {
          username: form.username,
          email: form.email,
          password: form.password,
        });
        toast.notify("Account created. You can now log in.", "success");
        navigate("/login");
      } else {
        await api.post("/auth/login", { email: form.email, password: form.password });
        toast.notify("Welcome back.", "success");
        navigate(location.state?.from || "/dashboard");
      }
    } catch (requestError) {
      const responseMessage = requestError.response?.data?.message;
      setError(responseMessage || (
        requestError.response?.status === 404
          ? "Authentication endpoints are not connected yet."
          : "We couldn't reach the account service. Try again in a moment."
      ));
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="auth-layout">
      <aside className="auth-art">
        <Link className="auth-back" to="/"><ArrowLeft size={16} /> Back to home</Link>
        <div className="auth-art-copy">
          <span className="auth-art-mark"><Snowflake size={22} /></span>
          <p className="eyebrow">{details.eyebrow}</p>
          <h2>{details.title.split("\n").map((line) => <span key={line}>{line}<br /></span>)}</h2>
          <p>{details.description}</p>
        </div>
        <div className="auth-art-footer"><span>46° 51′ N · 09° 31′ E</span><span>SNOW ME MASTI</span></div>
      </aside>
      <main className="auth-main">
        <div className="auth-form-wrap">
          <div className="auth-mobile-brand"><Snowflake size={19} /> SNOW ME MASTI</div>
          <div className="auth-form-heading">
            <p className="eyebrow">{mode === "login" ? "RIDER ACCESS" : mode === "register" ? "JOIN THE CREW" : "ACCOUNT RECOVERY"}</p>
            <h1>{mode === "login" ? "Welcome back." : mode === "register" ? "Create your rider." : "Reset your password."}</h1>
            <p>{mode === "login" ? "Pick up where the snow left off." : mode === "register" ? "Your crew's waiting on the other side." : "We'll help you find your way back."}</p>
          </div>
          <form className="auth-form" onSubmit={submit} noValidate>
            {mode === "register" && (
              <TextField label="Rider name" name="username" autoComplete="username" placeholder="e.g. frost_rider" minLength={3} maxLength={24} required value={form.username} onChange={update} />
            )}
            <TextField label="Email address" name="email" type="email" autoComplete="email" placeholder="you@example.com" required value={form.email} onChange={update} />
            {mode !== "forgot" && (
              <div className="password-field-wrap">
                <TextField label="Password" name="password" type={passwordVisible ? "text" : "password"} autoComplete={mode === "register" ? "new-password" : "current-password"} placeholder="At least 12 characters" minLength={mode === "register" ? 12 : undefined} required value={form.password} onChange={update} />
                <button className="password-toggle" type="button" aria-label={passwordVisible ? "Hide password" : "Show password"} onClick={() => setPasswordVisible((value) => !value)}>
                  {passwordVisible ? <EyeOff size={17} /> : <Eye size={17} />}
                </button>
              </div>
            )}
            {mode === "register" && (
              <TextField label="Confirm password" name="confirmPassword" type="password" autoComplete="new-password" placeholder="Type it again" required value={form.confirmPassword} onChange={update} />
            )}
            {mode === "login" && (
              <div className="auth-form-meta"><span /><Link to="/forgot-password">Forgot password?</Link></div>
            )}
            {error && <p className="form-alert" role="alert"><LockKeyhole size={15} /> {error}</p>}
            {DEMO_MODE && <p className="demo-mode-note"><Snowflake size={14} /> Preview mode is on. Sign-in is simulated.</p>}
            <Button type="submit" size="large" className="auth-submit" loading={loading}>{details.submit} <ArrowRight size={17} /></Button>
          </form>
          {mode !== "forgot" && (
            <p className="auth-switch">
              {mode === "login" ? "New to the mountain?" : "Already have a rider account?"}
              {" "}<Link to={mode === "login" ? "/register" : "/login"}>{mode === "login" ? "Create an account" : "Log in"}</Link>
            </p>
          )}
          {mode === "forgot" && <Link className="auth-back-link" to="/login"><ArrowLeft size={15} /> Back to login</Link>}
        </div>
        <div className="auth-secure-note"><LockKeyhole size={13} /> Your account details stay yours.</div>
      </main>
    </div>
  );
}
