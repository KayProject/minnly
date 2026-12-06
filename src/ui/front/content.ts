// Landing page words.
import type { Asset } from "../parts/AssetMark";

export const HERO = "Never forget to send a gift again.";
export const SUB = "Tell Minnly who you want to send a gift to, how much you want to give and when they should receive it. Minnly takes care of preparing the gift on the day, so you don't have to remember to send it yourself. The person receiving it gets to decide what the money becomes.";

/** The one screen the hero phone shows. */
export const HERO_SCREEN = "choose";
export const HERO_NOTE = "$20 from Mum, ready to open";

export const STRIP_CAPTION = "What a Minnly gift can become";
export const STRIP: { name: string; asset: Asset }[] = [
  { name: "Naira", asset: { flag: "cNGN" } },
  { name: "Rupiah", asset: { flag: "IDRX" } },
  { name: "Real", asset: { flag: "wBRL" } },
  { name: "Argentine peso", asset: { flag: "wARS" } },
  { name: "Colombian peso", asset: { flag: "wCOP" } },
  { name: "Mexican peso", asset: { flag: "wMXN" } },
  { name: "Gold", asset: { gold: true } },
  { name: "Dollars", asset: { flag: "USD" } },
  { name: "USDT", asset: { token: "USDT" } },
  { name: "USDC", asset: { token: "USDC" } },
  { name: "Pass it on", asset: { gift: true } },
];

export const ABOUT = {
  line: "Sending someone a gift shouldn't depend on remembering the date.",
  body: "There are birthdays, weddings, graduations and other occasions throughout the year. You can tell Minnly about them in advance, and it will prepare each gift when the day arrives, along with your personal message. All you have to do is share the gift link with the recipient.",
  note: "If a gift isn't opened within 60 days, the full amount returns to your budget. Minnly also covers the network fees.",
  tag: "Free while we launch",
};

export const STEPS = {
  title: "How it works",
  cards: [
    { word: "Set up your budget", line: "Add money to your budget and decide how much Minnly can spend each month. You stay in control of how much it can send.", screen: "home" },
    { word: "Tell Minnly who and when", line: "Give Minnly the recipient's name, the amount you want to send and the date. You can do this in plain language, just as you would tell a personal assistant.", screen: "write" },
    { word: "Minnly prepares the gift", line: "When the date arrives, Minnly uses your authorised budget to prepare the gift and create a link with your message. Share the link with the person you're gifting.", screen: "check" },
    { word: "They decide what to receive", line: "When they open the link, they can choose their local currency, gold, dollars or crypto. They can also pass the gift on to someone else.", screen: "choose" },
  ],
} as const;

export const CLOSING = {
  title: "Let Minnly take care of your next gift.",
  line: "Set up your budget, tell Minnly who you're gifting and when. It will take care of the rest.",
  cta: "Get started",
};

/** The wall of people and numbers that closes the page. People are illustrative: who a gift goes to, not customers. */
export const WALL = {
  title: "For the people and occasions you don't want to forget.",
  line: "Birthdays, weddings, graduations and new babies. Whether you're sending a gift from Lagos to Jakarta or Mexico City, Minnly helps you prepare it for the day you choose. Sending is free while we launch.",
  columns: [
    [{ person: "Tolu", tag: "Birthday", photo: "tolu", tint: "red" }],
    [{ big: "11", small: "Ways a gift can become", tint: "red" }, { person: "Sari", tag: "Graduation", photo: "sari", tint: "ground" }],
    [{ person: "Lucas", tag: "Birthday", photo: "lucas", tint: "night" }],
    [{ big: "$0", small: "Network fees. Minnly pays them", tint: "night" }, { person: "Emeka", tag: "New job", photo: "emeka", tint: "ground" }],
    [{ person: "Mariana", tag: "New baby", photo: "mariana", tint: "red" }],
    [{ big: "60", small: "Days to open it, or it comes back to you", tint: "ground" }, { big: "$1", small: "To set up, once", tint: "red" }],
    [{ person: "Ada and Kunle", tag: "Wedding", photo: "ada", tint: "night" }],
  ],
} as const;
