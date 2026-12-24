export const CONTRACT = "0x4Caf38D05263eDf321dbE3677219de8500Bc777E";
export const EXPLORER = "https://explorer-studio-next.genlayer.com";
export const SOURCE = "https://github.com/MIKI4222/workday-bridge";
export const ADDRESS = /^0x[0-9a-f]{40}$/i;
export const TX_HASH = /^0x[0-9a-f]{64}$/i;
export const SAMPLE_TX = "0x2d9958682b515a57084f0cc0a01642a936ca4ce8df9b715a1dd8ee3f2f323091";
export const FEED = "https://www.gov.uk/bank-holidays";
export const regions = { "england-and-wales": "England & Wales", scotland: "Scotland", "northern-ireland": "Northern Ireland" };
export const examples = [
  { start: "2026-12-28", title: "Boxing Day substitute", description: "A Monday closure shared by England & Wales and Scotland." },
  { start: "2026-01-02", title: "Scotland’s January holiday", description: "Add Scotland to see the shared date move past the weekend." },
];
export const reportLabel = { found: "Shared date found", calendar_missing: "Calendar needed", no_common_day: "No shared date in window" };
export const txLink = hash => EXPLORER + "/tx/" + hash;

export function validate(start, selected, days) {
  const timestamp = new Date(start + "T00:00:00Z");
  if (!/^20\d\d-\d\d-\d\d$/.test(start) || !Number.isFinite(+timestamp) || timestamp.toISOString().slice(0, 10) !== start) {
    throw new Error("Enter a valid date in YYYY-MM-DD format, from 2000 to 2099.");
  }
  if (!selected.length || selected.some(key => !Object.hasOwn(regions, key))) throw new Error("Select at least one UK region.");
  if (!/^\d{1,2}$/.test(String(days)) || Number(days) < 1 || Number(days) > 31) throw new Error("Choose a window of 1 to 31 calendar days.");
  if (+timestamp + (Number(days) - 1) * 86400000 > Date.UTC(2099, 11, 31)) throw new Error("The window ends after 2099.");
}

export function weekdayOnly(start, days) {
  const timestamp = new Date(start + "T00:00:00Z");
  for (let offset = 0; offset < Number(days); offset++) {
    const day = new Date(+timestamp + offset * 86400000);
    if (day.getUTCDay() >= 1 && day.getUTCDay() <= 5) return day.toISOString().slice(0, 10);
  }
  return null;
}

export function plannerLink(start, selected = Object.keys(regions).slice(0, 2), days = 7) {
  return "/planner?" + new URLSearchParams({ start, regions: selected.join(","), days });
}

export function readHistory() {
  try {
    const data = JSON.parse(localStorage.getItem("workday-bridge:updates"));
    return Array.isArray(data) ? data.filter(entry => TX_HASH.test(entry?.hash || "")) : [];
  } catch { return []; }
}

export function download(name, content, type) {
  const url = URL.createObjectURL(new Blob([content], { type }));
  const anchor = document.createElement("a");
  anchor.href = url;
  anchor.download = name;
  anchor.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
