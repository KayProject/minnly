// Landing page words and the example gift the scenes follow.
export const HERO = "The gift is theirs. So is the choice.";

export const SPEC = [
  ["Sent", "On the day, by the agent"],
  ["Paid in", "USDT on Celo"],
  ["Unopened", "Back to you after 60 days"],
  ["Price", "Free while we launch"],
] as const;

export const SCENES = {
  once: { word: "Set it once", line: "Put USDT in a budget wallet that stays yours, then set the most Minnly can send in a month." },
  day: { word: "On the day", line: "Tell Minnly who and when. On the day, the gift goes out and you get a link to send them." },
  choice: { word: "Their choice", line: "Tolu opens the link and decides what her $20 becomes." },
};

export const BUDGET = [
  ["Monthly limit", "$50"],
  ["Runs for", "12 months"],
  ["Unlocks with", "Face ID"],
] as const;

export const ASK = "Send Tolu $20 for her birthday on Friday";

export const CHOICES = ["Nigerian naira", "Gold", "Dollars", "Crypto", "Pass it on"];

export const LIGHT = "Minnly sends every birthday, wedding and Christmas gift on the day, from a budget you set once, and the person receiving it decides what it becomes.";

export const FACTS = [
  ["Your budget", "A Celo wallet you open with Face ID or Touch ID. No seed phrase."],
  ["Your limit", "Monthly, set by you, enforced by Celo"],
  ["Their choices", "Their own currency, gold, dollars, crypto, or pass it on"],
  ["Currencies", "Naira, rupiah, reais, and Argentine, Colombian and Mexican pesos"],
  ["Unopened gifts", "Back to you in full after 60 days"],
  ["Network fees", "Paid by Minnly, so they never need CELO"],
  ["Price", "Free while we launch"],
] as const;

export const CLOSE = "Never miss a day again.";
