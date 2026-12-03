import { requireGiver } from "@/lib/server/auth";
import { home } from "@/lib/server/home";
import { json, route } from "@/lib/server/http";

export const GET = route(async () => json(await home((await requireGiver()).id)));
