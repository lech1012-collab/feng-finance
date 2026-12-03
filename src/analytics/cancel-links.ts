/**
 * Where to cancel common UK subscriptions. The list ships with the app and is
 * matched on the device: nothing about a charge is sent anywhere. A link is
 * only followed when the person taps it, and opens without a referrer.
 *
 * Links point at the provider's own account or help pages. Order matters:
 * the first match wins, so store billing (Apple, Google) comes first because
 * "APPLE.COM/BILL NETFLIX" is cancelled through Apple, not Netflix.
 */
export interface CancelLink {
  service: string;
  url: string;
  /** Short note shown under the link, when the route is not obvious. */
  note?: string;
}

const links: [RegExp, CancelLink][] = [
  [
    /\bAPPLE\.COM\/BILL\b|\bAPPLE MUSIC\b|\bICLOUD\b|\bAPPLE ONE\b|\bAPPLE TV\b/,
    {
      service: "Apple",
      url: "https://support.apple.com/en-gb/118428",
      note: "Billed by Apple: cancel in Settings → your name → Subscriptions on your iPhone.",
    },
  ],
  [
    /\bGOOGLE\s*(?:\*|PLAY|ONE|STORAGE)\b/,
    {
      service: "Google Play",
      url: "https://play.google.com/store/account/subscriptions",
    },
  ],
  [
    /\bYOUTUBE\b/,
    {
      service: "YouTube",
      url: "https://www.youtube.com/paid_memberships",
    },
  ],
  [
    /\bNETFLIX\b/,
    { service: "Netflix", url: "https://www.netflix.com/cancelplan" },
  ],
  [
    /\bSPOTIFY\b/,
    {
      service: "Spotify",
      url: "https://support.spotify.com/uk/article/cancel-premium/",
    },
  ],
  [
    /\bDISNEY\s*(?:PLUS|\+)?\b/,
    { service: "Disney+", url: "https://www.disneyplus.com/account" },
  ],
  [
    /\bAMAZON PRIME\b|\bAMZN PRIME\b|\bPRIME VIDEO\b/,
    {
      service: "Amazon Prime",
      url: "https://www.amazon.co.uk/gp/primecentral",
    },
  ],
  [
    /\bAUDIBLE\b/,
    {
      service: "Audible",
      url: "https://help.audible.co.uk/s/article/cancel-membership",
    },
  ],
  [
    /\bNOW\s*TV\b|\bNOWTV\b/,
    {
      service: "NOW",
      url: "https://help.nowtv.com/article/how-do-i-cancel-now",
    },
  ],
  [/\bADOBE\b/, { service: "Adobe", url: "https://account.adobe.com/plans" }],
  [
    /\bMICROSOFT\b|\bMSFT\b|\bXBOX\b/,
    {
      service: "Microsoft",
      url: "https://account.microsoft.com/services",
    },
  ],
  [
    /\bDROPBOX\b/,
    { service: "Dropbox", url: "https://www.dropbox.com/account/plan" },
  ],
  [
    /\bOPENAI\b|\bCHATGPT\b/,
    {
      service: "ChatGPT",
      url: "https://help.openai.com/en/articles/7232927-how-do-i-cancel-my-chatgpt-plus-subscription",
    },
  ],
];

/** `merchant` may be raw or normalised; matching is case-insensitive. */
export function cancelLink(merchant: string): CancelLink | undefined {
  const upper = merchant.toUpperCase();
  return links.find(([pattern]) => pattern.test(upper))?.[1];
}
