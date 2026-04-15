import cloudinaryPkg from "cloudinary";
import { Readable } from "node:stream";
import { env, isCloudinaryConfigured } from "./env.js";

const cloudinary = cloudinaryPkg.v2;

if (isCloudinaryConfigured) {
  cloudinary.config({
    cloud_name: env.CLOUDINARY_CLOUD_NAME,
    api_key: env.CLOUDINARY_API_KEY,
    api_secret: env.CLOUDINARY_API_SECRET,
    secure: true,
  });
}

export async function uploadImageBuffer(buffer: Buffer) {
  if (!isCloudinaryConfigured) {
    throw new Error("Cloudinary is not configured");
  }

  return new Promise<string>((resolve, reject) => {
    const uploadStream = cloudinary.uploader.upload_stream(
      {
        folder: "proplisting",
        resource_type: "image",
      },
      (error, result) => {
        if (error) return reject(error);
        const url = result?.secure_url;
        if (!url) return reject(new Error("Upload failed"));
        resolve(url);
      },
    );

    Readable.from([buffer]).pipe(uploadStream);
  });
}
