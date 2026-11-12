import express from "express";
import cors from "cors";
import helmet from "helmet";
import cookieParser from "cookie-parser";
import { apiRouter } from "./routes/api.ts";
import { errorHandler } from "./middleware/errorHandler.ts";

export const app = express();
const PORT = process.env.PORT || 4000;

// Percayai header proxy (X-Forwarded-For) dari Caddy/Nginx agar req.ip akurat
app.set("trust proxy", 1);

// Middleware Keamanan & Parser
app.use(helmet());
app.use(
  cors({
    origin: true,
    credentials: true,
  })
);
app.use(cookieParser());
app.use(
  express.json({
    limit: "2mb",
    verify: (req: any, _res, buf) => {
      req.rawBody = buf;
    },
  })
);
app.use(express.urlencoded({ extended: true, limit: "2mb" }));

// Ingress Rute Utama API
app.use("/api/v1", apiRouter);

// Tangani 404 Not Found
app.use((req, res) => {
  res.status(404).json({
    success: false,
    message: "Rute yang kamu tuju tidak ditemukan pada sistem layanan Codeva.",
  });
});

// Central Error Handler
app.use(errorHandler);

// Jalankan server jika dieksekusi langsung
if (import.meta.main) {
  const server = app.listen(PORT, () => {
    console.log(`[Codeva API] Backend service berjalan pada port ${PORT}`);
  });

  // Graceful Shutdown
  const shutdown = () => {
    console.log("[Codeva API] Menutup koneksi server secara aman...");
    server.close(() => {
      console.log("[Codeva API] Server ditutup.");
      process.exit(0);
    });
  };

  process.on("SIGTERM", shutdown);
  process.on("SIGINT", shutdown);
}
