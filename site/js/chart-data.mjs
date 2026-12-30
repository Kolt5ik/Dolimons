export function chartDateLabel(timestamp) {
  return new Date(timestamp).toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric", timeZone: "UTC" });
}

export function chartAxisLabel(value) {
  const unit = value >= 1e6 ? 1e6 : value >= 1000 ? 1000 : 1;
  return new Intl.NumberFormat("en-US", { maximumFractionDigits: 2 }).format(value / unit) +
    (unit === 1e6 ? "M" : unit === 1000 ? "k" : "");
}

export function chartTimeTicks(from, to) {
  if (!Number.isFinite(from) || !Number.isFinite(to) || from > to) throw Error("Invalid chart range.");
  const day = 86400000, span = to - from, times = [];
  if (span >= 60 * day) {
    const step = span >= 730 * day ? 12 * Math.ceil(span / (365 * day * 6)) : span >= 180 * day ? 2 : 1;
    const date = new Date(from);
    let month = date.getUTCFullYear() * 12 + date.getUTCMonth();
    if (Date.UTC(date.getUTCFullYear(), date.getUTCMonth(), 1) < from) month++;
    month = Math.ceil(month / step) * step;
    for (let at = Date.UTC(Math.floor(month / 12), month % 12, 1); at <= to;
      month += step, at = Date.UTC(Math.floor(month / 12), month % 12, 1)) times.push(at);
  } else {
    const step = span > 21 * day ? 7 * day : span > 7 * day ? 2 * day : span > 2 * day ? day : span > day / 4 ? day / 4 : day / 24;
    const offset = step === 7 * day ? 4 * day : 0;
    for (let at = Math.ceil((from - offset) / step) * step + offset; at <= to; at += step) times.push(at);
  }
  if (!times.length) times.push(from);
  return times.map(at => {
    const date = new Date(at);
    const month = date.toLocaleDateString("en-US", { month: "short", timeZone: "UTC" });
    const label = span >= 180 * day ? `${month} '${String(date.getUTCFullYear()).slice(-2)}`
      : span >= 2 * day ? `${month} ${date.getUTCDate()}`
        : date.toLocaleTimeString("en-GB", { hour: "2-digit", minute: "2-digit", timeZone: "UTC" });
    return { at, label };
  });
}

export function chartNavigatorTicks(from, to) {
  if (!Number.isFinite(from) || !Number.isFinite(to) || from > to) throw Error("Invalid chart range.");
  const first = new Date(from).getUTCFullYear(), last = new Date(to).getUTCFullYear();
  const step = Math.max(1, Math.ceil((last - first + 1) / 6)), ticks = [];
  for (let year = first; year <= last; year += step) {
    ticks.push({ at: Math.max(from, Date.UTC(year, 0, 1)), label: String(year) });
  }
  return ticks;
}

export function chartRange(history, { days = 0, from = null, to = null, now = Date.now() } = {}) {
  if (!Number.isInteger(days) || days < 0 || !Number.isFinite(now)) throw new Error("Invalid chart range.");
  const end = to ?? Math.max(now, history.length ? Date.parse(history.at(-1).at) : now);
  const start = from ?? (days ? end - days * 86400000 : history.length ? Date.parse(history[0].at) : end);
  if (!Number.isFinite(start) || !Number.isFinite(end) || start > end) throw new Error("Invalid chart range: start must not exceed end.");
  return { from: start, to: end,
    points: history.filter(point => Date.parse(point.at) >= start && Date.parse(point.at) <= end) };
}
