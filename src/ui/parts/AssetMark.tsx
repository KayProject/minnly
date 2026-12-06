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
        {/* Remix Icon. */}
        <svg viewBox="0 0 24 24" width={size * 0.5} height={size * 0.5} fill="currentColor"><path d="M22.0049 5.99979H15.0049C11.6912 5.99979 9.00488 8.68608 9.00488 11.9998C9.00488 15.3135 11.6912 17.9998 15.0049 17.9998H22.0049V19.9998C22.0049 20.5521 21.5572 20.9998 21.0049 20.9998H3.00488C2.4526 20.9998 2.00488 20.5521 2.00488 19.9998V3.99979C2.00488 3.4475 2.4526 2.99979 3.00488 2.99979H21.0049C21.5572 2.99979 22.0049 3.4475 22.0049 3.99979V5.99979ZM15.0049 7.99979H23.0049V15.9998H15.0049C12.7957 15.9998 11.0049 14.2089 11.0049 11.9998C11.0049 9.79065 12.7957 7.99979 15.0049 7.99979ZM15.0049 10.9998V12.9998H18.0049V10.9998H15.0049Z" /></svg>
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
