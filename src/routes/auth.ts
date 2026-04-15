import { Router, type NextFunction, type Request, type Response } from "express";
import bcrypt from "bcryptjs";
import { randomUUID } from "node:crypto";
import { z } from "zod";
import { query } from "../db.js";
import { authRequired, signAuthToken } from "../auth.js";

const router = Router();

function asyncHandler(fn: (req: Request, res: Response, next: NextFunction) => Promise<unknown>) {
  return (req: Request, res: Response, next: NextFunction) => {
    Promise.resolve(fn(req, res, next)).catch(next);
  };
}

const signupSchema = z.object({
  name: z.string().trim().min(1).max(120),
  email: z.string().trim().email().max(320),
  password: z.string().min(8).max(200),
});

const loginSchema = z.object({
  email: z.string().trim().email().max(320),
  password: z.string().min(1).max(200),
});

router.post(
  "/signup",
  asyncHandler(async (req, res) => {
    const { name, email, password } = signupSchema.parse(req.body);
    const normalizedEmail = email.toLowerCase();

    const existing = await query("select 1 from users where email = $1", [normalizedEmail]);
    if (existing.rowCount) {
      return res.status(409).json({ error: "Email already in use" });
    }

    const countRes = await query<{ count: number }>(
      "select count(*)::int as count from users",
    );
    const isFirstUser = (countRes.rows[0]?.count ?? 0) === 0;

    const id = randomUUID();
    const passwordHash = await bcrypt.hash(password, 12);
    const role = isFirstUser ? "admin" : "user";

    const inserted = await query<{
      id: string;
      email: string;
      name: string;
      role: "admin" | "user";
    }>(
      "insert into users (id, email, name, password_hash, role) values ($1, $2, $3, $4, $5) returning id, email, name, role",
      [id, normalizedEmail, name, passwordHash, role],
    );

    const user = inserted.rows[0];
    const token = signAuthToken(user.id);

    return res.status(201).json({ token, user });
  }),
);

router.post(
  "/login",
  asyncHandler(async (req, res) => {
    const { email, password } = loginSchema.parse(req.body);
    const normalizedEmail = email.toLowerCase();

    const result = await query<{
      id: string;
      email: string;
      name: string;
      role: "admin" | "user";
      password_hash: string;
    }>(
      "select id, email, name, role, password_hash from users where email = $1",
      [normalizedEmail],
    );

    const row = result.rows[0];
    if (!row) {
      return res.status(401).json({ error: "Invalid email or password" });
    }

    const ok = await bcrypt.compare(password, row.password_hash);
    if (!ok) {
      return res.status(401).json({ error: "Invalid email or password" });
    }

    const token = signAuthToken(row.id);
    const user = { id: row.id, email: row.email, name: row.name, role: row.role };

    return res.json({ token, user });
  }),
);

router.get(
  "/me",
  authRequired,
  asyncHandler(async (req, res) => {
    return res.json({ user: req.user });
  }),
);

export default router;
