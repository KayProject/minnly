// Landing page words.
import type { Asset } from "../parts/AssetMark";

export const HERO = "The gift is theirs. So is the choice.";
export const SUB = "Set a budget once. Minnly sends every birthday, wedding and Christmas gift on the day, and the person who gets it decides what it becomes.";

/** The gift day the hero phone plays, one real screen per step, with the note that pops beside it. */
export const DAY = [
  { screen: "home", note: "Tolu's birthday is Friday", side: "left" },
  { screen: "write", note: "Said once, in plain words", side: "right" },
  { screen: "check", note: "$20 set for Friday", side: "left" },
  { screen: "open", note: "Tolu opened her gift", side: "right" },
  { screen: "choose", note: "She picked gold", side: "left" },
  { screen: "done", note: "0.0054 oz of gold, hers", side: "right" },
] as const;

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
  line: "Money is the gift most people want, and the hardest one to give well. Minnly sends it on the day, with your words, and lets them choose what it turns into.",
  note: "Unopened gifts come back to you in full after 60 days. Minnly pays the network fees.",
  tag: "Free while we launch",
};

export const STEPS = {
  title: "Set it once. It runs every year.",
  cards: [
    { word: "Set it once", line: "Add money to a budget that stays yours, then cap what Minnly can send in a month.", screen: "home" },
    { word: "On the day", line: "Tell Minnly who and when. On the day the gift goes out, with a link to send them.", screen: "check" },
    { word: "Their choice", line: "They open the link and decide: their own currency, gold, dollars, crypto, or pass it on.", screen: "choose" },
  ],
} as const;

export const CLOSE = "Never miss a day again.";

/** The wall of people and numbers that closes the page. People are illustrative: who a gift goes to, not customers. */
export const WALL = {
  title: "One budget. Every day that matters.",
  line: "Birthdays, weddings, graduations and new babies, from Lagos to Jakarta to Mexico City. Minnly sends each gift on the day, and sending is free while we launch.",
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
