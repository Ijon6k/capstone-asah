import type { Request, Response, NextFunction } from "express";
import { query } from "../config/database.ts";
import { faqCreateSchema, faqUpdateSchema } from "../validators/index.ts";

export async function listFaqs(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    const { category, search, includeInactive } = req.query;
    let sql = `
      SELECT id, category, question, answer, is_active, display_order, created_at, updated_at
      FROM faqs
      WHERE 1=1
    `;
    const params: any[] = [];
    let idx = 1;

    if (includeInactive !== "true") {
      sql += ` AND is_active = TRUE`;
    }
    if (category) {
      sql += ` AND category = $${idx++}`;
      params.push(category);
    }
    if (search) {
      sql += ` AND (question ILIKE $${idx} OR answer ILIKE $${idx} OR category ILIKE $${idx})`;
      params.push(`%${search}%`);
      idx++;
    }

    sql += ` ORDER BY display_order ASC, created_at ASC`;
    const rows = await query(sql, params);

    // Dapatkan juga daftar kategori unik untuk kemudahan tab filtering di frontend
    const catRows = await query(
      `SELECT DISTINCT category FROM faqs WHERE is_active = TRUE ORDER BY category ASC`
    );
    const categories = catRows.map((r: any) => r.category);

    res.json({
      success: true,
      data: {
        categories,
        faqs: rows,
      },
    });
  } catch (error) {
    next(error);
  }
}

export async function createFaq(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    const validated = faqCreateSchema.parse(req.body);
    const rows = await query(
      `INSERT INTO faqs (category, question, answer, is_active, display_order)
       VALUES ($1, $2, $3, $4, $5)
       RETURNING *`,
      [validated.category, validated.question, validated.answer, validated.isActive, validated.displayOrder]
    );
    res.status(201).json({ success: true, message: "Pertanyaan FAQ berhasil dibuat.", data: rows[0] });
  } catch (error) {
    next(error);
  }
}

export async function updateFaq(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    const { id } = req.params;
    const validated = faqUpdateSchema.parse(req.body);

    const existing = await query(`SELECT id FROM faqs WHERE id = $1`, [id]);
    if (existing.length === 0) {
      res.status(404).json({ success: false, message: "FAQ tidak ditemukan." });
      return;
    }

    const updates: string[] = [];
    const values: any[] = [];
    let idx = 1;

    if (validated.category !== undefined) {
      updates.push(`category = $${idx++}`);
      values.push(validated.category);
    }
    if (validated.question !== undefined) {
      updates.push(`question = $${idx++}`);
      values.push(validated.question);
    }
    if (validated.answer !== undefined) {
      updates.push(`answer = $${idx++}`);
      values.push(validated.answer);
    }
    if (validated.isActive !== undefined) {
      updates.push(`is_active = $${idx++}`);
      values.push(validated.isActive);
    }
    if (validated.displayOrder !== undefined) {
      updates.push(`display_order = $${idx++}`);
      values.push(validated.displayOrder);
    }

    if (updates.length === 0) {
      res.json({ success: true, message: "Tidak ada data yang diubah." });
      return;
    }

    updates.push(`updated_at = NOW()`);
    values.push(id);
    const sql = `UPDATE faqs SET ${updates.join(", ")} WHERE id = $${idx} RETURNING *`;
    const rows = await query(sql, values);
    res.json({ success: true, message: "FAQ berhasil diperbarui.", data: rows[0] });
  } catch (error) {
    next(error);
  }
}

export async function deleteFaq(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    const { id } = req.params;
    await query(`DELETE FROM faqs WHERE id = $1`, [id]);
    res.json({ success: true, message: "FAQ berhasil dihapus." });
  } catch (error) {
    next(error);
  }
}
