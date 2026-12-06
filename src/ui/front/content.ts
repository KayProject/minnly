// Landing page words.
import type { Asset } from "../parts/AssetMark";

export const HERO = "Give money as a gift, without choosing how it's spent.";
export const SUB = "Set a budget once. Minnly sends gifts on birthdays, weddings and other special occasions. The recipient can then decide whether to keep the money, convert it or pass it on.";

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
  line: "Money is often what people would rather receive, but it can be difficult to give as a gift.",
  body: "You want to give someone something useful, but you don't necessarily know what they need or which currency they'd prefer. Minnly lets you send the money and a personal message, then gives the recipient the choice of what to do with it.",
  note: "If a gift isn't opened within 60 days, the full amount is returned to you. Minnly also covers the network fees.",
  tag: "Free while we launch",
};

export const STEPS = {
  title: "Set it once. It runs every year.",
  cards: [
    { word: "Set up your budget", line: "Add money to your Minnly budget and decide how much it can send each month. You stay in control of what is sent.", screen: "home" },
    { word: "Schedule your gifts", line: "Choose who you're sending a gift to and the date they should receive it. On the day, Minnly sends the gift and gives you a link to share with them.", screen: "check" },
    { word: "Let them decide", line: "When they open the link, they can choose to receive the value in their local currency, gold, dollars or crypto. They can also pass the gift on to someone else.", screen: "choose" },
  ],
} as const;

export const CLOSE = "Never miss a day again.";

/** The wall of people and numbers that closes the page. People are illustrative: who a gift goes to, not customers. */
export const WALL = {
  title: "For birthdays, weddings and all the occasions you want to remember.",
  line: "Whether you're sending a gift to someone in Lagos, Jakarta or Mexico City, Minnly helps you send it on the day, wherever they are. Sending is free while we launch.",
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
