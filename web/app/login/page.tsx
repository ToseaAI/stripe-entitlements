"use client";

import React, { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useAuth } from "@/components/AuthProvider";

export default function LoginPage() {
  const router = useRouter();
  const { login } = useAuth();

  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);

    if (!email || !password) {
      setError("Please enter your email and password.");
      return;
    }

    try {
      setSubmitting(true);
      const res = await login(email, password);
      if (!res.ok) {
        setError(res.error || "Invalid email or password.");
        return;
      }

      // Logged in! Redirect to customer account page
      router.push("/account");
    } catch (err: any) {
      setError(err.message || "An unexpected error occurred.");
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div style={{ maxWidth: 440, margin: "3.5rem auto", padding: "0 1.5rem" }}>
      <div
        style={{
          background: "var(--surface)",
          border: "1px solid var(--line)",
          borderRadius: "var(--radius-lg, 12px)",
          padding: "2.5rem 2rem",
          boxShadow: "var(--shadow-card, 0 4px 20px rgba(0,0,0,0.06))",
        }}
      >
        <div style={{ textAlign: "center", marginBottom: "2rem" }}>
          <div
            style={{
              display: "inline-flex",
              alignItems: "center",
              gap: "0.5rem",
              background: "var(--accent-soft)",
              color: "var(--accent-strong)",
              padding: "0.25rem 0.75rem",
              borderRadius: "999px",
              fontSize: "0.825rem",
              fontWeight: 600,
              marginBottom: "0.75rem",
            }}
          >
            <span>⚡ WooNinjas QA</span>
          </div>
          <h1 style={{ fontSize: "1.75rem", fontWeight: 700, margin: 0, color: "var(--text)" }}>
            Customer Sign In
          </h1>
          <p style={{ margin: "0.5rem 0 0", color: "var(--muted)", fontSize: "0.95rem" }}>
            Sign in to manage your plan, top up credits, and copy your MCP API credentials.
          </p>
        </div>

        {error && (
          <div
            style={{
              padding: "0.75rem 1rem",
              background: "#fee2e2",
              border: "1px solid #f87171",
              borderRadius: "var(--radius-sm, 6px)",
              color: "#991b1b",
              fontSize: "0.875rem",
              marginBottom: "1.5rem",
            }}
          >
            ⚠️ {error}
          </div>
        )}

        <form onSubmit={handleSubmit} style={{ display: "flex", flexDirection: "column", gap: "1.25rem" }}>
          <div>
            <label style={{ display: "block", fontSize: "0.875rem", fontWeight: 600, marginBottom: "0.4rem", color: "var(--text)" }}>
              Email Address
            </label>
            <input
              type="email"
              required
              placeholder="you@example.com"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              style={{
                width: "100%",
                padding: "0.75rem",
                borderRadius: "var(--radius-sm, 6px)",
                border: "1px solid var(--line)",
                background: "var(--background)",
                color: "var(--text)",
                fontSize: "0.95rem",
                boxSizing: "border-box",
              }}
            />
          </div>

          <div>
            <label style={{ display: "block", fontSize: "0.875rem", fontWeight: 600, marginBottom: "0.4rem", color: "var(--text)" }}>
              Password
            </label>
            <input
              type="password"
              required
              placeholder="Your password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              style={{
                width: "100%",
                padding: "0.75rem",
                borderRadius: "var(--radius-sm, 6px)",
                border: "1px solid var(--line)",
                background: "var(--background)",
                color: "var(--text)",
                fontSize: "0.95rem",
                boxSizing: "border-box",
              }}
            />
          </div>

          <button
            type="submit"
            disabled={submitting}
            style={{
              padding: "0.85rem",
              background: "var(--cta, #0066cc)",
              color: "#ffffff",
              border: "none",
              borderRadius: "var(--radius-sm, 6px)",
              fontSize: "1rem",
              fontWeight: 600,
              cursor: submitting ? "not-allowed" : "pointer",
              marginTop: "0.5rem",
              transition: "opacity 0.2s",
              opacity: submitting ? 0.7 : 1,
            }}
          >
            {submitting ? "Signing In..." : "Sign In to Account"}
          </button>
        </form>

        <div style={{ marginTop: "1.75rem", textAlign: "center", borderTop: "1px solid var(--line)", paddingTop: "1.25rem" }}>
          <p style={{ margin: 0, fontSize: "0.9rem", color: "var(--muted)" }}>
            Don&apos;t have an account yet?{" "}
            <Link href="/register" style={{ color: "var(--accent)", fontWeight: 600, textDecoration: "none" }}>
              Register Here ↗
            </Link>
          </p>
        </div>
      </div>
    </div>
  );
}
