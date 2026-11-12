import type { Request, Response, NextFunction } from "express";
import jwt from "jsonwebtoken";

const JWT_SECRET = process.env.JWT_SECRET || "insecure_jwt_secret_change_me";

export interface AuthenticatedUser {
  id: string;
  username: string;
  role: string;
  fullName: string;
}

declare global {
  namespace Express {
    interface Request {
      user?: AuthenticatedUser;
    }
  }
}

export function requireAdminAuth(req: Request, res: Response, next: NextFunction): void {
  // Cek cookie auth_token atau header Authorization Bearer
  const token =
    req.cookies?.auth_token ||
    (req.headers.authorization?.startsWith("Bearer ")
      ? req.headers.authorization.split(" ")[1]
      : null);

  if (!token) {
    res.status(401).json({
      success: false,
      message: "Kamu perlu login terlebih dahulu untuk mengakses menu ini ya.",
    });
    return;
  }

  try {
    const payload = jwt.verify(token, JWT_SECRET) as AuthenticatedUser;
    req.user = payload;
    next();
  } catch (error) {
    res.status(401).json({
      success: false,
      message: "Sesi login tidak valid atau sudah kedaluwarsa. Silakan login kembali.",
    });
  }
}

export function requireFounderRole(req: Request, res: Response, next: NextFunction): void {
  const role = String(req.user?.role || "").toUpperCase();
  if (role !== "FOUNDER" && role !== "SUPER_ADMIN") {
    res.status(403).json({
      success: false,
      message: "Akses ditolak: Menu finansial ini hanya tersedia untuk akun Founder / Super Admin.",
    });
    return;
  }
  next();
}
