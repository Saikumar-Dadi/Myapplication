export interface LiveGroundedArticle {
  title: string;
  url: string;
  sourceLabel: string;
  pubDateISO: string;
  pubDateReadable: string;
  summary: string;
}

const SUBJECT_RSS_CONFIG: Record<
  string,
  { hinduUrl: string; queryTerms: string; extraUrls?: string[] }
> = {
  "Polity & Governance": {
    hinduUrl: "https://www.thehindu.com/news/national/feeder/default.rss",
    queryTerms: "India Parliament Supreme Court Cabinet PIB governance polity",
  },
  "Economy & Banking": {
    hinduUrl: "https://www.thehindu.com/business/Economy/feeder/default.rss",
    queryTerms: "India RBI economy budget banking inflation Finance Ministry",
    extraUrls: ["https://rbi.org.in/pressreleases_rss.xml"],
  },
  "Science & Tech": {
    hinduUrl: "https://www.thehindu.com/sci-tech/science/feeder/default.rss",
    queryTerms: "India ISRO DRDO science technology AI semiconductor quantum",
  },
  "Environment & Geography": {
    hinduUrl:
      "https://www.thehindu.com/sci-tech/energy-and-environment/feeder/default.rss",
    queryTerms: "India environment climate wildlife conservation IMD monsoon river",
  },
  "International Relations": {
    hinduUrl: "https://www.thehindu.com/news/international/feeder/default.rss",
    queryTerms: "India foreign affairs summit bilateral BRICS QUAD UN diplomacy",
  },
};

function decodeHtmlEntities(input: string): string {
  return input
    .replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, "$1")
    .replace(/&#(\d+);/g, (_, num) => {
      const code = Number(num);
      return Number.isFinite(code) ? String.fromCodePoint(code) : "";
    })
    .replace(/&#x([0-9a-f]+);/gi, (_, hex) => {
      const code = parseInt(hex, 16);
      return Number.isFinite(code) ? String.fromCodePoint(code) : "";
    })
    .replace(/&amp;/g, "&")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&quot;/g, '"')
    .replace(/&apos;|&#39;/g, "'")
    .replace(/&nbsp;/g, " ");
}

function stripTags(html: string): string {
  return decodeHtmlEntities(html)
    .replace(/<[^>]+>/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

function extractTag(xml: string, tag: string): string {
  const re = new RegExp(`<${tag}(?:\\s[^>]*)?>([\\s\\S]*?)<\\/${tag}>`, "i");
  const match = xml.match(re);
  return match ? decodeHtmlEntities(match[1]).trim() : "";
}

function toIstDateInfo(rawPubDate: string): {
  iso: string;
  readable: string;
  epochMs: number;
} {
  const parsed = rawPubDate ? Date.parse(rawPubDate) : NaN;
  const epochMs = Number.isFinite(parsed) ? parsed : Date.now();
  // Convert to IST (+05:30)
  const istMs = epochMs + 5.5 * 60 * 60 * 1000;
  const dt = new Date(istMs);
  const iso = dt.toISOString().slice(0, 10);
  const readable = dt.toLocaleDateString("en-IN", {
    day: "numeric",
    month: "short",
    year: "numeric",
    timeZone: "UTC",
  });
  return { iso, readable, epochMs };
}

function deriveDomainLabel(url: string, rssSourceTag: string, fallback: string): string {
  const cleanTag = stripTags(rssSourceTag);
  try {
    const host = new URL(url).hostname.replace(/^www\./i, "");
    if (host !== "news.google.com") {
      return cleanTag ? `${cleanTag} (${host})` : host;
    }
  } catch {
    // ignore URL parse error
  }
  return cleanTag || fallback;
}

function parseRssXml(xml: string, fallbackSource: string): LiveGroundedArticle[] {
  const itemMatches = xml.match(/<item\b[^>]*>[\s\S]*?<\/item>/gi) || [];
  const results: LiveGroundedArticle[] = [];

  for (const block of itemMatches) {
    const rawTitle = extractTag(block, "title");
    const link = extractTag(block, "link").replace(/\s+/g, "");
    const rawPubDate = extractTag(block, "pubDate");
    const rawDesc = extractTag(block, "description");
    const rawSource = extractTag(block, "source");

    const title = stripTags(rawTitle).replace(/\s+-\s+[^-]+$/, (m) =>
      rawSource && m.toLowerCase().includes(rawSource.toLowerCase()) ? "" : m
    );
    if (!title || !/^https?:\/\//i.test(link)) continue;
    // Skip non-English items lacking Latin characters
    if (!/[A-Za-z]{3,}/.test(title)) continue;

    const { iso, readable } = toIstDateInfo(rawPubDate);
    const sourceLabel = deriveDomainLabel(link, rawSource, fallbackSource);
    const summary = stripTags(rawDesc).slice(0, 360);

    results.push({
      title,
      url: link,
      sourceLabel,
      pubDateISO: iso,
      pubDateReadable: readable,
      summary: summary || title,
    });
  }

  return results;
}

async function fetchRssUrl(url: string, fallbackSource: string): Promise<LiveGroundedArticle[]> {
  try {
    const res = await fetch(url, {
      headers: {
        "User-Agent": "Mozilla/5.0 (compatible; SankalpPrepBot/1.0)",
        Accept: "application/rss+xml, application/xml, text/xml, */*",
      },
      signal: AbortSignal.timeout(6500),
    });
    if (!res.ok) return [];
    const xml = await res.text();
    if (!/<item\b/i.test(xml)) return [];
    return parseRssXml(xml, fallbackSource);
  } catch {
    return [];
  }
}

function dateDistanceDays(aISO: string, bISO: string): number {
  const [y1, m1, d1] = aISO.split("-").map(Number);
  const [y2, m2, d2] = bISO.split("-").map(Number);
  const t1 = Date.UTC(y1, m1 - 1, d1);
  const t2 = Date.UTC(y2, m2 - 1, d2);
  return Math.round((t1 - t2) / (1000 * 60 * 60 * 24));
}

export async function fetchLiveNewsRssGroundings(options: {
  dateISO: string;
  subject: string;
  examId: string;
}): Promise<LiveGroundedArticle[]> {
  const cfg =
    SUBJECT_RSS_CONFIG[options.subject] || SUBJECT_RSS_CONFIG["Polity & Governance"];
  const isStatePsc =
    options.examId === "APPSC_G1" ||
    options.examId === "APPSC_G2" ||
    options.examId === "TGPSC";

  const [yr, mo, dy] = options.dateISO.split("-").map(Number);
  const dtUtc = new Date(Date.UTC(yr, mo - 1, dy));
  const fullReadableDate = dtUtc.toLocaleDateString("en-IN", {
    day: "numeric",
    month: "long",
    year: "numeric",
    timeZone: "UTC",
  });

  const googleSiteQuery = encodeURIComponent(
    `site:pib.gov.in OR site:thehindu.com OR site:indianexpress.com OR site:ddnews.gov.in ${cfg.queryTerms} ${fullReadableDate}`
  );
  const googlePibQuery = encodeURIComponent(
    `site:pib.gov.in OR site:ddnews.gov.in India ${
      isStatePsc ? "Andhra Pradesh Telangana " : ""
    }${cfg.queryTerms.split(" ").slice(0, 3).join(" ")}`
  );

  const feedJobs: Array<Promise<LiveGroundedArticle[]>> = [
    fetchRssUrl(
      `https://news.google.com/rss/search?q=${googleSiteQuery}&hl=en-IN&gl=IN&ceid=IN:en`,
      "Google News Verified"
    ),
    fetchRssUrl(
      `https://news.google.com/rss/search?q=${googlePibQuery}&hl=en-IN&gl=IN&ceid=IN:en`,
      "pib.gov.in / ddnews.gov.in"
    ),
    fetchRssUrl(cfg.hinduUrl, "thehindu.com"),
    ...(cfg.extraUrls || []).map((u) => fetchRssUrl(u, "rbi.org.in")),
  ];

  if (isStatePsc) {
    feedJobs.push(
      fetchRssUrl(
        "https://www.thehindu.com/news/national/andhra-pradesh/feeder/default.rss",
        "thehindu.com (AP)"
      ),
      fetchRssUrl(
        "https://www.thehindu.com/news/national/telangana/feeder/default.rss",
        "thehindu.com (Telangana)"
      )
    );
  }

  const settled = await Promise.all(feedJobs);
  const merged = settled.flat();

  // Deduplicate by normalized title and URL, filter out unrelated noise/stale items (>14 days old)
  const seenUrl = new Set<string>();
  const seenTitle = new Set<string>();
  const filtered: Array<LiveGroundedArticle & { dist: number }> = [];

  for (const item of merged) {
    const normTitle = item.title.toLowerCase().replace(/[^a-z0-9]+/g, " ").trim();
    if (!normTitle || seenUrl.has(item.url) || seenTitle.has(normTitle)) continue;

    // Exclude entertainment/celebrity/sports fluff
    if (
      /\b(cricket|ipl|bollywood|tollywood|box office|actress|actor|trailer|bigg boss|horoscope|astrology)\b/i.test(
        item.title
      )
    ) {
      continue;
    }

    const signedDist = dateDistanceDays(item.pubDateISO, options.dateISO);
    const absDist = Math.abs(signedDist);
    // Do not leak items from future days beyond +1 or older than 10 days from target
    if (signedDist > 1 || absDist > 10) continue;

    seenUrl.add(item.url);
    seenTitle.add(normTitle);
    filtered.push({ ...item, dist: absDist });
  }

  // Prioritize exact date matches first, then nearest preceding days
  filtered.sort((a, b) => a.dist - b.dist);

  return filtered.slice(0, 18).map(({ dist: _dist, ...rest }) => rest);
}
