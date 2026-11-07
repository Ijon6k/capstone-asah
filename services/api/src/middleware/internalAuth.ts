import type { Request, Response, NextFunction } from "express";

const INTERNAL_KEY = process.env.INTERNAL_SERVICE_KEY || "secret_internal_key_change_me";

export function requireInternalKey(req: Request, res: Response, next: NextFunction): void {
  const providedKey = req.headers["x-internal-service-key"];
  if (!providedKey || providedKey !== INTERNAL_KEY) {
    res.status(403).json({
      success: false,
      message: "Akses ditolak: Endpoint ini khusus komunikasi antar-layanan internal.",
    });
    return;
  }
  next();
}
