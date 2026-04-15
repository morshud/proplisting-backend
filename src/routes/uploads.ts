import { Router, type NextFunction, type Request, type Response } from "express";
import multer from "multer";
import { isCloudinaryConfigured } from "../env.js";
import { uploadImageBuffer } from "../cloudinary.js";

const router = Router();

function asyncHandler(fn: (req: Request, res: Response, next: NextFunction) => Promise<unknown>) {
  return (req: Request, res: Response, next: NextFunction) => {
    Promise.resolve(fn(req, res, next)).catch(next);
  };
}

const upload = multer({
  storage: multer.memoryStorage(),
  limits: {
    files: 10,
    fileSize: 10 * 1024 * 1024, // 10MB
  },
  fileFilter: (_req, file, cb) => {
    if (file.mimetype.startsWith("image/")) return cb(null, true);
    return cb(new Error("Only image uploads are allowed"));
  },
});

router.post(
  "/images",
  upload.array("files", 10),
  asyncHandler(async (req, res) => {
    if (!isCloudinaryConfigured) {
      return res.status(500).json({ error: "Cloudinary is not configured" });
    }

    const files = req.files as Express.Multer.File[] | undefined;
    if (!files || files.length === 0) {
      return res.status(400).json({ error: "No files uploaded" });
    }

    const urls = await Promise.all(files.map((f) => uploadImageBuffer(f.buffer)));
    return res.json({ urls });
  }),
);

export default router;
