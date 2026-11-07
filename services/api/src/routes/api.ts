import { Router } from "express";
import { verifyTracking, getIntegrationStatus } from "../controllers/trackingController.ts";
import { createComplaint } from "../controllers/complaintsController.ts";
import { handleChatMessage, getChatMessages } from "../controllers/chatController.ts";
import { loginAdmin, logoutAdmin, getMe } from "../controllers/authController.ts";
import {
  listConversations,
  getConversationMessages,
  takeoverConversation,
  sendAdminMessage,
  resolveConversation,
  listComplaints,
  updateComplaintStatus,
} from "../controllers/adminController.ts";
import {
  internalLookupService,
  internalTriggerHandoff,
  internalSearchAvailability,
  internalGetFaqs,
} from "../controllers/internalController.ts";
import {
  listServiceCategories,
  getAvailability,
  getCalendarOverview,
} from "../controllers/availabilityController.ts";
import {
  createBooking,
  verifyBooking,
  cancelBooking,
  listBookings,
  updateBookingStatus,
} from "../controllers/bookingController.ts";
import {
  listTechnicians,
  getTechnician,
  createTechnician,
  updateTechnician,
  deleteTechnician,
  updateTechnicianSchedules,
  addTechnicianBreak,
  deleteTechnicianBreak,
  addTechnicianLeave,
  deleteTechnicianLeave,
} from "../controllers/technicianController.ts";
import {
  listFaqs,
  createFaq,
  updateFaq,
  deleteFaq,
} from "../controllers/faqController.ts";
import {
  getPublicSettings,
  getAllSettings,
  updateSetting,
} from "../controllers/settingsController.ts";
import {
  getOperationalAnalytics,
  getModelsAndForecasts,
  getDurationModelStatus,
  testIntentPrediction,
} from "../controllers/analyticsController.ts";
import { requireAdminAuth } from "../middleware/auth.ts";
import { requireInternalKey } from "../middleware/internalAuth.ts";

export const apiRouter = Router();

// 1. Health check
apiRouter.get("/health", (req, res) => {
  res.json({
    status: "ok",
    service: "codeva-servicehub-api",
    timestamp: new Date().toISOString(),
  });
});

// 2. Publik: Pelacakan Servis, Status Integrasi & Pengajuan Komplain
apiRouter.post("/tracking/verify", verifyTracking);
apiRouter.get("/integration/status", getIntegrationStatus);
apiRouter.post("/complaints", createComplaint);

// 3. Publik: Webchat Percakapan Pelanggan
apiRouter.post("/chat/message", handleChatMessage);
apiRouter.get("/chat/messages/:sessionId", getChatMessages);

// 4. Publik: Kategori Servis, Ketersediaan & Kalender
apiRouter.get("/categories", listServiceCategories);
apiRouter.get("/availability", getAvailability);
apiRouter.get("/availability/calendar", getCalendarOverview);

// 5. Publik: Booking Servis Pelanggan
apiRouter.post("/bookings", createBooking);
apiRouter.post("/bookings/verify", verifyBooking);
apiRouter.post("/bookings/:bookingNumber/cancel", cancelBooking);

// 6. Publik: FAQ & Pengaturan Publik
apiRouter.get("/faq", listFaqs);
apiRouter.get("/settings", getPublicSettings);

// 7. Publik: Profil Teknisi Terdaftar
apiRouter.get("/technicians", listTechnicians);
apiRouter.get("/technicians/:id", getTechnician);

// 8. Publik / Sesi: Autentikasi Admin
apiRouter.post("/auth/admin/login", loginAdmin);
apiRouter.post("/auth/admin/logout", logoutAdmin);
apiRouter.get("/auth/admin/me", requireAdminAuth, getMe);

// 9. Terproteksi: Konsol Admin Inbox & Keluhan
apiRouter.get("/admin/conversations", requireAdminAuth, listConversations);
apiRouter.get("/admin/conversations/:id/messages", requireAdminAuth, getConversationMessages);
apiRouter.post("/admin/conversations/:id/takeover", requireAdminAuth, takeoverConversation);
apiRouter.post("/admin/conversations/:id/messages", requireAdminAuth, sendAdminMessage);
apiRouter.post("/admin/conversations/:id/resolve", requireAdminAuth, resolveConversation);

apiRouter.get("/admin/complaints", requireAdminAuth, listComplaints);
apiRouter.patch("/admin/complaints/:id/status", requireAdminAuth, updateComplaintStatus);

// 10. Terproteksi: Konsol Admin Booking Servis
apiRouter.get("/admin/bookings", requireAdminAuth, listBookings);
apiRouter.patch("/admin/bookings/:id/status", requireAdminAuth, updateBookingStatus);

// 11. Terproteksi: Konsol Admin Teknisi & Jadwal
apiRouter.post("/admin/technicians", requireAdminAuth, createTechnician);
apiRouter.patch("/admin/technicians/:id", requireAdminAuth, updateTechnician);
apiRouter.delete("/admin/technicians/:id", requireAdminAuth, deleteTechnician);
apiRouter.put("/admin/technicians/:id/schedules", requireAdminAuth, updateTechnicianSchedules);
apiRouter.post("/admin/technicians/:id/breaks", requireAdminAuth, addTechnicianBreak);
apiRouter.delete("/admin/technicians/breaks/:breakId", requireAdminAuth, deleteTechnicianBreak);
apiRouter.post("/admin/technicians/:id/leaves", requireAdminAuth, addTechnicianLeave);
apiRouter.delete("/admin/technicians/leaves/:leaveId", requireAdminAuth, deleteTechnicianLeave);

// 12. Terproteksi: Konsol Admin FAQ & Pengaturan Toko
apiRouter.post("/admin/faq", requireAdminAuth, createFaq);
apiRouter.patch("/admin/faq/:id", requireAdminAuth, updateFaq);
apiRouter.delete("/admin/faq/:id", requireAdminAuth, deleteFaq);
apiRouter.get("/admin/settings", requireAdminAuth, getAllSettings);
apiRouter.put("/admin/settings", requireAdminAuth, updateSetting);

// 13. Terproteksi: Konsol Admin Analytics & Status Model AI/DS
apiRouter.get("/admin/analytics/operational", requireAdminAuth, getOperationalAnalytics);
apiRouter.get("/admin/analytics/forecasts", requireAdminAuth, getModelsAndForecasts);
apiRouter.get("/admin/analytics/duration", requireAdminAuth, getDurationModelStatus);
apiRouter.post("/admin/analytics/intent/test", requireAdminAuth, testIntentPrediction);

// 14. Terproteksi Keras: Internal AI Service Tools
apiRouter.get("/internal/services/:serviceNumber", requireInternalKey, internalLookupService);
apiRouter.post("/internal/handoff/request", requireInternalKey, internalTriggerHandoff);
apiRouter.get("/internal/availability", requireInternalKey, internalSearchAvailability);
apiRouter.post("/internal/bookings", requireInternalKey, createBooking);
apiRouter.get("/internal/faq", requireInternalKey, internalGetFaqs);

