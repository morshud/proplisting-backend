import { Router, type NextFunction, type Request, type Response } from "express";
import { randomUUID } from "node:crypto";
import { z } from "zod";
import { query } from "../db.js";

const router = Router();

function asyncHandler(fn: (req: Request, res: Response, next: NextFunction) => Promise<unknown>) {
  return (req: Request, res: Response, next: NextFunction) => {
    Promise.resolve(fn(req, res, next)).catch(next);
  };
}

const baseMessageSchema = z.object({
  name: z.string().trim().min(1).max(120),
  email: z.string().trim().email().max(320),
  phone: z.string().trim().max(50).optional(),
  message: z.string().trim().min(1).max(5000),
  // Honeypot field (should stay empty). Bots often fill every field.
  company: z.string().trim().max(200).optional(),
});

const contactUsSchema = baseMessageSchema.extend({
  subject: z.string().trim().min(1).max(200),
});

router.post(
  "/",
  asyncHandler(async (req, res) => {
    const data = contactUsSchema.parse(req.body);

    if (data.company && data.company.length > 0) {
      return res.status(204).send();
    }

    const id = randomUUID();

    await query(
      "insert into contact_messages (id, type, property_id, agent_email, name, email, phone, subject, message, ip, user_agent) values ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11)",
      [
        id,
        "contact_us",
        null,
        null,
        data.name,
        data.email.toLowerCase(),
        data.phone ?? null,
        data.subject,
        data.message,
        req.ip ?? null,
        req.get("user-agent") ?? null,
      ],
    );

    return res.status(204).send();
  }),
);

const agentInquirySchema = baseMessageSchema.extend({
  propertyId: z.string().uuid(),
});

router.post(
  "/agent",
  asyncHandler(async (req, res) => {
    const data = agentInquirySchema.parse(req.body);

    if (data.company && data.company.length > 0) {
      return res.status(204).send();
    }

    const propertyRes = await query<{ agent: unknown }>(
      "select agent from properties where id = $1 and is_active = true",
      [data.propertyId],
    );

    const property = propertyRes.rows[0];
    if (!property) {
      return res.status(404).json({ error: "Property not found" });
    }

    const agent = property.agent as Record<string, unknown> | null;
    const agentEmail = typeof agent?.email === "string" ? agent.email : null;

    const id = randomUUID();

    await query(
      "insert into contact_messages (id, type, property_id, agent_email, name, email, phone, subject, message, ip, user_agent) values ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11)",
      [
        id,
        "agent_inquiry",
        data.propertyId,
        agentEmail,
        data.name,
        data.email.toLowerCase(),
        data.phone ?? null,
        null,
        data.message,
        req.ip ?? null,
        req.get("user-agent") ?? null,
      ],
    );

    return res.status(204).send();
  }),
);

export default router;
