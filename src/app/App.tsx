import { useEffect, useState } from "react";
import { Navigate, Route, Routes, Link, useLocation } from "react-router-dom";
import { ArrowLeftRight, AlertCircle, RefreshCw } from "lucide-react";
import { useStore } from "../store/useStore";
import { readTheme, saveTheme } from "../lib/theme";
import { Button } from "../components/ui/button";
import { Landing } from "../features/marketing/Landing";
import { Onboarding } from "../features/onboarding/Onboarding";
import Workspace from "./Workspace";
export default function App() {
  const { ready, loadError, error, profile, groups, init } = useStore();
  const [dark, setDark] = useState(readTheme);
  const { pathname } = useLocation();
  useEffect(() => {
    const titles: Record<string, string> = {
      "/": "Shared expenses, clear friendships",
      "/welcome": "Shared expenses, clear friendships",
      "/onboarding": "Make it yours",
      "/dashboard": "Your overview",
      "/groups": "Your groups",
      "/expenses": "Your expenses",
      "/balances": "Your balances",
      "/analytics": "Spending analytics",
      "/receipts": "Receipt library",
      "/settings": "Workspace settings",
    };
    document.title = `${titles[pathname] || (pathname.startsWith("/groups/") ? "Group workspace" : "Page not found")} · SplitSmart`;
  }, [pathname]);
  useEffect(() => {
    void init();
  }, [init]);
  useEffect(() => {
    document.documentElement.classList.toggle("dark", dark);
    saveTheme(dark);
  }, [dark]);
  if (!ready)
    return (
      <div className="startup-state" role="status">
        <span className="brand-mark">
          <ArrowLeftRight size={26} />
        </span>
        <h1>Opening your workspace</h1>
        <p>Just a moment. Everything stays on this device.</p>
        <span className="loading-bar" />
      </div>
    );
  if (loadError)
    return (
      <div className="startup-state" role="alert">
        <AlertCircle size={36} />
        <h1>Your workspace needs a moment</h1>
        <p>{error}</p>
        <Button onClick={() => void init()}>
          <RefreshCw size={16} />
          Retry opening workspace
        </Button>
      </div>
    );
  const themeProps = { dark, onTheme: () => setDark((value) => !value) };
  const protectedWorkspace = profile ? (
    <Workspace {...themeProps} />
  ) : (
    <Navigate to="/onboarding" replace />
  );
  return (
    <Routes>
      <Route
        path="/"
        element={
          profile ? (
            <Navigate to="/dashboard" replace />
          ) : groups.length ? (
            <Navigate to="/onboarding" replace />
          ) : (
            <Landing {...themeProps} />
          )
        }
      />
      <Route path="/welcome" element={<Landing {...themeProps} />} />
      <Route path="/onboarding" element={<Onboarding />} />
      {[
        "dashboard",
        "groups",
        "groups/:groupId",
        "expenses",
        "balances",
        "analytics",
        "receipts",
        "settings",
      ].map((path) => (
        <Route key={path} path={`/${path}`} element={protectedWorkspace} />
      ))}
      <Route
        path="*"
        element={
          <div className="startup-state">
            <span className="eyebrow">404 · A LITTLE OFF TRACK</span>
            <h1>This page isn’t here.</h1>
            <p>Your workspace is right where you left it.</p>
            <Button asChild>
              <Link to={profile ? "/dashboard" : "/"}>
                Back to {profile ? "your workspace" : "SplitSmart"}
              </Link>
            </Button>
          </div>
        }
      />
    </Routes>
  );
}
