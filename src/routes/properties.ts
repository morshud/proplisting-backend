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
  if (typeof value === "string") return value.slice(0, 10);
  if (value instanceof Date) return value.toISOString().slice(0, 10);
  return new Date().toISOString().slice(0, 10);
}

function mapProperty(row: any) {
  return {
    id: row.id,
    title: row.title,
    description: row.description,
    price: row.price,
    location: row.location,
    address: row.address,
    city: row.city,
    state: row.state,
    zipCode: row.zip_code,
    propertyType: row.property_type,
    bedrooms: row.bedrooms,
    bathrooms: row.bathrooms,
    sqft: row.sqft,
    yearBuilt: row.year_built,
    amenities: row.amenities ?? [],
    images: row.images ?? [],
    agent: row.agent,
    isActive: row.is_active,
    isFeatured: row.is_featured,
    createdAt: mapCreatedAt(row.created_at),
  };
}

const listQuerySchema = z.object({
  page: z.coerce.number().int().min(1).optional(),
  pageSize: z.coerce.number().int().min(1).max(100).optional(),
  search: z.string().trim().min(1).max(200).optional(),
  type: z.enum(["house", "apartment", "condo", "townhouse", "land"]).optional(),
  price: z.string().trim().min(1).max(50).optional(),
});

function parsePriceRange(range: string): { min: number; max: number } | null {
  const parts = range.split("-");
  if (parts.length !== 2) return null;
  const min = Number(parts[0]);
  const max = Number(parts[1]);
  if (!Number.isFinite(min) || !Number.isFinite(max)) return null;
  if (min < 0 || max < 0 || min > max) return null;
  return { min, max };
}

router.get(
  "/",
  asyncHandler(async (req, res) => {
    if (Object.keys(req.query).length === 0) {
      const { rows } = await query(
        "select * from properties where is_active = true order by created_at desc",
      );
      return res.json({ properties: rows.map(mapProperty) });
    }

    const parsed = listQuerySchema.parse(req.query);

    const page = parsed.page ?? 1;
    const pageSize = parsed.pageSize ?? 10;

    const where: string[] = ["is_active = true"];
    const values: unknown[] = [];

    if (parsed.search) {
      values.push(`%${parsed.search}%`);
      const idx = values.length;
      where.push(
        `(title ilike $${idx} or location ilike $${idx} or address ilike $${idx} or city ilike $${idx} or state ilike $${idx})`,
      );
    }

    if (parsed.type) {
      values.push(parsed.type);
      where.push(`property_type = $${values.length}`);
    }

    if (parsed.price) {
      const range = parsePriceRange(parsed.price);
      if (!range) return res.status(400).json({ error: "Invalid price range" });

      values.push(range.min);
      where.push(`price >= $${values.length}`);

      values.push(range.max);
      where.push(`price <= $${values.length}`);
    }

    const whereSql = `where ${where.join(" and ")}`;

    const countRes = await query<{ total: string }>(
      `select count(*) as total from properties ${whereSql}`,
      values,
    );

    const total = Number(countRes.rows[0]?.total ?? 0);

    const offset = (page - 1) * pageSize;

    const listValues = [...values, pageSize, offset];

    const { rows } = await query(
      `select * from properties ${whereSql} order by created_at desc limit $${values.length + 1} offset $${values.length + 2}`,
      listValues,
    );

    return res.json({ properties: rows.map(mapProperty), page, pageSize, total });
  }),
);

router.get(
  "/:id",
  asyncHandler(async (req, res) => {
    const { id } = req.params;
    const { rows } = await query(
      "select * from properties where id = $1 and is_active = true",
      [id],
    );
    const row = rows[0];
    if (!row) return res.status(404).json({ error: "Not found" });
    return res.json({ property: mapProperty(row) });
  }),
);

export { mapProperty };
export default router;
