export interface LiveGroundedArticle {
  title: string;
  url: string;
  sourceLabel: string;
  pubDateISO: string;
  pubDateReadable: string;
  summary: string;
  subjectHint?: string;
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
  "Environment & Ecology": {
    hinduUrl:
      "https://www.thehindu.com/sci-tech/energy-and-environment/feeder/default.rss",
    queryTerms:
      "India environment ecology biodiversity wildlife COP wetland climate",
  },
  "International Relations": {
    hinduUrl: "https://www.thehindu.com/news/international/feeder/default.rss",
    queryTerms: "India foreign affairs summit bilateral BRICS QUAD UN diplomacy",
  },
  "AP/TS State Affairs": {
    hinduUrl:
      "https://www.thehindu.com/news/national/andhra-pradesh/feeder/default.rss",
    queryTerms:
      "Andhra Pradesh Telangana government policy Polavaram welfare infrastructure",
    extraUrls: [
      "https://www.thehindu.com/news/national/telangana/feeder/default.rss",
    ],
  },
};

function inferArticleSubject(title: string, summary: string, defaultSubject: string): string {
  if (defaultSubject && defaultSubject !== "All Subjects") {
    return defaultSubject;
  }
  const text = `${title} ${summary}`.toLowerCase();
  if (/\b(andhra|telangana|amaravati|hyderabad|polavaram|kaleshwaram|revanth|chandrababu)\b/.test(text)) {
    return "AP/TS State Affairs";
  }
  if (/\b(rbi|repo|inflation|gdp|fiscal|sebi|banking|gst|rupee|trade|export|import|economy|imf|world bank|budget|tariff)\b/.test(text)) {
    return "Economy & Banking";
  }
  if (/\b(climate|cop|wildlife|tiger|forest|wetland|ramsar|biodiversity|emission|carbon|pollution|monsoon|cyclone|environment|ecology)\b/.test(text)) {
    return "Environment & Ecology";
  }
  if (/\b(isro|drdo|satellite|space|quantum|ai|semiconductor|biotech|vaccine|missile|nuclear|cyber|tech|science)\b/.test(text)) {
    return "Science & Tech";
  }
  if (/\b(summit|bilateral|foreign|treaty|un|brics|quad|asean|g20|russia|china|usa|israel|ukraine|diplomacy|embassy)\b/.test(text)) {
    return "International Relations";
  }
  return "Polity & Governance";
}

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

function deriveDomainLabel(
  url: string,
  rssSourceTag: string,
  fallback: string
): string {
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

function parseRssXml(
  xml: string,
  fallbackSource: string,
  subjectHint?: string
): Array<LiveGroundedArticle & { epochMs: number }> {
  const itemMatches = xml.match(/<item\b[^>]*>[\s\S]*?<\/item>/gi) || [];
  const results: Array<LiveGroundedArticle & { epochMs: number }> = [];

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
    if (!/[A-Za-z]{3,}/.test(title)) continue;

    const { iso, readable, epochMs } = toIstDateInfo(rawPubDate);
    const sourceLabel = deriveDomainLabel(link, rawSource, fallbackSource);
    const summary = stripTags(rawDesc).slice(0, 360);

    results.push({
      title,
      url: link,
      sourceLabel,
      pubDateISO: iso,
      pubDateReadable: readable,
      summary: summary || title,
      subjectHint: inferArticleSubject(title, summary, subjectHint || "All Subjects"),
      epochMs,
    });
  }

  return results;
}

async function fetchRssUrl(
  url: string,
  fallbackSource: string,
  subjectHint?: string
): Promise<Array<LiveGroundedArticle & { epochMs: number }>> {
  try {
    const res = await fetch(url, {
      headers: {
        "User-Agent": "Mozilla/5.0 (compatible; SankalpPrepBot/1.0)",
        Accept: "application/rss+xml, application/xml, text/xml, */*",
      },
      signal: AbortSignal.timeout(7000),
    });
    if (!res.ok) return [];
    const xml = await res.text();
    if (!/<item\b/i.test(xml)) return [];
    return parseRssXml(xml, fallbackSource, subjectHint);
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
  strictSameDate?: boolean;
  monthISO?: string;
}): Promise<LiveGroundedArticle[]> {
  const isAllSubjects = options.subject === "All Subjects";
  const cfg =
    SUBJECT_RSS_CONFIG[options.subject] ||
    SUBJECT_RSS_CONFIG["Polity & Governance"];
  const isStatePsc =
    options.examId === "APPSC_G1" ||
    options.examId === "APPSC_G2" ||
    options.examId === "TGPSC" ||
    options.subject === "AP/TS State Affairs";

  const [yr, mo, dy] = options.dateISO.split("-").map(Number);
  const dtUtc = new Date(Date.UTC(yr, mo - 1, dy));
  const fullReadableDate = dtUtc.toLocaleDateString("en-IN", {
    day: "numeric",
    month: "long",
    year: "numeric",
    timeZone: "UTC",
  });
  const fullMonthLabel = dtUtc.toLocaleDateString("en-IN", {
    month: "long",
    year: "numeric",
    timeZone: "UTC",
  });

  const periodFilter = options.monthISO ? fullMonthLabel : fullReadableDate;

  const feedJobs: Array<Promise<Array<LiveGroundedArticle & { epochMs: number }>>> = [];

  if (isAllSubjects) {
    const digestQuery = encodeURIComponent(
      `site:pib.gov.in OR site:thehindu.com OR site:indianexpress.com OR site:livemint.com OR site:rbi.org.in India ${periodFilter}`
    );
    const pibQuery = encodeURIComponent(
      `site:pib.gov.in OR site:rbi.org.in OR site:ddnews.gov.in India ${periodFilter}`
    );
    feedJobs.push(
      fetchRssUrl(
        "https://pib.gov.in/RssMain.aspx?ModId=6&Lang=1&Regid=3",
        "pib.gov.in",
        "Polity & Governance"
      ),
      fetchRssUrl(
        "https://www.thehindu.com/news/national/feeder/default.rss",
        "thehindu.com",
        "Polity & Governance"
      ),
      fetchRssUrl(
        "https://indianexpress.com/section/india/feed/",
        "indianexpress.com",
        "Polity & Governance"
      ),
      fetchRssUrl(
        "https://www.thehindu.com/business/Economy/feeder/default.rss",
        "thehindu.com",
        "Economy & Banking"
      ),
      fetchRssUrl(
        "https://indianexpress.com/section/business/economy/feed/",
        "indianexpress.com",
        "Economy & Banking"
      ),
      fetchRssUrl(
        "https://www.livemint.com/rss/economy",
        "livemint.com",
        "Economy & Banking"
      ),
      fetchRssUrl(
        "https://www.thehindu.com/sci-tech/energy-and-environment/feeder/default.rss",
        "thehindu.com",
        "Environment & Ecology"
      ),
      fetchRssUrl(
        "https://www.thehindu.com/sci-tech/science/feeder/default.rss",
        "thehindu.com",
        "Science & Tech"
      ),
      fetchRssUrl(
        "https://www.thehindu.com/news/international/feeder/default.rss",
        "thehindu.com",
        "International Relations"
      ),
      fetchRssUrl(
        "https://rbi.org.in/pressreleases_rss.xml",
        "rbi.org.in",
        "Economy & Banking"
      ),
      fetchRssUrl(
        `https://news.google.com/rss/search?q=${digestQuery}&hl=en-IN&gl=IN&ceid=IN:en`,
        "PIB / The Hindu / IE / Mint"
      ),
      fetchRssUrl(
        `https://news.google.com/rss/search?q=${pibQuery}&hl=en-IN&gl=IN&ceid=IN:en`,
        "pib.gov.in / rbi.org.in"
      )
    );
    if (isStatePsc) {
      feedJobs.push(
        fetchRssUrl(
          "https://www.thehindu.com/news/national/andhra-pradesh/feeder/default.rss",
          "thehindu.com (AP)",
          "AP/TS State Affairs"
        ),
        fetchRssUrl(
          "https://www.thehindu.com/news/national/telangana/feeder/default.rss",
          "thehindu.com (Telangana)",
          "AP/TS State Affairs"
        )
      );
    }
  } else {
    const googleSiteQuery = encodeURIComponent(
      `site:pib.gov.in OR site:thehindu.com OR site:indianexpress.com OR site:rbi.org.in ${cfg.queryTerms} "${periodFilter}"`
    );
    const googleBroadQuery = encodeURIComponent(
      `site:pib.gov.in OR site:thehindu.com OR site:indianexpress.com OR site:ddnews.gov.in ${cfg.queryTerms.split(" ").slice(0, 4).join(" ")} ${periodFilter}`
    );
    const googlePibQuery = encodeURIComponent(
      `site:pib.gov.in OR site:ddnews.gov.in India ${
        isStatePsc ? "Andhra Pradesh Telangana " : ""
      }${cfg.queryTerms.split(" ").slice(0, 3).join(" ")} ${
        options.monthISO ? fullMonthLabel : ""
      }`
    );

    feedJobs.push(
      fetchRssUrl(
        `https://news.google.com/rss/search?q=${googleSiteQuery}&hl=en-IN&gl=IN&ceid=IN:en`,
        "Google News Verified",
        options.subject
      ),
      fetchRssUrl(
        `https://news.google.com/rss/search?q=${googleBroadQuery}&hl=en-IN&gl=IN&ceid=IN:en`,
        "PIB / The Hindu / IE",
        options.subject
      ),
      fetchRssUrl(
        `https://news.google.com/rss/search?q=${googlePibQuery}&hl=en-IN&gl=IN&ceid=IN:en`,
        "pib.gov.in / ddnews.gov.in",
        options.subject
      ),
      fetchRssUrl(cfg.hinduUrl, "thehindu.com", options.subject),
      ...(cfg.extraUrls || []).map((u) =>
        fetchRssUrl(u, "Verified Official Feed", options.subject)
      )
    );

    if (isStatePsc) {
      feedJobs.push(
        fetchRssUrl(
          "https://www.thehindu.com/news/national/andhra-pradesh/feeder/default.rss",
          "thehindu.com (AP)",
          "AP/TS State Affairs"
        ),
        fetchRssUrl(
          "https://www.thehindu.com/news/national/telangana/feeder/default.rss",
          "thehindu.com (Telangana)",
          "AP/TS State Affairs"
        )
      );
    }
  }

  const settled = await Promise.all(feedJobs);
  const merged = settled.flat();

  const isPreferredDirectUrl = (url: string): boolean => {
    const lower = url.toLowerCase();
    return (
      lower.includes("pib.gov.in") ||
      lower.includes("thehindu.com") ||
      lower.includes("indianexpress.com") ||
      lower.includes("livemint.com") ||
      lower.includes("rbi.org.in")
    );
  };

  // Prioritize direct official/news domains ahead of news.google.com redirect links
  merged.sort((a, b) => {
    const aPref = isPreferredDirectUrl(a.url) ? 0 : /news\.google\.com/i.test(a.url) ? 2 : 1;
    const bPref = isPreferredDirectUrl(b.url) ? 0 : /news\.google\.com/i.test(b.url) ? 2 : 1;
    if (aPref !== bPref) return aPref - bPref;
    return b.epochMs - a.epochMs;
  });

  const seenUrl = new Set<string>();
  const seenTitle = new Set<string>();
  const exactDateMatches: LiveGroundedArticle[] = [];
  const monthMatches: LiveGroundedArticle[] = [];
  const fallbackPool: Array<LiveGroundedArticle & { dist: number }> = [];
  const freshestPool: Array<LiveGroundedArticle & { epochMs: number }> = [];

  for (const item of merged) {
    const normTitle = item.title
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, " ")
      .trim();
    if (!normTitle || seenUrl.has(item.url) || seenTitle.has(normTitle)) continue;

    if (
      /\b(cricket|ipl|bollywood|tollywood|box office|actress|actor|trailer|bigg boss|horoscope|astrology|daily editorial analysis|current affairs roundup|news roundup|daily current affairs quiz|weekly compilation|monthly compilation|upsc editorial summary)\b/i.test(
        item.title
      )
    ) {
      continue;
    }

    seenUrl.add(item.url);
    seenTitle.add(normTitle);

    const { epochMs, ...cleanItem } = item;
    freshestPool.push({ ...cleanItem, epochMs });

    if (options.monthISO) {
      if (item.pubDateISO.startsWith(options.monthISO)) {
        monthMatches.push(cleanItem);
      }
      continue;
    }

    if (item.pubDateISO === options.dateISO) {
      exactDateMatches.push(cleanItem);
      continue;
    }

    const signedDist = dateDistanceDays(item.pubDateISO, options.dateISO);
    const absDist = Math.abs(signedDist);
    if (absDist <= 5) {
      fallbackPool.push({ ...cleanItem, dist: absDist });
    }
  }

  if (options.monthISO) {
    if (monthMatches.length > 0) return monthMatches.slice(0, 20);
    freshestPool.sort((a, b) => b.epochMs - a.epochMs);
    return freshestPool.slice(0, 14).map(({ epochMs: _e, ...rest }) => rest);
  }

  if (exactDateMatches.length > 0) {
    return exactDateMatches.slice(0, 18);
  }

  if (options.strictSameDate) {
    return [];
  }

  if (fallbackPool.length > 0) {
    fallbackPool.sort((a, b) => a.dist - b.dist);
    return fallbackPool.slice(0, 14).map(({ dist: _dist, ...rest }) => rest);
  }

  // Ultimate live backstop: return newest verified RSS articles preferring direct domains
  freshestPool.sort((a, b) => {
    const aPref = isPreferredDirectUrl(a.url) ? 0 : /news\.google\.com/i.test(a.url) ? 2 : 1;
    const bPref = isPreferredDirectUrl(b.url) ? 0 : /news\.google\.com/i.test(b.url) ? 2 : 1;
    if (aPref !== bPref) return aPref - bPref;
    return b.epochMs - a.epochMs;
  });
  return freshestPool.slice(0, 12).map(({ epochMs: _e, ...rest }) => rest);
}
