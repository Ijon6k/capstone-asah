import { Router } from "express";
import { verifyTracking, getIntegrationStatus } from "../controllers/trackingController.ts";
import { createComplaint } from "../controllers/complaintsController.ts";
import { handleChatMessage, getChatMessages } from "../controllers/chatController.ts";
import {
  verifyMetaWebhook,
  handleMetaWebhook,
  handleWahaWebhook,
  handleFonnteWebhook,
} from "../controllers/whatsappWebhookController.ts";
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
  listAdminTechnicians,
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
  listInventory,
  createInventory,
  updateInventory,
  deleteInventory,
  listSchedules,
  createSchedule,
  updateSchedule,
  updateScheduleStatus,
  addScheduleProgress,
  getScheduleTimeline,
  deleteSchedule,
  checkoutPos,
  updatePosTransactionStatus,
  deletePosTransaction,
  listMembers,
  createMember,
  deleteMember,
  listExpenses,
  createExpense,
  deleteExpense,
  listHistory,
  getDashboardOverview,
  getAiInsights,
  getBusinessAnalyticsSummary,
  loginShopUser,
  shopAiAssistant,
} from "../controllers/internalShopController.ts";
import { requireAdminAuth, requireFounderRole } from "../middleware/auth.ts";
import { requireInternalKey } from "../middleware/internalAuth.ts";
import {
  rateLimitAdminLogin,
  rateLimitShopAi,
  rateLimitWebchat,
} from "../middleware/rateLimit.ts";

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

// 3. Publik: Webchat & Webhook WhatsApp (Meta, WAHA, Fonnte)
apiRouter.post("/chat/message", rateLimitWebchat, handleChatMessage);
apiRouter.get("/chat/messages/:sessionId", getChatMessages);
apiRouter.get("/webhooks/whatsapp", verifyMetaWebhook);
apiRouter.post("/webhooks/whatsapp", handleMetaWebhook);
apiRouter.post("/webhooks/waha", handleWahaWebhook);
apiRouter.post("/webhooks/fonnte", handleFonnteWebhook);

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

// 7. Publik: Profil Teknisi Terdaftar (disanitasi tanpa email/HP pribadi)
apiRouter.get("/technicians", listTechnicians);
apiRouter.get("/technicians/:id", getTechnician);

// 8. Publik / Sesi: Autentikasi Admin
apiRouter.post("/auth/admin/login", rateLimitAdminLogin, loginAdmin);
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
apiRouter.get("/admin/technicians", requireAdminAuth, listAdminTechnicians);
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

// 13. Terproteksi Keras: Internal AI Service Tools
apiRouter.get("/internal/services/:serviceNumber", requireInternalKey, internalLookupService);
apiRouter.post("/internal/handoff/request", requireInternalKey, internalTriggerHandoff);
apiRouter.get("/internal/availability", requireInternalKey, internalSearchAvailability);
apiRouter.post("/internal/bookings", requireInternalKey, createBooking);
apiRouter.get("/internal/faq", requireInternalKey, internalGetFaqs);

// 15. Modul Toko Internal Codeva (Dilindungi Autentikasi JWT & Role Founder untuk Finansial)
apiRouter.post("/shop/auth/login", loginShopUser);

apiRouter.get("/shop/inventory", requireAdminAuth, listInventory);
apiRouter.post("/shop/inventory", requireAdminAuth, createInventory);
apiRouter.put("/shop/inventory/:id", requireAdminAuth, updateInventory);
apiRouter.delete("/shop/inventory/:id", requireAdminAuth, deleteInventory);

apiRouter.get("/shop/schedules", requireAdminAuth, listSchedules);
apiRouter.post("/shop/schedules", requireAdminAuth, createSchedule);
apiRouter.put("/shop/schedules/:id", requireAdminAuth, updateSchedule);
apiRouter.post("/shop/schedules/:id/status", requireAdminAuth, updateScheduleStatus);
apiRouter.post("/shop/schedules/:id/progress", requireAdminAuth, addScheduleProgress);
apiRouter.get("/shop/schedules/:id/timeline", requireAdminAuth, getScheduleTimeline);
apiRouter.delete("/shop/schedules/:id", requireAdminAuth, deleteSchedule);

apiRouter.post("/shop/pos/checkout", requireAdminAuth, checkoutPos);
apiRouter.patch("/shop/pos/:id/status", requireAdminAuth, updatePosTransactionStatus);
apiRouter.delete("/shop/pos/:id", requireAdminAuth, deletePosTransaction);

apiRouter.get("/shop/members", requireAdminAuth, listMembers);
apiRouter.post("/shop/members", requireAdminAuth, createMember);
apiRouter.delete("/shop/members/:id", requireAdminAuth, deleteMember);

apiRouter.get("/shop/expenses", requireAdminAuth, requireFounderRole, listExpenses);
apiRouter.post("/shop/expenses", requireAdminAuth, requireFounderRole, createExpense);
apiRouter.delete("/shop/expenses/:id", requireAdminAuth, requireFounderRole, deleteExpense);

apiRouter.get("/shop/history", requireAdminAuth, listHistory);

apiRouter.get("/shop/analytics/overview", requireAdminAuth, getDashboardOverview);
apiRouter.get("/shop/analytics/insights", requireAdminAuth, getAiInsights);
apiRouter.get("/shop/analytics/business-summary", requireAdminAuth, getBusinessAnalyticsSummary);

apiRouter.post("/shop/ai/chat", requireAdminAuth, rateLimitShopAi, shopAiAssistant);
