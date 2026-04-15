import { Router, type NextFunction, type Request, type Response } from "express";
import { randomUUID } from "node:crypto";
import { z } from "zod";
import { query } from "../db.js";
import { mapProperty } from "./properties.js";

const router = Router();

function asyncHandler(fn: (req: Request, res: Response, next: NextFunction) => Promise<unknown>) {
  return (req: Request, res: Response, next: NextFunction) => {
    Promise.resolve(fn(req, res, next)).catch(next);
  };
}

const agentSchema = z.object({
  name: z.string().trim().min(1).max(120),
  email: z.string().trim().email().max(320),
  phone: z.string().trim().min(1).max(50),
  photo: z.string().trim().url().max(2000),
});

const createPropertySchema = z.object({
  title: z.string().trim().min(1).max(200),
  description: z.string().trim().min(1).max(5000),
  price: z.number().int().nonnegative(),
  location: z.string().trim().min(1).max(200),
  address: z.string().trim().min(1).max(200),
  city: z.string().trim().min(1).max(120),
  state: z.string().trim().min(1).max(120),
  zipCode: z.string().trim().min(1).max(20),
  propertyType: z.enum(["house", "apartment", "condo", "townhouse", "land"]),
  bedrooms: z.number().int().nonnegative(),
  bathrooms: z.number().int().nonnegative(),
  sqft: z.number().int().nonnegative(),
  yearBuilt: z.number().int().nonnegative(),
  amenities: z.array(z.string().trim().min(1).max(80)).max(100),
  images: z.array(z.string().trim().min(1).max(2000)).min(1).max(20),
  agent: agentSchema,
  isActive: z.boolean(),
  isFeatured: z.boolean(),
});

const updatePropertySchema = createPropertySchema.partial();

router.get(
  "/",
  asyncHandler(async (_req, res) => {
    const { rows } = await query("select * from properties order by created_at desc");
    return res.json({ properties: rows.map(mapProperty) });
  }),
);

router.get(
  "/:id",
  asyncHandler(async (req, res) => {
    const { id } = req.params;
    const { rows } = await query("select * from properties where id = $1", [id]);
    const row = rows[0];
    if (!row) return res.status(404).json({ error: "Not found" });
    return res.json({ property: mapProperty(row) });
  }),
);

router.post(
  "/",
  asyncHandler(async (req, res) => {
    const data = createPropertySchema.parse(req.body);

    const id = randomUUID();

    const sql =
      "insert into properties (id, title, description, price, location, address, city, state, zip_code, property_type, bedrooms, bathrooms, sqft, year_built, amenities, images, agent, is_active, is_featured) values ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15,$16,$17::jsonb,$18,$19) returning *";

    const values = [
      id,
      data.title,
      data.description,
      data.price,
      data.location,
      data.address,
      data.city,
      data.state,
      data.zipCode,
      data.propertyType,
      data.bedrooms,
      data.bathrooms,
      data.sqft,
      data.yearBuilt,
      data.amenities,
      data.images,
      JSON.stringify(data.agent),
      data.isActive,
      data.isFeatured,
    ];

    const { rows } = await query(sql, values);
    return res.status(201).json({ property: mapProperty(rows[0]) });
  }),
);

router.patch(
  "/:id",
  asyncHandler(async (req, res) => {
    const { id } = req.params;
    const data = updatePropertySchema.parse(req.body);

    const entries = Object.entries(data) as Array<[string, unknown]>;
    if (entries.length === 0) {
      return res.status(400).json({ error: "No updates provided" });
    }

    const setParts: string[] = [];
    const values: unknown[] = [];

    const add = (column: string, value: unknown, cast?: "jsonb") => {
      const idx = values.length + 1;
      setParts.push(`${column} = $${idx}${cast ? `::${cast}` : ""}`);
      values.push(value);
    };

    for (const [key, value] of entries) {
      switch (key) {
        case "title":
          add("title", value);
          break;
        case "description":
          add("description", value);
          break;
        case "price":
          add("price", value);
          break;
        case "location":
          add("location", value);
          break;
        case "address":
          add("address", value);
          break;
        case "city":
          add("city", value);
          break;
        case "state":
          add("state", value);
          break;
        case "zipCode":
          add("zip_code", value);
          break;
        case "propertyType":
          add("property_type", value);
          break;
        case "bedrooms":
          add("bedrooms", value);
          break;
        case "bathrooms":
          add("bathrooms", value);
          break;
        case "sqft":
          add("sqft", value);
          break;
        case "yearBuilt":
          add("year_built", value);
          break;
        case "amenities":
          add("amenities", value);
          break;
        case "images":
          add("images", value);
          break;
        case "agent":
          add("agent", JSON.stringify(value), "jsonb");
          break;
        case "isActive":
          add("is_active", value);
          break;
        case "isFeatured":
          add("is_featured", value);
          break;
        default:
          break;
      }
    }

    if (setParts.length === 0) {
      return res.status(400).json({ error: "No valid updates provided" });
    }

    values.push(id);
    const sql = `update properties set ${setParts.join(", ")} where id = $${values.length} returning *`;

    const updated = await query(sql, values);
    const row = updated.rows[0];
    if (!row) return res.status(404).json({ error: "Not found" });

    return res.json({ property: mapProperty(row) });
  }),
);

router.delete(
  "/:id",
  asyncHandler(async (req, res) => {
    const { id } = req.params;
    const result = await query("delete from properties where id = $1", [id]);
    if (!result.rowCount) return res.status(404).json({ error: "Not found" });
    return res.status(204).send();
  }),
);

export default router;
