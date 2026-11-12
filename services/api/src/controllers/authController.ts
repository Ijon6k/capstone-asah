import type { Request, Response, NextFunction } from "express";
import bcrypt from "bcryptjs";
import jwt from "jsonwebtoken";
import { query } from "../config/database.ts";
import { safeTimingCompare } from "../config/whatsapp.ts";
import { adminLoginSchema } from "../validators/index.ts";

const JWT_SECRET = process.env.JWT_SECRET || "insecure_jwt_secret_change_me";

export function matchEnvAdminCredentials(identifier: string, password: string): {
  configured: boolean;
  identifierMatches: boolean;
  passwordMatches: boolean;
  username: string;
  email: string;
  fullName: string;
} {
  const username = (process.env.ADMIN_USERNAME || "admin").trim().toLowerCase();
  const email = (process.env.ADMIN_EMAIL || "admin@codeva.id").trim().toLowerCase();
  const envPassword = (process.env.ADMIN_PASSWORD || "").trim();
  const fullName = (process.env.ADMIN_FULL_NAME || "Admin Layanan Codeva").trim();
  const normalizedId = identifier.trim().toLowerCase();

  const configured = envPassword.length > 0;
  const identifierMatches = Boolean(normalizedId) && (normalizedId === username || normalizedId === email);
  const passwordMatches = configured && identifierMatches && safeTimingCompare(password, envPassword);

  return { configured, identifierMatches, passwordMatches, username, email, fullName };
}

export async function loginAdmin(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const validated = adminLoginSchema.parse(req.body);
    const identifier = validated.username.trim();
    const envCheck = matchEnvAdminCredentials(identifier, validated.password);

    let tokenPayload: {
      id: string;
      username: string;
      role: string;
      fullName: string;
    };

    if (envCheck.configured && envCheck.identifierMatches) {
      if (!envCheck.passwordMatches) {
        res.status(401).json({
          success: false,
          message: "Username atau password yang kamu masukkan belum tepat.",
        });
        return;
      }

      const passwordHash = await bcrypt.hash(validated.password, 10);
      const upserted = await query(
        `INSERT INTO admins (username, email, password_hash, full_name, role, is_active)
         VALUES ($1, $2, $3, $4, 'SUPER_ADMIN', TRUE)
         ON CONFLICT (username) DO UPDATE
         SET email = EXCLUDED.email,
             password_hash = EXCLUDED.password_hash,
             full_name = EXCLUDED.full_name,
             is_active = TRUE,
             updated_at = NOW()
         RETURNING id, username, role, full_name`,
        [envCheck.username, envCheck.email, passwordHash, envCheck.fullName]
      );

      const adminRow = upserted[0];
      tokenPayload = {
        id: adminRow.id,
        username: adminRow.username,
        role: adminRow.role,
        fullName: adminRow.full_name,
      };
    } else {
      const rows = await query(
        `SELECT id, username, email, password_hash, full_name, role, is_active
         FROM admins
         WHERE LOWER(username) = LOWER($1) OR LOWER(email) = LOWER($1)
         LIMIT 1`,
        [identifier]
      );

      if (rows.length === 0) {
        res.status(401).json({
          success: false,
          message: "Username atau password yang kamu masukkan belum tepat.",
        });
        return;
      }

      const admin = rows[0];
      if (!admin.is_active) {
        res.status(403).json({
          success: false,
          message: "Akun ini sedang dinonaktifkan. Hubungi pimpinan teknis ya.",
        });
        return;
      }

      let isMatch = false;
      try {
        isMatch = await bcrypt.compare(validated.password, admin.password_hash);
      } catch {
        isMatch = false;
      }

      // Fallback dev hanya saat non-production dan ADMIN_PASSWORD tidak diset
      if (
        !isMatch &&
        !envCheck.configured &&
        process.env.NODE_ENV !== "production" &&
        validated.username === "admin" &&
        validated.password === "AdminPass123!"
      ) {
        isMatch = true;
      }

      if (!isMatch) {
        res.status(401).json({
          success: false,
          message: "Username atau password yang kamu masukkan belum tepat.",
        });
        return;
      }

      tokenPayload = {
        id: admin.id,
        username: admin.username,
        role: admin.role,
        fullName: admin.full_name,
      };
    }

    const token = jwt.sign(tokenPayload, JWT_SECRET, { expiresIn: "7d" });
    const isHttps = req.secure || req.headers["x-forwarded-proto"] === "https";

    // Set HTTP-Only Cookie
    res.cookie("auth_token", token, {
      httpOnly: true,
      secure: isHttps,
      sameSite: "lax",
      maxAge: 7 * 24 * 60 * 60 * 1000,
    });

    res.json({
      success: true,
      message: "Berhasil masuk ke konsol admin Codeva ServiceHub.",
      data: {
        token,
        admin: tokenPayload,
      },
    });
  } catch (error) {
    next(error);
  }
}

export function logoutAdmin(req: Request, res: Response): void {
  res.clearCookie("auth_token");
  res.json({
    success: true,
    message: "Kamu telah berhasil keluar dari akun admin.",
  });
}

export function getMe(req: Request, res: Response): void {
  res.json({
    success: true,
    data: req.user,
  });
}
