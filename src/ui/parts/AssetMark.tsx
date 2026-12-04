import type { Corridor } from "@/lib/chain/constants";
import "./asset-mark.css";

const FLAG: Record<Corridor | "USD", string> = { cNGN: "ng", IDRX: "id", wBRL: "br", wARS: "ar", wCOP: "co", wMXN: "mx", USD: "us" };
const TOKEN: Record<string, string> = { USDT: "/marks/usdt.svg", USDC: "/marks/usdc.svg", CELO: "/marks/celo.svg" };

export type Asset = { flag: Corridor | "USD" } | { token: "USDT" | "USDC" | "CELO" } | { gold: true } | { gift: true } | { wallet: true };

const src = (a: Exclude<Asset, { wallet: true }>) =>
  "flag" in a ? `/marks/flag-${FLAG[a.flag]}.svg` : "token" in a ? TOKEN[a.token] : "gold" in a ? "/marks/gold.webp" : "/gift/closed-sm.webp";

/** A round asset tile: a flag, a token, gold or the gift. Decorative; the label beside it carries the meaning. */
export function AssetMark({ asset, size = 40 }: { asset: Asset; size?: number }) {
  if ("wallet" in asset)
    return (
      <span className="am is-ink" style={{ width: size, height: size }} aria-hidden="true">
        {/* Phosphor Wallet, fill weight. */}
        <svg viewBox="0 0 256 256" width={size * 0.5} height={size * 0.5} fill="currentColor"><path d="M216,64H56a8,8,0,0,1,0-16H192a8,8,0,0,0,0-16H56A24,24,0,0,0,32,56V184a24,24,0,0,0,24,24H216a16,16,0,0,0,16-16V80A16,16,0,0,0,216,64Zm-36,80a12,12,0,1,1,12-12A12,12,0,0,1,180,144Z" /></svg>
      </span>
    );
  const picture = "gold" in asset || "gift" in asset;
  return (
    <span className={`am${picture ? " is-picture" : ""}`} style={{ width: size, height: size }} aria-hidden="true">
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img src={src(asset)} alt="" width={size} height={size} />
    </span>
  );
}

/** Several small tiles overlapping, for a choice that covers more than one asset. */
export function AssetStack({ assets, size = 22 }: { assets: Asset[]; size?: number }) {
  return (
    <span className="am-stack" aria-hidden="true">
      {assets.map((a, i) => <AssetMark key={i} asset={a} size={size} />)}
    </span>
  );
}
