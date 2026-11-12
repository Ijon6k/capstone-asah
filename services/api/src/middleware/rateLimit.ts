import type { NextFunction, Request, Response } from "express";

export interface RateLimitResult {
  allowed: boolean;
  limit: number;
  remaining: number;
  retryAfterSeconds: number;
}

interface CounterEntry {
  count: number;
  resetAt: number;
  noticeSentAt?: number;
}

/**
 * In-memory fixed-window rate limiter dengan pembersihan otomatis agar memori tetap terkendali.
 */
export class FixedWindowCounter {
  private readonly store = new Map<string, CounterEntry>();

  constructor(
    public readonly limit: number,
    public readonly windowMs: number,
    private readonly maxEntries: number = 5000
  ) {}

  consume(key: string, now: number = Date.now()): RateLimitResult {
    this.pruneIfNeeded(now);

    const existing = this.store.get(key);
    if (!existing || now >= existing.resetAt) {
      this.store.set(key, { count: 1, resetAt: now + this.windowMs });
      return {
        allowed: true,
        limit: this.limit,
        remaining: Math.max(0, this.limit - 1),
        retryAfterSeconds: 0,
      };
    }

    if (existing.count >= this.limit) {
      return {
        allowed: false,
        limit: this.limit,
        remaining: 0,
        retryAfterSeconds: Math.max(1, Math.ceil((existing.resetAt - now) / 1000)),
      };
    }

    existing.count += 1;
    return {
      allowed: true,
      limit: this.limit,
      remaining: Math.max(0, this.limit - existing.count),
      retryAfterSeconds: 0,
    };
  }

  /**
   * Mencegah spam balasan notice ke WA saat user membanjiri pesan beruntun dalam 1 window.
   */
  shouldSendCooldownNotice(key: string, now: number = Date.now()): boolean {
    const entry = this.store.get(key);
    if (!entry) return false;
    if (entry.noticeSentAt && now < entry.resetAt) {
      return false;
    }
    entry.noticeSentAt = now;
    return true;
  }

  clear(): void {
    this.store.clear();
  }

  private pruneIfNeeded(now: number): void {
    if (this.store.size < this.maxEntries) return;
    for (const [k, entry] of this.store.entries()) {
      if (now >= entry.resetAt) {
        this.store.delete(k);
      }
    }
  }
}

export interface RateLimitRuleConfig {
  counter: FixedWindowCounter;
  keyFn: (req: Request) => string;
  message?: string | ((retryAfterSeconds: number) => string);
}

/**
 * Middleware Express untuk mengecek satu atau lebih batas laju (mis. per-sesi + per-IP).
 */
export function createRateLimitMiddleware(rules: RateLimitRuleConfig[]) {
  return (req: Request, res: Response, next: NextFunction): void => {
    const now = Date.now();
    for (const rule of rules) {
      const key = rule.keyFn(req);
      const result = rule.counter.consume(key, now);
      res.setHeader("RateLimit-Limit", String(result.limit));
      res.setHeader("RateLimit-Remaining", String(result.remaining));

      if (!result.allowed) {
        res.setHeader("Retry-After", String(result.retryAfterSeconds));
        const msg =
          typeof rule.message === "function"
            ? rule.message(result.retryAfterSeconds)
            : rule.message ||
              `Terlalu banyak permintaan. Mohon tunggu ${result.retryAfterSeconds} detik sebelum mencoba lagi.`;
        res.status(429).json({
          success: false,
          message: msg,
          retryAfterSeconds: result.retryAfterSeconds,
        });
        return;
      }
    }
    next();
  };
}

function readPositiveIntEnv(name: string, fallback: number): number {
  const parsed = Number(process.env[name]);
  return Number.isFinite(parsed) && parsed > 0 ? Math.floor(parsed) : fallback;
}

export function getClientIp(req: Request): string {
  return req.ip || req.socket?.remoteAddress || "unknown";
}

// Counter siap pakai yang dikonfigurasi lewat .env dengan batas wajar bagi pengguna nyata
export const webchatSessionMinuteLimiter = new FixedWindowCounter(
  readPositiveIntEnv("AI_CHAT_RATE_LIMIT_PER_MIN", 12),
  60 * 1000
);
export const webchatIpMinuteLimiter = new FixedWindowCounter(
  readPositiveIntEnv("AI_CHAT_IP_LIMIT_PER_MIN", 30),
  60 * 1000
);
export const webchatIpHourLimiter = new FixedWindowCounter(
  readPositiveIntEnv("AI_CHAT_IP_LIMIT_PER_HOUR", 120),
  60 * 60 * 1000
);
export const adminLoginLimiter = new FixedWindowCounter(10, 15 * 60 * 1000);
export const shopAiUserLimiter = new FixedWindowCounter(25, 60 * 1000);
export const whatsappSenderMinuteLimiter = new FixedWindowCounter(
  readPositiveIntEnv("AI_CHAT_RATE_LIMIT_PER_MIN", 12),
  60 * 1000
);
export const whatsappSenderHourLimiter = new FixedWindowCounter(
  readPositiveIntEnv("AI_WA_SENDER_LIMIT_PER_HOUR", 80),
  60 * 60 * 1000
);

export const rateLimitWebchat = createRateLimitMiddleware([
  {
    counter: webchatSessionMinuteLimiter,
    keyFn: (req) => `ses:${getClientIp(req)}:${String(req.body?.sessionId || "anon").slice(0, 64)}`,
    message: (s) =>
      `Pesan terkirim terlalu cepat. Mohon tunggu ${s} detik sebelum mengirim pesan berikutnya ya.`,
  },
  {
    counter: webchatIpMinuteLimiter,
    keyFn: (req) => `ipm:${getClientIp(req)}`,
    message: (s) =>
      `Batas pesan per menit tercapai. Mohon tunggu ${s} detik sebelum melanjutkan obrolan.`,
  },
  {
    counter: webchatIpHourLimiter,
    keyFn: (req) => `iph:${getClientIp(req)}`,
    message: (s) =>
      `Batas obrolan per jam tercapai (${Math.ceil(s / 60)} menit lagi). Silakan hubungi staf outlet langsung jika mendesak.`,
  },
]);

export const rateLimitAdminLogin = createRateLimitMiddleware([
  {
    counter: adminLoginLimiter,
    keyFn: (req) => `adm:${getClientIp(req)}`,
    message: (s) =>
      `Terlalu banyak percobaan login. Silakan coba lagi dalam ${Math.ceil(s / 60)} menit.`,
  },
]);

export const rateLimitShopAi = createRateLimitMiddleware([
  {
    counter: shopAiUserLimiter,
    keyFn: (req) => `shopai:${req.user?.id || getClientIp(req)}`,
    message: (s) => `Permintaan AI Assistant terlalu rapat. Tunggu ${s} detik lalu coba lagi.`,
  },
]);

