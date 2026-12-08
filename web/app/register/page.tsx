"use client";

import React, { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useAuth } from "@/components/AuthProvider";

export default function RegisterPage() {
  const router = useRouter();
  const { register } = useAuth();

  const [formData, setFormData] = useState({
    name: "",
    companyName: "",
    wordpressSiteUrl: "",
    email: "",
    password: "",
  });

  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);

    if (!formData.email || !formData.password) {
      setError("Email and password are required.");
      return;
    }

    if (formData.password.length < 8) {
      setError("Password must be at least 8 characters long.");
      return;
    }

    try {
      setSubmitting(true);
      const res = await register(formData);
      if (!res.ok) {
        setError(res.error || "Failed to create account.");
        return;
      }

      // Successfully registered & session set, redirect to account
      router.push("/account");
    } catch (err: any) {
      setError(err.message || "An unexpected error occurred.");
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div style={{ maxWidth: 480, margin: "3rem auto", padding: "0 1.5rem" }}>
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
            <span>⚡ WooNinjas QA Platform</span>
          </div>
          <h1 style={{ fontSize: "1.75rem", fontWeight: 700, margin: 0, color: "var(--text)" }}>
            Create Customer Account
          </h1>
          <p style={{ margin: "0.5rem 0 0", color: "var(--muted)", fontSize: "0.95rem" }}>
            Sign up to manage your WordPress QA subscriptions, MCP server credentials, and credit wallet.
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
              Full Name
            </label>
            <input
              type="text"
              placeholder="e.g. John Doe"
              value={formData.name}
              onChange={(e) => setFormData({ ...formData, name: e.target.value })}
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
              Company / Agency Name
            </label>
            <input
              type="text"
              placeholder="e.g. Acme Digital"
              value={formData.companyName}
              onChange={(e) => setFormData({ ...formData, companyName: e.target.value })}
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
              Primary WordPress Site URL
            </label>
            <input
              type="url"
              placeholder="https://your-site.com"
              value={formData.wordpressSiteUrl}
              onChange={(e) => setFormData({ ...formData, wordpressSiteUrl: e.target.value })}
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
            <span style={{ fontSize: "0.75rem", color: "var(--muted)", marginTop: "0.25rem", display: "block" }}>
              The target website where the WordPress QA plugin will run.
            </span>
          </div>

          <div>
            <label style={{ display: "block", fontSize: "0.875rem", fontWeight: 600, marginBottom: "0.4rem", color: "var(--text)" }}>
              Email Address <span style={{ color: "var(--accent)" }}>*</span>
            </label>
            <input
              type="email"
              required
              placeholder="you@example.com"
              value={formData.email}
              onChange={(e) => setFormData({ ...formData, email: e.target.value })}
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
              Password <span style={{ color: "var(--accent)" }}>*</span>
            </label>
            <input
              type="password"
              required
              placeholder="Minimum 8 characters"
              value={formData.password}
              onChange={(e) => setFormData({ ...formData, password: e.target.value })}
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
            {submitting ? "Creating Account..." : "Create Account & Get Started"}
          </button>
        </form>

        <div style={{ marginTop: "1.75rem", textAlign: "center", borderTop: "1px solid var(--line)", paddingTop: "1.25rem" }}>
          <p style={{ margin: 0, fontSize: "0.9rem", color: "var(--muted)" }}>
            Already have an account?{" "}
            <Link href="/login" style={{ color: "var(--accent)", fontWeight: 600, textDecoration: "none" }}>
              Sign In ↗
            </Link>
          </p>
        </div>
      </div>
    </div>
  );
}
