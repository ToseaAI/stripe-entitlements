"use client";

import Link from "next/link";
import { useCallback, useEffect, useRef, useState } from "react";
import { ErrorState, LoadingState } from "@/components/AsyncState";
import { useLocale } from "@/components/LocaleProvider";
import { useAuth } from "@/components/AuthProvider";
import {
  creditAmountFromEntitlement,
  formatCreditDecimal,
} from "@/lib/credit-amount";
import {
  completeIdempotentIntent,
  idempotencyKeyForIntent,
} from "@/lib/idempotency";
import { formatDate } from "@/lib/money";
import {
  LayoutDashboard,
  KeyRound,
  User,
  Lock,
  Receipt,
  Tag,
  Shield,
  LogOut,
  Check,
  CheckCircle2,
  X,
  Copy,
  Eye,
  EyeOff,
  Coins,
  Zap,
  Globe,
  Building2,
  ArrowUpRight,
  Sparkles,
} from "lucide-react";
import {
  browserBillingRedirect,
  getBillingApi,
  publicSimulationMode,
} from "@/lib/runtime";
import type {
  AccountResponse,
  BillingApi,
  CatalogResponse,
  Entitlement,
  Redirect,
} from "@/lib/types";

interface AccountScreenProps {
  api?: BillingApi;
  redirect?: Redirect;
}

type TabKey = "billing" | "mcp" | "profile" | "security" | "invoices";

export function AccountScreen({
  api = getBillingApi(),
  redirect = browserBillingRedirect,
}: AccountScreenProps) {
  const { numberLocale, t } = useLocale();
  const { user, loading: authLoading, logout, refreshUser } = useAuth();
  const [activeTab, setActiveTab] = useState<TabKey>("billing");

  // Operational states
  const [account, setAccount] = useState<AccountResponse | null>(null);
  const [catalog, setCatalog] = useState<CatalogResponse | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [portalBusy, setPortalBusy] = useState(false);
  const [apiKeyCopied, setApiKeyCopied] = useState(false);
  const [showFullApiKey, setShowFullApiKey] = useState(false);
  const [cancelingChange, setCancelingChange] = useState(false);
  const loadSequence = useRef(0);

  // Profile Form States
  const [profileName, setProfileName] = useState("");
  const [profileCompany, setProfileCompany] = useState("");
  const [profileSiteUrl, setProfileSiteUrl] = useState("");
  const [profileSaving, setProfileSaving] = useState(false);
  const [profileMessage, setProfileMessage] = useState<{ type: "success" | "error"; text: string } | null>(null);

  // Password Form States
  const [currentPassword, setCurrentPassword] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [passwordSaving, setPasswordSaving] = useState(false);
  const [passwordMessage, setPasswordMessage] = useState<{ type: "success" | "error"; text: string } | null>(null);

  // Sync profile fields when user loads
  useEffect(() => {
    if (user) {
      setProfileName(user.name || "");
      setProfileCompany(user.companyName || "");
      setProfileSiteUrl(user.wordpressSiteUrl || "");
    }
  }, [user]);

  const load = useCallback(async () => {
    if (!user) return;
    const sequence = ++loadSequence.current;
    try {
      const [nextAccount, nextCatalog] = await Promise.all([
        api.getAccount(),
        api.getCatalog(),
      ]);
      if (sequence !== loadSequence.current) return;
      setError(null);
      setAccount(nextAccount);
      setCatalog(nextCatalog);
    } catch (caught) {
      if (sequence !== loadSequence.current) return;
      setError(errorMessage(caught));
    }
  }, [api, user]);

  const refresh = useCallback(async () => {
    setLoading(true);
    try {
      await load();
    } finally {
      setLoading(false);
    }
  }, [load]);

  useEffect(() => {
    if (user) {
      void Promise.resolve().then(load);
    }
    return () => {
      loadSequence.current += 1;
    };
  }, [user, load]);

  async function openPortal() {
    setPortalBusy(true);
    setError(null);
    try {
      const intent = "portal";
      const idempotencyKey = idempotencyKeyForIntent(intent);
      const returnUrl = new URL("/account", window.location.origin).toString();
      const result = await api.createPortal(returnUrl, { idempotencyKey });
      redirect(result.url);
      completeIdempotentIntent(intent);
    } catch (caught) {
      setError(errorMessage(caught));
    } finally {
      setPortalBusy(false);
    }
  }

  function openPendingPayment(url: string) {
    setError(null);
    try {
      redirect(url);
    } catch (caught) {
      setError(errorMessage(caught));
    }
  }

  // Handle Profile Update
  async function handleProfileSubmit(e: React.FormEvent) {
    e.preventDefault();
    setProfileSaving(true);
    setProfileMessage(null);
    try {
      const token = localStorage.getItem("wn_token");
      const res = await fetch("/api/auth/profile", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          ...(token ? { Authorization: `Bearer ${token}` } : {}),
        },
        body: JSON.stringify({
          name: profileName,
          companyName: profileCompany,
          wordpressSiteUrl: profileSiteUrl,
        }),
      });
      const data = await res.json();
      if (res.ok && data.ok) {
        setProfileMessage({ type: "success", text: "Profile details updated successfully!" });
        await refreshUser();
      } else {
        setProfileMessage({ type: "error", text: data.error || "Failed to update profile." });
      }
    } catch (err: any) {
      setProfileMessage({ type: "error", text: err.message || "Network error occurred." });
    } finally {
      setProfileSaving(false);
    }
  }

  // Handle Password Change
  async function handlePasswordSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (newPassword !== confirmPassword) {
      setPasswordMessage({ type: "error", text: "New password and confirmation do not match." });
      return;
    }
    if (newPassword.length < 6) {
      setPasswordMessage({ type: "error", text: "New password must be at least 6 characters." });
      return;
    }
    setPasswordSaving(true);
    setPasswordMessage(null);
    try {
      const token = localStorage.getItem("wn_token");
      const res = await fetch("/api/auth/password", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          ...(token ? { Authorization: `Bearer ${token}` } : {}),
        },
        body: JSON.stringify({
          currentPassword,
          newPassword,
        }),
      });
      const data = await res.json();
      if (res.ok && data.ok) {
        setPasswordMessage({ type: "success", text: "Password changed successfully!" });
        setCurrentPassword("");
        setNewPassword("");
        setConfirmPassword("");
      } else {
        setPasswordMessage({ type: "error", text: data.error || "Failed to change password." });
      }
    } catch (err: any) {
      setPasswordMessage({ type: "error", text: err.message || "Network error occurred." });
    } finally {
      setPasswordSaving(false);
    }
  }

  if (authLoading) {
    return <LoadingState label="Checking authentication…" />;
  }

  if (!user) {
    return (
      <div style={{ maxWidth: 540, margin: "4rem auto", padding: "0 1.5rem", textAlign: "center" }}>
        <div
          style={{
            background: "var(--surface)",
            border: "1px solid var(--line)",
            borderRadius: "var(--radius-lg, 12px)",
            padding: "3rem 2rem",
            boxShadow: "var(--shadow-card)",
          }}
        >
          <div
            style={{
              display: "inline-flex",
              alignItems: "center",
              justifyContent: "center",
              width: 60,
              height: 60,
              borderRadius: "50%",
              background: "var(--accent-soft)",
              color: "var(--accent-strong)",
              fontSize: "1.85rem",
              marginBottom: "1.25rem",
            }}
          >
            
          </div>
          <h1 style={{ fontSize: "1.75rem", fontWeight: 700, margin: "0 0 0.5rem", color: "var(--text)" }}>
            Sign In Required
          </h1>
          <p style={{ color: "var(--muted)", fontSize: "0.95rem", lineHeight: 1.6, margin: "0 0 2rem" }}>
            You must be signed in to view your billing account, subscription status, credit wallet, and WordPress QA MCP server credentials.
          </p>
          <div style={{ display: "flex", gap: "1rem", justifyContent: "center", flexWrap: "wrap" }}>
            <Link
              href="/login"
              style={{
                padding: "0.8rem 1.6rem",
                background: "var(--cta, #0066cc)",
                color: "#ffffff",
                borderRadius: "var(--radius-sm, 6px)",
                fontWeight: 600,
                textDecoration: "none",
                fontSize: "0.95rem",
              }}
            >
              Sign In
            </Link>
            <Link
              href="/register"
              style={{
                padding: "0.8rem 1.6rem",
                background: "var(--surface)",
                color: "var(--text)",
                border: "1px solid var(--line)",
                borderRadius: "var(--radius-sm, 6px)",
                fontWeight: 600,
                textDecoration: "none",
                fontSize: "0.95rem",
              }}
            >
              Create Account
            </Link>
          </div>
        </div>
      </div>
    );
  }

  if (error && (!account || !catalog)) {
    return (
      <ErrorState
        error={error}
        retry={() => void refresh()}
        retrying={loading}
        title="We could not load your account projection."
      />
    );
  }

  if (!account || !catalog) {
    return <LoadingState label="Loading account state…" />;
  }

  const currentName =
    catalog.plans.find((plan) => plan.key === account.plan_key)?.name ??
    (account.plan_key === "free" ? t("Free") : account.plan_key);
  const pendingName = account.pending_change
    ? (catalog.plans.find(
        (plan) => plan.key === account.pending_change?.target_plan_key,
      )?.name ?? account.pending_change.target_plan_key)
    : null;
  const pendingPaymentUrl = account.pending_change?.payment_url;
  const isMalikAdmin = user.email.toLowerCase() === "malik.webcube@gmail.com";

  return (
    <div className="dashboard-page">
      {/* LEFT SIDEBAR MENU - Flush to left corner */}
      <aside className="dashboard-sidebar">
        <div>
          {/* Workspace & Account Brand Header */}
          <div style={{ padding: "0.5rem 0.5rem 1.25rem", borderBottom: "1px solid #e2e8f0", marginBottom: "0.85rem" }}>
            <div style={{ display: "flex", alignItems: "center", gap: "0.6rem" }}>
              <div style={{ width: 34, height: 34, borderRadius: 8, background: "linear-gradient(135deg, #0e7285, #0a5262)", display: "flex", alignItems: "center", justifyContent: "center", color: "#ffffff", boxShadow: "0 2px 5px rgba(0,0,0,0.12)" }}>
                <Sparkles size={18} strokeWidth={2} />
              </div>
              <div>
                <div style={{ fontSize: "0.88rem", fontWeight: 700, color: "#0f172a", letterSpacing: "-0.01em", lineHeight: 1.2 }}>
                  WooNinjas QA
                </div>
                <div style={{ fontSize: "0.72rem", color: "#64748b", display: "flex", alignItems: "center", gap: "0.35rem", marginTop: 2 }}>
                  <span className="live-status-dot" style={{ width: 6, height: 6 }} />
                  {currentName} Workspace
                </div>
              </div>
            </div>
          </div>

          {/* Section: SUBSCRIPTION */}
          <div className="saas-nav-category">Subscription & Usage</div>
          <nav style={{ display: "flex", flexDirection: "column", gap: "0.2rem" }}>
            <button
              type="button"
              onClick={() => setActiveTab("billing")}
              className={`saas-nav-btn ${activeTab === "billing" ? "active" : ""}`}
            >
              <LayoutDashboard size={16} strokeWidth={activeTab === "billing" ? 2 : 1.75} />
              <span>Overview & Plan</span>
            </button>
          </nav>

          {/* Section: DEVELOPER */}
          <div className="saas-nav-category">Developer & Tools</div>
          <nav style={{ display: "flex", flexDirection: "column", gap: "0.2rem" }}>
            <button
              type="button"
              onClick={() => setActiveTab("mcp")}
              className={`saas-nav-btn ${activeTab === "mcp" ? "active" : ""}`}
            >
              <KeyRound size={16} strokeWidth={activeTab === "mcp" ? 2 : 1.75} />
              <span>MCP QA Credentials</span>
            </button>
          </nav>

          {/* Section: ACCOUNT */}
          <div className="saas-nav-category">Account Settings</div>
          <nav style={{ display: "flex", flexDirection: "column", gap: "0.2rem" }}>
            <button
              type="button"
              onClick={() => setActiveTab("profile")}
              className={`saas-nav-btn ${activeTab === "profile" ? "active" : ""}`}
            >
              <User size={16} strokeWidth={activeTab === "profile" ? 2 : 1.75} />
              <span>Profile & Details</span>
            </button>

            <button
              type="button"
              onClick={() => setActiveTab("security")}
              className={`saas-nav-btn ${activeTab === "security" ? "active" : ""}`}
            >
              <Lock size={16} strokeWidth={activeTab === "security" ? 2 : 1.75} />
              <span>Change Password</span>
            </button>

            <button
              type="button"
              onClick={() => setActiveTab("invoices")}
              className={`saas-nav-btn ${activeTab === "invoices" ? "active" : ""}`}
            >
              <Receipt size={16} strokeWidth={activeTab === "invoices" ? 2 : 1.75} />
              <span>Invoices & Receipts</span>
            </button>
          </nav>
        </div>

        {/* Sidebar Bottom Controls */}
        <div style={{ borderTop: "1px solid #e2e8f0", paddingTop: "0.85rem", marginTop: "1rem" }}>
          <div style={{ display: "flex", flexDirection: "column", gap: "0.25rem", marginBottom: "0.75rem" }}>
            <Link
              href="/pricing"
              style={{
                display: "flex",
                alignItems: "center",
                justifyContent: "space-between",
                padding: "0.45rem 0.65rem",
                fontSize: "0.78rem",
                color: "#475569",
                textDecoration: "none",
                borderRadius: 6,
                transition: "background 0.15s ease",
              }}
            >
              <span style={{ display: "flex", alignItems: "center", gap: "0.45rem" }}>
                <Tag size={13} /> Upgrade / Browse Plans
              </span>
              <ArrowUpRight size={13} color="#94a3b8" />
            </Link>

            {isMalikAdmin && (
              <Link
                href="/admin"
                style={{
                  display: "flex",
                  alignItems: "center",
                  justifyContent: "space-between",
                  padding: "0.45rem 0.65rem",
                  fontSize: "0.78rem",
                  color: "#7c3aed",
                  fontWeight: 600,
                  textDecoration: "none",
                  borderRadius: 6,
                  background: "#f5f3ff",
                  border: "1px solid #ede9fe",
                }}
              >
                <span style={{ display: "flex", alignItems: "center", gap: "0.45rem" }}>
                  <Shield size={13} /> Admin Console
                </span>
                <ArrowUpRight size={13} color="#7c3aed" />
              </Link>
            )}
          </div>

          {/* User Card with Sign Out */}
          <div style={{ display: "flex", alignItems: "center", gap: "0.6rem", padding: "0.5rem 0.65rem", background: "#f8fafc", borderRadius: 8, border: "1px solid #e2e8f0" }}>
            <div style={{ width: 32, height: 32, borderRadius: "50%", background: "#0e7285", color: "#ffffff", display: "flex", alignItems: "center", justifyContent: "center", fontSize: "0.78rem", fontWeight: 700 }}>
              {(user.name || user.email)[0].toUpperCase()}
            </div>
            <div style={{ flex: 1, minWidth: 0 }}>
              <div style={{ fontSize: "0.8rem", fontWeight: 600, color: "#0f172a", overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>
                {user.name || user.email.split("@")[0]}
              </div>
              <div style={{ fontSize: "0.7rem", color: "#64748b", overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>
                {user.email}
              </div>
            </div>
            <button
              type="button"
              onClick={() => logout()}
              title="Sign Out"
              style={{ background: "none", border: "none", padding: "0.25rem", cursor: "pointer", color: "#94a3b8", display: "inline-flex", alignItems: "center" }}
            >
              <LogOut size={15} />
            </button>
          </div>
        </div>
      </aside>

      {/* RIGHT MAIN CONTENT AREA - Spans full remaining width */}
      <main className="dashboard-main">
        {/* Top Welcome Header */}
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: "1.75rem", flexWrap: "wrap", gap: "1rem" }}>
          <div>
            <div style={{ display: "inline-flex", alignItems: "center", gap: "0.4rem", padding: "0.2rem 0.6rem", background: "#ecfdf5", border: "1px solid #a7f3d0", borderRadius: 999, fontSize: "0.75rem", fontWeight: 600, color: "#047857", marginBottom: "0.4rem" }}>
              <span className="live-status-dot" style={{ width: 6, height: 6 }} />
              Customer Control Hub · Active Session
            </div>
            <h1 style={{ fontSize: "1.75rem", fontWeight: 700, margin: 0, color: "#0f172a", letterSpacing: "-0.02em" }}>
              Welcome, {user.name || user.email.split("@")[0]}
            </h1>
            <p style={{ margin: "0.25rem 0 0", color: "#64748b", fontSize: "0.875rem" }}>
              Manage your subscription plan, credit wallet, WordPress QA MCP server keys, and account settings.
            </p>
          </div>

          <div style={{ display: "flex", alignItems: "center", gap: "0.6rem" }}>
            {isMalikAdmin && (
              <Link
                href="/admin"
                style={{
                  padding: "0.5rem 0.85rem",
                  background: "#7c3aed",
                  color: "#ffffff",
                  borderRadius: 8,
                  fontWeight: 600,
                  fontSize: "0.825rem",
                  textDecoration: "none",
                  display: "inline-flex",
                  alignItems: "center",
                  gap: "0.4rem",
                  boxShadow: "0 1px 2px rgba(124, 58, 237, 0.2)",
                }}
              >
                <Shield size={14} /> Admin Console
              </Link>
            )}
          </div>
        </div>

        {/* TAB 1: OVERVIEW & PLAN */}
          {activeTab === "billing" && (
            <div style={{ display: "flex", flexDirection: "column", gap: "1.25rem" }}>
              {/* Scheduled Downgrade Notice */}
              {account.pending_change ? (
                <div
                  role="status"
                  style={{
                    background: "#eff6ff",
                    border: "1px solid #bfdbfe",
                    borderRadius: "var(--radius-md)",
                    padding: "1rem 1.25rem",
                    display: "flex",
                    justifyContent: "space-between",
                    alignItems: "flex-start",
                    flexWrap: "wrap",
                    gap: "1rem",
                    color: "#1e40af",
                  }}
                >
                  <div style={{ flex: 1, minWidth: 260 }}>
                    <div style={{ fontWeight: 700, fontSize: "0.95rem" }}>
                      ℹ️ Scheduled Plan Change ({pendingName} · {account.pending_change.target_interval})
                    </div>
                    <div style={{ fontSize: "0.875rem", color: "#1e40af", marginTop: "0.25rem", lineHeight: 1.5 }}>
                      Scheduled for <strong>{formatDate(account.pending_change.effective_at, numberLocale)}</strong> (end of current cycle). You remain on your active <strong>{currentName}</strong> plan with existing entitlements until that renewal.
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={async () => {
                      setCancelingChange(true);
                      try {
                        const token = localStorage.getItem("wn_token");
                        const res = await fetch("/api/billing/change/cancel", {
                          method: "POST",
                          headers: { ...(token ? { Authorization: `Bearer ${token}` } : {}) },
                        });
                        if (res.ok) {
                          await refresh();
                        } else {
                          const data = await res.json().catch(() => ({}));
                          alert(data.error || "Failed to cancel change");
                        }
                      } finally {
                        setCancelingChange(false);
                      }
                    }}
                    disabled={cancelingChange}
                    style={{
                      padding: "0.45rem 0.9rem",
                      background: "#ffffff",
                      color: "#1e40af",
                      border: "1px solid #93c5fd",
                      borderRadius: "6px",
                      fontWeight: 600,
                      fontSize: "0.825rem",
                      cursor: cancelingChange ? "wait" : "pointer",
                      boxShadow: "0 1px 2px rgba(0,0,0,0.05)",
                    }}
                  >
                    {cancelingChange ? "Canceling…" : "Cancel Scheduled Downgrade"}
                  </button>
                </div>
              ) : null}

              {/* Plan & Credits Summary Cards */}
              <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(300px, 1fr))", gap: "1.25rem" }}>
                {/* Active Plan Card */}
                <div style={{ background: "var(--surface)", border: "1px solid var(--line)", borderRadius: "var(--radius-md)", padding: "1.5rem", boxShadow: "var(--shadow-card)" }}>
                  <div style={{ fontSize: "0.75rem", fontWeight: 700, color: "var(--muted)", textTransform: "uppercase", letterSpacing: "0.05em", marginBottom: "0.35rem" }}>
                    Active Subscription
                  </div>
                  <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: "1rem" }}>
                    <h2 style={{ fontSize: "1.75rem", fontWeight: 800, margin: 0, color: "var(--text)" }}>
                      {currentName}
                    </h2>
                    <span
                      style={{
                        padding: "0.25rem 0.65rem",
                        borderRadius: "999px",
                        fontSize: "0.8rem",
                        fontWeight: 700,
                        background: account.subscription_status === "active" ? "var(--success-soft)" : "var(--accent-soft)",
                        color: account.subscription_status === "active" ? "var(--success)" : "var(--accent-strong)",
                        textTransform: "capitalize",
                      }}
                    >
                      ● {account.subscription_status}
                    </span>
                  </div>

                  <dl style={{ margin: 0, display: "flex", flexDirection: "column", gap: "0.5rem", fontSize: "0.875rem" }}>
                    <div style={{ display: "flex", justifyContent: "space-between", borderBottom: "1px solid var(--line)", paddingBottom: "0.4rem" }}>
                      <dt style={{ color: "var(--muted)" }}>Billing Interval</dt>
                      <dd style={{ margin: 0, fontWeight: 600, color: "var(--text)", textTransform: "capitalize" }}>
                        {account.plan_interval ?? "None"}
                      </dd>
                    </div>

                    <div style={{ display: "flex", justifyContent: "space-between", borderBottom: "1px solid var(--line)", paddingBottom: "0.4rem" }}>
                      <dt style={{ color: "var(--muted)" }}>Current Period Ends</dt>
                      <dd style={{ margin: 0, fontWeight: 600, color: "var(--text)" }}>
                        {formatDate(account.current_period_end, numberLocale)}
                      </dd>
                    </div>

                    <div style={{ display: "flex", justifyContent: "space-between", paddingBottom: "0.4rem" }}>
                      <dt style={{ color: "var(--muted)" }}>Product Access</dt>
                      <dd style={{ margin: 0, fontWeight: 600, color: account.entitlements_enforceable ? "var(--success)" : "var(--muted)" }}>
                        {account.entitlements_enforceable ? "Enforceable" : "Paused"}
                      </dd>
                    </div>
                  </dl>

                  <div style={{ display: "flex", gap: "0.75rem", marginTop: "1.25rem" }}>
                    <Link
                      href="/pricing"
                      style={{
                        flex: 1,
                        padding: "0.6rem",
                        textAlign: "center",
                        background: "var(--cta)",
                        color: "#ffffff",
                        borderRadius: "var(--radius-sm)",
                        fontSize: "0.85rem",
                        fontWeight: 600,
                        textDecoration: "none",
                      }}
                    >
                      Change Plan ↗
                    </Link>
                  </div>
                </div>

                {/* Available Credit Wallet Card */}
                <div style={{ background: "var(--surface)", border: "1px solid var(--line)", borderRadius: "var(--radius-md)", padding: "1.5rem", boxShadow: "var(--shadow-card)" }}>
                  <div style={{ fontSize: "0.75rem", fontWeight: 700, color: "var(--muted)", textTransform: "uppercase", letterSpacing: "0.05em", marginBottom: "0.35rem" }}>
                    Credit Wallet Balance
                  </div>
                  <div style={{ display: "flex", alignItems: "baseline", gap: "0.4rem", marginBottom: "1rem" }}>
                    <span style={{ fontSize: "2.25rem", fontWeight: 800, color: "var(--accent)" }}>
                      {formatCreditDecimal(account.credits.balance)}
                    </span>
                    <span style={{ fontSize: "0.95rem", color: "var(--muted)", fontWeight: 600 }}>credits</span>
                  </div>

                  <dl style={{ margin: 0, display: "flex", flexDirection: "column", gap: "0.5rem", fontSize: "0.875rem" }}>
                    <div style={{ display: "flex", justifyContent: "space-between", borderBottom: "1px solid var(--line)", paddingBottom: "0.4rem" }}>
                      <dt style={{ color: "var(--muted)" }}>Subscription Allocation</dt>
                      <dd style={{ margin: 0, fontWeight: 600, color: "var(--text)" }}>
                        {formatCreditDecimal(account.credits.subscription_balance)}
                      </dd>
                    </div>

                    <div style={{ display: "flex", justifyContent: "space-between", borderBottom: "1px solid var(--line)", paddingBottom: "0.4rem" }}>
                      <dt style={{ color: "var(--muted)" }}>Purchased Top-up Credits</dt>
                      <dd style={{ margin: 0, fontWeight: 600, color: "var(--text)" }}>
                        {formatCreditDecimal(account.credits.purchased_balance)}
                      </dd>
                    </div>

                    <div style={{ display: "flex", justifyContent: "space-between", paddingBottom: "0.4rem" }}>
                      <dt style={{ color: "var(--muted)" }}>Next Monthly Grant</dt>
                      <dd style={{ margin: 0, fontWeight: 600, color: "var(--text)" }}>
                        {formatDate(account.credits.next_grant_at, numberLocale)}
                      </dd>
                    </div>
                  </dl>

                  <div style={{ marginTop: "1.25rem" }}>
                    <Link
                      href="/pricing"
                      style={{
                        display: "block",
                        padding: "0.6rem",
                        textAlign: "center",
                        background: "var(--accent-soft)",
                        color: "var(--accent-strong)",
                        borderRadius: "var(--radius-sm)",
                        fontSize: "0.85rem",
                        fontWeight: 600,
                        textDecoration: "none",
                      }}
                    >
                      + Buy Credit Top-Up Pack
                    </Link>
                  </div>
                </div>
              </div>

              {/* Active Credit Lots Breakdown */}
              {account.credits.credit_packs.length > 0 && (
                <div style={{ background: "var(--surface)", border: "1px solid var(--line)", borderRadius: "var(--radius-md)", padding: "1.25rem" }}>
                  <h3 style={{ fontSize: "0.95rem", fontWeight: 700, margin: "0 0 0.75rem", color: "var(--text)" }}>
                    Active Credit-Pack Lots
                  </h3>
                  <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(220px, 1fr))", gap: "0.75rem" }}>
                    {account.credits.credit_packs.map((lot) => (
                      <div key={lot.lot_id} style={{ padding: "0.75rem", background: "var(--background)", borderRadius: "var(--radius-sm)", border: "1px solid var(--line)" }}>
                        <div style={{ fontSize: "0.825rem", fontWeight: 700, color: "var(--text)" }}>{lot.pack_key}</div>
                        <div style={{ fontSize: "1.1rem", fontWeight: 800, color: "var(--accent)", margin: "0.2rem 0" }}>
                          {formatCreditDecimal(lot.remaining)} credits
                        </div>
                        <div style={{ fontSize: "0.75rem", color: "var(--muted)" }}>
                          Expires: {formatDate(lot.expires_at, numberLocale)}
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {/* Entitlements Details */}
              <div style={{ background: "var(--surface)", border: "1px solid var(--line)", borderRadius: "var(--radius-md)", padding: "1.25rem" }}>
                <h3 style={{ fontSize: "1rem", fontWeight: 700, margin: "0 0 0.75rem", color: "var(--text)" }}>
                  What Your {currentName} Plan Includes
                </h3>
                <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(240px, 1fr))", gap: "0.75rem" }}>
                  {account.entitlements.map((entitlement) => (
                    <div key={entitlement.key} style={{ padding: "0.75rem", background: "var(--background)", borderRadius: "var(--radius-sm)", border: "1px solid var(--line)" }}>
                      <div style={{ fontSize: "0.78rem", color: "var(--muted)", textTransform: "uppercase" }}>{entitlement.label}</div>
                      <div style={{ fontSize: "1.05rem", fontWeight: 700, color: "var(--text)", marginTop: "0.2rem" }}>
                        {typeof entitlement.value === "boolean"
                          ? entitlement.value ? "Included" : "Not Included"
                          : entitlement.key === "monthly_credits"
                          ? `${formatCreditDecimal(creditAmountFromEntitlement(entitlement).decimal)} credits`
                          : `${entitlement.value} ${entitlement.unit || ""}`}
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          )}

          {/* TAB 2: MCP QA CREDENTIALS */}
          {activeTab === "mcp" && (
            <div style={{ display: "flex", flexDirection: "column", gap: "1.25rem" }}>
              <div style={{ background: "var(--surface)", border: "1px solid var(--line)", borderRadius: "var(--radius-md)", padding: "1.5rem", boxShadow: "var(--shadow-card)" }}>
                <div style={{ display: "inline-flex", alignItems: "center", gap: "0.4rem", background: "var(--accent-soft)", color: "var(--accent-strong)", padding: "0.2rem 0.65rem", borderRadius: "999px", fontSize: "0.78rem", fontWeight: 700, marginBottom: "0.5rem" }}>
                  <KeyRound size={13} /> WordPress QA Integration
                </div>
                <h2 style={{ fontSize: "1.4rem", fontWeight: 700, margin: "0 0 0.4rem", color: "var(--text)" }}>
                  MCP QA Server Credentials
                </h2>
                <p style={{ color: "var(--muted)", fontSize: "0.9rem", margin: "0 0 1.5rem", lineHeight: 1.5 }}>
                  Use this dedicated API key in your WordPress QA plugin settings to authenticate with WooNinjas hosted MCP diagnostics engine.
                </p>

                {/* API Key Box */}
                <div style={{ background: "var(--background)", border: "1px solid var(--line)", borderRadius: "var(--radius-sm)", padding: "1rem 1.25rem", marginBottom: "1.5rem" }}>
                  <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: "0.5rem" }}>
                    <span style={{ fontSize: "0.75rem", fontWeight: 700, color: "var(--muted)", textTransform: "uppercase" }}>
                      Your Secret MCP API Key
                    </span>
                    <button
                      type="button"
                      onClick={() => setShowFullApiKey(!showFullApiKey)}
                      style={{ background: "none", border: "none", color: "var(--accent)", fontSize: "0.78rem", cursor: "pointer", fontWeight: 600 }}
                    >
                      {showFullApiKey ? "Hide Key" : "Show Full Key"}
                    </button>
                  </div>

                  <div style={{ display: "flex", gap: "0.5rem", alignItems: "center" }}>
                    <input
                      type="text"
                      readOnly
                      value={showFullApiKey ? user.apiKey : `${user.apiKey.slice(0, 8)}••••••••••••••••••••••••${user.apiKey.slice(-6)}`}
                      style={{
                        flex: 1,
                        padding: "0.6rem 0.85rem",
                        background: "var(--surface)",
                        border: "1px solid var(--line)",
                        borderRadius: "var(--radius-sm)",
                        fontFamily: "var(--font-mono, monospace)",
                        fontSize: "0.9rem",
                        color: "var(--text)",
                      }}
                    />
                    <button
                      type="button"
                      onClick={() => {
                        navigator.clipboard.writeText(user.apiKey);
                        setApiKeyCopied(true);
                        setTimeout(() => setApiKeyCopied(false), 2000);
                      }}
                      style={{
                        padding: "0.6rem 1.1rem",
                        background: apiKeyCopied ? "var(--success)" : "var(--cta)",
                        color: "#ffffff",
                        border: "none",
                        borderRadius: "var(--radius-sm)",
                        fontWeight: 600,
                        fontSize: "0.85rem",
                        cursor: "pointer",
                        whiteSpace: "nowrap",
                      }}
                    >
                      {apiKeyCopied ? "Copied!" : "Copy Key"}
                    </button>
                  </div>
                </div>

                {/* Target WordPress Site */}
                <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(260px, 1fr))", gap: "1rem" }}>
                  <div style={{ padding: "1rem", background: "var(--background)", borderRadius: "var(--radius-sm)", border: "1px solid var(--line)" }}>
                    <div style={{ fontSize: "0.75rem", fontWeight: 700, color: "var(--muted)", textTransform: "uppercase" }}>Connected WordPress Site</div>
                    <div style={{ fontSize: "1rem", fontWeight: 700, color: "var(--text)", marginTop: "0.25rem" }}>
                      {user.wordpressSiteUrl ? (
                        <a href={user.wordpressSiteUrl} target="_blank" rel="noreferrer" style={{ color: "var(--accent)" }}>
                          {user.wordpressSiteUrl} ↗
                        </a>
                      ) : (
                        <span style={{ color: "var(--muted)", fontWeight: 400 }}>No site URL set. Update in Profile tab.</span>
                      )}
                    </div>
                  </div>

                  <div style={{ padding: "1rem", background: "var(--background)", borderRadius: "var(--radius-sm)", border: "1px solid var(--line)" }}>
                    <div style={{ fontSize: "0.75rem", fontWeight: 700, color: "var(--muted)", textTransform: "uppercase" }}>Connection Status</div>
                    <div style={{ fontSize: "1rem", fontWeight: 700, color: "var(--success)", marginTop: "0.25rem", display: "flex", alignItems: "center", gap: "0.35rem" }}>
                      <span>●</span> Authenticated & Ready
                    </div>
                  </div>
                </div>

                {/* Plugin Quick Instructions */}
                <div style={{ marginTop: "1.5rem", paddingTop: "1.25rem", borderTop: "1px solid var(--line)" }}>
                  <h4 style={{ fontSize: "0.95rem", fontWeight: 700, margin: "0 0 0.5rem", color: "var(--text)" }}>
                    How to connect WordPress QA Plugin:
                  </h4>
                  <ol style={{ margin: 0, paddingLeft: "1.25rem", fontSize: "0.875rem", color: "var(--muted)", lineHeight: 1.6 }}>
                    <li>Open your WordPress Admin panel & navigate to <strong>Settings → WooNinjas QA</strong>.</li>
                    <li>Paste your <strong>MCP API Key</strong> copied above.</li>
                    <li>Save settings. Your WordPress site will automatically authenticate with the hosted diagnostics engine and spend credits per test.</li>
                  </ol>
                </div>
              </div>
            </div>
          )}

          {/* TAB 3: PROFILE & COMPANY DETAILS */}
          {activeTab === "profile" && (
            <div style={{ background: "var(--surface)", border: "1px solid var(--line)", borderRadius: "var(--radius-md)", padding: "1.75rem", boxShadow: "var(--shadow-card)" }}>
              <div style={{ display: "inline-flex", alignItems: "center", gap: "0.4rem", background: "var(--accent-soft)", color: "var(--accent-strong)", padding: "0.2rem 0.65rem", borderRadius: "999px", fontSize: "0.78rem", fontWeight: 700, marginBottom: "0.5rem" }}>
                <User size={13} /> Customer Account
              </div>
              <h2 style={{ fontSize: "1.4rem", fontWeight: 700, margin: "0 0 0.4rem", color: "var(--text)" }}>
                Profile & Company Details
              </h2>
              <p style={{ color: "var(--muted)", fontSize: "0.9rem", margin: "0 0 1.5rem" }}>
                Update your contact details, company name, and the primary WordPress website you test.
              </p>

              {profileMessage && (
                <div
                  style={{
                    padding: "0.75rem 1rem",
                    borderRadius: "var(--radius-sm)",
                    marginBottom: "1.25rem",
                    fontSize: "0.875rem",
                    background: profileMessage.type === "success" ? "var(--success-soft)" : "var(--danger-soft)",
                    color: profileMessage.type === "success" ? "var(--success)" : "var(--danger)",
                    border: `1px solid ${profileMessage.type === "success" ? "var(--success)" : "var(--danger)"}`,
                  }}
                >
                  {profileMessage.text}
                </div>
              )}

              <form onSubmit={handleProfileSubmit} style={{ maxWidth: 540 }}>
                <div style={{ marginBottom: "1rem" }}>
                  <label style={{ display: "block", fontSize: "0.825rem", fontWeight: 600, marginBottom: "0.35rem", color: "var(--text)" }}>
                    Account Email (Read-Only)
                  </label>
                  <input
                    type="email"
                    value={user.email}
                    disabled
                    style={{
                      width: "100%",
                      padding: "0.55rem 0.85rem",
                      border: "1px solid var(--line)",
                      borderRadius: "var(--radius-sm)",
                      background: "var(--background)",
                      color: "var(--muted)",
                      fontSize: "0.9rem",
                    }}
                  />
                  <small style={{ color: "var(--muted)", fontSize: "0.75rem" }}>Email is linked to your billing identity.</small>
                </div>

                <div style={{ marginBottom: "1rem" }}>
                  <label style={{ display: "block", fontSize: "0.825rem", fontWeight: 600, marginBottom: "0.35rem", color: "var(--text)" }}>
                    Full Name
                  </label>
                  <input
                    type="text"
                    value={profileName}
                    onChange={(e) => setProfileName(e.target.value)}
                    placeholder="e.g. Malik / John Doe"
                    style={{
                      width: "100%",
                      padding: "0.55rem 0.85rem",
                      border: "1px solid var(--line)",
                      borderRadius: "var(--radius-sm)",
                      background: "var(--surface)",
                      color: "var(--text)",
                      fontSize: "0.9rem",
                    }}
                  />
                </div>

                <div style={{ marginBottom: "1rem" }}>
                  <label style={{ display: "block", fontSize: "0.825rem", fontWeight: 600, marginBottom: "0.35rem", color: "var(--text)" }}>
                    Company / Agency Name
                  </label>
                  <input
                    type="text"
                    value={profileCompany}
                    onChange={(e) => setProfileCompany(e.target.value)}
                    placeholder="e.g. WebCube / Client Store"
                    style={{
                      width: "100%",
                      padding: "0.55rem 0.85rem",
                      border: "1px solid var(--line)",
                      borderRadius: "var(--radius-sm)",
                      background: "var(--surface)",
                      color: "var(--text)",
                      fontSize: "0.9rem",
                    }}
                  />
                </div>

                <div style={{ marginBottom: "1.5rem" }}>
                  <label style={{ display: "block", fontSize: "0.825rem", fontWeight: 600, marginBottom: "0.35rem", color: "var(--text)" }}>
                    Target WordPress Site URL
                  </label>
                  <input
                    type="url"
                    value={profileSiteUrl}
                    onChange={(e) => setProfileSiteUrl(e.target.value)}
                    placeholder="https://example.com"
                    style={{
                      width: "100%",
                      padding: "0.55rem 0.85rem",
                      border: "1px solid var(--line)",
                      borderRadius: "var(--radius-sm)",
                      background: "var(--surface)",
                      color: "var(--text)",
                      fontSize: "0.9rem",
                    }}
                  />
                </div>

                <button
                  type="submit"
                  disabled={profileSaving}
                  style={{
                    padding: "0.7rem 1.5rem",
                    background: "var(--cta)",
                    color: "#ffffff",
                    border: "none",
                    borderRadius: "var(--radius-sm)",
                    fontWeight: 600,
                    fontSize: "0.9rem",
                    cursor: profileSaving ? "wait" : "pointer",
                  }}
                >
                  {profileSaving ? "Saving Changes…" : "Save Profile Changes"}
                </button>
              </form>
            </div>
          )}

          {/* TAB 4: CHANGE PASSWORD */}
          {activeTab === "security" && (
            <div style={{ background: "var(--surface)", border: "1px solid var(--line)", borderRadius: "var(--radius-md)", padding: "1.75rem", boxShadow: "var(--shadow-card)" }}>
              <div style={{ display: "inline-flex", alignItems: "center", gap: "0.4rem", background: "var(--accent-soft)", color: "var(--accent-strong)", padding: "0.2rem 0.65rem", borderRadius: "999px", fontSize: "0.78rem", fontWeight: 700, marginBottom: "0.5rem" }}>
                <Lock size={13} /> Security Settings
              </div>
              <h2 style={{ fontSize: "1.4rem", fontWeight: 700, margin: "0 0 0.4rem", color: "var(--text)" }}>
                Change Account Password
              </h2>
              <p style={{ color: "var(--muted)", fontSize: "0.9rem", margin: "0 0 1.5rem" }}>
                Keep your customer account secure by choosing a strong password with at least 6 characters.
              </p>

              {passwordMessage && (
                <div
                  style={{
                    padding: "0.75rem 1rem",
                    borderRadius: "var(--radius-sm)",
                    marginBottom: "1.25rem",
                    fontSize: "0.875rem",
                    background: passwordMessage.type === "success" ? "var(--success-soft)" : "var(--danger-soft)",
                    color: passwordMessage.type === "success" ? "var(--success)" : "var(--danger)",
                    border: `1px solid ${passwordMessage.type === "success" ? "var(--success)" : "var(--danger)"}`,
                  }}
                >
                  {passwordMessage.text}
                </div>
              )}

              <form onSubmit={handlePasswordSubmit} style={{ maxWidth: 440 }}>
                <div style={{ marginBottom: "1rem" }}>
                  <label style={{ display: "block", fontSize: "0.825rem", fontWeight: 600, marginBottom: "0.35rem", color: "var(--text)" }}>
                    Current Password *
                  </label>
                  <input
                    type="password"
                    required
                    value={currentPassword}
                    onChange={(e) => setCurrentPassword(e.target.value)}
                    placeholder="••••••••"
                    style={{
                      width: "100%",
                      padding: "0.55rem 0.85rem",
                      border: "1px solid var(--line)",
                      borderRadius: "var(--radius-sm)",
                      background: "var(--surface)",
                      color: "var(--text)",
                      fontSize: "0.9rem",
                    }}
                  />
                </div>

                <div style={{ marginBottom: "1rem" }}>
                  <label style={{ display: "block", fontSize: "0.825rem", fontWeight: 600, marginBottom: "0.35rem", color: "var(--text)" }}>
                    New Password (min 6 characters) *
                  </label>
                  <input
                    type="password"
                    required
                    minLength={6}
                    value={newPassword}
                    onChange={(e) => setNewPassword(e.target.value)}
                    placeholder="••••••••"
                    style={{
                      width: "100%",
                      padding: "0.55rem 0.85rem",
                      border: "1px solid var(--line)",
                      borderRadius: "var(--radius-sm)",
                      background: "var(--surface)",
                      color: "var(--text)",
                      fontSize: "0.9rem",
                    }}
                  />
                </div>

                <div style={{ marginBottom: "1.5rem" }}>
                  <label style={{ display: "block", fontSize: "0.825rem", fontWeight: 600, marginBottom: "0.35rem", color: "var(--text)" }}>
                    Confirm New Password *
                  </label>
                  <input
                    type="password"
                    required
                    minLength={6}
                    value={confirmPassword}
                    onChange={(e) => setConfirmPassword(e.target.value)}
                    placeholder="••••••••"
                    style={{
                      width: "100%",
                      padding: "0.55rem 0.85rem",
                      border: "1px solid var(--line)",
                      borderRadius: "var(--radius-sm)",
                      background: "var(--surface)",
                      color: "var(--text)",
                      fontSize: "0.9rem",
                    }}
                  />
                </div>

                <button
                  type="submit"
                  disabled={passwordSaving}
                  style={{
                    padding: "0.7rem 1.5rem",
                    background: "var(--cta)",
                    color: "#ffffff",
                    border: "none",
                    borderRadius: "var(--radius-sm)",
                    fontWeight: 600,
                    fontSize: "0.9rem",
                    cursor: passwordSaving ? "wait" : "pointer",
                  }}
                >
                  {passwordSaving ? "Updating Password…" : "Update Password"}
                </button>
              </form>
            </div>
          )}

          {/* TAB 5: INVOICES & STRIPE PORTAL */}
          {activeTab === "invoices" && (
            <div style={{ background: "var(--surface)", border: "1px solid var(--line)", borderRadius: "var(--radius-md)", padding: "1.75rem", boxShadow: "var(--shadow-card)" }}>
              <div style={{ display: "inline-flex", alignItems: "center", gap: "0.4rem", background: "var(--accent-soft)", color: "var(--accent-strong)", padding: "0.2rem 0.65rem", borderRadius: "999px", fontSize: "0.78rem", fontWeight: 700, marginBottom: "0.5rem" }}>
                <Receipt size={13} /> Billing Management
              </div>
              <h2 style={{ fontSize: "1.4rem", fontWeight: 700, margin: "0 0 0.4rem", color: "var(--text)" }}>
                Invoices, Receipts & Payment Methods
              </h2>
              <p style={{ color: "var(--muted)", fontSize: "0.9rem", margin: "0 0 1.5rem", lineHeight: 1.5 }}>
                WooNinjas uses Stripe Customer Portal to securely manage your payment methods, download PDF invoices, and review past receipts without storing card details on our server.
              </p>

              <div style={{ padding: "1.25rem", background: "var(--background)", borderRadius: "var(--radius-sm)", border: "1px solid var(--line)", marginBottom: "1.5rem" }}>
                <h4 style={{ fontSize: "0.95rem", fontWeight: 700, margin: "0 0 0.35rem", color: "var(--text)" }}>
                  What you can do in Stripe Billing Portal:
                </h4>
                <ul style={{ margin: 0, paddingLeft: "1.25rem", fontSize: "0.875rem", color: "var(--muted)", lineHeight: 1.6 }}>
                  <li>Update your default credit/debit card on file.</li>
                  <li>Download official monthly subscription invoices & tax receipts.</li>
                  <li>Update your company billing address and tax ID.</li>
                </ul>
              </div>

              <button
                type="button"
                onClick={() => void openPortal()}
                disabled={portalBusy}
                style={{
                  padding: "0.75rem 1.6rem",
                  background: "var(--cta)",
                  color: "#ffffff",
                  border: "none",
                  borderRadius: "var(--radius-sm)",
                  fontWeight: 600,
                  fontSize: "0.95rem",
                  cursor: portalBusy ? "wait" : "pointer",
                  display: "inline-flex",
                  alignItems: "center",
                  gap: "0.5rem",
                }}
              >
                <span>↗</span> {portalBusy ? "Opening Portal…" : "Open Stripe Billing Portal"}
              </button>
            </div>
          )}
        </main>
      </div>
  );
}

function errorMessage(caught: unknown): string {
  return caught instanceof Error ? caught.message : "Unknown billing error";
}
