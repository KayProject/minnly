import { requireGiver, HttpError } from "@/lib/server/auth";
import { json, route } from "@/lib/server/http";
import { limit } from "@/lib/server/guard";
import { parseRequest } from "@/lib/gifts/parse";

export const runtime = "nodejs";
const MAX_BYTES = 4 * 1024 * 1024;

// A short recording in, the words heard and the gift read from them out. The recording is not stored.
export const POST = route(async (req: Request) => {
  const g = await requireGiver();
  await limit(`voice:${g.id}`, 30, 3600);
  const key = process.env.GROQ_API_KEY;
  if (!key) throw new HttpError(503, "no_voice");
  const form = await req.formData().catch(() => null);
  const audio = form?.get("audio");
  if (!(audio instanceof Blob) || audio.size === 0) throw new HttpError(400, "no_audio");
  if (audio.size > MAX_BYTES) throw new HttpError(413, "too_long");
  const ext = /mp4|m4a|aac/.test(audio.type) ? "m4a" : /ogg/.test(audio.type) ? "ogg" : "webm";
  const up = new FormData();
  up.append("file", audio, `speech.${ext}`);
  up.append("model", "whisper-large-v3-turbo");
  up.append("temperature", "0");
  up.append("prompt", "A money gift: who it is for, how many dollars, which day, and a short message.");
  const res = await fetch("https://api.groq.com/openai/v1/audio/transcriptions", { method: "POST", headers: { authorization: `Bearer ${key}` }, body: up });
  if (!res.ok) throw new HttpError(503, "no_voice");
  const heard = String((await res.json()).text ?? "").trim();
  if (!heard) throw new HttpError(422, "nothing_heard");
  return json({ heard, parsed: await parseRequest(heard.slice(0, 500)) });
});
