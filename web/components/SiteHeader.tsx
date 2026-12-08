"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useLocale } from "@/components/LocaleProvider";
import { useAuth } from "@/components/AuthProvider";
import { REPOSITORY_URL } from "@/lib/site";
import { User } from "lucide-react";

export function SiteHeader({ isDashboard = false }: { isDashboard?: boolean }) {
  const pathname = usePathname();
  const { locale, setLocale, t } = useLocale();
  const { user, logout } = useAuth();
  const dashboardMode = isDashboard || pathname === "/account" || pathname?.startsWith("/admin");

  return (
    <header className="site-header">
      <div className={dashboardMode ? "header-inner dashboard-header-inner" : "shell header-inner"}>
        <Link className="brand" href="/">
          <span aria-hidden="true" className="brand-mark" />
          <span>
            Stripe Entitlements
            <span className="brand-suffix"> for FastAPI + TypeScript</span>
          </span>
        </Link>
        <nav aria-label={t("Primary navigation")}>
          <Link
            aria-current={pathname === "/" ? "page" : undefined}
            className="nav-overview"
            href="/"
          >
            {t("Overview")}
          </Link>
          <Link
            aria-current={pathname === "/pricing" ? "page" : undefined}
            href="/pricing"
          >
            {t("Pricing")}
          </Link>
          <Link
            aria-current={pathname === "/account" ? "page" : undefined}
            className="nav-account"
            href="/account"
          >
            {t("Account")}
          </Link>
          {user && user.email.toLowerCase() === "malik.webcube@gmail.com" ? (
            <Link
              aria-current={pathname.startsWith("/admin") ? "page" : undefined}
              className="nav-admin"
              href="/admin"
            >
              {t("Admin")}
            </Link>
          ) : null}
          {user ? (
            <div style={{ display: "inline-flex", alignItems: "center", gap: "0.5rem" }}>
              <span
                style={{
                  fontSize: "0.825rem",
                  padding: "0.2rem 0.65rem",
                  background: "var(--accent-soft)",
                  color: "var(--accent-strong)",
                  borderRadius: "999px",
                  fontWeight: 600,
                  maxWidth: 160,
                  whiteSpace: "nowrap",
                  overflow: "hidden",
                  textOverflow: "ellipsis",
                  display: "inline-flex",
                  alignItems: "center",
                  gap: "0.35rem",
                }}
                title={user.email}
              >
                <User size={13} strokeWidth={2} />
                <span>{user.name || user.email}</span>
              </span>
              <button
                onClick={() => logout()}
                style={{
                  background: "none",
                  border: "none",
                  color: "var(--muted)",
                  cursor: "pointer",
                  fontSize: "0.825rem",
                  padding: "0.2rem 0.4rem",
                  textDecoration: "underline",
                }}
                type="button"
              >
                Sign Out
              </button>
            </div>
          ) : (
            <div style={{ display: "inline-flex", alignItems: "center", gap: "0.5rem" }}>
              <Link
                aria-current={pathname === "/login" ? "page" : undefined}
                className="nav-login"
                href="/login"
                style={{ fontSize: "0.875rem", fontWeight: 500 }}
              >
                Sign In
              </Link>
              <Link
                aria-current={pathname === "/register" ? "page" : undefined}
                className="nav-register"
                href="/register"
                style={{
                  fontSize: "0.825rem",
                  fontWeight: 600,
                  padding: "0.3rem 0.75rem",
                  background: "var(--accent)",
                  color: "#ffffff",
                  borderRadius: "var(--radius-sm, 6px)",
                  textDecoration: "none",
                }}
              >
                Register
              </Link>
            </div>
          )}
          <a className="header-source" href={REPOSITORY_URL} rel="noreferrer">
            <span className="source-label">{t("Source")}</span>
            <span aria-hidden="true" className="source-icon">↗</span>
          </a>
          <button
            aria-label={
              locale === "en"
                ? t("Switch language to Chinese")
                : t("Switch language to English")
            }
            className="locale-toggle"
            onClick={() => setLocale(locale === "en" ? "zh-CN" : "en")}
            type="button"
          >
            <span aria-hidden="true">{locale === "en" ? "中" : "EN"}</span>
          </button>
        </nav>
      </div>
    </header>
  );
}
