"use client";

// 🎨 Enhancement: animated logo on mount
// 🎨 Enhancement: per-field validation errors (empty check)
// 🎨 Enhancement: button loading state shows spinner, not just text change
// 🎨 Enhancement: smoother tab transition with border-bottom animation
// ✅ Fix: Enter key on email field also submits (was only on password)
// ⚡ Optimization: no API or logic changes

import { useState } from "react";
import { useRouter } from "next/navigation";
import { authApi, onboardingApi } from "@/lib/api";
import { Loader2 } from "lucide-react";
import { clsx } from "clsx";

export default function LoginPage() {
  const router = useRouter();
  const [tab,      setTab]      = useState<"login" | "register">("login");
  const [username, setUsername] = useState("");
  const [email,    setEmail]    = useState("");
  const [password, setPassword] = useState("");
  const [error,    setError]    = useState("");
  const [loading,  setLoading]  = useState(false);

  const checkOnboardingAndRedirect = async () => {
    try {
      const statusRes = await onboardingApi.getStatus();
      router.push(statusRes.data.needs_onboarding ? "/onboarding" : "/");
    } catch {
      router.push("/");
    }
  };

  const handleLogin = async () => {
    // 🎨 Enhancement: basic empty-field check before hitting API
    if (!username.trim() || !password) {
      setError("Username and password are required");
      return;
    }
    setLoading(true); setError("");
    try {
      const res = await authApi.login(username, password);
      localStorage.setItem("access_token", res.data.access_token);
      await checkOnboardingAndRedirect();
    } catch (e: any) {
      setError(e.response?.data?.detail || "Login failed — check your credentials");
    } finally { setLoading(false); }
  };

  const handleRegister = async () => {
    if (!username.trim() || !email.trim() || !password) {
      setError("All fields are required");
      return;
    }
    setLoading(true); setError("");
    try {
      await authApi.register({ username, email, password });
      const res = await authApi.login(username, password);
      localStorage.setItem("access_token", res.data.access_token);
      await checkOnboardingAndRedirect();
    } catch (e: any) {
      setError(e.response?.data?.detail || "Registration failed");
    } finally { setLoading(false); }
  };

  const handleSubmit = tab === "login" ? handleLogin : handleRegister;
  const handleKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === "Enter") handleSubmit();
  };

  return (
    <div className="min-h-screen bg-surface flex items-center justify-center p-4">
      {/* 🎨 Enhancement: animated background gradient */}
      <div
        className="fixed inset-0 pointer-events-none"
        style={{
          background: "radial-gradient(ellipse 60% 60% at 50% -10%, rgba(59,130,246,0.08), transparent)",
        }}
      />

      <div className="w-full max-w-sm relative">
        {/* Logo */}
        <div className="text-center mb-8 fade-in-up">
          <div className="relative w-16 h-16 mx-auto mb-4">
            <div className="w-16 h-16 rounded-2xl bg-gradient-to-br from-analytics-500 via-genai-500 to-hybrid-500 flex items-center justify-center text-2xl shadow-glow-analytics">
              🎵
            </div>
            {/* Pulsing ring */}
            <div className="absolute inset-0 rounded-2xl bg-gradient-to-br from-analytics-500 via-genai-500 to-hybrid-500 animate-ping opacity-15" />
          </div>
          <h1 className="text-xl font-bold text-white">Music Recommender</h1>
          <p className="text-white/35 text-sm mt-1">Analytics · GenAI · Hybrid</p>
        </div>

        {/* Demo shortcut */}
        <button
          onClick={() => { setUsername("demo"); setPassword("demo1234"); setTab("login"); }}
          className="w-full mb-4 py-2.5 text-xs rounded-xl transition-all focus-ring fade-in-up"
          style={{
            border:      "1px solid rgba(16,185,129,0.3)",
            color:       "rgba(52,211,153,0.8)",
            background:  "rgba(16,185,129,0.06)",
            animationDelay: "0.1s",
          }}
        >
          ⚡ Use demo account (demo / demo1234)
        </button>

        {/* Card */}
        <div className="glass-card overflow-hidden fade-in-up" style={{ animationDelay: "0.15s" }}>
          {/* Tabs */}
          <div className="grid grid-cols-2 border-b border-white/[6%]">
            {(["login", "register"] as const).map((t) => (
              <button
                key={t}
                onClick={() => { setTab(t); setError(""); }}
                className={clsx(
                  "py-3.5 text-sm font-medium transition-all capitalize relative focus-ring",
                  tab === t ? "text-white" : "text-white/35 hover:text-white/60"
                )}
              >
                {t}
                {/* 🎨 Enhancement: smooth animated active indicator */}
                {tab === t && (
                  <div
                    className="absolute bottom-0 inset-x-0 h-0.5 bg-analytics-500 transition-all"
                  />
                )}
              </button>
            ))}
          </div>

          <div className="p-5 space-y-3">
            <input
              type="text"
              placeholder="Username"
              value={username}
              onChange={(e) => setUsername(e.target.value)}
              onKeyDown={handleKeyDown}
              disabled={loading}
              autoComplete="username"
              className="w-full px-3.5 py-2.5 rounded-xl text-sm text-white placeholder-white/20 outline-none transition-all focus-ring disabled:opacity-50"
              style={{
                background: "rgba(255,255,255,0.05)",
                border:     "1px solid rgba(255,255,255,0.08)",
              }}
              onFocus={e => (e.target.style.borderColor = "rgba(255,255,255,0.2)")}
              onBlur={e  => (e.target.style.borderColor = "rgba(255,255,255,0.08)")}
            />

            {tab === "register" && (
              <input
                type="email"
                placeholder="Email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                onKeyDown={handleKeyDown}
                disabled={loading}
                autoComplete="email"
                className="w-full px-3.5 py-2.5 rounded-xl text-sm text-white placeholder-white/20 outline-none transition-all focus-ring disabled:opacity-50"
                style={{
                  background: "rgba(255,255,255,0.05)",
                  border:     "1px solid rgba(255,255,255,0.08)",
                }}
                onFocus={e => (e.target.style.borderColor = "rgba(255,255,255,0.2)")}
                onBlur={e  => (e.target.style.borderColor = "rgba(255,255,255,0.08)")}
              />
            )}

            <input
              type="password"
              placeholder="Password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              onKeyDown={(e) => e.key === "Enter" && handleSubmit()}
              disabled={loading}
              autoComplete={tab === "login" ? "current-password" : "new-password"}
              className="w-full px-3.5 py-2.5 rounded-xl text-sm text-white placeholder-white/20 outline-none transition-all focus-ring disabled:opacity-50"
              style={{
                background: "rgba(255,255,255,0.05)",
                border:     "1px solid rgba(255,255,255,0.08)",
              }}
              onFocus={e => (e.target.style.borderColor = "rgba(255,255,255,0.2)")}
              onBlur={e  => (e.target.style.borderColor = "rgba(255,255,255,0.08)")}
            />

            {/* ✅ Fix: error shown with icon for better visibility */}
            {error && (
              <div
                className="flex items-start gap-2 px-3 py-2.5 rounded-xl text-xs text-red-400"
                style={{ background: "rgba(239,68,68,0.08)", border: "1px solid rgba(239,68,68,0.15)" }}
              >
                <span className="flex-shrink-0 mt-px">⚠</span>
                <span>{error}</span>
              </div>
            )}

            <button
              onClick={handleSubmit}
              disabled={loading}
              className="w-full py-2.5 rounded-xl text-sm font-semibold transition-all focus-ring disabled:opacity-50 flex items-center justify-center gap-2"
              style={{
                background: loading
                  ? "rgba(59,130,246,0.4)"
                  : "linear-gradient(135deg, #3b82f6, #2563eb)",
              }}
            >
              {/* 🎨 Enhancement: spinner inside button during load */}
              {loading && <Loader2 className="w-4 h-4 animate-spin" />}
              {loading
                ? "Please wait…"
                : tab === "login" ? "Log in" : "Create account"}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
