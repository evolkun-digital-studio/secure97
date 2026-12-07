// Every link, label and list lives here so the page can be edited in one place.

export const SITE_URL = (process.env.NEXT_PUBLIC_SITE_URL || "http://localhost:3000").replace(/\/+$/, "");
export const SITE_HOST = new URL(SITE_URL).host;

export function isInternalLink(href: string): boolean {
  try {
    return new URL(href, SITE_URL).origin === new URL(SITE_URL).origin;
  } catch {
    return false;
  }
}

const utm = (campaign: string) =>
  `?utm_source=landing&utm_medium=cta&utm_campaign=${campaign}`;

export const links = {
  site: (campaign = "landing") => `${SITE_URL}/${utm(campaign)}`,
  casino: `${SITE_URL}/casino-home${utm("games")}`,
  // TODO: replace with the real handles
  telegram: "https://t.me/YOUR_TELEGRAM_CHANNEL",
  instagram: "https://www.instagram.com/YOUR_INSTAGRAM",
  whatsapp: "https://wa.me/971XXXXXXXXX",
  responsibleGaming: `${SITE_URL}/responsible-gaming`,
};

const CDN = "https://csnva-images-329712896.s3.eu-north-1.amazonaws.com/casino";

export type Tag = "NEW" | "HOT" | "EXCLUSIVE" | "LIVE";

export const casinoGames: {
  name: string;
  provider: string;
  img: string;
  players: number;
  tag?: Tag;
}[] = [
  { name: "Stock Market", provider: "Evolution", img: `${CDN}/Evolution/Stock+Market.webp`, players: 37, tag: "LIVE" },
  { name: "Hot 4 Cash", provider: "Nolimit City", img: `${CDN}/Nolimit+City/Hot+4+Cash.webp`, players: 11, tag: "HOT" },
  { name: "Bounty Hunters", provider: "Nolimit City", img: `${CDN}/Nolimit+City/Bounty+Hunters.webp`, players: 4, tag: "EXCLUSIVE" },
  { name: "Thor Hammer Time", provider: "Nolimit City", img: `${CDN}/Nolimit+City/Thor+Hammer+Time.webp`, players: 7 },
  { name: "Benji Killed In Vegas", provider: "Nolimit City", img: `${CDN}/Nolimit+City/Benji+Killed+In+Vegas.webp`, players: 24, tag: "NEW" },
  { name: "Roulette", provider: "Evolution", img: `${CDN}/Evolution/Roulette.webp`, players: 9 },
];

export const sports: { name: string; img: string }[] = [
  { name: "Cricket", img: "/sports/cricket.jpg" },
  { name: "Football", img: "/sports/football.jpg" },
  { name: "Tennis", img: "/sports/tennis.jpg" },
  { name: "Horse Race", img: "/sports/horse-race.jpg" },
];

export const categories = [
  { label: "Slots", emoji: "slots" },
  { label: "Live Casino", emoji: "live" },
  { label: "Crash Games", emoji: "crash" },
  { label: "Game Shows", emoji: "shows" },
  { label: "Card Games", emoji: "cards" },
  { label: "Sports", emoji: "sports" },
  { label: "Turbo Games", emoji: "turbo" },
] as const;

export const faqs = [
  {
    q: "How do I get the joining bonus?",
    a: "Join the Secure 97 Telegram channel, sign up on our site and follow the steps posted in the channel. Bonus terms apply.",
  },
  {
    q: "What games can I play on Secure 97?",
    a: "Live roulette, teen patti, blackjack, andar bahar, dragon tiger, crash games, slots and sports betting on cricket, football, tennis and horse racing.",
  },
  {
    q: "Is Secure 97 secure?",
    a: "Secure 97 uses secure, encrypted payments and protects your account data. Support is available around the clock on WhatsApp.",
  },
  {
    q: "Are the free games real money?",
    a: "No. Higher or Lower and Rocket Crash use free points only, just for fun.",
  },
  {
    q: "How can I contact support?",
    a: "Chat with the team on WhatsApp any time, or message us on Telegram.",
  },
];

// ---------------------------------------------------------------- welcome bonus
// TODO: confirm these figures with the Secure 97 offers team before going live.
export const welcomeBonus = {
  eyebrow: "Welcome bonus",
  headline: ["$3,950 in bonuses", "across 5 deposits", "+ up to 200 free spins"],
};

export const bonusSteps = [
  { n: 1, label: "Sign up" },
  { n: 2, label: "Activate bonus & make a deposit" },
  { n: 3, label: "Enjoy the game & good luck!" },
];

export const welcomePackage = [
  { deposit: "1st deposit", offer: "200% bonus up to $2,000 + up to 200 FS" },
  { deposit: "2nd deposit", offer: "100% bonus up to $300" },
  { deposit: "3rd deposit", offer: "50% bonus up to $400" },
  { deposit: "4th deposit", offer: "50% bonus up to $500" },
  { deposit: "5th deposit", offer: "25% bonus up to $750" },
];

export const stats = [
  { value: 3000, suffix: "+", label: "Slots & live tables" },
  { value: 100, suffix: "%", label: "Secure payments" },
  { value: 24, suffix: "/7", label: "Support on WhatsApp" },
];
