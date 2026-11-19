import { z } from "zod";

const imageSchema = z.string()
  .max(2_800_000)
  .refine((value) =>
    value === "" ||
    (value.startsWith("/") && !value.startsWith("//")) ||
    /^https?:\/\//i.test(value) ||
    /^data:image\/(?:png|jpeg|webp);base64,/i.test(value),
  "Foto harus berupa URL atau gambar PNG, JPEG, atau WebP.");

export const createMenuSchema = z.object({
  name: z.string().trim().min(2).max(100),
  category: z.string().trim().min(2).max(60),
  price: z.number().int().positive(),
  description: z.string().trim().max(1000).nullable().optional(),
  image: imageSchema.optional(),
  available: z.boolean().optional(),
});

export const updateMenuSchema = createMenuSchema.partial();
