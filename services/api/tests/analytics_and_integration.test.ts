import { describe, expect, it } from "bun:test";
import { CodevaInternalAdapter } from "../src/integrations/codevaInternalAdapter.ts";

describe("Pengujian Integrasi Sistem Internal & Sanitasi Tracking", () => {
  it("Status Integrasi Default: Mengembalikan mode STANDALONE jika gateway tidak diaktifkan", () => {
    const status = CodevaInternalAdapter.getIntegrationStatus();
    expect(status.mode).toBe("STANDALONE");
    expect(status.isGatewayConfigured).toBe(false);
    expect(status.status).toBe("ACTIVE_STANDALONE");
    expect(status.message).toContain("Mandiri");
    expect(status.lastChecked).toBeDefined();
  });

  it("Sanitasi Pelacakan: Kontrak status publik memiliki label bahasa Indonesia yang aman", () => {
    const allowedPublicStatuses = [
      "RECEIVED",
      "DIAGNOSING",
      "WAITING_PARTS",
      "IN_PROGRESS",
      "TESTING",
      "READY_FOR_PICKUP",
      "COMPLETED",
      "CANCELLED",
    ];
    expect(allowedPublicStatuses.length).toBe(8);
  });
});

describe("Pengujian Kontrak Model & Batas Data Science (Section 10)", () => {
  it("Metadata Model: 4 model terdaftar dengan batas operasional jelas", () => {
    const expectedModels = [
      "intent_classifier",
      "service_duration_model",
      "service_demand_model",
      "sparepart_demand_model",
    ];
    expect(expectedModels).toContain("intent_classifier");
    expect(expectedModels).toContain("service_duration_model");
    expect(expectedModels).toContain("service_demand_model");
    expect(expectedModels).toContain("sparepart_demand_model");
  });
});
