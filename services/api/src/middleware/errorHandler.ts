import type { Request, Response, NextFunction } from "express";
import { ZodError } from "zod";

export function errorHandler(
  err: any,
  req: Request,
  res: Response,
  next: NextFunction
): void {
  console.error(`[API Error] ${req.method} ${req.url}:`, err);

  // Tangani validasi input Zod
  if (err instanceof ZodError) {
    const messages = err.errors.map((e) => e.message);
    res.status(400).json({
      success: false,
      message: messages[0] || "Mohon periksa kembali data yang kamu masukkan.",
      errors: messages,
    });
    return;
  }

  // Tangani error JWT
  if (err.name === "JsonWebTokenError" || err.name === "TokenExpiredError") {
    res.status(401).json({
      success: false,
      message: "Sesi kamu telah berakhir. Silakan masuk kembali ya.",
    });
    return;
  }

  // Error umum tak terduga (respons ramah non-teknis ke customer)
  const statusCode = err.status || err.statusCode || 500;
  res.status(statusCode).json({
    success: false,
    message:
      statusCode >= 500
        ? "Maaf ya, sistem kami sedang mengalami kendala sesaat. Mohon coba beberapa saat lagi atau hubungi staf kami."
        : err.message || "Terjadi kesalahan pada permintaan kamu.",
  });
}
