import type { CorsOptions } from "cors";

// Sin una lista configurada no se habilitan solicitudes de otros orígenes.
export function getCorsOptions(value = process.env.CORS_ORIGINS): CorsOptions {
  const origins = [...new Set((value ?? "").split(",").map(origin => origin.trim()).filter(Boolean))];
  for (const origin of origins) {
    let parsed: URL;
    try {
      parsed = new URL(origin);
    } catch {
      throw new Error("CORS_ORIGINS debe contener orígenes HTTP/HTTPS separados por comas");
    }
    if (!["http:", "https:"].includes(parsed.protocol) || parsed.origin !== origin) {
      throw new Error("CORS_ORIGINS debe contener orígenes HTTP/HTTPS sin rutas ni comodines");
    }
  }
  return { origin: origins };
}
