import type { MetadataRoute } from "next";

export default function sitemap(): MetadataRoute.Sitemap {
  const base = process.env.PUBLIC_ORIGIN ?? "http://localhost:3000";
  return ["", "/start", "/agent", "/terms", "/privacy", "/cookies"].map((p) => ({ url: `${base}${p}`, changeFrequency: "weekly", priority: p === "" ? 1 : 0.5 }));
}
