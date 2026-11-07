import type { Request, Response, NextFunction } from "express";
import { trackingVerifySchema } from "../validators/index.ts";
import { CodevaInternalAdapter } from "../integrations/codevaInternalAdapter.ts";

// Simple sliding window rate limiter per IP (30 queries / minute)
const rateLimitMap = new Map<string, { count: number; resetTime: number }>();

function checkRateLimit(ip: string): boolean {
  const now = Date.now();
  const entry = rateLimitMap.get(ip);
  if (!entry || now > entry.resetTime) {
    rateLimitMap.set(ip, { count: 1, resetTime: now + 60000 });
    return true;
  }
  if (entry.count >= 30) {
    return false;
  }
  entry.count++;
  return true;
}

export async function verifyTracking(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const clientIp = (req.headers["x-forwarded-for"] as string) || req.socket.remoteAddress || "127.0.0.1";
    if (!checkRateLimit(clientIp)) {
      res.status(429).json({
        success: false,
        message: "Terlalu banyak permintaan pelacakan nota. Silakan tunggu 1 menit sebelum mencoba kembali.",
      });
      return;
    }

    const validated = trackingVerifySchema.parse(req.body);

    const result = await CodevaInternalAdapter.getSanitizedServiceTracking(
      validated.serviceNumber,
      validated.phoneLast4,
      clientIp
    );

    if (!result.success || !result.data) {
      res.status(result.statusCode).json({
        success: false,
        message: result.error || "Data servis tidak ditemukan.",
      });
      return;
    }

    // Alias technicianNotes ke publicProgressNote untuk kompatibilitas UI frontend
    const payload = {
      ...result.data,
      technicianNotes: result.data.publicProgressNote,
    };

    res.json({
      success: true,
      data: payload,
    });
  } catch (error) {
    next(error);
  }
}

export function getIntegrationStatus(req: Request, res: Response): void {
  const status = CodevaInternalAdapter.getIntegrationStatus();
  res.json({
    success: true,
    data: status,
  });
}
