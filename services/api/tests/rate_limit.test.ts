import { describe, expect, it } from "bun:test";
import {
  FixedWindowCounter,
  createRateLimitMiddleware,
} from "../src/middleware/rateLimit.ts";
import { chatMessageSchema } from "../src/validators/index.ts";

describe("AI Chat Rate Limiting & Token Guard", () => {
  it("mengizinkan obrolan wajar (12 pesan/menit) lalu memblokir spam ke-13 hingga window reset", () => {
    const counter = new FixedWindowCounter(12, 60_000);
    const t0 = 1_700_000_000_000;

    for (let i = 1; i <= 12; i++) {
      const res = counter.consume("ses:user1", t0 + i * 100);
      expect(res.allowed).toBe(true);
      expect(res.remaining).toBe(12 - i);
    }

    // Pesan ke-13 dalam 1 menit ditolak & hanya 1 cooldown notice yang dikirim
    const blocked = counter.consume("ses:user1", t0 + 5_000);
    expect(blocked.allowed).toBe(false);
    expect(blocked.retryAfterSeconds).toBeGreaterThan(0);
    expect(counter.shouldSendCooldownNotice("ses:user1", t0 + 5_000)).toBe(true);
    expect(counter.shouldSendCooldownNotice("ses:user1", t0 + 6_000)).toBe(false);

    // Window dimulai pada t0 + 100, sehingga berakhir di t0 + 60_100
    const afterReset = counter.consume("ses:user1", t0 + 60_101);
    expect(afterReset.allowed).toBe(true);
    expect(afterReset.remaining).toBe(11);
  });

  it("middleware mengembalikan HTTP 429 + header Retry-After saat limit terlampaui", () => {
    const counter = new FixedWindowCounter(2, 60_000);
    const mw = createRateLimitMiddleware([
      {
        counter,
        keyFn: () => "test-ip",
        message: (s) => `Tunggu ${s} detik`,
      },
    ]);

    const run = () => {
      const headers: Record<string, string> = {};
      let statusCode = 200;
      let payload: any = null;
      let nextCalled = false;

      mw(
        {} as any,
        {
          setHeader: (k: string, v: string) => {
            headers[k] = v;
          },
          status: (code: number) => {
            statusCode = code;
            return {
              json: (body: any) => {
                payload = body;
              },
            };
          },
        } as any,
        () => {
          nextCalled = true;
        }
      );

      return { headers, statusCode, payload, nextCalled };
    };

    expect(run().nextCalled).toBe(true);
    expect(run().nextCalled).toBe(true);

    const third = run();
    expect(third.nextCalled).toBe(false);
    expect(third.statusCode).toBe(429);
    expect(third.headers["Retry-After"]).toBeDefined();
    expect(third.payload.success).toBe(false);
    expect(third.payload.message).toContain("Tunggu");
  });

  it("membatasi panjang teks chat maksimal 1.500 karakter untuk cegah token bomb", () => {
    const ok = chatMessageSchema.safeParse({
      sessionId: "ses_abc",
      message: "Halo, laptop saya panas saat gaming.",
    });
    expect(ok.success).toBe(true);

    const tooLong = chatMessageSchema.safeParse({
      sessionId: "ses_abc",
      message: "a".repeat(1501),
    });
    expect(tooLong.success).toBe(false);
  });
});
