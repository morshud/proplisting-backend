import jwt from "jsonwebtoken";
import type { NextFunction, Request, Response } from "express";
import { env } from "./env.js";
import { query } from "./db.js";

export type AuthUser = {
  id: string;
  email: string;
  name: string;
  role: "admin" | "user";
};

declare global {
  // eslint-disable-next-line @typescript-eslint/no-namespace
  namespace Express {
    interface Request {
      user?: AuthUser;
    }
  }
}

function getBearerToken(req: Request) {
  const header = req.header("authorization");
  if (!header) return null;
  const [type, token] = header.split(" ");
  if (type !== "Bearer" || !token) return null;
  return token;
}

export function signAuthToken(userId: string) {
  return jwt.sign({ sub: userId }, env.JWT_SECRET, { expiresIn: "7d" });
}

export async function authRequired(req: Request, res: Response, next: NextFunction) {
  const token = getBearerToken(req);
  if (!token) return res.status(401).json({ error: "Unauthorized" });

  try {
    const payload = jwt.verify(token, env.JWT_SECRET) as { sub?: unknown };
    const userId = payload?.sub;
    if (typeof userId !== "string" || !userId) {
      return res.status(401).json({ error: "Unauthorized" });
    }

    const { rows } = await query<{
      id: string;
      email: string;
      name: string;
      role: "admin" | "user";
    }>("select id, email, name, role from users where id = $1", [userId]);

    const user = rows[0];
    if (!user) return res.status(401).json({ error: "Unauthorized" });

    req.user = user;
    return next();
  } catch {
    return res.status(401).json({ error: "Unauthorized" });
  }
}

export function adminRequired(req: Request, res: Response, next: NextFunction) {
  if (!req.user) return res.status(401).json({ error: "Unauthorized" });
  if (req.user.role !== "admin") return res.status(403).json({ error: "Forbidden" });
  return next();
}
