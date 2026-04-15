import { Router, type NextFunction, type Request, type Response } from "express";
import { z } from "zod";
import { query } from "../db.js";

const router = Router();

function asyncHandler(fn: (req: Request, res: Response, next: NextFunction) => Promise<unknown>) {
  return (req: Request, res: Response, next: NextFunction) => {
    Promise.resolve(fn(req, res, next)).catch(next);
  };
}

function mapCreatedAt(value: unknown) {
  if (typeof value === "string") return value;
  if (value instanceof Date) return value.toISOString();
  return new Date().toISOString();
}

const listQuerySchema = z.object({
  page: z.coerce.number().int().min(1).optional(),
  pageSize: z.coerce.number().int().min(1).max(100).optional(),
  type: z.enum(["contact_us", "agent_inquiry"]).optional(),
  q: z.string().trim().min(1).max(200).optional(),
});

type MessageRow = {
  id: string;
  type: "contact_us" | "agent_inquiry";
  property_id: string | null;
  property_title: string | null;
  agent_email: string | null;
  name: string;
  email: string;
  phone: string | null;
  subject: string | null;
  message: string;
  ip: string | null;
  user_agent: string | null;
  created_at: unknown;
};

router.get(
  "/",
  asyncHandler(async (req, res) => {
    const parsed = listQuerySchema.parse(req.query);

    const page = parsed.page ?? 1;
    const pageSize = parsed.pageSize ?? 20;

    const where: string[] = [];
    const values: unknown[] = [];

    if (parsed.type) {
      values.push(parsed.type);
      where.push(`m.type = $${values.length}`);
    }

    if (parsed.q) {
      const needle = `%${parsed.q}%`;
      values.push(needle);
      const idx = values.length;
      where.push(
        `(m.name ilike $${idx} or m.email ilike $${idx} or coalesce(m.subject, '') ilike $${idx} or m.message ilike $${idx})`,
      );
    }

    const whereSql = where.length > 0 ? `where ${where.join(" and ")}` : "";

    const countRes = await query<{ total: string }>(
      `select count(*) as total from contact_messages m ${whereSql}`,
      values,
    );

    const total = Number(countRes.rows[0]?.total ?? 0);

    const offset = (page - 1) * pageSize;

    const listValues = [...values, pageSize, offset];

    const { rows } = await query<MessageRow>(
      `select m.*, p.title as property_title
       from contact_messages m
       left join properties p on p.id = m.property_id
       ${whereSql}
       order by m.created_at desc
       limit $${values.length + 1} offset $${values.length + 2}`,
      listValues,
    );

    const messages = rows.map((row) => ({
      id: row.id,
      type: row.type,
      propertyId: row.property_id,
      propertyTitle: row.property_title,
      agentEmail: row.agent_email,
      name: row.name,
      email: row.email,
      phone: row.phone,
      subject: row.subject,
      message: row.message,
      ip: row.ip,
      userAgent: row.user_agent,
      createdAt: mapCreatedAt(row.created_at),
    }));

    return res.json({ messages, page, pageSize, total });
  }),
);

export default router;
