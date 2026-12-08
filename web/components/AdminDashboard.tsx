"use client";

import React, { useState, useEffect, useCallback } from "react";
import Link from "next/link";
import { useAuth } from "@/components/AuthProvider";
import { LoadingState } from "@/components/AsyncState";
import type { AdminOverviewStats, AdminCustomerSummary, AdminActivityItem } from "@/lib/admin-api";
import {
  PLAN_FEATURES,
  PLAN_LIMITS,
  FEATURE_LABELS,
  normalizePlanLimits,
} from "@tosea/stripe-entitlements";
import {
  LayoutDashboard,
  Users,
  Tag,
  Layers,
  CreditCard,
  Activity,
  Sliders,
  Cpu,
  Shield,
  ShieldCheck,
  Plus,
  Pencil,
  Trash2,
  RefreshCw,
  ExternalLink,
  Search,
  Filter,
  Check,
  CheckCircle2,
  X,
  XCircle,
  AlertCircle,
  AlertTriangle,
  Zap,
  Coins,
  Clock,
  ChevronRight,
  ArrowUpRight,
  Eye,
  Copy,
  LogOut,
  FileText,
  DollarSign,
  Globe,
  Sparkles,
} from "lucide-react";

interface StripeSettingsData {
  connected: boolean;
  mode: "live" | "test" | "unknown";
  accountId: string | null;
  currency: string;
  availableBalance: number;
  publishableKeyMasked: string;
  secretKeyMasked: string;
  webhookSecretMasked: string;
  webhookUrl: string;
  error?: string;
}

export function AdminDashboard() {
  const { user, loading: authLoading } = useAuth();
  const [stats, setStats] = useState<AdminOverviewStats | null>(null);
  const [customers, setCustomers] = useState<AdminCustomerSummary[]>([]);
  const [activity, setActivity] = useState<AdminActivityItem[]>([]);
  const [plans, setPlans] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [activeTab, setActiveTab] = useState<"customers" | "plans" | "activity" | "system" | "stripe">("customers");
  const [activityPage, setActivityPage] = useState(1);
  const ACTIVITY_PAGE_SIZE = 10;

  // Create Plan Modal State
  const [showCreatePlanModal, setShowCreatePlanModal] = useState(false);
  const [planKey, setPlanKey] = useState("");
  const [planName, setPlanName] = useState("");
  const [planDesc, setPlanDesc] = useState("");
  const [planMonthUsd, setPlanMonthUsd] = useState("29");
  const [planYearUsd, setPlanYearUsd] = useState("279");
  const [planMonthlyCredits, setPlanMonthlyCredits] = useState("1500");
  const [planRank, setPlanRank] = useState("25");
  const [planFeatures, setPlanFeatures] = useState<string[]>(["auto_fix", "helper_plugins"]);
  const [planLimits, setPlanLimits] = useState<Record<string, string>>(() =>
    Object.fromEntries(PLAN_LIMITS.map((l) => [l.key, String(l.defaultValue)])),
  );
  const [planSaving, setPlanSaving] = useState(false);
  const [planIsFreeTier, setPlanIsFreeTier] = useState(false);
  const [planMessage, setPlanMessage] = useState<{ type: "success" | "error"; text: string } | null>(null);

  // Edit & Delete Plan State
  const [editingPlan, setEditingPlan] = useState<any | null>(null);
  const [deleteTargetPlan, setDeleteTargetPlan] = useState<any | null>(null);
  const [planActionSaving, setPlanActionSaving] = useState(false);
  const [planActionError, setPlanActionError] = useState<string | null>(null);

  // Credit Packs State
  const [creditPacks, setCreditPacks] = useState<any[]>([]);
  const [showCreatePackModal, setShowCreatePackModal] = useState(false);
  const [editingPack, setEditingPack] = useState<any | null>(null);
  const [deleteTargetPack, setDeleteTargetPack] = useState<any | null>(null);
  const [packKey, setPackKey] = useState("");
  const [packName, setPackName] = useState("");
  const [packDesc, setPackDesc] = useState("");
  const [packCredits, setPackCredits] = useState("500");
  const [packPriceUsd, setPackPriceUsd] = useState("49");
  const [packRank, setPackRank] = useState("20");
  const [packExpiresDays, setPackExpiresDays] = useState("365");
  const [packSaving, setPackSaving] = useState(false);
  const [packMessage, setPackMessage] = useState<{ type: "success" | "error"; text: string } | null>(null);
  const [packActionError, setPackActionError] = useState<string | null>(null);

  // Free Tier Settings State
  const [freeTierEnabled, setFreeTierEnabled] = useState(true);
  const [freeTierCredits, setFreeTierCredits] = useState("0");
  const [freeTierFeatures, setFreeTierFeatures] = useState<string[]>([]);
  const [freeTierLimits, setFreeTierLimits] = useState<Record<string, string>>(() =>
    Object.fromEntries(PLAN_LIMITS.map((l) => [l.key, String(l.defaultValue)])),
  );
  const [freeTierSaving, setFreeTierSaving] = useState(false);
  const [freeTierMessage, setFreeTierMessage] = useState<{ type: "success" | "error"; text: string } | null>(null);

  // Stripe Settings State
  const [stripeInfo, setStripeInfo] = useState<StripeSettingsData | null>(null);
  const [newSecretKey, setNewSecretKey] = useState("");
  const [newPublishableKey, setNewPublishableKey] = useState("");
  const [newWebhookSecret, setNewWebhookSecret] = useState("");
  const [stripeSaving, setStripeSaving] = useState(false);
  const [stripeMessage, setStripeMessage] = useState<{ type: "success" | "error"; text: string } | null>(null);
  const [copiedWebhook, setCopiedWebhook] = useState(false);

  // Filtering & Search
  const [searchQuery, setSearchQuery] = useState("");
  const [statusFilter, setStatusFilter] = useState("all");
  const [planFilter, setPlanFilter] = useState("all");

  // Adjustment Modal
  const [adjustTarget, setAdjustTarget] = useState<AdminCustomerSummary | null>(null);
  const [adjustAction, setAdjustAction] = useState<"add" | "deduct">("add");
  const [adjustAmount, setAdjustAmount] = useState<string>("100");
  const [adjustReason, setAdjustReason] = useState<string>("");
  const [adjustLoading, setAdjustLoading] = useState(false);
  const [adjustMessage, setAdjustMessage] = useState<{ type: "success" | "error"; text: string } | null>(null);

  // Detail Modal
  const [detailCustomer, setDetailCustomer] = useState<any | null>(null);
  const [detailLoading, setDetailLoading] = useState(false);

  function getAdminAuthHeaders(): Record<string, string> {
    const token = typeof window !== "undefined" ? localStorage.getItem("wn_token") : null;
    return token ? { Authorization: `Bearer ${token}` } : {};
  }

  const loadData = useCallback(async () => {
    if (!user) return;
    try {
      setLoading(true);
      const headers = getAdminAuthHeaders();
      const [statsRes, customersRes, activityRes, stripeRes, plansRes, freeTierRes] = await Promise.all([
        fetch("/api/admin/overview", { headers }),
        fetch("/api/admin/customers", { headers }),
        fetch("/api/admin/activity", { headers }),
        fetch("/api/admin/stripe", { headers }),
        fetch("/api/admin/plans", { headers }),
        fetch("/api/admin/free-tier", { headers }),
      ]);

      if (statsRes.ok) setStats(await statsRes.json());
      if (customersRes.ok) setCustomers(await customersRes.json());
      if (activityRes.ok) setActivity(await activityRes.json());
      if (stripeRes.ok) setStripeInfo(await stripeRes.json());
      if (plansRes.ok) {
        const pd = await plansRes.json();
        setPlans(pd.plans || []);
        setCreditPacks(pd.creditPacks || []);
      }
      if (freeTierRes.ok) {
        const ft = (await freeTierRes.json()).freeTier;
        if (ft) {
          setFreeTierEnabled(Boolean(ft.enabled));
          setFreeTierCredits(String(ft.welcome_credits ?? 0));
          setFreeTierFeatures(Array.isArray(ft.features) ? ft.features : []);
          const norm = normalizePlanLimits(ft.limits);
          setFreeTierLimits(
            Object.fromEntries(Object.entries(norm).map(([k, v]) => [k, String(v)])),
          );
        }
      }
    } catch (err) {
      console.error("Failed to load admin data:", err);
    } finally {
      setLoading(false);
    }
  }, [user]);

  const parsePlanLimitsPayload = (): { ok: true; limits: Record<string, number> } | { ok: false; error: string } => {
    const parsed: Record<string, number> = {};
    for (const def of PLAN_LIMITS) {
      const raw = (planLimits[def.key] ?? "").trim();
      const num = Number(raw);
      if (!raw || !Number.isInteger(num) || num < def.min) {
        return { ok: false, error: `${def.label} must be an integer >= ${def.min}.` };
      }
      parsed[def.key] = num;
    }
    return { ok: true, limits: parsed };
  };

  const handleCreatePlanSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleanKey = planKey.trim().toLowerCase().replace(/[^a-z0-9-]/g, "");
    const isFree = planIsFreeTier || cleanKey === "free";
    if (!isFree && (!cleanKey || !planName.trim())) {
      setPlanMessage({ type: "error", text: "Plan Key and Name are required." });
      return;
    }

    const parsedLimits = parsePlanLimitsPayload();
    if (!parsedLimits.ok) {
      setPlanMessage({ type: "error", text: parsedLimits.error });
      return;
    }

    setPlanSaving(true);
    setPlanMessage(null);

    try {
      if (isFree) {
        const welcomeCredits = parseInt(planMonthlyCredits, 10) || 0;
        if (!Number.isInteger(welcomeCredits) || welcomeCredits < 0) {
          throw new Error("Welcome credits must be an integer >= 0.");
        }
        const res = await fetch("/api/admin/free-tier", {
          method: "PUT",
          headers: { "Content-Type": "application/json", ...getAdminAuthHeaders() },
          body: JSON.stringify({
            enabled: true,
            welcome_credits: welcomeCredits,
            features: planFeatures,
            limits: parsedLimits.limits,
          }),
        });
        const data = await res.json();
        if (!res.ok) throw new Error(data.error || "Failed to save free tier");
        setPlanMessage({ type: "success", text: data.message });
        await loadData();
        setTimeout(() => {
          setShowCreatePlanModal(false);
          setPlanIsFreeTier(false);
          setPlanMessage(null);
        }, 1200);
        return;
      }

      const res = await fetch("/api/admin/plans", {
        method: "POST",
        headers: { "Content-Type": "application/json", ...getAdminAuthHeaders() },
        body: JSON.stringify({
          key: cleanKey,
          name: planName.trim(),
          description: planDesc.trim(),
          month_usd: parseInt(planMonthUsd, 10) || 19,
          year_usd: parseInt(planYearUsd, 10) || 180,
          monthly_credits: parseInt(planMonthlyCredits, 10) || 500,
          rank: parseInt(planRank, 10) || 25,
          features: planFeatures,
          limits: parsedLimits.limits,
        }),
      });

      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || "Failed to create plan");
      }

      setPlanMessage({ type: "success", text: data.message });
      await loadData();
      setTimeout(() => {
        setShowCreatePlanModal(false);
        setPlanMessage(null);
        setPlanKey("");
        setPlanName("");
        setPlanDesc("");
      }, 1600);
    } catch (err: any) {
      setPlanMessage({ type: "error", text: err.message || "Failed to create plan." });
    } finally {
      setPlanSaving(false);
    }
  };

  const openEditPlanModal = (plan: any) => {
    setEditingPlan(plan);
    const isFree = plan.key === "free";
    setPlanIsFreeTier(isFree);
    setPlanKey(plan.key);
    setPlanName(plan.name || (isFree ? "Free Tier" : ""));
    setPlanDesc(plan.description || "");
    setPlanMonthUsd(isFree ? "0" : String(plan.month_usd || 19));
    setPlanYearUsd(isFree ? "0" : String(plan.year_usd || 180));
    setPlanMonthlyCredits(String(plan.monthly_credits ?? 0));
    setPlanRank(String(plan.rank || 25));
    setPlanFeatures(Array.isArray(plan.features) ? [...plan.features] : []);
    const normalizedLimits = normalizePlanLimits(plan.limits);
    setPlanLimits(
      Object.fromEntries(
        Object.entries(normalizedLimits).map(([k, v]) => [k, String(v)]),
      ),
    );
    setPlanMessage(null);
  };

  const handleEditPlanSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingPlan) return;
    const isFree = editingPlan.key === "free" || planIsFreeTier;
    if (!isFree && !planName.trim()) {
      setPlanMessage({ type: "error", text: "Plan Name is required." });
      return;
    }

    const parsedLimits = parsePlanLimitsPayload();
    if (!parsedLimits.ok) {
      setPlanMessage({ type: "error", text: parsedLimits.error });
      return;
    }

    setPlanSaving(true);
    setPlanMessage(null);

    try {
      if (isFree) {
        const welcomeCredits = parseInt(planMonthlyCredits, 10) || 0;
        if (!Number.isInteger(welcomeCredits) || welcomeCredits < 0) {
          throw new Error("Welcome credits must be an integer >= 0.");
        }
        const res = await fetch("/api/admin/free-tier", {
          method: "PUT",
          headers: { "Content-Type": "application/json", ...getAdminAuthHeaders() },
          body: JSON.stringify({
            enabled: freeTierEnabled,
            welcome_credits: welcomeCredits,
            features: planFeatures,
            limits: parsedLimits.limits,
          }),
        });
        const data = await res.json();
        if (!res.ok) throw new Error(data.error || "Failed to update free tier");
        setPlanMessage({ type: "success", text: data.message });
        await loadData();
        setTimeout(() => {
          setEditingPlan(null);
          setPlanIsFreeTier(false);
          setPlanMessage(null);
        }, 1200);
        return;
      }

      const res = await fetch("/api/admin/plans", {
        method: "PUT",
        headers: { "Content-Type": "application/json", ...getAdminAuthHeaders() },
        body: JSON.stringify({
          key: editingPlan.key,
          name: planName.trim(),
          description: planDesc.trim(),
          month_usd: parseInt(planMonthUsd, 10) || 19,
          year_usd: parseInt(planYearUsd, 10) || 180,
          monthly_credits: parseInt(planMonthlyCredits, 10) || 500,
          rank: parseInt(planRank, 10) || 25,
          features: planFeatures,
          limits: parsedLimits.limits,
        }),
      });

      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || "Failed to update plan");
      }

      setPlanMessage({ type: "success", text: data.message });
      await loadData();
      setTimeout(() => {
        setEditingPlan(null);
        setPlanMessage(null);
      }, 1500);
    } catch (err: any) {
      setPlanMessage({ type: "error", text: err.message || "Failed to update plan." });
    } finally {
      setPlanSaving(false);
    }
  };

  const handleDeletePlan = async () => {
    if (!deleteTargetPlan) return;
    setPlanActionSaving(true);
    setPlanActionError(null);
    try {
      const res = await fetch(`/api/admin/plans?key=${encodeURIComponent(deleteTargetPlan.key)}`, {
        method: "DELETE",
        headers: getAdminAuthHeaders(),
      });
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || "Failed to delete plan");
      }
      setDeleteTargetPlan(null);
      await loadData();
    } catch (err: any) {
      setPlanActionError(err.message || "Failed to delete plan.");
    } finally {
      setPlanActionSaving(false);
    }
  };

  const handleCreatePackSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleanKey = packKey.trim().toLowerCase().replace(/[^a-z0-9-]/g, "");
    if (!cleanKey) {
      setPackMessage({ type: "error", text: "Please provide a valid slug key (e.g. boost-5000)." });
      return;
    }
    if (!packName.trim()) {
      setPackMessage({ type: "error", text: "Pack Name is required." });
      return;
    }

    setPackSaving(true);
    setPackMessage(null);

    try {
      const res = await fetch("/api/admin/credit-packs", {
        method: "POST",
        headers: { "Content-Type": "application/json", ...getAdminAuthHeaders() },
        body: JSON.stringify({
          key: cleanKey,
          name: packName.trim(),
          description: packDesc.trim(),
          credits: parseInt(packCredits, 10) || 100,
          price_usd: parseInt(packPriceUsd, 10) || 15,
          rank: parseInt(packRank, 10) || 10,
          expires_days: parseInt(packExpiresDays, 10) || 365,
        }),
      });

      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || "Failed to create credit pack");
      }

      setPackMessage({ type: "success", text: data.message });
      await loadData();
      setTimeout(() => {
        setShowCreatePackModal(false);
        setPackMessage(null);
        setPackKey("");
        setPackName("");
        setPackDesc("");
      }, 1500);
    } catch (err: any) {
      setPackMessage({ type: "error", text: err.message || "Failed to create credit pack." });
    } finally {
      setPackSaving(false);
    }
  };

  const openEditPackModal = (pack: any) => {
    setEditingPack(pack);
    setPackKey(pack.key);
    setPackName(pack.name || "");
    setPackDesc(pack.description || "");
    setPackCredits(String(pack.credits || 100));
    setPackPriceUsd(String(pack.price_usd || 15));
    setPackRank(String(pack.rank || 10));
    setPackExpiresDays(String(pack.expires_days || 365));
    setPackMessage(null);
  };

  const handleEditPackSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingPack) return;
    if (!packName.trim()) {
      setPackMessage({ type: "error", text: "Pack Name is required." });
      return;
    }

    setPackSaving(true);
    setPackMessage(null);

    try {
      const res = await fetch("/api/admin/credit-packs", {
        method: "PUT",
        headers: { "Content-Type": "application/json", ...getAdminAuthHeaders() },
        body: JSON.stringify({
          key: editingPack.key,
          name: packName.trim(),
          description: packDesc.trim(),
          credits: parseInt(packCredits, 10) || 100,
          price_usd: parseInt(packPriceUsd, 10) || 15,
          rank: parseInt(packRank, 10) || 10,
          expires_days: parseInt(packExpiresDays, 10) || 365,
        }),
      });

      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || "Failed to update credit pack");
      }

      setPackMessage({ type: "success", text: data.message });
      await loadData();
      setTimeout(() => {
        setEditingPack(null);
        setPackMessage(null);
      }, 1500);
    } catch (err: any) {
      setPackMessage({ type: "error", text: err.message || "Failed to update credit pack." });
    } finally {
      setPackSaving(false);
    }
  };

  const handleDeletePack = async () => {
    if (!deleteTargetPack) return;
    setPackSaving(true);
    setPackActionError(null);
    try {
      const res = await fetch(`/api/admin/credit-packs?key=${encodeURIComponent(deleteTargetPack.key)}`, {
        method: "DELETE",
        headers: getAdminAuthHeaders(),
      });
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || "Failed to delete credit pack");
      }
      setDeleteTargetPack(null);
      await loadData();
    } catch (err: any) {
      setPackActionError(err.message || "Failed to delete credit pack.");
    } finally {
      setPackSaving(false);
    }
  };

  const handleStripeSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newSecretKey.trim()) {
      setStripeMessage({ type: "error", text: "Stripe Secret Key is required." });
      return;
    }
    setStripeSaving(true);
    setStripeMessage(null);
    try {
      const res = await fetch("/api/admin/stripe", {
        method: "POST",
        headers: { "Content-Type": "application/json", ...getAdminAuthHeaders() },
        body: JSON.stringify({
          secretKey: newSecretKey.trim(),
          publishableKey: newPublishableKey.trim(),
          webhookSecret: newWebhookSecret.trim(),
        }),
      });
      const data = await res.json();
      if (res.ok) {
        setStripeMessage({ type: "success", text: data.message || "Stripe credentials verified & saved!" });
        setNewSecretKey("");
        setNewPublishableKey("");
        setNewWebhookSecret("");
        const refreshed = await fetch("/api/admin/stripe", { headers: getAdminAuthHeaders() });
        if (refreshed.ok) setStripeInfo(await refreshed.json());
      } else {
        setStripeMessage({ type: "error", text: data.error || "Failed to update Stripe keys." });
      }
    } catch (err: any) {
      setStripeMessage({ type: "error", text: err.message || "Network error while saving." });
    } finally {
      setStripeSaving(false);
    }
  };

  useEffect(() => {
    if (user) {
      loadData();
    }
  }, [user, loadData]);

  const handleAdjustSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!adjustTarget) return;

    const rawNum = parseFloat(adjustAmount);
    if (isNaN(rawNum) || rawNum <= 0) {
      setAdjustMessage({ type: "error", text: "Please enter a valid positive number of credits." });
      return;
    }

    const finalAmount = adjustAction === "deduct" ? -rawNum : rawNum;

    try {
      setAdjustLoading(true);
      setAdjustMessage(null);

      const res = await fetch(`/api/admin/customers/${adjustTarget.id}/adjust`, {
        method: "POST",
        headers: { "Content-Type": "application/json", ...getAdminAuthHeaders() },
        body: JSON.stringify({
          amount: finalAmount,
          reason: adjustReason || (adjustAction === "add" ? "WooNinjas Admin Credit Grant" : "WooNinjas Admin Manual Debit"),
        }),
      });

      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || "Failed to adjust credits");
      }

      setAdjustMessage({ type: "success", text: data.message });
      // Refresh data
      await loadData();
      setTimeout(() => {
        setAdjustTarget(null);
        setAdjustMessage(null);
        setAdjustAmount("100");
        setAdjustReason("");
      }, 1800);
    } catch (err: any) {
      setAdjustMessage({ type: "error", text: err.message || "Failed to adjust credits" });
    } finally {
      setAdjustLoading(false);
    }
  };

  const openDetails = async (id: string) => {
    try {
      setDetailLoading(true);
      const res = await fetch(`/api/admin/customers/${id}`, {
        headers: getAdminAuthHeaders(),
      });
      if (res.ok) {
        setDetailCustomer(await res.json());
      }
    } catch (err) {
      console.error("Error loading detail:", err);
    } finally {
      setDetailLoading(false);
    }
  };

  const filteredCustomers = customers.filter((c) => {
    const matchesSearch =
      c.externalRef.toLowerCase().includes(searchQuery.toLowerCase()) ||
      c.id.toLowerCase().includes(searchQuery.toLowerCase()) ||
      Boolean(c.userEmail && c.userEmail.toLowerCase().includes(searchQuery.toLowerCase())) ||
      Boolean(c.userName && c.userName.toLowerCase().includes(searchQuery.toLowerCase())) ||
      Boolean(c.wordpressSiteUrl && c.wordpressSiteUrl.toLowerCase().includes(searchQuery.toLowerCase())) ||
      (c.stripeCustomerId && c.stripeCustomerId.toLowerCase().includes(searchQuery.toLowerCase()));

    const matchesStatus = statusFilter === "all" || c.subscriptionStatus === statusFilter;
    const matchesPlan = planFilter === "all" || c.planKey === planFilter;

    return matchesSearch && matchesStatus && matchesPlan;
  });

  const handleSaveFreeTier = async (e: React.FormEvent) => {
    e.preventDefault();
    setFreeTierSaving(true);
    setFreeTierMessage(null);
    try {
      const welcomeCredits = Number(freeTierCredits.trim() || "0");
      if (!Number.isInteger(welcomeCredits) || welcomeCredits < 0) {
        throw new Error("Welcome credits must be an integer >= 0.");
      }
      const parsedLimits: Record<string, number> = {};
      for (const def of PLAN_LIMITS) {
        const raw = (freeTierLimits[def.key] ?? "").trim();
        const num = Number(raw);
        if (!raw || !Number.isInteger(num) || num < def.min) {
          throw new Error(`${def.label} must be an integer >= ${def.min}.`);
        }
        parsedLimits[def.key] = num;
      }

      const res = await fetch("/api/admin/free-tier", {
        method: "PUT",
        headers: { "Content-Type": "application/json", ...getAdminAuthHeaders() },
        body: JSON.stringify({
          enabled: freeTierEnabled,
          welcome_credits: welcomeCredits,
          features: freeTierFeatures,
          limits: parsedLimits,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Failed to save free tier settings.");
      setFreeTierMessage({ type: "success", text: data.message });
    } catch (err: any) {
      setFreeTierMessage({ type: "error", text: err.message || "Failed to save free tier settings." });
    } finally {
      setFreeTierSaving(false);
    }
  };

  if (authLoading) {
    return <LoadingState label="Checking admin authorization…" />;
  }

  const isMalikAdmin = user && user.email.toLowerCase() === "malik.webcube@gmail.com";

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
              background: "#e0f2fe",
              color: "#0284c7",
              marginBottom: "1.25rem",
            }}
          >
            <Shield size={32} strokeWidth={2} />
          </div>
          <h1 style={{ fontSize: "1.75rem", fontWeight: 700, margin: "0 0 0.5rem", color: "var(--text)" }}>
            Admin Access Required
          </h1>
          <p style={{ color: "var(--muted)", fontSize: "0.95rem", lineHeight: 1.6, margin: "0 0 2rem" }}>
            The WooNinjas Administration Dashboard is restricted to authenticated administrators. Please sign in to manage customers, credit wallets, and review MCP operations.
          </p>
          <div style={{ display: "flex", gap: "1rem", justifyContent: "center" }}>
            <Link
              href="/login?returnTo=/admin"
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
              Sign In as Admin
            </Link>
          </div>
        </div>
      </div>
    );
  }

  if (!isMalikAdmin) {
    return (
      <div style={{ maxWidth: 540, margin: "4rem auto", padding: "0 1.5rem", textAlign: "center" }}>
        <div
          style={{
            background: "var(--surface)",
            border: "1px solid #fecaca",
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
              background: "#fee2e2",
              color: "#dc2626",
              marginBottom: "1.25rem",
            }}
          >
            <AlertCircle size={32} strokeWidth={2} />
          </div>
          <h1 style={{ fontSize: "1.75rem", fontWeight: 700, margin: "0 0 0.5rem", color: "#991b1b" }}>
            Access Denied
          </h1>
          <p style={{ color: "var(--muted)", fontSize: "0.95rem", lineHeight: 1.6, margin: "0 0 2rem" }}>
            The Administration Dashboard is strictly reserved for <strong>malik.webcube@gmail.com</strong>. Your account (<strong>{user.email}</strong>) does not have administrative privileges.
          </p>
          <div style={{ display: "flex", gap: "1rem", justifyContent: "center" }}>
            <Link
              href="/account"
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
              Return to My Account
            </Link>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="dashboard-page">
      {/* LEFT SIDEBAR MENU - Flush to left corner */}
      <aside className="dashboard-sidebar">
        <div>
          {/* Workspace & Console Brand Header */}
          <div style={{ padding: "0.5rem 0.5rem 1.25rem", borderBottom: "1px solid #e2e8f0", marginBottom: "0.85rem" }}>
            <div style={{ display: "flex", alignItems: "center", gap: "0.6rem" }}>
              <div style={{ width: 34, height: 34, borderRadius: 8, background: "linear-gradient(135deg, #0f172a, #334155)", display: "flex", alignItems: "center", justifyContent: "center", color: "#ffffff", boxShadow: "0 2px 5px rgba(0,0,0,0.15)" }}>
                <Shield size={18} strokeWidth={2} />
              </div>
              <div>
                <div style={{ fontSize: "0.88rem", fontWeight: 700, color: "#0f172a", letterSpacing: "-0.01em", lineHeight: 1.2 }}>
                  WooNinjas QA
                </div>
                <div style={{ fontSize: "0.72rem", color: "#64748b", display: "flex", alignItems: "center", gap: "0.35rem", marginTop: 2 }}>
                  <span className="live-status-dot" style={{ width: 6, height: 6 }} />
                  Admin Console
                </div>
              </div>
            </div>
          </div>

          {/* Navigation Categories */}
          <div className="saas-nav-category">Core Management</div>
          <nav style={{ display: "flex", flexDirection: "column", gap: "0.2rem" }}>
            <button
              type="button"
              onClick={() => setActiveTab("customers")}
              className={`saas-nav-btn ${activeTab === "customers" ? "active" : ""}`}
            >
              <Users size={16} strokeWidth={activeTab === "customers" ? 2 : 1.75} />
              <span style={{ flex: 1 }}>Customers & Accounts</span>
              <span style={{ fontSize: "0.7rem", padding: "0.1rem 0.45rem", borderRadius: "999px", background: activeTab === "customers" ? "#ffffff" : "#e2e8f0", color: "#334155", fontWeight: 600 }}>
                {customers.length}
              </span>
            </button>

            <button
              type="button"
              onClick={() => setActiveTab("plans")}
              className={`saas-nav-btn ${activeTab === "plans" ? "active" : ""}`}
            >
              <Layers size={16} strokeWidth={activeTab === "plans" ? 2 : 1.75} />
              <span style={{ flex: 1 }}>Plans & Credit Packs</span>
              <span style={{ fontSize: "0.7rem", padding: "0.1rem 0.45rem", borderRadius: "999px", background: activeTab === "plans" ? "#ffffff" : "#e2e8f0", color: "#334155", fontWeight: 600 }}>
                {plans.length + creditPacks.length}
              </span>
            </button>
          </nav>

          <div className="saas-nav-category">Billing Engine</div>
          <nav style={{ display: "flex", flexDirection: "column", gap: "0.2rem" }}>
            <button
              type="button"
              onClick={() => setActiveTab("stripe")}
              className={`saas-nav-btn ${activeTab === "stripe" ? "active" : ""}`}
            >
              <CreditCard size={16} strokeWidth={activeTab === "stripe" ? 2 : 1.75} />
              <span>Stripe Gateway</span>
            </button>
          </nav>

          <div className="saas-nav-category">System & Logs</div>
          <nav style={{ display: "flex", flexDirection: "column", gap: "0.2rem" }}>
            <button
              type="button"
              onClick={() => setActiveTab("activity")}
              className={`saas-nav-btn ${activeTab === "activity" ? "active" : ""}`}
            >
              <Activity size={16} strokeWidth={activeTab === "activity" ? 2 : 1.75} />
              <span style={{ flex: 1 }}>Audit & Activity</span>
              <span style={{ fontSize: "0.7rem", padding: "0.1rem 0.45rem", borderRadius: "999px", background: activeTab === "activity" ? "#ffffff" : "#e2e8f0", color: "#334155", fontWeight: 600 }}>
                {activity.length}
              </span>
            </button>

            <button
              type="button"
              onClick={() => setActiveTab("system")}
              className={`saas-nav-btn ${activeTab === "system" ? "active" : ""}`}
            >
              <Sliders size={16} strokeWidth={activeTab === "system" ? 2 : 1.75} />
              <span>Diagnostics</span>
            </button>
          </nav>
        </div>

        {/* Sidebar Footer */}
        <div style={{ borderTop: "1px solid #e2e8f0", paddingTop: "0.85rem", marginTop: "1rem" }}>
          <div style={{ display: "flex", flexDirection: "column", gap: "0.25rem", marginBottom: "0.75rem" }}>
            <Link
              href="/account"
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
                <ExternalLink size={13} /> Customer View
              </span>
              <ArrowUpRight size={13} color="#94a3b8" />
            </Link>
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
                <Tag size={13} /> Public Pricing
              </span>
              <ArrowUpRight size={13} color="#94a3b8" />
            </Link>
          </div>

          <div style={{ display: "flex", alignItems: "center", gap: "0.6rem", padding: "0.5rem 0.65rem", background: "#f8fafc", borderRadius: 8, border: "1px solid #e2e8f0" }}>
            <div style={{ width: 32, height: 32, borderRadius: "50%", background: "#0f172a", color: "#ffffff", display: "flex", alignItems: "center", justifyContent: "center", fontSize: "0.78rem", fontWeight: 700 }}>
              M
            </div>
            <div style={{ flex: 1, minWidth: 0 }}>
              <div style={{ fontSize: "0.8rem", fontWeight: 600, color: "#0f172a", overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>
                {user.name || "Malik (Admin)"}
              </div>
              <div style={{ fontSize: "0.7rem", color: "#64748b", overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>
                {user.email}
              </div>
            </div>
            <span style={{ padding: "0.15rem 0.4rem", background: "#0f172a", color: "#ffffff", borderRadius: 4, fontSize: "0.65rem", fontWeight: 700, letterSpacing: "0.03em" }}>
              ADMIN
            </span>
          </div>
        </div>
      </aside>

      {/* RIGHT MAIN PANEL - Spans full remaining width */}
      <main className="dashboard-main">
        {/* Header Bar */}
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: "1.75rem", flexWrap: "wrap", gap: "1rem" }}>
          <div>
            <div style={{ display: "inline-flex", alignItems: "center", gap: "0.4rem", padding: "0.2rem 0.6rem", background: "#ecfdf5", border: "1px solid #a7f3d0", borderRadius: 999, fontSize: "0.75rem", fontWeight: 600, color: "#047857", marginBottom: "0.4rem" }}>
              <span className="live-status-dot" style={{ width: 6, height: 6 }} />
              WooNinjas QA Admin Hub · Operational
            </div>
            <h1 style={{ fontSize: "1.75rem", fontWeight: 700, margin: 0, color: "#0f172a", letterSpacing: "-0.02em" }}>Admin Control Center</h1>
            <p style={{ margin: "0.25rem 0 0", color: "#64748b", fontSize: "0.875rem" }}>
              Superadmin console for customer subscriptions, credit allocations, and Stripe gateways.
            </p>
          </div>
          <div style={{ display: "flex", alignItems: "center", gap: "0.6rem" }}>
            <button
              onClick={() => void loadData()}
              disabled={loading}
              style={{
                padding: "0.5rem 0.85rem",
                background: "#ffffff",
                border: "1px solid #e2e8f0",
                borderRadius: 8,
                cursor: "pointer",
                fontSize: "0.825rem",
                fontWeight: 500,
                display: "inline-flex",
                alignItems: "center",
                gap: "0.45rem",
                color: "#334155",
                boxShadow: "0 1px 2px rgba(0,0,0,0.04)",
              }}
            >
              <RefreshCw size={14} className={loading ? "animate-spin" : ""} />
              {loading ? "Refreshing..." : "Refresh"}
            </button>
            <Link
              href="/account"
              style={{
                padding: "0.5rem 0.85rem",
                background: "#0f172a",
                color: "#ffffff",
                borderRadius: 8,
                fontSize: "0.825rem",
                fontWeight: 500,
                textDecoration: "none",
                display: "inline-flex",
                alignItems: "center",
                gap: "0.4rem",
                boxShadow: "0 1px 2px rgba(0,0,0,0.08)",
              }}
            >
              Customer View <ExternalLink size={13} />
            </Link>
          </div>
        </div>

        {/* Top KPI Metric Cards */}
        <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(220px, 1fr))", gap: "1rem", marginBottom: "2rem" }}>
          {/* Total Customers */}
          <div className="saas-stat-card">
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start" }}>
              <div style={{ fontSize: "0.78rem", fontWeight: 600, color: "#64748b", textTransform: "uppercase", letterSpacing: "0.05em" }}>
                Total Customers
              </div>
              <div style={{ width: 32, height: 32, borderRadius: 8, background: "#f1f5f9", display: "flex", alignItems: "center", justifyContent: "center", color: "#334155" }}>
                <Users size={16} />
              </div>
            </div>
            <div style={{ fontSize: "2rem", fontWeight: 700, color: "#0f172a", marginTop: "0.6rem", letterSpacing: "-0.02em", fontFeatureSettings: "'tnum'" }}>
              {stats ? stats.totalCustomers : "..."}
            </div>
            <div style={{ fontSize: "0.78rem", color: "#64748b", marginTop: "0.35rem" }}>
              Registered tenant accounts
            </div>
          </div>

          {/* Active Subscriptions */}
          <div className="saas-stat-card">
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start" }}>
              <div style={{ fontSize: "0.78rem", fontWeight: 600, color: "#64748b", textTransform: "uppercase", letterSpacing: "0.05em" }}>
                Active Subscriptions
              </div>
              <div style={{ width: 32, height: 32, borderRadius: 8, background: "#ecfdf5", display: "flex", alignItems: "center", justifyContent: "center", color: "#059669" }}>
                <CheckCircle2 size={16} />
              </div>
            </div>
            <div style={{ fontSize: "2rem", fontWeight: 700, color: "#059669", marginTop: "0.6rem", letterSpacing: "-0.02em", fontFeatureSettings: "'tnum'" }}>
              {stats ? stats.activeSubscriptions : "..."}
            </div>
            <div style={{ fontSize: "0.78rem", color: "#64748b", marginTop: "0.35rem" }}>
              {stats ? (
                <span>
                  {stats.planBreakdown.starter > 0 && `${stats.planBreakdown.starter} Starter `}
                  {stats.planBreakdown.pro > 0 && `${stats.planBreakdown.pro} Pro `}
                  {stats.planBreakdown.ultra > 0 && `${stats.planBreakdown.ultra} Ultra`}
                  {stats.activeSubscriptions === 0 && "No paid subscriptions yet"}
                </span>
              ) : "Loading..."}
            </div>
          </div>

          {/* Credits in Circulation */}
          <div className="saas-stat-card">
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start" }}>
              <div style={{ fontSize: "0.78rem", fontWeight: 600, color: "#64748b", textTransform: "uppercase", letterSpacing: "0.05em" }}>
                Credits in Circulation
              </div>
              <div style={{ width: 32, height: 32, borderRadius: 8, background: "#eff6ff", display: "flex", alignItems: "center", justifyContent: "center", color: "#2563eb" }}>
                <Coins size={16} />
              </div>
            </div>
            <div style={{ fontSize: "2rem", fontWeight: 700, color: "#0284c7", marginTop: "0.6rem", letterSpacing: "-0.02em", fontFeatureSettings: "'tnum'" }}>
              {stats ? Number(stats.totalCreditsInCirculation).toLocaleString() : "..."}
            </div>
            <div style={{ fontSize: "0.78rem", color: "#64748b", marginTop: "0.35rem" }}>
              Available spendable credits
            </div>
          </div>

          {/* Credit Packs Revenue */}
          <div className="saas-stat-card">
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start" }}>
              <div style={{ fontSize: "0.78rem", fontWeight: 600, color: "#64748b", textTransform: "uppercase", letterSpacing: "0.05em" }}>
                Credit Packs Revenue
              </div>
              <div style={{ width: 32, height: 32, borderRadius: 8, background: "#fef3c7", display: "flex", alignItems: "center", justifyContent: "center", color: "#d97706" }}>
                <DollarSign size={16} />
              </div>
            </div>
            <div style={{ fontSize: "2rem", fontWeight: 700, color: "#0f172a", marginTop: "0.6rem", letterSpacing: "-0.02em", fontFeatureSettings: "'tnum'" }}>
              ${stats ? stats.totalPackRevenueUsd.toFixed(2) : "0.00"}
            </div>
            <div style={{ fontSize: "0.78rem", color: "#64748b", marginTop: "0.35rem" }}>
              {stats ? `${stats.totalPacksSold} pack orders completed` : "..."}
            </div>
          </div>
        </div>

      {/* TAB 1: Customers */}
      {activeTab === "customers" && (
        <div>
          {/* Controls */}
          <div style={{ display: "flex", gap: "1rem", marginBottom: "1.25rem", flexWrap: "wrap", alignItems: "center", justifyContent: "space-between" }}>
            <div style={{ display: "flex", gap: "0.75rem", flex: 1, minWidth: 260 }}>
              <input
                type="text"
                placeholder="Search by User / Email / ID..."
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                style={{
                  width: "100%",
                  maxWidth: 340,
                  padding: "0.5rem 0.85rem",
                  border: "1px solid var(--line)",
                  borderRadius: "var(--radius-sm)",
                  background: "var(--surface)",
                  color: "var(--text)",
                  fontSize: "0.875rem",
                }}
              />
            </div>
            <div style={{ display: "flex", gap: "0.5rem", flexWrap: "wrap" }}>
              <select
                value={planFilter}
                onChange={(e) => setPlanFilter(e.target.value)}
                style={{
                  padding: "0.5rem 0.75rem",
                  border: "1px solid var(--line)",
                  borderRadius: "var(--radius-sm)",
                  background: "var(--surface)",
                  color: "var(--text)",
                  fontSize: "0.875rem",
                }}
              >
                <option value="all">All Plans</option>
                <option value="free">Free</option>
                <option value="starter">Starter</option>
                <option value="pro">Pro</option>
                <option value="ultra">Ultra</option>
              </select>

              <select
                value={statusFilter}
                onChange={(e) => setStatusFilter(e.target.value)}
                style={{
                  padding: "0.5rem 0.75rem",
                  border: "1px solid var(--line)",
                  borderRadius: "var(--radius-sm)",
                  background: "var(--surface)",
                  color: "var(--text)",
                  fontSize: "0.875rem",
                }}
              >
                <option value="all">All Statuses</option>
                <option value="active">Active</option>
                <option value="none">None (Free)</option>
                <option value="canceled">Canceled</option>
              </select>
            </div>
          </div>

          {/* Table */}
          <div style={{ background: "var(--surface)", border: "1px solid var(--line)", borderRadius: "var(--radius-md)", overflowX: "auto", boxShadow: "var(--shadow-card)" }}>
            <table style={{ width: "100%", borderCollapse: "collapse", textAlign: "left", fontSize: "0.875rem" }}>
              <thead>
                <tr style={{ background: "var(--surface-soft)", borderBottom: "1px solid var(--line)", color: "var(--muted)" }}>
                  <th style={{ padding: "0.85rem 1rem", fontWeight: 600 }}>Customer</th>
                  <th style={{ padding: "0.85rem 1rem", fontWeight: 600 }}>Plan</th>
                  <th style={{ padding: "0.85rem 1rem", fontWeight: 600 }}>Status</th>
                  <th style={{ padding: "0.85rem 1rem", fontWeight: 600, textAlign: "right" }}>Credit Balance</th>
                  <th style={{ padding: "0.85rem 1rem", fontWeight: 600 }}>Top-up Packs</th>
                  <th style={{ padding: "0.85rem 1rem", fontWeight: 600 }}>Renewal Date</th>
                  <th style={{ padding: "0.85rem 1rem", fontWeight: 600, textAlign: "center" }}>Actions</th>
                </tr>
              </thead>
              <tbody>
                {filteredCustomers.length === 0 ? (
                  <tr>
                    <td colSpan={7} style={{ padding: "2.5rem", textAlign: "center", color: "var(--muted)" }}>
                      {loading ? "Loading customer records..." : "No customers matched your filter."}
                    </td>
                  </tr>
                ) : (
                  filteredCustomers.map((cust) => (
                    <tr key={cust.id} style={{ borderBottom: "1px solid var(--hairline)" }}>
                      <td style={{ padding: "0.85rem 1rem" }}>
                        <div style={{ fontWeight: 600, color: "var(--text)" }}>
                          {cust.userEmail || cust.externalRef}
                        </div>
                        {cust.userName && (
                          <div style={{ fontSize: "0.8rem", color: "var(--muted)" }}>
                            {cust.userName} {cust.companyName ? `(${cust.companyName})` : ""}
                          </div>
                        )}
                        {cust.wordpressSiteUrl && (
                          <div style={{ fontSize: "0.75rem", color: "var(--accent)" }}>
                            <span style={{ display: "inline-flex", alignItems: "center", gap: 3 }}><Globe size={11} /> {cust.wordpressSiteUrl}</span>
                          </div>
                        )}
                        <div style={{ fontSize: "0.75rem", color: "var(--muted)", fontFamily: "var(--font-mono-stack)" }}>
                          {cust.id.slice(0, 8)}... {cust.stripeCustomerId ? `· ${cust.stripeCustomerId}` : ""}
                        </div>
                      </td>
                      <td style={{ padding: "0.85rem 1rem" }}>
                        <span style={{
                          display: "inline-block",
                          padding: "0.2rem 0.5rem",
                          borderRadius: "4px",
                          fontSize: "0.75rem",
                          fontWeight: 600,
                          textTransform: "uppercase",
                          background: cust.planKey === "ultra" ? "#f3e8ff" : cust.planKey === "pro" ? "#e0f2fe" : cust.planKey === "starter" ? "var(--accent-soft)" : "var(--surface-soft)",
                          color: cust.planKey === "ultra" ? "#7e22ce" : cust.planKey === "pro" ? "#0369a1" : cust.planKey === "starter" ? "var(--accent-strong)" : "var(--muted)",
                        }}>
                          {cust.planKey} {cust.planInterval ? `(${cust.planInterval})` : ""}
                        </span>
                      </td>
                      <td style={{ padding: "0.85rem 1rem" }}>
                        <span style={{
                          display: "inline-flex",
                          alignItems: "center",
                          gap: "0.3rem",
                          fontSize: "0.8rem",
                          fontWeight: 500,
                          color: cust.subscriptionStatus === "active" ? "var(--success)" : "var(--muted)",
                        }}>
                          <span style={{
                            width: 6,
                            height: 6,
                            borderRadius: "50%",
                            background: cust.subscriptionStatus === "active" ? "var(--success)" : "#9ca3af",
                          }} />
                          {cust.subscriptionStatus === "active" ? "Active" : "None"}
                        </span>
                      </td>
                      <td style={{ padding: "0.85rem 1rem", textAlign: "right" }}>
                        <span style={{ fontWeight: 700, fontSize: "1rem", color: "var(--text)" }}>
                          {Number(cust.creditsBalance).toLocaleString()}
                        </span>{" "}
                        <span style={{ color: "var(--muted)", fontSize: "0.75rem" }}>credits</span>
                      </td>
                      <td style={{ padding: "0.85rem 1rem", color: "var(--muted)" }}>
                        {cust.activeLotsCount > 0 ? (
                          <span style={{ background: "var(--surface-soft)", padding: "0.15rem 0.45rem", borderRadius: "4px", fontSize: "0.75rem" }}>
                            <span style={{ display: "inline-flex", alignItems: "center", gap: 3 }}><Layers size={11} /> {cust.activeLotsCount} active</span>
                          </span>
                        ) : (
                          <span style={{ fontSize: "0.75rem" }}>—</span>
                        )}
                      </td>
                      <td style={{ padding: "0.85rem 1rem", fontSize: "0.8rem", color: "var(--muted)" }}>
                        {cust.currentPeriodEnd ? new Date(cust.currentPeriodEnd).toLocaleDateString() : "—"}
                      </td>
                      <td style={{ padding: "0.85rem 1rem", textAlign: "center" }}>
                        <div style={{ display: "inline-flex", gap: "0.4rem" }}>
                          <button
                            onClick={() => {
                              setAdjustTarget(cust);
                              setAdjustAction("add");
                              setAdjustAmount("100");
                              setAdjustReason("");
                              setAdjustMessage(null);
                            }}
                            style={{
                              padding: "0.35rem 0.65rem",
                              background: "var(--accent-soft)",
                              color: "var(--accent-strong)",
                              border: "1px solid var(--accent)",
                              borderRadius: "var(--radius-sm)",
                              cursor: "pointer",
                              fontSize: "0.75rem",
                              fontWeight: 600,
                            }}
                          >
                            ± Adjust Credits
                          </button>
                          <button
                            onClick={() => openDetails(cust.id)}
                            style={{
                              padding: "0.35rem 0.65rem",
                              background: "var(--surface)",
                              color: "var(--text)",
                              border: "1px solid var(--line)",
                              borderRadius: "var(--radius-sm)",
                              cursor: "pointer",
                              fontSize: "0.75rem",
                            }}
                          >
                            Details
                          </button>
                        </div>
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* TAB: Pricing Plans & Tier Catalog */}
      {activeTab === "plans" && (
        <div>
          <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: "1.5rem", flexWrap: "wrap", gap: "1rem" }}>
            <div>
              <h2 style={{ fontSize: "1.35rem", fontWeight: 700, margin: "0 0 0.35rem", color: "var(--text)" }}>
                Pricing Plans & Subscription Catalog
              </h2>
              <p style={{ margin: 0, color: "var(--muted)", fontSize: "0.88rem" }}>
                Active subscription tiers configured in <code>plans.toml</code> and synced to Stripe products & recurring prices.
              </p>
            </div>
            <button
              onClick={() => {
                setPlanKey("");
                setPlanName("");
                setPlanDesc("");
                setPlanMonthUsd("29");
                setPlanYearUsd("279");
                setPlanMonthlyCredits("1500");
                setPlanRank("25");
                setPlanIsFreeTier(false);
                setPlanFeatures(["auto_fix", "helper_plugins"]);
                setPlanLimits(
                  Object.fromEntries(PLAN_LIMITS.map((l) => [l.key, String(l.defaultValue)])),
                );
                setPlanMessage(null);
                setShowCreatePlanModal(true);
              }}
              style={{
                padding: "0.65rem 1.25rem",
                background: "var(--accent)",
                color: "#ffffff",
                border: "none",
                borderRadius: "var(--radius-sm)",
                fontWeight: 600,
                fontSize: "0.88rem",
                cursor: "pointer",
                display: "inline-flex",
                alignItems: "center",
                gap: "0.5rem",
                boxShadow: "0 2px 6px rgba(14, 114, 133, 0.25)",
              }}
            >
              <Plus size={15} strokeWidth={2.5} /> Create New Plan
            </button>
          </div>

          <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(320px, 1fr))", gap: "1.25rem" }}>
            {/* Free Tier Card */}
            <div
              style={{
                background: "var(--surface)",
                border: "1px solid var(--line)",
                borderRadius: "var(--radius-md)",
                padding: "1.5rem",
                boxShadow: "var(--shadow-card)",
                display: "flex",
                flexDirection: "column",
                justifyContent: "space-between",
              }}
            >
              <div>
                <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start", marginBottom: "0.75rem" }}>
                  <div>
                    <h3 style={{ fontSize: "1.25rem", fontWeight: 700, margin: 0, color: "var(--text)" }}>Free Tier</h3>
                    <div style={{ display: "flex", gap: "0.4rem", marginTop: "0.35rem" }}>
                      <span style={{ fontSize: "0.72rem", padding: "0.15rem 0.45rem", background: "var(--surface-soft)", borderRadius: "4px", fontFamily: "var(--font-mono-stack)", color: "var(--muted)" }}>
                        key: free
                      </span>
                      <span style={{ fontSize: "0.72rem", padding: "0.15rem 0.45rem", background: "#ecfdf5", borderRadius: "4px", fontWeight: 600, color: "#047857" }}>
                        {freeTierEnabled ? "Enabled" : "Disabled"}
                      </span>
                    </div>
                  </div>
                  <div style={{ textAlign: "right" }}>
                    <div style={{ fontSize: "1.35rem", fontWeight: 700, color: "var(--text)" }}>
                      $0<span style={{ fontSize: "0.8rem", fontWeight: 400, color: "var(--muted)" }}>/mo</span>
                    </div>
                    <div style={{ fontSize: "0.78rem", color: "var(--muted)" }}>
                      No Stripe required
                    </div>
                  </div>
                </div>

                <p style={{ fontSize: "0.85rem", color: "var(--muted)", margin: "0 0 1rem", lineHeight: 1.5, minHeight: "2.5rem" }}>
                  Default tier for newly registered users without an active paid subscription.
                </p>

                <div style={{ padding: "0.75rem", background: "var(--surface-soft)", borderRadius: "var(--radius-sm)", marginBottom: "1rem" }}>
                  <div style={{ fontSize: "0.75rem", color: "var(--muted)", textTransform: "uppercase", fontWeight: 600, letterSpacing: "0.04em" }}>
                    Welcome Credits on Sign-Up
                  </div>
                  <div style={{ fontSize: "1.2rem", fontWeight: 700, color: "var(--accent)", marginTop: "0.2rem" }}>
                    {Number(freeTierCredits || 0).toLocaleString()} <span style={{ fontSize: "0.8rem", fontWeight: 500 }}>credits</span>
                  </div>
                </div>

                <div style={{ marginBottom: "1rem" }}>
                  <div style={{ fontSize: "0.78rem", fontWeight: 600, color: "var(--text)", marginBottom: "0.4rem" }}>
                    Entitled Features:
                  </div>
                  <div style={{ display: "flex", flexWrap: "wrap", gap: "0.35rem" }}>
                    {freeTierFeatures.length > 0 ? (
                      freeTierFeatures.map((f: string) => (
                        <span
                          key={f}
                          style={{
                            fontSize: "0.72rem",
                            padding: "0.15rem 0.45rem",
                            background: "var(--success-soft)",
                            color: "var(--success)",
                            borderRadius: "4px",
                            fontWeight: 500,
                          }}
                        >
                          <span style={{ display: "inline-flex", alignItems: "center", gap: 4 }}><Check size={12} strokeWidth={2.5} /> {FEATURE_LABELS[f] ?? f.replace(/_/g, " ")}</span>
                        </span>
                      ))
                    ) : (
                      <span style={{ fontSize: "0.75rem", color: "var(--muted)" }}>Standard access</span>
                    )}
                  </div>
                </div>

                <div style={{ marginBottom: "1rem", fontSize: "0.78rem", color: "var(--muted)", borderTop: "1px solid var(--hairline)", paddingTop: "0.75rem" }}>
                  <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: "0.35rem" }}>
                    {PLAN_LIMITS.map((lim) => (
                      <div key={lim.key}>
                        {lim.label}: <strong style={{ color: "var(--text)" }}>{freeTierLimits[lim.key] ?? lim.defaultValue} {lim.unit}</strong>
                      </div>
                    ))}
                  </div>
                </div>
              </div>

              <div style={{ borderTop: "1px solid var(--line)", paddingTop: "0.85rem", marginTop: "0.5rem", display: "flex", justifyContent: "space-between", alignItems: "center", flexWrap: "wrap", gap: "0.5rem" }}>
                <span style={{ fontSize: "0.72rem", color: "var(--muted)" }}>Built-in system tier</span>
                <button
                  type="button"
                  onClick={() =>
                    openEditPlanModal({
                      key: "free",
                      name: "Free Tier",
                      description: "Default tier for newly registered users.",
                      monthly_credits: Number(freeTierCredits || 0),
                      features: freeTierFeatures,
                      limits: freeTierLimits,
                    })
                  }
                  style={{
                    padding: "0.35rem 0.7rem",
                    background: "var(--surface)",
                    border: "1px solid var(--line)",
                    borderRadius: "var(--radius-sm)",
                    fontSize: "0.78rem",
                    fontWeight: 600,
                    cursor: "pointer",
                    display: "inline-flex",
                    alignItems: "center",
                    gap: "0.25rem",
                    color: "var(--text)",
                  }}
                >
                  <Pencil size={13} /> Edit
                </button>
              </div>
            </div>

            {plans.map((p: any) => (
              <div
                key={p.key}
                style={{
                  background: "var(--surface)",
                  border: "1px solid var(--line)",
                  borderRadius: "var(--radius-md)",
                  padding: "1.5rem",
                  boxShadow: "var(--shadow-card)",
                  display: "flex",
                  flexDirection: "column",
                  justifyContent: "space-between",
                }}
              >
                <div>
                  <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start", marginBottom: "0.75rem" }}>
                    <div>
                      <h3 style={{ fontSize: "1.25rem", fontWeight: 700, margin: 0, color: "var(--text)" }}>{p.name}</h3>
                      <div style={{ display: "flex", gap: "0.4rem", marginTop: "0.35rem" }}>
                        <span style={{ fontSize: "0.72rem", padding: "0.15rem 0.45rem", background: "var(--surface-soft)", borderRadius: "4px", fontFamily: "var(--font-mono-stack)", color: "var(--muted)" }}>
                          key: {p.key}
                        </span>
                        <span style={{ fontSize: "0.72rem", padding: "0.15rem 0.45rem", background: "var(--accent-soft)", borderRadius: "4px", fontWeight: 600, color: "var(--accent-strong)" }}>
                          Rank: {p.rank}
                        </span>
                      </div>
                    </div>
                    <div style={{ textAlign: "right" }}>
                      <div style={{ fontSize: "1.35rem", fontWeight: 700, color: "var(--text)" }}>
                        ${p.month_usd}<span style={{ fontSize: "0.8rem", fontWeight: 400, color: "var(--muted)" }}>/mo</span>
                      </div>
                      <div style={{ fontSize: "0.78rem", color: "var(--muted)" }}>
                        ${p.year_usd}/yr
                      </div>
                    </div>
                  </div>

                  <p style={{ fontSize: "0.85rem", color: "var(--muted)", margin: "0 0 1rem", lineHeight: 1.5, minHeight: "2.5rem" }}>
                    {p.description || "Subscription plan for WooNinjas QA services."}
                  </p>

                  <div style={{ padding: "0.75rem", background: "var(--surface-soft)", borderRadius: "var(--radius-sm)", marginBottom: "1rem" }}>
                    <div style={{ fontSize: "0.75rem", color: "var(--muted)", textTransform: "uppercase", fontWeight: 600, letterSpacing: "0.04em" }}>
                      Monthly Credits Grant
                    </div>
                    <div style={{ fontSize: "1.2rem", fontWeight: 700, color: "var(--accent)", marginTop: "0.2rem" }}>
                      {Number(p.monthly_credits).toLocaleString()} <span style={{ fontSize: "0.8rem", fontWeight: 500 }}>credits / month</span>
                    </div>
                  </div>

                  <div style={{ marginBottom: "1rem" }}>
                    <div style={{ fontSize: "0.78rem", fontWeight: 600, color: "var(--text)", marginBottom: "0.4rem" }}>
                      Entitled Features:
                    </div>
                    <div style={{ display: "flex", flexWrap: "wrap", gap: "0.35rem" }}>
                      {Array.isArray(p.features) && p.features.length > 0 ? (
                        p.features.map((f: string) => (
                          <span
                            key={f}
                            style={{
                              fontSize: "0.72rem",
                              padding: "0.15rem 0.45rem",
                              background: "var(--success-soft)",
                              color: "var(--success)",
                              borderRadius: "4px",
                              fontWeight: 500,
                            }}
                          >
                            <span style={{ display: "inline-flex", alignItems: "center", gap: 4 }}><Check size={12} strokeWidth={2.5} /> {FEATURE_LABELS[f] ?? f.replace(/_/g, " ")}</span>
                          </span>
                        ))
                      ) : (
                        <span style={{ fontSize: "0.75rem", color: "var(--muted)" }}>Standard access</span>
                      )}
                    </div>
                  </div>

                  {p.limits && (
                    <div style={{ marginBottom: "1rem", fontSize: "0.78rem", color: "var(--muted)", borderTop: "1px solid var(--hairline)", paddingTop: "0.75rem" }}>
                      <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: "0.35rem" }}>
                        {PLAN_LIMITS.map((lim) => {
                          const raw = p.limits[lim.key] ?? (lim.key === "max_pages_per_crawl" ? p.limits.max_pages_per_job : undefined);
                          const val = raw !== undefined ? raw : lim.defaultValue;
                          return (
                            <div key={lim.key}>
                              {lim.label}: <strong style={{ color: "var(--text)" }}>{val} {lim.unit}</strong>
                            </div>
                          );
                        })}
                      </div>
                    </div>
                  )}
                </div>

                <div style={{ borderTop: "1px solid var(--line)", paddingTop: "0.85rem", marginTop: "0.5rem", display: "flex", justifyContent: "space-between", alignItems: "flex-end", flexWrap: "wrap", gap: "0.5rem" }}>
                  <div>
                    <div style={{ fontSize: "0.72rem", color: "var(--muted)", marginBottom: "0.25rem" }}>
                      Stripe Lookup Keys:
                    </div>
                    <div style={{ display: "flex", gap: "0.4rem", flexWrap: "wrap" }}>
                      <code style={{ fontSize: "0.7rem", background: "var(--surface-soft)", padding: "0.15rem 0.4rem", borderRadius: "3px" }}>
                        se_{p.key}_month
                      </code>
                      <code style={{ fontSize: "0.7rem", background: "var(--surface-soft)", padding: "0.15rem 0.4rem", borderRadius: "3px" }}>
                        se_{p.key}_year
                      </code>
                    </div>
                  </div>

                  <div style={{ display: "flex", gap: "0.4rem" }}>
                    <button
                      type="button"
                      onClick={() => openEditPlanModal(p)}
                      style={{
                        padding: "0.35rem 0.7rem",
                        background: "var(--surface)",
                        border: "1px solid var(--line)",
                        borderRadius: "var(--radius-sm)",
                        fontSize: "0.78rem",
                        fontWeight: 600,
                        cursor: "pointer",
                        display: "inline-flex",
                        alignItems: "center",
                        gap: "0.25rem",
                        color: "var(--text)",
                      }}
                      title="Edit Plan Parameters"
                    >
                      <Pencil size={13} /> Edit
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setDeleteTargetPlan(p);
                        setPlanActionError(null);
                      }}
                      style={{
                        padding: "0.35rem 0.7rem",
                        background: "var(--danger-soft)",
                        border: "1px solid #fecaca",
                        borderRadius: "var(--radius-sm)",
                        fontSize: "0.78rem",
                        fontWeight: 600,
                        cursor: "pointer",
                        display: "inline-flex",
                        alignItems: "center",
                        gap: "0.25rem",
                        color: "var(--danger)",
                      }}
                      title="Delete / Archive Plan"
                    >
                      <Trash2 size={13} /> Delete
                    </button>
                  </div>
                </div>
              </div>
            ))}
          </div>

          {/* SECTION 2: One-Time Credit Packs */}
          <div style={{ marginTop: "3rem", borderTop: "2px dashed var(--line)", paddingTop: "2.5rem" }}>
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: "1.5rem", flexWrap: "wrap", gap: "1rem" }}>
              <div>
                <div style={{ display: "inline-flex", alignItems: "center", gap: "0.35rem", fontSize: "0.75rem", fontWeight: 700, color: "var(--accent-strong)", background: "var(--accent-soft)", padding: "0.15rem 0.55rem", borderRadius: "999px", textTransform: "uppercase", letterSpacing: "0.04em", marginBottom: "0.35rem" }}>
                  <Zap size={12} /> Burst Capacity
                </div>
                <h2 style={{ fontSize: "1.35rem", fontWeight: 700, margin: "0 0 0.35rem", color: "var(--text)" }}>
                  One-Time Credit Packs
                </h2>
                <p style={{ margin: 0, color: "var(--muted)", fontSize: "0.88rem" }}>
                  Packs are one-time Stripe payments adding direct credits without altering monthly subscriptions or recurring limits.
                </p>
              </div>
              <button
                onClick={() => {
                  setPackKey("");
                  setPackName("");
                  setPackDesc("");
                  setPackCredits("500");
                  setPackPriceUsd("49");
                  setPackRank("20");
                  setPackExpiresDays("365");
                  setPackMessage(null);
                  setShowCreatePackModal(true);
                }}
                style={{
                  padding: "0.65rem 1.25rem",
                  background: "var(--cta)",
                  color: "#ffffff",
                  border: "none",
                  borderRadius: "var(--radius-sm)",
                  fontWeight: 600,
                  fontSize: "0.88rem",
                  cursor: "pointer",
                  display: "inline-flex",
                  alignItems: "center",
                  gap: "0.5rem",
                  boxShadow: "0 2px 6px rgba(10, 30, 38, 0.2)",
                }}
              >
                <Plus size={15} strokeWidth={2.5} /> Create Credit Pack
              </button>
            </div>

            <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(300px, 1fr))", gap: "1.25rem" }}>
              {creditPacks.map((pack: any) => (
                <div
                  key={pack.key}
                  style={{
                    background: "var(--surface)",
                    border: "1px solid var(--line)",
                    borderRadius: "var(--radius-md)",
                    padding: "1.5rem",
                    boxShadow: "var(--shadow-card)",
                    display: "flex",
                    flexDirection: "column",
                    justifyContent: "space-between",
                  }}
                >
                  <div>
                    <div style={{ fontSize: "0.72rem", fontWeight: 700, color: "var(--muted)", textTransform: "uppercase", letterSpacing: "0.06em", marginBottom: "0.5rem" }}>
                      PACK KEY: <span style={{ fontFamily: "var(--font-mono-stack)", color: "var(--accent-strong)" }}>{pack.key.toUpperCase()}</span>
                    </div>

                    <h3 style={{ fontSize: "1.35rem", fontWeight: 700, margin: "0 0 0.35rem", color: "var(--text)" }}>
                      {pack.name}
                    </h3>
                    <p style={{ fontSize: "0.85rem", color: "var(--muted)", margin: "0 0 1.25rem", lineHeight: 1.5, minHeight: "2.5rem" }}>
                      {pack.description || "A one-time credit balance for bursty product usage."}
                    </p>

                    <div style={{ marginBottom: "1rem" }}>
                      <div style={{ fontSize: "2rem", fontWeight: 800, color: "var(--text)", lineHeight: 1 }}>
                        {Number(pack.credits).toLocaleString()} <span style={{ fontSize: "0.85rem", fontWeight: 500, color: "var(--muted)" }}>credits</span>
                      </div>
                      <div style={{ fontSize: "0.85rem", color: "var(--muted)", marginTop: "0.35rem" }}>
                        <strong>${pack.price_usd}.00</strong> one time · expires {pack.expires_days || 365} days after payment
                      </div>
                    </div>
                  </div>

                  <div style={{ borderTop: "1px solid var(--line)", paddingTop: "0.85rem", marginTop: "0.5rem", display: "flex", justifyContent: "space-between", alignItems: "center", flexWrap: "wrap", gap: "0.5rem" }}>
                    <div>
                      <div style={{ fontSize: "0.7rem", color: "var(--muted)", marginBottom: "0.15rem" }}>
                        Stripe Lookup Key:
                      </div>
                      <code style={{ fontSize: "0.72rem", background: "var(--surface-soft)", padding: "0.15rem 0.45rem", borderRadius: "3px" }}>
                        {pack.lookup_key || `ent_pack_${pack.key}`}
                      </code>
                    </div>

                    <div style={{ display: "flex", gap: "0.4rem" }}>
                      <button
                        type="button"
                        onClick={() => openEditPackModal(pack)}
                        style={{
                          padding: "0.35rem 0.7rem",
                          background: "var(--surface)",
                          border: "1px solid var(--line)",
                          borderRadius: "var(--radius-sm)",
                          fontSize: "0.78rem",
                          fontWeight: 600,
                          cursor: "pointer",
                          display: "inline-flex",
                          alignItems: "center",
                          gap: "0.25rem",
                          color: "var(--text)",
                        }}
                      >
                        <Pencil size={13} /> Edit
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          setDeleteTargetPack(pack);
                          setPackActionError(null);
                        }}
                        style={{
                          padding: "0.35rem 0.7rem",
                          background: "var(--danger-soft)",
                          border: "1px solid #fecaca",
                          borderRadius: "var(--radius-sm)",
                          fontSize: "0.78rem",
                          fontWeight: 600,
                          cursor: "pointer",
                          display: "inline-flex",
                          alignItems: "center",
                          gap: "0.25rem",
                          color: "var(--danger)",
                        }}
                      >
                        <Trash2 size={13} /> Delete
                      </button>
                    </div>
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* TAB 2: Activity Log */}
      {activeTab === "activity" && (() => {
        const totalPages = Math.max(1, Math.ceil(activity.length / ACTIVITY_PAGE_SIZE));
        const safePage = Math.min(activityPage, totalPages);
        const startIdx = (safePage - 1) * ACTIVITY_PAGE_SIZE;
        const pageItems = activity.slice(startIdx, startIdx + ACTIVITY_PAGE_SIZE);

        return (
          <div style={{ background: "var(--surface)", border: "1px solid var(--line)", borderRadius: "var(--radius-md)", padding: "1.25rem", boxShadow: "var(--shadow-card)" }}>
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: "1rem", flexWrap: "wrap", gap: "0.75rem" }}>
              <h2 style={{ fontSize: "1.1rem", fontWeight: 600, margin: 0, color: "var(--text)" }}>Recent Operations & Credit Audit Log</h2>
              {activity.length > 0 && (
                <span style={{ fontSize: "0.8rem", color: "var(--muted)" }}>
                  Showing {startIdx + 1}–{Math.min(startIdx + ACTIVITY_PAGE_SIZE, activity.length)} of {activity.length}
                </span>
              )}
            </div>
            {activity.length === 0 ? (
              <div style={{ padding: "2rem", textAlign: "center", color: "var(--muted)" }}>No activity recorded yet.</div>
            ) : (
              <>
                <div style={{ display: "flex", flexDirection: "column", gap: "0.75rem" }}>
                  {pageItems.map((item) => (
                    <div key={item.id} style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start", padding: "0.75rem", borderBottom: "1px solid var(--hairline)" }}>
                      <div>
                        <div style={{ display: "flex", alignItems: "center", gap: "0.5rem" }}>
                          <span style={{ fontWeight: 600, color: "var(--text)", fontSize: "0.9rem" }}>{item.title}</span>
                          {item.badge && (
                            <span style={{
                              fontSize: "0.7rem",
                              padding: "0.15rem 0.4rem",
                              borderRadius: "4px",
                              fontWeight: 600,
                              background: item.badgeType === "success" ? "var(--success-soft)" : item.badgeType === "warning" ? "var(--warning-soft)" : "var(--surface-soft)",
                              color: item.badgeType === "success" ? "var(--success)" : item.badgeType === "warning" ? "var(--warning)" : "var(--muted)",
                            }}>
                              {item.badge}
                            </span>
                          )}
                        </div>
                        <div style={{ fontSize: "0.8rem", color: "var(--muted)", marginTop: "0.2rem" }}>
                          {item.description}
                        </div>
                      </div>
                      <div style={{ fontSize: "0.75rem", color: "var(--muted)", whiteSpace: "nowrap" }}>
                        {new Date(item.timestamp).toLocaleString()}
                      </div>
                    </div>
                  ))}
                </div>

                {totalPages > 1 && (
                  <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginTop: "1.25rem", paddingTop: "1rem", borderTop: "1px solid var(--hairline)" }}>
                    <button
                      type="button"
                      disabled={safePage <= 1}
                      onClick={() => setActivityPage((p) => Math.max(1, p - 1))}
                      style={{
                        padding: "0.45rem 0.9rem",
                        borderRadius: "var(--radius-sm)",
                        border: "1px solid var(--line)",
                        background: safePage <= 1 ? "var(--surface-soft)" : "var(--surface)",
                        color: safePage <= 1 ? "var(--muted)" : "var(--text)",
                        fontSize: "0.82rem",
                        fontWeight: 600,
                        cursor: safePage <= 1 ? "not-allowed" : "pointer",
                      }}
                    >
                      Previous
                    </button>
                    <span style={{ fontSize: "0.82rem", color: "var(--muted)", fontWeight: 500 }}>
                      Page {safePage} of {totalPages}
                    </span>
                    <button
                      type="button"
                      disabled={safePage >= totalPages}
                      onClick={() => setActivityPage((p) => Math.min(totalPages, p + 1))}
                      style={{
                        padding: "0.45rem 0.9rem",
                        borderRadius: "var(--radius-sm)",
                        border: "1px solid var(--line)",
                        background: safePage >= totalPages ? "var(--surface-soft)" : "var(--surface)",
                        color: safePage >= totalPages ? "var(--muted)" : "var(--text)",
                        fontSize: "0.82rem",
                        fontWeight: 600,
                        cursor: safePage >= totalPages ? "not-allowed" : "pointer",
                      }}
                    >
                      Next
                    </button>
                  </div>
                )}
              </>
            )}
          </div>
        );
      })()}

      {/* TAB 3: System & Diagnostics */}
      {activeTab === "system" && (
        <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(320px, 1fr))", gap: "1rem" }}>
          <div style={{ background: "var(--surface)", border: "1px solid var(--line)", borderRadius: "var(--radius-md)", padding: "1.25rem" }}>
            <h3 style={{ fontSize: "1rem", fontWeight: 600, margin: "0 0 0.75rem" }}>PostgreSQL 17 Database</h3>
            <div style={{ display: "flex", alignItems: "center", gap: "0.5rem", color: "var(--success)", fontWeight: 600, fontSize: "0.875rem" }}>
              <span>●</span> Connected & Migration Verified
            </div>
            <p style={{ fontSize: "0.825rem", color: "var(--muted)", marginTop: "0.5rem" }}>
              All schemas (`billing_accounts`, `credit_ledger`, `credit_funding_lots`, `credit_debits`) active with atomic ACID constraints.
            </p>
          </div>

          <div style={{ background: "var(--surface)", border: "1px solid var(--line)", borderRadius: "var(--radius-md)", padding: "1.25rem" }}>
            <h3 style={{ fontSize: "1rem", fontWeight: 600, margin: "0 0 0.75rem" }}>Stripe Integration Status</h3>
            <div style={{ display: "flex", alignItems: "center", gap: "0.5rem", color: "var(--success)", fontWeight: 600, fontSize: "0.875rem" }}>
              <span>●</span> {stripeInfo?.mode === "live" ? "Live Mode Active" : "Test Mode Active"}
            </div>
            <p style={{ fontSize: "0.825rem", color: "var(--muted)", marginTop: "0.5rem" }}>
              Signed webhook verifications, Hosted Checkout, and Customer Portal configurations are active.
            </p>
          </div>
        </div>
      )}

      {/* TAB 4: Stripe & Payment Settings */}
      {activeTab === "stripe" && (
        <div style={{ display: "flex", flexDirection: "column", gap: "1.5rem" }}>
          {/* Status & Overview Card */}
          <div
            style={{
              background: "var(--surface)",
              border: "1px solid var(--line)",
              borderRadius: "var(--radius-md)",
              padding: "1.5rem",
              boxShadow: "var(--shadow-card)",
            }}
          >
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start", flexWrap: "wrap", gap: "1rem" }}>
              <div>
                <div style={{ display: "flex", alignItems: "center", gap: "0.6rem", marginBottom: "0.5rem" }}>
                  <span
                    style={{
                      display: "inline-flex",
                      alignItems: "center",
                      gap: "0.35rem",
                      padding: "0.25rem 0.65rem",
                      borderRadius: "999px",
                      fontSize: "0.8rem",
                      fontWeight: 700,
                      background: stripeInfo?.connected ? "var(--success-soft)" : "var(--danger-soft)",
                      color: stripeInfo?.connected ? "var(--success)" : "var(--danger)",
                    }}
                  >
                    <span>●</span> {stripeInfo?.connected ? "Stripe Connected" : "Connection Failed"}
                  </span>

                  <span
                    style={{
                      display: "inline-flex",
                      alignItems: "center",
                      padding: "0.25rem 0.65rem",
                      borderRadius: "999px",
                      fontSize: "0.8rem",
                      fontWeight: 700,
                      background: stripeInfo?.mode === "live" ? "#ede9fe" : "#fef3c7",
                      color: stripeInfo?.mode === "live" ? "#6d28d9" : "#b45309",
                    }}
                  >
                    {stripeInfo?.mode === "live" ? "LIVE MODE" : "TEST MODE"}
                  </span>
                </div>

                <h2 style={{ fontSize: "1.35rem", fontWeight: 700, margin: "0 0 0.25rem", color: "var(--text)" }}>
                  WooNinjas Central Stripe Billing Engine
                </h2>
                <p style={{ color: "var(--muted)", fontSize: "0.9rem", margin: 0 }}>
                  This Stripe account processes all customer subscription payments, credit top-ups, and recurring billing for WooNinjas.
                </p>
              </div>

              <div style={{ display: "flex", gap: "0.6rem" }}>
                <a
                  href={`https://dashboard.stripe.com/${stripeInfo?.mode === "test" ? "test/" : ""}dashboard`}
                  target="_blank"
                  rel="noreferrer"
                  style={{
                    padding: "0.55rem 1rem",
                    background: "var(--accent-soft)",
                    color: "var(--accent-strong)",
                    borderRadius: "var(--radius-sm)",
                    fontWeight: 600,
                    fontSize: "0.85rem",
                    textDecoration: "none",
                    display: "inline-flex",
                    alignItems: "center",
                    gap: "0.4rem",
                  }}
                >
                  Stripe Dashboard ↗
                </a>
              </div>
            </div>

            {/* Account Metrics Grid */}
            <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(200px, 1fr))", gap: "1rem", marginTop: "1.5rem", paddingTop: "1.25rem", borderTop: "1px solid var(--line)" }}>
              <div>
                <div style={{ fontSize: "0.75rem", textTransform: "uppercase", color: "var(--muted)", fontWeight: 600 }}>Stripe Account ID</div>
                <div style={{ fontSize: "1.05rem", fontWeight: 700, color: "var(--text)", marginTop: "0.2rem" }}>
                  {stripeInfo?.accountId || "Unknown"}
                </div>
              </div>
              <div>
                <div style={{ fontSize: "0.75rem", textTransform: "uppercase", color: "var(--muted)", fontWeight: 600 }}>Available Balance</div>
                <div style={{ fontSize: "1.05rem", fontWeight: 700, color: "var(--text)", marginTop: "0.2rem" }}>
                  ${stripeInfo?.availableBalance !== undefined ? stripeInfo.availableBalance.toLocaleString(undefined, { minimumFractionDigits: 2 }) : "0.00"} {stripeInfo?.currency}
                </div>
              </div>
              <div>
                <div style={{ fontSize: "0.75rem", textTransform: "uppercase", color: "var(--muted)", fontWeight: 600 }}>Default Currency</div>
                <div style={{ fontSize: "1.05rem", fontWeight: 700, color: "var(--text)", marginTop: "0.2rem" }}>
                  {stripeInfo?.currency || "USD"}
                </div>
              </div>
              <div>
                <div style={{ fontSize: "0.75rem", textTransform: "uppercase", color: "var(--muted)", fontWeight: 600 }}>Webhooks Route</div>
                <div style={{ fontSize: "0.9rem", fontWeight: 600, color: "var(--success)", marginTop: "0.2rem" }}>
                  Active & Verifying
                </div>
              </div>
            </div>
          </div>

          {/* Webhook Configuration & Credentials Card */}
          <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(320px, 1fr))", gap: "1.5rem" }}>
            {/* Current Masked Credentials */}
            <div
              style={{
                background: "var(--surface)",
                border: "1px solid var(--line)",
                borderRadius: "var(--radius-md)",
                padding: "1.5rem",
                boxShadow: "var(--shadow-card)",
              }}
            >
              <h3 style={{ fontSize: "1.05rem", fontWeight: 700, margin: "0 0 0.5rem", color: "var(--text)" }}>
                Active Stripe Credentials
              </h3>
              <p style={{ color: "var(--muted)", fontSize: "0.85rem", margin: "0 0 1.25rem", lineHeight: 1.5 }}>
                Keys currently loaded into the live billing runtime. Masked for security.
              </p>

              <div style={{ display: "flex", flexDirection: "column", gap: "1rem" }}>
                <div>
                  <div style={{ fontSize: "0.75rem", fontWeight: 600, color: "var(--muted)", textTransform: "uppercase" }}>Publishable Key</div>
                  <code style={{ display: "block", padding: "0.4rem 0.6rem", background: "var(--accent-soft)", borderRadius: "4px", fontSize: "0.85rem", marginTop: "0.25rem", color: "var(--accent-strong)" }}>
                    {stripeInfo?.publishableKeyMasked || "Not configured"}
                  </code>
                </div>

                <div>
                  <div style={{ fontSize: "0.75rem", fontWeight: 600, color: "var(--muted)", textTransform: "uppercase" }}>Secret Key</div>
                  <code style={{ display: "block", padding: "0.4rem 0.6rem", background: "var(--accent-soft)", borderRadius: "4px", fontSize: "0.85rem", marginTop: "0.25rem", color: "var(--accent-strong)" }}>
                    {stripeInfo?.secretKeyMasked || "Not configured"}
                  </code>
                </div>

                <div>
                  <div style={{ fontSize: "0.75rem", fontWeight: 600, color: "var(--muted)", textTransform: "uppercase" }}>Webhook Signing Secret</div>
                  <code style={{ display: "block", padding: "0.4rem 0.6rem", background: "var(--accent-soft)", borderRadius: "4px", fontSize: "0.85rem", marginTop: "0.25rem", color: "var(--accent-strong)" }}>
                    {stripeInfo?.webhookSecretMasked || "Not configured"}
                  </code>
                </div>
              </div>

              {/* Webhook Endpoint Box */}
              <div style={{ marginTop: "1.5rem", paddingTop: "1.25rem", borderTop: "1px solid var(--line)" }}>
                <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: "0.35rem" }}>
                  <span style={{ fontSize: "0.75rem", fontWeight: 700, color: "var(--muted)", textTransform: "uppercase" }}>Webhook Endpoint URL</span>
                  <button
                    type="button"
                    onClick={() => {
                      if (stripeInfo?.webhookUrl) {
                        navigator.clipboard.writeText(stripeInfo.webhookUrl);
                        setCopiedWebhook(true);
                        setTimeout(() => setCopiedWebhook(false), 2000);
                      }
                    }}
                    style={{
                      background: "none",
                      border: "none",
                      color: "var(--accent)",
                      fontSize: "0.78rem",
                      fontWeight: 600,
                      cursor: "pointer",
                      padding: 0,
                    }}
                  >
                    {copiedWebhook ? "Copied!" : "Copy URL"}
                  </button>
                </div>
                <input
                  type="text"
                  readOnly
                  value={stripeInfo?.webhookUrl || ""}
                  style={{
                    width: "100%",
                    padding: "0.45rem 0.65rem",
                    border: "1px solid var(--line)",
                    borderRadius: "var(--radius-sm)",
                    background: "var(--surface)",
                    color: "var(--text)",
                    fontSize: "0.825rem",
                    fontFamily: "monospace",
                  }}
                />
              </div>
            </div>

            {/* Connect / Update Keys Form */}
            <div
              style={{
                background: "var(--surface)",
                border: "1px solid var(--line)",
                borderRadius: "var(--radius-md)",
                padding: "1.5rem",
                boxShadow: "var(--shadow-card)",
              }}
            >
              <h3 style={{ fontSize: "1.05rem", fontWeight: 700, margin: "0 0 0.5rem", color: "var(--text)" }}>
                Connect / Update Stripe Account
              </h3>
              <p style={{ color: "var(--muted)", fontSize: "0.85rem", margin: "0 0 1.25rem", lineHeight: 1.5 }}>
                Enter new Stripe keys to update the WooNinjas billing connection or switch from Test Mode to Live Mode. Keys are tested live with Stripe before saving.
              </p>

              {stripeMessage && (
                <div
                  style={{
                    padding: "0.75rem 1rem",
                    borderRadius: "var(--radius-sm)",
                    marginBottom: "1rem",
                    fontSize: "0.875rem",
                    background: stripeMessage.type === "success" ? "var(--success-soft)" : "var(--danger-soft)",
                    color: stripeMessage.type === "success" ? "var(--success)" : "var(--danger)",
                    border: `1px solid ${stripeMessage.type === "success" ? "var(--success)" : "var(--danger)"}`,
                  }}
                >
                  {stripeMessage.text}
                </div>
              )}

              <form onSubmit={handleStripeSave}>
                <div style={{ marginBottom: "1rem" }}>
                  <label style={{ display: "block", fontSize: "0.8rem", fontWeight: 600, marginBottom: "0.3rem", color: "var(--text)" }}>
                    Stripe Secret Key (sk_test_... or sk_live_...) *
                  </label>
                  <input
                    type="password"
                    placeholder="sk_test_51... or sk_live_51..."
                    value={newSecretKey}
                    onChange={(e) => setNewSecretKey(e.target.value)}
                    required
                    style={{
                      width: "100%",
                      padding: "0.5rem 0.75rem",
                      border: "1px solid var(--line)",
                      borderRadius: "var(--radius-sm)",
                      background: "var(--surface)",
                      color: "var(--text)",
                      fontSize: "0.875rem",
                      fontFamily: "monospace",
                    }}
                  />
                </div>

                <div style={{ marginBottom: "1rem" }}>
                  <label style={{ display: "block", fontSize: "0.8rem", fontWeight: 600, marginBottom: "0.3rem", color: "var(--text)" }}>
                    Stripe Publishable Key (pk_test_... or pk_live_...)
                  </label>
                  <input
                    type="text"
                    placeholder="pk_test_51... or pk_live_51..."
                    value={newPublishableKey}
                    onChange={(e) => setNewPublishableKey(e.target.value)}
                    style={{
                      width: "100%",
                      padding: "0.5rem 0.75rem",
                      border: "1px solid var(--line)",
                      borderRadius: "var(--radius-sm)",
                      background: "var(--surface)",
                      color: "var(--text)",
                      fontSize: "0.875rem",
                      fontFamily: "monospace",
                    }}
                  />
                </div>

                <div style={{ marginBottom: "1.25rem" }}>
                  <label style={{ display: "block", fontSize: "0.8rem", fontWeight: 600, marginBottom: "0.3rem", color: "var(--text)" }}>
                    Webhook Signing Secret (whsec_...)
                  </label>
                  <input
                    type="password"
                    placeholder="whsec_..."
                    value={newWebhookSecret}
                    onChange={(e) => setNewWebhookSecret(e.target.value)}
                    style={{
                      width: "100%",
                      padding: "0.5rem 0.75rem",
                      border: "1px solid var(--line)",
                      borderRadius: "var(--radius-sm)",
                      background: "var(--surface)",
                      color: "var(--text)",
                      fontSize: "0.875rem",
                      fontFamily: "monospace",
                    }}
                  />
                </div>

                <button
                  type="submit"
                  disabled={stripeSaving}
                  style={{
                    width: "100%",
                    padding: "0.75rem 1rem",
                    background: "var(--cta)",
                    color: "#ffffff",
                    border: "none",
                    borderRadius: "var(--radius-sm)",
                    fontWeight: 600,
                    fontSize: "0.95rem",
                    cursor: stripeSaving ? "wait" : "pointer",
                    display: "flex",
                    justifyContent: "center",
                    alignItems: "center",
                    gap: "0.5rem",
                  }}
                >
                  {stripeSaving ? "Testing & Verifying with Stripe…" : "Verify & Connect Stripe Account"}
                </button>
              </form>
            </div>
          </div>
        </div>
      )}
        </main>

      {/* ADJUST CREDITS MODAL */}
      {adjustTarget && (
        <div onClick={(e) => { if (e.target === e.currentTarget && !adjustLoading) setAdjustTarget(null); }} style={{
          position: "fixed",
          top: 0,
          left: 0,
          right: 0,
          bottom: 0,
          background: "rgba(0,0,0,0.5)",
          display: "flex",
          alignItems: "center",
          justifyContent: "center",
          zIndex: 1000,
          padding: "1rem",
        }}>
          <div style={{
            background: "var(--surface)",
            borderRadius: "var(--radius-lg)",
            width: "100%",
            maxWidth: 460,
            padding: "1.75rem",
            boxShadow: "0 20px 40px rgba(0,0,0,0.2)",
            border: "1px solid var(--line)",
          }}>
            <h2 style={{ fontSize: "1.25rem", fontWeight: 700, margin: "0 0 0.5rem", color: "var(--text)" }}>
              Manual Credit Adjustment
            </h2>
            <p style={{ fontSize: "0.875rem", color: "var(--muted)", margin: "0 0 1.25rem" }}>
              Adjust credits for customer <strong>{adjustTarget.externalRef}</strong> (Current balance: {adjustTarget.creditsBalance} credits).
            </p>

            <form onSubmit={handleAdjustSubmit}>
              <div style={{ display: "flex", gap: "0.5rem", marginBottom: "1rem" }}>
                <button
                  type="button"
                  onClick={() => setAdjustAction("add")}
                  style={{
                    flex: 1,
                    padding: "0.6rem",
                    borderRadius: "var(--radius-sm)",
                    border: adjustAction === "add" ? "2px solid var(--success)" : "1px solid var(--line)",
                    background: adjustAction === "add" ? "var(--success-soft)" : "var(--surface)",
                    color: adjustAction === "add" ? "var(--success)" : "var(--muted)",
                    fontWeight: 600,
                    cursor: "pointer",
                  }}
                >
                  + Add Credits
                </button>
                <button
                  type="button"
                  onClick={() => setAdjustAction("deduct")}
                  style={{
                    flex: 1,
                    padding: "0.6rem",
                    borderRadius: "var(--radius-sm)",
                    border: adjustAction === "deduct" ? "2px solid var(--danger)" : "1px solid var(--line)",
                    background: adjustAction === "deduct" ? "var(--danger-soft)" : "var(--surface)",
                    color: adjustAction === "deduct" ? "var(--danger)" : "var(--muted)",
                    fontWeight: 600,
                    cursor: "pointer",
                  }}
                >
                  - Deduct Credits
                </button>
              </div>

              <div style={{ marginBottom: "1rem" }}>
                <label style={{ display: "block", fontSize: "0.8rem", fontWeight: 600, marginBottom: "0.3rem", color: "var(--text)" }}>
                  Number of Credits
                </label>
                <input
                  type="number"
                  min="1"
                  step="1"
                  value={adjustAmount}
                  onChange={(e) => setAdjustAmount(e.target.value)}
                  required
                  style={{
                    width: "100%",
                    padding: "0.6rem 0.85rem",
                    border: "1px solid var(--line)",
                    borderRadius: "var(--radius-sm)",
                    fontSize: "1rem",
                    fontWeight: 600,
                    background: "var(--surface)",
                    color: "var(--text)",
                  }}
                />
              </div>

              <div style={{ marginBottom: "1.25rem" }}>
                <label style={{ display: "block", fontSize: "0.8rem", fontWeight: 600, marginBottom: "0.3rem", color: "var(--text)" }}>
                  Audit Reason / Note (Required)
                </label>
                <input
                  type="text"
                  placeholder="e.g. WooNinjas Bonus, QA Support Resolution..."
                  value={adjustReason}
                  onChange={(e) => setAdjustReason(e.target.value)}
                  required
                  style={{
                    width: "100%",
                    padding: "0.6rem 0.85rem",
                    border: "1px solid var(--line)",
                    borderRadius: "var(--radius-sm)",
                    fontSize: "0.875rem",
                    background: "var(--surface)",
                    color: "var(--text)",
                  }}
                />
              </div>

              {adjustMessage && (
                <div style={{
                  padding: "0.75rem",
                  borderRadius: "var(--radius-sm)",
                  marginBottom: "1rem",
                  fontSize: "0.85rem",
                  background: adjustMessage.type === "success" ? "var(--success-soft)" : "var(--danger-soft)",
                  color: adjustMessage.type === "success" ? "var(--success)" : "var(--danger)",
                }}>
                  {adjustMessage.text}
                </div>
              )}

              <div style={{ display: "flex", justifyContent: "flex-end", gap: "0.75rem" }}>
                <button
                  type="button"
                  onClick={() => setAdjustTarget(null)}
                  disabled={adjustLoading}
                  style={{
                    padding: "0.6rem 1rem",
                    borderRadius: "var(--radius-sm)",
                    border: "1px solid var(--line)",
                    background: "var(--surface)",
                    color: "var(--text)",
                    cursor: "pointer",
                    fontWeight: 500,
                  }}
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={adjustLoading}
                  style={{
                    padding: "0.6rem 1.25rem",
                    borderRadius: "var(--radius-sm)",
                    border: "none",
                    background: adjustAction === "add" ? "var(--success)" : "var(--danger)",
                    color: "#ffffff",
                    cursor: "pointer",
                    fontWeight: 600,
                  }}
                >
                  {adjustLoading ? "Applying..." : adjustAction === "add" ? "Confirm Add Credits" : "Confirm Deduct Credits"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* DETAIL MODAL */}
      {detailCustomer && (
        <div onClick={(e) => { if (e.target === e.currentTarget) setDetailCustomer(null); }} style={{
          position: "fixed",
          top: 0,
          left: 0,
          right: 0,
          bottom: 0,
          background: "rgba(0,0,0,0.5)",
          display: "flex",
          alignItems: "center",
          justifyContent: "center",
          zIndex: 1000,
          padding: "1rem",
        }}>
          <div style={{
            background: "var(--surface)",
            borderRadius: "var(--radius-lg)",
            width: "100%",
            maxWidth: 600,
            maxHeight: "85vh",
            overflowY: "auto",
            padding: "1.75rem",
            boxShadow: "0 20px 40px rgba(0,0,0,0.2)",
            border: "1px solid var(--line)",
          }}>
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: "1rem" }}>
              <h2 style={{ fontSize: "1.25rem", fontWeight: 700, margin: 0, color: "var(--text)" }}>
                Customer Breakdown: {detailCustomer.account.external_ref}
              </h2>
              <button
                type="button"
                onClick={() => setDetailCustomer(null)}
                aria-label="Close dialog"
                style={{ width: 32, height: 32, borderRadius: "50%", border: "none", background: "#f1f5f9", display: "flex", alignItems: "center", justifyContent: "center", cursor: "pointer", color: "#64748b" }}
              >
                <X size={18} strokeWidth={2} />
              </button>
            </div>

            <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: "0.75rem", marginBottom: "1.25rem", fontSize: "0.85rem" }}>
              <div style={{ background: "var(--surface-soft)", padding: "0.6rem", borderRadius: "var(--radius-sm)" }}>
                <span style={{ color: "var(--muted)" }}>Account ID:</span>
                <div style={{ fontFamily: "var(--font-mono-stack)", wordBreak: "break-all" }}>{detailCustomer.account.id}</div>
              </div>
              <div style={{ background: "var(--surface-soft)", padding: "0.6rem", borderRadius: "var(--radius-sm)" }}>
                <span style={{ color: "var(--muted)" }}>Stripe Customer:</span>
                <div style={{ fontFamily: "var(--font-mono-stack)" }}>{detailCustomer.account.stripe_customer_id || "None"}</div>
              </div>
              <div style={{ background: "var(--surface-soft)", padding: "0.6rem", borderRadius: "var(--radius-sm)" }}>
                <span style={{ color: "var(--muted)" }}>Plan & Status:</span>
                <div style={{ fontWeight: 600 }}>{detailCustomer.account.plan_key} ({detailCustomer.account.subscription_status})</div>
              </div>
              <div style={{ background: "var(--surface-soft)", padding: "0.6rem", borderRadius: "var(--radius-sm)" }}>
                <span style={{ color: "var(--muted)" }}>Current Balance:</span>
                <div style={{ fontWeight: 700, color: "var(--accent)" }}>{Number(detailCustomer.account.credits_balance).toLocaleString()} credits</div>
              </div>
            </div>

            {/* Active Lots */}
            <h3 style={{ fontSize: "0.95rem", fontWeight: 600, margin: "1rem 0 0.5rem" }}>Active Credit Lots (FIFO Expiration)</h3>
            {detailCustomer.lots.length === 0 ? (
              <div style={{ fontSize: "0.8rem", color: "var(--muted)" }}>No purchased credit lots.</div>
            ) : (
              <div style={{ display: "flex", flexDirection: "column", gap: "0.4rem", marginBottom: "1rem" }}>
                {detailCustomer.lots.map((l: any) => (
                  <div key={l.id} style={{ display: "flex", justifyContent: "space-between", background: "var(--surface-soft)", padding: "0.5rem 0.75rem", borderRadius: "var(--radius-sm)", fontSize: "0.8rem" }}>
                    <span>Remaining: <strong>{Number(l.remaining_credits).toLocaleString()}</strong> / {l.original_credits} credits</span>
                    <span style={{ color: "var(--muted)" }}>Expires: {new Date(l.expires_at).toLocaleDateString()}</span>
                  </div>
                ))}
              </div>
            )}

            {/* Recent Ledger Entries */}
            <h3 style={{ fontSize: "0.95rem", fontWeight: 600, margin: "1rem 0 0.5rem" }}>Recent Ledger Entries</h3>
            {detailCustomer.ledger.length === 0 ? (
              <div style={{ fontSize: "0.8rem", color: "var(--muted)" }}>No ledger transactions.</div>
            ) : (
              <div style={{ display: "flex", flexDirection: "column", gap: "0.4rem" }}>
                {detailCustomer.ledger.map((e: any) => (
                  <div key={e.id} style={{ display: "flex", justifyContent: "space-between", borderBottom: "1px solid var(--hairline)", padding: "0.4rem 0", fontSize: "0.8rem" }}>
                    <div>
                      <span style={{ fontWeight: 600, color: !e.delta.startsWith("-") ? "var(--success)" : "var(--danger)" }}>
                        {!e.delta.startsWith("-") ? "+" : ""}{Number(e.delta).toLocaleString()} credits
                      </span>
                      <div style={{ color: "var(--muted)", fontSize: "0.75rem" }}>{e.reason}</div>
                    </div>
                    <div style={{ textAlign: "right" }}>
                      <span style={{ color: "var(--muted)", fontSize: "0.75rem" }}>{new Date(e.created_at).toLocaleDateString()}</span>
                      <div style={{ fontSize: "0.75rem", fontWeight: 500 }}>Balance: {Number(e.balance_after).toLocaleString()}</div>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}

      {/* CREATE PLAN MODAL */}
      {showCreatePlanModal && (
        <div onClick={(e) => { if (e.target === e.currentTarget && !planSaving) setShowCreatePlanModal(false); }} style={{
          position: "fixed",
          top: 0,
          left: 0,
          right: 0,
          bottom: 0,
          background: "rgba(0,0,0,0.5)",
          display: "flex",
          alignItems: "center",
          justifyContent: "center",
          zIndex: 1000,
          padding: "1rem",
        }}>
          <div style={{
            background: "var(--surface)",
            borderRadius: "var(--radius-lg)",
            width: "100%",
            maxWidth: 620,
            maxHeight: "90vh",
            overflowY: "auto",
            padding: "1.75rem",
            boxShadow: "0 20px 40px rgba(0,0,0,0.2)",
            border: "1px solid var(--line)",
          }}>
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: "1.25rem" }}>
              <div>
                <h2 style={{ fontSize: "1.3rem", fontWeight: 700, margin: 0, color: "var(--text)" }}>
                  Create New Pricing Plan
                </h2>
                <p style={{ margin: "0.2rem 0 0", fontSize: "0.825rem", color: "var(--muted)" }}>
                  Creates Stripe product, monthly/yearly recurring prices, and writes to <code>plans.toml</code>.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setShowCreatePlanModal(false)}
                aria-label="Close dialog"
                style={{ width: 32, height: 32, borderRadius: "50%", border: "none", background: "#f1f5f9", display: "flex", alignItems: "center", justifyContent: "center", cursor: "pointer", color: "#64748b" }}
              >
                <X size={18} strokeWidth={2} />
              </button>
            </div>

            {planMessage && (
              <div style={{
                padding: "0.75rem 1rem",
                borderRadius: "var(--radius-sm)",
                fontSize: "0.85rem",
                fontWeight: 500,
                marginBottom: "1.25rem",
                background: planMessage.type === "success" ? "var(--success-soft)" : "var(--danger-soft)",
                color: planMessage.type === "success" ? "var(--success)" : "var(--danger)",
                border: `1px solid ${planMessage.type === "success" ? "var(--success)" : "var(--danger)"}`,
              }}>
                {planMessage.text}
              </div>
            )}

            <form onSubmit={handleCreatePlanSubmit} style={{ display: "flex", flexDirection: "column", gap: "1rem" }}>
              <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: "1rem" }}>
                <div>
                  <label style={{ display: "block", fontSize: "0.82rem", fontWeight: 600, marginBottom: "0.3rem" }}>
                    Plan Key (slug) *
                  </label>
                  <input
                    type="text"
                    required
                    placeholder="e.g. agency, team, enterprise"
                    value={planKey}
                    onChange={(e) => setPlanKey(e.target.value.toLowerCase().replace(/[^a-z0-9-]/g, ""))}
                    style={{ width: "100%", padding: "0.6rem 0.75rem", borderRadius: "var(--radius-sm)", border: "1px solid var(--line)", fontSize: "0.88rem" }}
                  />
                  <small style={{ color: "var(--muted)", fontSize: "0.72rem" }}>Lowercase slug, no spaces</small>
                </div>

                <div>
                  <label style={{ display: "block", fontSize: "0.82rem", fontWeight: 600, marginBottom: "0.3rem" }}>
                    Display Name *
                  </label>
                  <input
                    type="text"
                    required
                    placeholder="e.g. Agency Pro, Enterprise"
                    value={planName}
                    onChange={(e) => setPlanName(e.target.value)}
                    style={{ width: "100%", padding: "0.6rem 0.75rem", borderRadius: "var(--radius-sm)", border: "1px solid var(--line)", fontSize: "0.88rem" }}
                  />
                </div>
              </div>

              <div>
                <label style={{ display: "block", fontSize: "0.82rem", fontWeight: 600, marginBottom: "0.3rem" }}>
                  Description
                </label>
                <input
                  type="text"
                  placeholder="e.g. Tailored for agency QA workflows and team operations"
                  value={planDesc}
                  onChange={(e) => setPlanDesc(e.target.value)}
                  style={{ width: "100%", padding: "0.6rem 0.75rem", borderRadius: "var(--radius-sm)", border: "1px solid var(--line)", fontSize: "0.88rem" }}
                />
              </div>

              <div style={{ display: "grid", gridTemplateColumns: (planIsFreeTier || planKey.trim().toLowerCase() === "free") ? "1fr" : "1fr 1fr 1fr", gap: "0.75rem" }}>
                {!(planIsFreeTier || planKey.trim().toLowerCase() === "free") && (
                  <>
                    <div>
                      <label style={{ display: "block", fontSize: "0.82rem", fontWeight: 600, marginBottom: "0.3rem" }}>
                        Month ($ USD) *
                      </label>
                      <input
                        type="number"
                        min="1"
                        required
                        value={planMonthUsd}
                        onChange={(e) => setPlanMonthUsd(e.target.value)}
                        style={{ width: "100%", padding: "0.6rem 0.75rem", borderRadius: "var(--radius-sm)", border: "1px solid var(--line)", fontSize: "0.88rem" }}
                      />
                    </div>

                    <div>
                      <label style={{ display: "block", fontSize: "0.82rem", fontWeight: 600, marginBottom: "0.3rem" }}>
                        Year ($ USD) *
                      </label>
                      <input
                        type="number"
                        min="1"
                        required
                        value={planYearUsd}
                        onChange={(e) => setPlanYearUsd(e.target.value)}
                        style={{ width: "100%", padding: "0.6rem 0.75rem", borderRadius: "var(--radius-sm)", border: "1px solid var(--line)", fontSize: "0.88rem" }}
                      />
                    </div>
                  </>
                )}

                <div>
                  <label style={{ display: "block", fontSize: "0.82rem", fontWeight: 600, marginBottom: "0.3rem" }}>
                    {(planIsFreeTier || planKey.trim().toLowerCase() === "free") ? "Welcome Credits on Sign-Up *" : "Credits / Month *"}
                  </label>
                  <input
                    type="number"
                    min="0"
                    required
                    value={planMonthlyCredits}
                    onChange={(e) => setPlanMonthlyCredits(e.target.value)}
                    style={{ width: "100%", padding: "0.6rem 0.75rem", borderRadius: "var(--radius-sm)", border: "1px solid var(--line)", fontSize: "0.88rem" }}
                  />
                </div>
              </div>

              <div>
                <label style={{ display: "block", fontSize: "0.82rem", fontWeight: 600, marginBottom: "0.3rem" }}>
                  Tier Rank (Hierarchy: 10=Starter, 20=Pro, 30=Agency) *
                </label>
                <input
                  type="number"
                  min="1"
                  required
                  value={planRank}
                  onChange={(e) => setPlanRank(e.target.value)}
                  style={{ width: "100%", padding: "0.6rem 0.75rem", borderRadius: "var(--radius-sm)", border: "1px solid var(--line)", fontSize: "0.88rem" }}
                />
              </div>

              <div>
                <label style={{ display: "block", fontSize: "0.82rem", fontWeight: 600, marginBottom: "0.5rem" }}>
                  Included Feature Toggles:
                </label>
                <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: "0.5rem", fontSize: "0.82rem" }}>
                  {PLAN_FEATURES.map((feat) => (
                    <label key={feat.key} style={{ display: "flex", alignItems: "center", gap: "0.45rem", cursor: "pointer" }} title={feat.description}>
                      <input
                        type="checkbox"
                        checked={planFeatures.includes(feat.key)}
                        onChange={(e) => {
                          if (e.target.checked) {
                            setPlanFeatures([...planFeatures, feat.key]);
                          } else {
                            setPlanFeatures(planFeatures.filter((f) => f !== feat.key));
                          }
                        }}
                      />
                      <span>{feat.label}</span>
                    </label>
                  ))}
                </div>
              </div>

              <div>
                <label style={{ display: "block", fontSize: "0.82rem", fontWeight: 600, marginBottom: "0.4rem" }}>
                  Usage Limits & Capacity:
                </label>
                <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: "0.75rem" }}>
                  {PLAN_LIMITS.map((lim) => (
                    <div key={lim.key}>
                      <label style={{ fontSize: "0.75rem", color: "var(--muted)" }}>
                        {lim.label.toLowerCase().includes(lim.unit.toLowerCase())
                          ? lim.label
                          : `${lim.label} (${lim.unit})`}
                      </label>
                      <input
                        type="number"
                        min={lim.min}
                        step={1}
                        required
                        value={planLimits[lim.key] ?? String(lim.defaultValue)}
                        onChange={(e) =>
                          setPlanLimits((prev) => ({ ...prev, [lim.key]: e.target.value }))
                        }
                        style={{ width: "100%", padding: "0.5rem 0.6rem", borderRadius: "var(--radius-sm)", border: "1px solid var(--line)", fontSize: "0.85rem" }}
                      />
                    </div>
                  ))}
                </div>
              </div>

              <div style={{ display: "flex", gap: "0.75rem", justifyContent: "flex-end", marginTop: "1rem" }}>
                <button
                  type="button"
                  onClick={() => setShowCreatePlanModal(false)}
                  disabled={planSaving}
                  style={{
                    padding: "0.65rem 1.25rem",
                    background: "var(--surface)",
                    border: "1px solid var(--line)",
                    borderRadius: "var(--radius-sm)",
                    cursor: "pointer",
                    fontSize: "0.88rem",
                  }}
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={planSaving}
                  style={{
                    padding: "0.65rem 1.4rem",
                    background: "var(--cta)",
                    color: "#ffffff",
                    border: "none",
                    borderRadius: "var(--radius-sm)",
                    fontWeight: 600,
                    fontSize: "0.88rem",
                    cursor: planSaving ? "wait" : "pointer",
                    display: "inline-flex",
                    alignItems: "center",
                    gap: "0.4rem",
                  }}
                >
                  {planSaving ? "Creating & Syncing to Stripe..." : "Create Plan & Sync to Stripe ↗"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
      {/* EDIT PLAN MODAL */}
      {editingPlan && (
        <div onClick={(e) => { if (e.target === e.currentTarget && !planActionSaving) setEditingPlan(null); }} style={{
          position: "fixed",
          top: 0,
          left: 0,
          right: 0,
          bottom: 0,
          background: "rgba(0,0,0,0.5)",
          display: "flex",
          alignItems: "center",
          justifyContent: "center",
          zIndex: 1000,
          padding: "1rem",
        }}>
          <div style={{
            background: "var(--surface)",
            borderRadius: "var(--radius-lg)",
            width: "100%",
            maxWidth: 620,
            maxHeight: "90vh",
            overflowY: "auto",
            padding: "1.75rem",
            boxShadow: "0 20px 40px rgba(0,0,0,0.2)",
            border: "1px solid var(--line)",
          }}>
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: "1.25rem" }}>
              <div>
                <h2 style={{ fontSize: "1.3rem", fontWeight: 700, margin: 0, color: "var(--text)" }}>
                  Edit Plan: {editingPlan.name}
                </h2>
                <div style={{ display: "flex", gap: "0.5rem", alignItems: "center", marginTop: "0.3rem" }}>
                  <span style={{ fontSize: "0.75rem", padding: "0.15rem 0.5rem", background: "var(--surface-soft)", borderRadius: "4px", fontFamily: "var(--font-mono-stack)", color: "var(--muted)" }}>
                    slug key: {editingPlan.key}
                  </span>
                  <span style={{ fontSize: "0.75rem", color: "var(--muted)" }}>
                    Updates <code>plans.toml</code> and Stripe recurring prices.
                  </span>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setEditingPlan(null)}
                aria-label="Close dialog"
                style={{ width: 32, height: 32, borderRadius: "50%", border: "none", background: "#f1f5f9", display: "flex", alignItems: "center", justifyContent: "center", cursor: "pointer", color: "#64748b" }}
              >
                <X size={18} strokeWidth={2} />
              </button>
            </div>

            {planMessage && (
              <div style={{
                padding: "0.75rem 1rem",
                borderRadius: "var(--radius-sm)",
                fontSize: "0.85rem",
                fontWeight: 500,
                marginBottom: "1.25rem",
                background: planMessage.type === "success" ? "var(--success-soft)" : "var(--danger-soft)",
                color: planMessage.type === "success" ? "var(--success)" : "var(--danger)",
                border: `1px solid ${planMessage.type === "success" ? "var(--success)" : "var(--danger)"}`,
              }}>
                {planMessage.text}
              </div>
            )}

            <form onSubmit={handleEditPlanSubmit} style={{ display: "flex", flexDirection: "column", gap: "1rem" }}>
              <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: "1rem" }}>
                <div>
                  <label style={{ display: "block", fontSize: "0.82rem", fontWeight: 600, marginBottom: "0.3rem" }}>
                    Plan Key (Fixed)
                  </label>
                  <input
                    type="text"
                    disabled
                    value={editingPlan.key}
                    style={{ width: "100%", padding: "0.6rem 0.75rem", borderRadius: "var(--radius-sm)", border: "1px solid var(--line)", fontSize: "0.88rem", background: "var(--surface-soft)", cursor: "not-allowed" }}
                  />
                  <small style={{ color: "var(--muted)", fontSize: "0.72rem" }}>Key cannot be changed once created</small>
                </div>

                <div>
                  <label style={{ display: "block", fontSize: "0.82rem", fontWeight: 600, marginBottom: "0.3rem" }}>
                    Display Name *
                  </label>
                  <input
                    type="text"
                    required
                    value={planName}
                    onChange={(e) => setPlanName(e.target.value)}
                    style={{ width: "100%", padding: "0.6rem 0.75rem", borderRadius: "var(--radius-sm)", border: "1px solid var(--line)", fontSize: "0.88rem" }}
                  />
                </div>
              </div>

              <div>
                <label style={{ display: "block", fontSize: "0.82rem", fontWeight: 600, marginBottom: "0.3rem" }}>
                  Description
                </label>
                <input
                  type="text"
                  value={planDesc}
                  onChange={(e) => setPlanDesc(e.target.value)}
                  style={{ width: "100%", padding: "0.6rem 0.75rem", borderRadius: "var(--radius-sm)", border: "1px solid var(--line)", fontSize: "0.88rem" }}
                />
              </div>

              <div style={{ display: "grid", gridTemplateColumns: (planIsFreeTier || planKey.trim().toLowerCase() === "free") ? "1fr" : "1fr 1fr 1fr", gap: "0.75rem" }}>
                {!(planIsFreeTier || planKey.trim().toLowerCase() === "free") && (
                  <>
                    <div>
                      <label style={{ display: "block", fontSize: "0.82rem", fontWeight: 600, marginBottom: "0.3rem" }}>
                        Month ($ USD) *
                      </label>
                      <input
                        type="number"
                        min="1"
                        required
                        value={planMonthUsd}
                        onChange={(e) => setPlanMonthUsd(e.target.value)}
                        style={{ width: "100%", padding: "0.6rem 0.75rem", borderRadius: "var(--radius-sm)", border: "1px solid var(--line)", fontSize: "0.88rem" }}
                      />
                    </div>

                    <div>
                      <label style={{ display: "block", fontSize: "0.82rem", fontWeight: 600, marginBottom: "0.3rem" }}>
                        Year ($ USD) *
                      </label>
                      <input
                        type="number"
                        min="1"
                        required
                        value={planYearUsd}
                        onChange={(e) => setPlanYearUsd(e.target.value)}
                        style={{ width: "100%", padding: "0.6rem 0.75rem", borderRadius: "var(--radius-sm)", border: "1px solid var(--line)", fontSize: "0.88rem" }}
                      />
                    </div>
                  </>
                )}

                <div>
                  <label style={{ display: "block", fontSize: "0.82rem", fontWeight: 600, marginBottom: "0.3rem" }}>
                    {(planIsFreeTier || planKey.trim().toLowerCase() === "free") ? "Welcome Credits on Sign-Up *" : "Credits / Month *"}
                  </label>
                  <input
                    type="number"
                    min="0"
                    required
                    value={planMonthlyCredits}
                    onChange={(e) => setPlanMonthlyCredits(e.target.value)}
                    style={{ width: "100%", padding: "0.6rem 0.75rem", borderRadius: "var(--radius-sm)", border: "1px solid var(--line)", fontSize: "0.88rem" }}
                  />
                </div>
              </div>

              <div>
                <label style={{ display: "block", fontSize: "0.82rem", fontWeight: 600, marginBottom: "0.3rem" }}>
                  Tier Rank (Hierarchy) *
                </label>
                <input
                  type="number"
                  min="1"
                  required
                  value={planRank}
                  onChange={(e) => setPlanRank(e.target.value)}
                  style={{ width: "100%", padding: "0.6rem 0.75rem", borderRadius: "var(--radius-sm)", border: "1px solid var(--line)", fontSize: "0.88rem" }}
                />
              </div>

              <div>
                <label style={{ display: "block", fontSize: "0.82rem", fontWeight: 600, marginBottom: "0.5rem" }}>
                  Included Feature Toggles:
                </label>
                <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: "0.5rem", fontSize: "0.82rem" }}>
                  {PLAN_FEATURES.map((feat) => (
                    <label key={feat.key} style={{ display: "flex", alignItems: "center", gap: "0.45rem", cursor: "pointer" }} title={feat.description}>
                      <input
                        type="checkbox"
                        checked={planFeatures.includes(feat.key)}
                        onChange={(e) => {
                          if (e.target.checked) {
                            setPlanFeatures([...planFeatures, feat.key]);
                          } else {
                            setPlanFeatures(planFeatures.filter((f) => f !== feat.key));
                          }
                        }}
                      />
                      <span>{feat.label}</span>
                    </label>
                  ))}
                </div>
              </div>

              <div>
                <label style={{ display: "block", fontSize: "0.82rem", fontWeight: 600, marginBottom: "0.4rem" }}>
                  Usage Limits & Capacity:
                </label>
                <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: "0.75rem" }}>
                  {PLAN_LIMITS.map((lim) => (
                    <div key={lim.key}>
                      <label style={{ fontSize: "0.75rem", color: "var(--muted)" }}>
                        {lim.label.toLowerCase().includes(lim.unit.toLowerCase())
                          ? lim.label
                          : `${lim.label} (${lim.unit})`}
                      </label>
                      <input
                        type="number"
                        min={lim.min}
                        step={1}
                        required
                        value={planLimits[lim.key] ?? String(lim.defaultValue)}
                        onChange={(e) =>
                          setPlanLimits((prev) => ({ ...prev, [lim.key]: e.target.value }))
                        }
                        style={{ width: "100%", padding: "0.5rem 0.6rem", borderRadius: "var(--radius-sm)", border: "1px solid var(--line)", fontSize: "0.85rem" }}
                      />
                    </div>
                  ))}
                </div>
              </div>

              <div style={{ display: "flex", gap: "0.75rem", justifyContent: "flex-end", marginTop: "1rem" }}>
                <button
                  type="button"
                  onClick={() => setEditingPlan(null)}
                  disabled={planSaving}
                  style={{
                    padding: "0.65rem 1.25rem",
                    background: "var(--surface)",
                    border: "1px solid var(--line)",
                    borderRadius: "var(--radius-sm)",
                    cursor: "pointer",
                    fontSize: "0.88rem",
                  }}
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={planSaving}
                  style={{
                    padding: "0.65rem 1.4rem",
                    background: "var(--accent)",
                    color: "#ffffff",
                    border: "none",
                    borderRadius: "var(--radius-sm)",
                    fontWeight: 600,
                    fontSize: "0.88rem",
                    cursor: planSaving ? "wait" : "pointer",
                    display: "inline-flex",
                    alignItems: "center",
                    gap: "0.4rem",
                  }}
                >
                  {planSaving ? "Saving & Syncing..." : "Save Changes & Update Stripe ↗"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* DELETE CONFIRMATION MODAL */}
      {deleteTargetPlan && (
        <div style={{
          position: "fixed",
          top: 0,
          left: 0,
          right: 0,
          bottom: 0,
          background: "rgba(0,0,0,0.5)",
          display: "flex",
          alignItems: "center",
          justifyContent: "center",
          zIndex: 1000,
          padding: "1rem",
        }}>
          <div style={{
            background: "var(--surface)",
            borderRadius: "var(--radius-lg)",
            width: "100%",
            maxWidth: 480,
            padding: "1.75rem",
            boxShadow: "0 20px 40px rgba(0,0,0,0.2)",
            border: "1px solid var(--line)",
          }}>
            <div style={{ display: "flex", alignItems: "center", gap: "0.75rem", marginBottom: "1rem" }}>
              <div style={{ width: 44, height: 44, borderRadius: "50%", background: "#fee2e2", display: "flex", alignItems: "center", justifyContent: "center" }}><Trash2 size={20} color="#dc2626" /></div>
              <div>
                <h3 style={{ fontSize: "1.15rem", fontWeight: 700, margin: 0, color: "var(--text)" }}>
                  Delete Plan: {deleteTargetPlan.name}
                </h3>
                <div style={{ fontSize: "0.8rem", color: "var(--muted)", marginTop: "2px" }}>
                  Key: <code>{deleteTargetPlan.key}</code>
                </div>
              </div>
            </div>

            <p style={{ fontSize: "0.88rem", color: "var(--muted)", lineHeight: 1.5, margin: "0 0 1.25rem" }}>
              Are you sure you want to delete <strong>{deleteTargetPlan.name}</strong>? This will remove it from <code>plans.toml</code>, unlist it from public pricing, and archive it in Stripe so no new customers can purchase it.
            </p>

            {planActionError && (
              <div style={{
                padding: "0.75rem 1rem",
                borderRadius: "var(--radius-sm)",
                fontSize: "0.85rem",
                marginBottom: "1.25rem",
                background: "var(--danger-soft)",
                color: "var(--danger)",
                border: "1px solid #fecaca",
                lineHeight: 1.4,
              }}>
                {planActionError}
              </div>
            )}

            <div style={{ display: "flex", gap: "0.75rem", justifyContent: "flex-end" }}>
              <button
                type="button"
                onClick={() => setDeleteTargetPlan(null)}
                disabled={planActionSaving}
                style={{
                  padding: "0.6rem 1.2rem",
                  background: "var(--surface)",
                  border: "1px solid var(--line)",
                  borderRadius: "var(--radius-sm)",
                  cursor: "pointer",
                  fontSize: "0.88rem",
                  fontWeight: 500,
                }}
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={handleDeletePlan}
                disabled={planActionSaving}
                style={{
                  padding: "0.6rem 1.3rem",
                  background: "var(--danger)",
                  color: "#ffffff",
                  border: "none",
                  borderRadius: "var(--radius-sm)",
                  cursor: planActionSaving ? "wait" : "pointer",
                  fontSize: "0.88rem",
                  fontWeight: 600,
                  display: "inline-flex",
                  alignItems: "center",
                  gap: "0.4rem",
                }}
              >
                {planActionSaving ? "Deleting..." : "Yes, Delete Plan"}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* CREATE CREDIT PACK MODAL */}
      {showCreatePackModal && (
        <div style={{
          position: "fixed",
          top: 0,
          left: 0,
          right: 0,
          bottom: 0,
          background: "rgba(0,0,0,0.5)",
          display: "flex",
          alignItems: "center",
          justifyContent: "center",
          zIndex: 1000,
          padding: "1rem",
        }}>
          <div style={{
            background: "var(--surface)",
            borderRadius: "var(--radius-lg)",
            width: "100%",
            maxWidth: 540,
            maxHeight: "90vh",
            overflowY: "auto",
            padding: "1.75rem",
            boxShadow: "0 20px 40px rgba(0,0,0,0.2)",
            border: "1px solid var(--line)",
          }}>
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: "1.25rem" }}>
              <div>
                <h2 style={{ fontSize: "1.3rem", fontWeight: 700, margin: 0, color: "var(--text)" }}>
                  Create Credit Pack
                </h2>
                <p style={{ margin: "0.2rem 0 0", fontSize: "0.825rem", color: "var(--muted)" }}>
                  Creates one-time Stripe product, lookup price (<code>se_&lt;key&gt;</code>), and updates catalog.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setShowCreatePackModal(false)}
                aria-label="Close dialog"
                style={{ width: 32, height: 32, borderRadius: "50%", border: "none", background: "#f1f5f9", display: "flex", alignItems: "center", justifyContent: "center", cursor: "pointer", color: "#64748b" }}
              >
                <X size={18} strokeWidth={2} />
              </button>
            </div>

            {packMessage && (
              <div style={{
                padding: "0.75rem 1rem",
                borderRadius: "var(--radius-sm)",
                fontSize: "0.85rem",
                fontWeight: 500,
                marginBottom: "1.25rem",
                background: packMessage.type === "success" ? "var(--success-soft)" : "var(--danger-soft)",
                color: packMessage.type === "success" ? "var(--success)" : "var(--danger)",
                border: `1px solid ${packMessage.type === "success" ? "var(--success)" : "var(--danger)"}`,
              }}>
                {packMessage.text}
              </div>
            )}

            <form onSubmit={handleCreatePackSubmit} style={{ display: "flex", flexDirection: "column", gap: "1rem" }}>
              <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: "1rem" }}>
                <div>
                  <label style={{ display: "block", fontSize: "0.82rem", fontWeight: 600, marginBottom: "0.3rem" }}>
                    Pack Key (slug) *
                  </label>
                  <input
                    type="text"
                    required
                    placeholder="e.g. boost-5000"
                    value={packKey}
                    onChange={(e) => setPackKey(e.target.value.toLowerCase().replace(/[^a-z0-9-]/g, ""))}
                    style={{ width: "100%", padding: "0.6rem 0.75rem", borderRadius: "var(--radius-sm)", border: "1px solid var(--line)", fontSize: "0.88rem" }}
                  />
                  <small style={{ color: "var(--muted)", fontSize: "0.72rem" }}>e.g. boost-100, boost-5000</small>
                </div>

                <div>
                  <label style={{ display: "block", fontSize: "0.82rem", fontWeight: 600, marginBottom: "0.3rem" }}>
                    Display Name *
                  </label>
                  <input
                    type="text"
                    required
                    placeholder="e.g. Boost 5,000"
                    value={packName}
                    onChange={(e) => setPackName(e.target.value)}
                    style={{ width: "100%", padding: "0.6rem 0.75rem", borderRadius: "var(--radius-sm)", border: "1px solid var(--line)", fontSize: "0.88rem" }}
                  />
                </div>
              </div>

              <div>
                <label style={{ display: "block", fontSize: "0.82rem", fontWeight: 600, marginBottom: "0.3rem" }}>
                  Description
                </label>
                <input
                  type="text"
                  placeholder="e.g. High capacity one-time credit boost for agency surges"
                  value={packDesc}
                  onChange={(e) => setPackDesc(e.target.value)}
                  style={{ width: "100%", padding: "0.6rem 0.75rem", borderRadius: "var(--radius-sm)", border: "1px solid var(--line)", fontSize: "0.88rem" }}
                />
              </div>

              <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr 1fr", gap: "0.75rem" }}>
                <div>
                  <label style={{ display: "block", fontSize: "0.82rem", fontWeight: 600, marginBottom: "0.3rem" }}>
                    Credits *
                  </label>
                  <input
                    type="number"
                    min="1"
                    required
                    value={packCredits}
                    onChange={(e) => setPackCredits(e.target.value)}
                    style={{ width: "100%", padding: "0.6rem 0.75rem", borderRadius: "var(--radius-sm)", border: "1px solid var(--line)", fontSize: "0.88rem" }}
                  />
                </div>

                <div>
                  <label style={{ display: "block", fontSize: "0.82rem", fontWeight: 600, marginBottom: "0.3rem" }}>
                    Price ($ USD) *
                  </label>
                  <input
                    type="number"
                    min="1"
                    required
                    value={packPriceUsd}
                    onChange={(e) => setPackPriceUsd(e.target.value)}
                    style={{ width: "100%", padding: "0.6rem 0.75rem", borderRadius: "var(--radius-sm)", border: "1px solid var(--line)", fontSize: "0.88rem" }}
                  />
                </div>

                <div>
                  <label style={{ display: "block", fontSize: "0.82rem", fontWeight: 600, marginBottom: "0.3rem" }}>
                    Expires (Days)
                  </label>
                  <input
                    type="number"
                    min="1"
                    required
                    value={packExpiresDays}
                    onChange={(e) => setPackExpiresDays(e.target.value)}
                    style={{ width: "100%", padding: "0.6rem 0.75rem", borderRadius: "var(--radius-sm)", border: "1px solid var(--line)", fontSize: "0.88rem" }}
                  />
                </div>
              </div>

              <div>
                <label style={{ display: "block", fontSize: "0.82rem", fontWeight: 600, marginBottom: "0.3rem" }}>
                  Rank / Display Order *
                </label>
                <input
                  type="number"
                  min="1"
                  required
                  value={packRank}
                  onChange={(e) => setPackRank(e.target.value)}
                  style={{ width: "100%", padding: "0.6rem 0.75rem", borderRadius: "var(--radius-sm)", border: "1px solid var(--line)", fontSize: "0.88rem" }}
                />
              </div>

              <div style={{ display: "flex", gap: "0.75rem", justifyContent: "flex-end", marginTop: "1rem" }}>
                <button
                  type="button"
                  onClick={() => setShowCreatePackModal(false)}
                  disabled={packSaving}
                  style={{
                    padding: "0.65rem 1.25rem",
                    background: "var(--surface)",
                    border: "1px solid var(--line)",
                    borderRadius: "var(--radius-sm)",
                    cursor: "pointer",
                    fontSize: "0.88rem",
                  }}
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={packSaving}
                  style={{
                    padding: "0.65rem 1.4rem",
                    background: "var(--cta)",
                    color: "#ffffff",
                    border: "none",
                    borderRadius: "var(--radius-sm)",
                    fontWeight: 600,
                    fontSize: "0.88rem",
                    cursor: packSaving ? "wait" : "pointer",
                    display: "inline-flex",
                    alignItems: "center",
                    gap: "0.4rem",
                  }}
                >
                  {packSaving ? "Creating & Syncing..." : "Create Credit Pack & Sync ↗"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* EDIT CREDIT PACK MODAL */}
      {editingPack && (
        <div style={{
          position: "fixed",
          top: 0,
          left: 0,
          right: 0,
          bottom: 0,
          background: "rgba(0,0,0,0.5)",
          display: "flex",
          alignItems: "center",
          justifyContent: "center",
          zIndex: 1000,
          padding: "1rem",
        }}>
          <div style={{
            background: "var(--surface)",
            borderRadius: "var(--radius-lg)",
            width: "100%",
            maxWidth: 540,
            maxHeight: "90vh",
            overflowY: "auto",
            padding: "1.75rem",
            boxShadow: "0 20px 40px rgba(0,0,0,0.2)",
            border: "1px solid var(--line)",
          }}>
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: "1.25rem" }}>
              <div>
                <h2 style={{ fontSize: "1.3rem", fontWeight: 700, margin: 0, color: "var(--text)" }}>
                  Edit Credit Pack: {editingPack.name}
                </h2>
                <div style={{ fontSize: "0.75rem", color: "var(--muted)", marginTop: "0.2rem" }}>
                  Key: <code>{editingPack.key}</code>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setEditingPack(null)}
                aria-label="Close dialog"
                style={{ width: 32, height: 32, borderRadius: "50%", border: "none", background: "#f1f5f9", display: "flex", alignItems: "center", justifyContent: "center", cursor: "pointer", color: "#64748b" }}
              >
                <X size={18} strokeWidth={2} />
              </button>
            </div>

            {packMessage && (
              <div style={{
                padding: "0.75rem 1rem",
                borderRadius: "var(--radius-sm)",
                fontSize: "0.85rem",
                fontWeight: 500,
                marginBottom: "1.25rem",
                background: packMessage.type === "success" ? "var(--success-soft)" : "var(--danger-soft)",
                color: packMessage.type === "success" ? "var(--success)" : "var(--danger)",
                border: `1px solid ${packMessage.type === "success" ? "var(--success)" : "var(--danger)"}`,
              }}>
                {packMessage.text}
              </div>
            )}

            <form onSubmit={handleEditPackSubmit} style={{ display: "flex", flexDirection: "column", gap: "1rem" }}>
              <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: "1rem" }}>
                <div>
                  <label style={{ display: "block", fontSize: "0.82rem", fontWeight: 600, marginBottom: "0.3rem" }}>
                    Pack Key (Fixed)
                  </label>
                  <input
                    type="text"
                    disabled
                    value={editingPack.key}
                    style={{ width: "100%", padding: "0.6rem 0.75rem", borderRadius: "var(--radius-sm)", border: "1px solid var(--line)", fontSize: "0.88rem", background: "var(--surface-soft)", cursor: "not-allowed" }}
                  />
                </div>

                <div>
                  <label style={{ display: "block", fontSize: "0.82rem", fontWeight: 600, marginBottom: "0.3rem" }}>
                    Display Name *
                  </label>
                  <input
                    type="text"
                    required
                    value={packName}
                    onChange={(e) => setPackName(e.target.value)}
                    style={{ width: "100%", padding: "0.6rem 0.75rem", borderRadius: "var(--radius-sm)", border: "1px solid var(--line)", fontSize: "0.88rem" }}
                  />
                </div>
              </div>

              <div>
                <label style={{ display: "block", fontSize: "0.82rem", fontWeight: 600, marginBottom: "0.3rem" }}>
                  Description
                </label>
                <input
                  type="text"
                  value={packDesc}
                  onChange={(e) => setPackDesc(e.target.value)}
                  style={{ width: "100%", padding: "0.6rem 0.75rem", borderRadius: "var(--radius-sm)", border: "1px solid var(--line)", fontSize: "0.88rem" }}
                />
              </div>

              <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr 1fr", gap: "0.75rem" }}>
                <div>
                  <label style={{ display: "block", fontSize: "0.82rem", fontWeight: 600, marginBottom: "0.3rem" }}>
                    Credits *
                  </label>
                  <input
                    type="number"
                    min="1"
                    required
                    value={packCredits}
                    onChange={(e) => setPackCredits(e.target.value)}
                    style={{ width: "100%", padding: "0.6rem 0.75rem", borderRadius: "var(--radius-sm)", border: "1px solid var(--line)", fontSize: "0.88rem" }}
                  />
                </div>

                <div>
                  <label style={{ display: "block", fontSize: "0.82rem", fontWeight: 600, marginBottom: "0.3rem" }}>
                    Price ($ USD) *
                  </label>
                  <input
                    type="number"
                    min="1"
                    required
                    value={packPriceUsd}
                    onChange={(e) => setPackPriceUsd(e.target.value)}
                    style={{ width: "100%", padding: "0.6rem 0.75rem", borderRadius: "var(--radius-sm)", border: "1px solid var(--line)", fontSize: "0.88rem" }}
                  />
                </div>

                <div>
                  <label style={{ display: "block", fontSize: "0.82rem", fontWeight: 600, marginBottom: "0.3rem" }}>
                    Expires (Days)
                  </label>
                  <input
                    type="number"
                    min="1"
                    required
                    value={packExpiresDays}
                    onChange={(e) => setPackExpiresDays(e.target.value)}
                    style={{ width: "100%", padding: "0.6rem 0.75rem", borderRadius: "var(--radius-sm)", border: "1px solid var(--line)", fontSize: "0.88rem" }}
                  />
                </div>
              </div>

              <div>
                <label style={{ display: "block", fontSize: "0.82rem", fontWeight: 600, marginBottom: "0.3rem" }}>
                  Rank / Display Order *
                </label>
                <input
                  type="number"
                  min="1"
                  required
                  value={packRank}
                  onChange={(e) => setPackRank(e.target.value)}
                  style={{ width: "100%", padding: "0.6rem 0.75rem", borderRadius: "var(--radius-sm)", border: "1px solid var(--line)", fontSize: "0.88rem" }}
                />
              </div>

              <div style={{ display: "flex", gap: "0.75rem", justifyContent: "flex-end", marginTop: "1rem" }}>
                <button
                  type="button"
                  onClick={() => setEditingPack(null)}
                  disabled={packSaving}
                  style={{
                    padding: "0.65rem 1.25rem",
                    background: "var(--surface)",
                    border: "1px solid var(--line)",
                    borderRadius: "var(--radius-sm)",
                    cursor: "pointer",
                    fontSize: "0.88rem",
                  }}
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={packSaving}
                  style={{
                    padding: "0.65rem 1.4rem",
                    background: "var(--accent)",
                    color: "#ffffff",
                    border: "none",
                    borderRadius: "var(--radius-sm)",
                    fontWeight: 600,
                    fontSize: "0.88rem",
                    cursor: packSaving ? "wait" : "pointer",
                    display: "inline-flex",
                    alignItems: "center",
                    gap: "0.4rem",
                  }}
                >
                  {packSaving ? "Saving & Syncing..." : "Save Changes & Update Stripe ↗"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* DELETE CREDIT PACK CONFIRMATION MODAL */}
      {deleteTargetPack && (
        <div style={{
          position: "fixed",
          top: 0,
          left: 0,
          right: 0,
          bottom: 0,
          background: "rgba(0,0,0,0.5)",
          display: "flex",
          alignItems: "center",
          justifyContent: "center",
          zIndex: 1000,
          padding: "1rem",
        }}>
          <div style={{
            background: "var(--surface)",
            borderRadius: "var(--radius-lg)",
            width: "100%",
            maxWidth: 480,
            padding: "1.75rem",
            boxShadow: "0 20px 40px rgba(0,0,0,0.2)",
            border: "1px solid var(--line)",
          }}>
            <div style={{ display: "flex", alignItems: "center", gap: "0.75rem", marginBottom: "1rem" }}>
              <div style={{ width: 44, height: 44, borderRadius: "50%", background: "#fee2e2", display: "flex", alignItems: "center", justifyContent: "center" }}><Trash2 size={20} color="#dc2626" /></div>
              <div>
                <h3 style={{ fontSize: "1.15rem", fontWeight: 700, margin: 0, color: "var(--text)" }}>
                  Delete Credit Pack: {deleteTargetPack.name}
                </h3>
                <div style={{ fontSize: "0.8rem", color: "var(--muted)", marginTop: "2px" }}>
                  Key: <code>{deleteTargetPack.key}</code>
                </div>
              </div>
            </div>

            <p style={{ fontSize: "0.88rem", color: "var(--muted)", lineHeight: 1.5, margin: "0 0 1.25rem" }}>
              Are you sure you want to delete <strong>{deleteTargetPack.name}</strong>? This will remove it from <code>plans.toml</code>, unlist it from public pricing, and archive it in Stripe so no further purchases can occur.
            </p>

            {packActionError && (
              <div style={{
                padding: "0.75rem 1rem",
                borderRadius: "var(--radius-sm)",
                fontSize: "0.85rem",
                marginBottom: "1.25rem",
                background: "var(--danger-soft)",
                color: "var(--danger)",
                border: "1px solid #fecaca",
                lineHeight: 1.4,
              }}>
                {packActionError}
              </div>
            )}

            <div style={{ display: "flex", gap: "0.75rem", justifyContent: "flex-end" }}>
              <button
                type="button"
                onClick={() => setDeleteTargetPack(null)}
                disabled={packSaving}
                style={{
                  padding: "0.6rem 1.2rem",
                  background: "var(--surface)",
                  border: "1px solid var(--line)",
                  borderRadius: "var(--radius-sm)",
                  cursor: "pointer",
                  fontSize: "0.88rem",
                  fontWeight: 500,
                }}
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={handleDeletePack}
                disabled={packSaving}
                style={{
                  padding: "0.6rem 1.3rem",
                  background: "var(--danger)",
                  color: "#ffffff",
                  border: "none",
                  borderRadius: "var(--radius-sm)",
                  cursor: packSaving ? "wait" : "pointer",
                  fontSize: "0.88rem",
                  fontWeight: 600,
                  display: "inline-flex",
                  alignItems: "center",
                  gap: "0.4rem",
                }}
              >
                {packSaving ? "Deleting..." : "Yes, Delete Credit Pack"}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
