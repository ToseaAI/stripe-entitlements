import {
  PLAN_LIMITS,
  normalizePlanFeatures,
  normalizePlanLimits,
} from "@tosea/stripe-entitlements";
import { getAppSetting, setAppSetting } from "@/lib/auth-service";

export interface FreeTierConfig {
  enabled: boolean;
  welcome_credits: number;
  features: string[];
  limits: Record<string, number>;
}

const SETTINGS_KEY = "free_tier_config";

export const DEFAULT_FREE_TIER_CONFIG: FreeTierConfig = {
  enabled: true,
  welcome_credits: 0,
  features: [],
  limits: Object.fromEntries(PLAN_LIMITS.map((l) => [l.key, l.defaultValue])),
};

export async function getFreeTierConfig(): Promise<FreeTierConfig> {
  const raw = await getAppSetting(SETTINGS_KEY);
  if (!raw) {
    return {
      ...DEFAULT_FREE_TIER_CONFIG,
      limits: { ...DEFAULT_FREE_TIER_CONFIG.limits },
    };
  }
  try {
    const parsed = JSON.parse(raw) as Partial<FreeTierConfig>;
    const welcomeCredits = Number(parsed.welcome_credits);
    return {
      enabled: parsed.enabled !== false,
      welcome_credits:
        Number.isInteger(welcomeCredits) && welcomeCredits >= 0
          ? welcomeCredits
          : 0,
      features: normalizePlanFeatures(parsed.features),
      limits: normalizePlanLimits(parsed.limits),
    };
  } catch {
    return {
      ...DEFAULT_FREE_TIER_CONFIG,
      limits: { ...DEFAULT_FREE_TIER_CONFIG.limits },
    };
  }
}

export async function saveFreeTierConfig(
  config: FreeTierConfig,
): Promise<FreeTierConfig> {
  const sanitized: FreeTierConfig = {
    enabled: Boolean(config.enabled),
    welcome_credits:
      Number.isInteger(config.welcome_credits) && config.welcome_credits >= 0
        ? config.welcome_credits
        : 0,
    features: normalizePlanFeatures(config.features),
    limits: normalizePlanLimits(config.limits),
  };
  await setAppSetting(SETTINGS_KEY, JSON.stringify(sanitized));
  return sanitized;
}
