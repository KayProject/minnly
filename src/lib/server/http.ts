import "server-only";
import { connection, NextResponse } from "next/server";
import { HttpError } from "./auth";
import { sameOrigin } from "./guard";

/** JSON with bigints as strings. */
export function json(data: unknown, status = 200) {
  return new NextResponse(JSON.stringify(data, (_k, v) => (typeof v === "bigint" ? v.toString() : v)), {
    status,
    headers: { "content-type": "application/json", "cache-control": "no-store" },
  });
}

/** Wraps a route so known errors answer with their code and unknown ones with 500. */
export function route<A extends unknown[]>(fn: (...a: A) => Promise<Response>) {
  return async (...a: A) => {
    await connection();
    try {
      if (a[0] instanceof Request) await sameOrigin(a[0]);
      return await fn(...a);
    } catch (e) {
      if (e instanceof HttpError) return json({ error: e.code }, e.status);
      console.error(e);
      return json({ error: "server_error" }, 500);
    }
  };
}

export async function body<T>(req: Request): Promise<T> {
  try {
    return (await req.json()) as T;
  } catch {
    throw new HttpError(400, "bad_json");
  }
}
