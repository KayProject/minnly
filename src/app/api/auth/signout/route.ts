import { signOut } from "@/lib/server/auth";
import { json, route } from "@/lib/server/http";

export const POST = route(async () => {
  await signOut();
  return json({ ok: true });
});
