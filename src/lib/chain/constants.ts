import type { Address } from "viem";

export const CHAIN_ID = 42220;
export const ATTRIBUTION_TAG = "celo_bd040b962803";

export const USDT: Address = "0x48065fbBE25f71C9282ddf5e1cD6D6A887483D5e";
/** Fee-currency adapter that lets transactions pay gas in USDT. */
export const USDT_FEE_ADAPTER: Address = "0x0E2A3e05bc9A16F5292A6170456A710cb89C6f72";
export const USDC: Address = "0xcebA9300f2b948710d2653dD7B07f33A8B32118C";
export const CELO_TOKEN: Address = "0x471EcE3750Da237f93B8E339c536989b8978a438";
export const XAUT0: Address = "0xaf37E8B6C9ED7f6318979f56Fc287d76c30847ff";

export const UNISWAP_ROUTER: Address = "0x5615CDAb10dc425a742d643d949a7F474C01abc4";
export const UNISWAP_QUOTER: Address = "0x82825d0554fA07f7FC52Ab63c961F330fdEFa8E8";
export const TEXTILE_REACTOR: Address = "0xa9AA0a64769cBed4d3B1Ceb4Df01CdE915C235b3";
export const TEXTILE_API = "https://api.textilecredit.com";
export const ERC8004_IDENTITY: Address = "0x8004A169FB4a3325136EB29fA0ceB6D2e539a432";

export const USDT_DECIMALS = 6;

/** Local currencies a recipient can take, converted through Textile FX. */
export const CORRIDORS = {
  cNGN: { address: "0xF6829D7393dAe24509eb1E52eE8e572e2E271a4f", decimals: 6, name: "Nigerian naira" },
  IDRX: { address: "0x18Bc5bcC660cf2B9cE3cd51a404aFe1a0cBD3C22", decimals: 2, name: "Indonesian rupiah" },
  wBRL: { address: "0xD76f5Faf6888e24D9F04Bf92a0c8B921FE4390e0", decimals: 18, name: "Brazilian real" },
  wARS: { address: "0x0DC4F92879B7670e5f4e4e6e3c801D229129D90D", decimals: 18, name: "Argentine peso" },
  wCOP: { address: "0x8a1D45e102e886510e891d2Ec656a708991e2D76", decimals: 18, name: "Colombian peso" },
  wMXN: { address: "0x337E7456B420bD3481e7FA61fA9850343d610d34", decimals: 18, name: "Mexican peso" },
} as const satisfies Record<string, { address: Address; decimals: number; name: string }>;
export type Corridor = keyof typeof CORRIDORS;

/** Tokens the gift contract may swap into, with the Uniswap v3 fee tiers to try. */
export const SWAP_TOKENS = {
  XAUT0: { address: XAUT0, decimals: 6, fees: [3000] },
  USDC: { address: USDC, decimals: 6, fees: [100, 500] },
  CELO: { address: CELO_TOKEN, decimals: 18, fees: [100, 500, 3000] },
} as const;
export type SwapToken = keyof typeof SWAP_TOKENS;

/** Smallest local-currency conversion Textile accepts: 1 USDT. */
export const TEXTILE_MIN_UNITS = 1_000_000n;
export const GIFT_WINDOW_SECONDS = Number(process.env.GIFT_WINDOW_SECONDS ?? 60 * 24 * 60 * 60);
