import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { PREVIEW } from "@/lib/preview";
import "./screens.css";

export const metadata: Metadata = { title: "Every screen", robots: { index: false, follow: false } };

const GIFT = "/g/0x" + "aa".repeat(32);
const KEY = "#59c6995e998f97a5a0044966f0945389dc9e86dae88c7a8412f4603b6b78690d";
const gift = (at?: string) => GIFT + (at ? `?at=${at}` : "") + KEY;

const GROUPS: [string, [string, string][]][] = [
  ["Starting a budget", [
    ["/start", "Tour"],
    ["/start?at=passkey", "Passkey"],
    ["/start?at=fund&empty", "Add money, waiting for the first $2"],
    ["/start?at=fund", "Add money, money arrived"],
    ["/start?at=rules", "Monthly limit"],
    ["/start?at=confirm", "Check and confirm"],
    ["/start?at=notify", "Turn on notifications"],
    ["/start?at=done", "Your budget is ready"],
  ]],
  ["Your gifts", [
    ["/app?signedout", "Signed out"],
    ["/app", "Home"],
    ["/app?at=empty", "Home, no gifts yet"],
    ["/app?at=updates", "Updates (the bell)"],
    ["/app?at=gifts", "All gifts sheet"],
    ["/app?at=add", "Add money sheet"],
    ["/app?at=budget", "Your budget sheet"],
    ["/app?at=amount", "New gift from a face: keypad"],
    ["/app?at=write", "New gift: who and when"],
    ["/app?at=check", "New gift: check it, hold to save"],
  ]],
  ["Alerts and outcomes", [
    ["/app?at=alert-send", "Alert: send now?"],
    ["/app?at=alert-off", "Alert: switch Minnly off?"],
    ["/app?at=saved", "Success: gift saved"],
    ["/app?at=sent", "Success: gift sent"],
    ["/app?at=failed", "Failure: not sent"],
    ["/app?at=off", "Minnly switched off"],
    [gift("received"), "Receiver: it's yours"],
    [gift("passlink"), "Receiver: passed on, new link"],
    [gift("returned"), "Receiver: went back to the sender"],
    [gift("passed"), "Receiver: already passed on"],
    [gift("sending"), "Receiver: still on its way"],
    [gift("error"), "Receiver: gift won't open"],
    [GIFT, "Receiver: link missing its key"],
  ]],
  ["Receiving a gift", [
    [gift(), "Opened link"],
    [gift("choose"), "Choose what it becomes"],
    [gift("currency"), "My own money"],
    [gift("gold"), "Gold"],
    [gift("dollars"), "Dollars"],
    [gift("crypto"), "Crypto"],
    [gift("pass"), "Pass it on"],
    [gift("confirm"), "Hold to send"],
  ]],
  ["Reading pages", [
    ["/agent", "The agent"],
    ["/terms", "Terms"],
    ["/privacy", "Privacy"],
    ["/cookies", "Cookies"],
  ]],
];

/** Dev server only: a link to every app screen, numbered so each can be named in feedback. */
export default function Screens() {
  if (!PREVIEW) notFound();
  let n = 0;
  return (
    <main className="sc">
      <h1>Every screen</h1>
      <p>Preview mode: sample data stands in for wallets and the contract. Each link opens the live screen.</p>
      {GROUPS.map(([title, items]) => (
        <section key={title}>
          <h2>{title}</h2>
          <ol>
            {items.map(([href, label]) => (
              <li key={href}>
                <a href={href}><b>{++n}</b>{label}</a>
              </li>
            ))}
          </ol>
        </section>
      ))}
    </main>
  );
}
