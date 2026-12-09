import {
  ShoppingBasket,
  PiggyBank,
  HandCoins,
  Send,
  ShoppingBag,
  Tag,
  ArrowDownLeft,
} from "lucide-react";

// muted chart palette (index-based, stable per settings order) —
// desaturated so 6+ slices stay tellable-apart on ink without breaking
// the monochrome chrome. Charts/dots only; UI tiles are grey.
export const PALETTE = ["#93aecd", "#b1a3cd", "#d09c9c", "#d4b78c", "#8fbfb4", "#cf9cb8", "#9ec9a8", "#9b9b99"];
export const bucketColor = (buckets, name) => {
  const i = buckets.findIndex((b) => b.name === name);
  return PALETTE[(i > -1 ? i : PALETTE.length - 1) % PALETTE.length];
};

// category icon per bucket name
export function bucketIcon(name = "") {
  const n = (name || "").toLowerCase();
  if (/need|rent|home|house/.test(n)) return ShoppingBasket;
  if (/sav|chit|invest/.test(n)) return PiggyBank;
  if (/debt|loan|clear/.test(n)) return HandCoins;
  if (/lent|loan|sent|send|transfer/.test(n)) return Send;
  if (/extra|unnec|shop|misc|other|expense/.test(n)) return ShoppingBag;
  return Tag;
}

export const CREDIT_ICON = ArrowDownLeft;
export const CREDIT_COLOR = "#9ec9b4";

// Obsidian Titanium icon tile: quiet grey rounded square, light outline icon.
// `color` is accepted for backwards compat but chrome stays monochrome;
// pass tint to opt back into a colored tile (used nowhere by default).
export function IconTile({ color, tint = false, Icon, size = 38, iconSize = 18 }) {
  const fg = tint && color ? color : "#c5c6cb";
  const bg = tint && color ? color + "1c" : "#262525";
  return (
    <span
      className="flex flex-none items-center justify-center rounded-xl border border-[#e2e8f0]/6"
      style={{ width: size, height: size, background: bg, color: fg }}
    >
      <Icon size={iconSize} strokeWidth={2} />
    </span>
  );
}
