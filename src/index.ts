import "dotenv/config";
import express from "express";
import cors from "cors";
import helmet from "helmet";
import { ZodError } from "zod";
import { env } from "./env.js";
import authRouter from "./routes/auth.js";
import propertiesRouter from "./routes/properties.js";
import adminPropertiesRouter from "./routes/admin-properties.js";
import adminMessagesRouter from "./routes/admin-messages.js";
import uploadsRouter from "./routes/uploads.js";
import contactRouter from "./routes/contact.js";
import { adminRequired, authRequired } from "./auth.js";

const app = express();

app.set("trust proxy", 1);

type RateLimitOptions = {
  windowMs: number;
  max: number;
  message: { error: string };
};

function createRateLimiter({ windowMs, max, message }: RateLimitOptions) {
  const hits = new Map<string, { count: number; resetAt: number }>();

  return (req: express.Request, res: express.Response, next: express.NextFunction) => {
    const ip = req.ip || req.socket.remoteAddress || "unknown";
    const key = ip;
    const now = Date.now();

    const existing = hits.get(key);

    if (!existing || existing.resetAt <= now) {
      hits.set(key, { count: 1, resetAt: now + windowMs });
      res.setHeader("RateLimit-Limit", String(max));
      res.setHeader("RateLimit-Remaining", String(max - 1));
      res.setHeader("RateLimit-Reset", String(Math.ceil((now + windowMs) / 1000)));
      return next();
    }

    if (existing.count >= max) {
      const retryAfter = Math.max(1, Math.ceil((existing.resetAt - now) / 1000));
      res.setHeader("Retry-After", String(retryAfter));
      return res.status(429).json(message);
    }

    existing.count += 1;
    hits.set(key, existing);

    res.setHeader("RateLimit-Limit", String(max));
    res.setHeader("RateLimit-Remaining", String(Math.max(0, max - existing.count)));
    res.setHeader("RateLimit-Reset", String(Math.ceil(existing.resetAt / 1000)));

    return next();
  };
}

const apiLimiter = createRateLimiter({
  windowMs: 15 * 60 * 1000,
  max: 600,
  message: { error: "Too many requests, please try again later." },
});

const authLimiter = createRateLimiter({
  windowMs: 15 * 60 * 1000,
  max: 25,
  message: { error: "Too many attempts, please try again later." },
});

const contactLimiter = createRateLimiter({
  windowMs: 10 * 60 * 1000,
  max: 10,
  message: { error: "Too many messages, please try again later." },
});

app.use(helmet());
app.use(
  cors({
    origin: env.CORS_ORIGIN ?? "http://localhost:5173",
    credentials: true,
  }),
);
app.use(express.json({ limit: "1mb" }));

app.use("/api", apiLimiter);

app.get("/api/health", (_req, res) => {
  res.json({ ok: true });
});

app.use("/api/auth", authLimiter, authRouter);
app.use("/api/properties", propertiesRouter);
app.use("/api/contact", contactLimiter, contactRouter);

app.use("/api/admin/properties", authRequired, adminRequired, adminPropertiesRouter);
app.use("/api/admin/messages", authRequired, adminRequired, adminMessagesRouter);
app.use("/api/uploads", authRequired, adminRequired, uploadsRouter);

app.use((_req, res) => {
  res.status(404).json({ error: "Not found" });
});

// eslint-disable-next-line @typescript-eslint/no-unused-vars
app.use((err: unknown, _req: express.Request, res: express.Response, _next: express.NextFunction) => {
  if (err instanceof ZodError) {
    const first = err.issues[0];
    return res.status(400).json({ error: first?.message ?? "Invalid request" });
  }

  if (err instanceof Error) {
    if (err.message === "Only image uploads are allowed") {
      return res.status(400).json({ error: err.message });
    }
  }

  console.error(err);
  return res.status(500).json({ error: "Internal server error" });
});

app.listen(env.PORT, () => {
  console.log(`API running on http://localhost:${env.PORT}`);
});
