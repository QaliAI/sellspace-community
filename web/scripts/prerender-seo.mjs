import { mkdir, readFile, writeFile } from 'node:fs/promises'
import { loadEnv } from 'vite'
import { siteOrigin } from '../src/siteOrigin.mjs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'

const __dirname = dirname(fileURLToPath(import.meta.url))
const distDir = join(__dirname, '..', 'dist')
const siteUrl = siteOrigin(loadEnv('production', dirname(distDir)).VITE_SITE_URL)
const heroImage = `${siteUrl}/assets/coworking-space-hero.png`
// Do not emit sitemap lastmod without a verified per-page content modification date.

// Shared FAQ content — surfaced as visible copy on the homepage and as
// FAQPage JSON-LD here so answer engines (ChatGPT, Perplexity, Gemini,
// Google AI Overviews) can cite SellSpace directly. Keep in sync with the
// visible FAQ in src/HormoziFunnel.tsx and the schema in src/seo.ts.
const homepageFaqs = [
  {
    q: 'Does SellSpace replace OfficeRnD or Nexudus?',
    a: 'No. SellSpace runs alongside the coworking software you already use. OfficeRnD, Nexudus, and similar systems run workspace operations; SellSpace handles the sales side: inquiries, tours, proposals, follow-up, and pipeline. In this release it does not sync with those systems; you bring their data in by CSV.',
  },
  {
    q: 'Can SellSpace work with my current coworking software?',
    a: 'Yes, alongside it. Import members, leads, or deals by CSV from your workspace platform, HubSpot, or Pipedrive, and send website form leads to SellSpace with a workspace ingestion credential. Live API sync with workspace platforms, calendars, payments, and access control is not built in this release.',
  },
  {
    q: 'Is this for single-location spaces or multi-location operators?',
    a: 'Both. Single-location teams use SellSpace to tighten response and follow-up. Multi-location operators use it to compare pipeline, occupancy pressure, and stuck revenue across locations.',
  },
  {
    q: 'What does the revenue leak audit include?',
    a: 'We review lead capture, speed-to-lead, tour booking, proposal follow-up, space matching, and occupancy goals. The output is a practical map of where leads, tours, and proposals are getting stuck.',
  },
  {
    q: 'How does SellSpace use AI?',
    a: 'The Community Edition does not call an AI model. Reply drafts are templates filled from details stored on the lead, and the dashboard flags stalled deals and overdue follow-ups from your own records. Nothing is sent without a person sending it. AI features will be opt-in and use your own provider key.',
  },
  {
    q: 'Can my community manager use it without technical training?',
    a: 'Yes. The workflow is built for community managers and sales teams: who to call, which tour to prep, which proposal needs follow-up, and which draft is ready for review.',
  },
]

function faqPageSchema(faqs) {
  return {
    '@context': 'https://schema.org',
    '@type': 'FAQPage',
    mainEntity: faqs.map((item) => ({
      '@type': 'Question',
      name: item.q,
      acceptedAnswer: { '@type': 'Answer', text: item.a },
    })),
  }
}

function faqCrawlHtml(faqs) {
  const items = faqs
    .map((item) => `            <div><h3>${item.q}</h3><p>${item.a}</p></div>`)
    .join('\n')
  return `          <section>
            <h2>Coworking CRM FAQ</h2>
${items}
          </section>`
}

const routes = [
  {
    path: '/',
    priority: '1.0',
    title: 'SellSpace — The revenue layer for coworking operators',
    description:
      'Coworking CRM and revenue recovery for leads, tours, proposals and move-ins. Works alongside OfficeRnD, Nexudus and the tools your space already uses.',
    keywords:
      'coworking CRM, coworking CRM software, coworking revenue platform, flex space sales software, coworking lead and tour management',
    crawlHtml: `
      <main class="seo-static-fallback">
        <div class="seo-fallback-shell">
          <img src="/assets/sellspace-logo-lockup.png" alt="SellSpace.ai">
          <h1>Your coworking space is leaking revenue between inquiry and move-in.</h1>
          <p>SellSpace.ai keeps every inquiry in one workspace, shows the follow-ups that are due, and makes the tours and proposals that are getting stuck visible. Bring existing records in by CSV from OfficeRnD, Nexudus, HubSpot or Pipedrive; live sync is not part of this release.</p>
          <p>No sales pressure. We'll show you where leads, tours, and proposals are getting stuck.</p>
          <p><a href="/coworking-revenue-leak-audit">Get Free Revenue Leak Audit</a> · <a href="/demo">View Sample Operator Console</a></p>
${faqCrawlHtml(homepageFaqs)}
        </div>
      </main>
    `,
    schema: [
      {
        '@context': 'https://schema.org',
        '@type': 'Organization',
        name: 'SellSpace AI',
        url: `${siteUrl}/`,
      },
      {
        '@context': 'https://schema.org',
        '@type': 'SoftwareApplication',
        name: 'SellSpace AI',
        applicationCategory: 'BusinessApplication',
        operatingSystem: 'Web',
        url: `${siteUrl}/`,
        description:
          'Coworking CRM and revenue recovery for leads, tours, proposals and move-ins. Works alongside OfficeRnD, Nexudus and the tools your space already uses.',
        offers: {
          '@type': 'Offer',
          priceCurrency: 'USD',
          availability: 'https://schema.org/InStock',
        },
      },
      faqPageSchema(homepageFaqs),
    ],
  },
  {
    path: '/demo',
    priority: '0.7',
    title: 'Coworking Agent Command Center Demo | SellSpace AI',
    description:
      'Explore a shareable SellSpace AI command center demo for market-aware coworking agents, pricing alerts, launch tasks, and owner briefings.',
    keywords: 'coworking AI demo, coworking agent command center, coworking automation dashboard',
    crawlHtml: `
      <main class="seo-static-fallback">
        <div class="seo-fallback-shell">
          <img src="/assets/sellspace-logo-lockup.png" alt="SellSpace.ai">
          <h1>Coworking Agent Command Center</h1>
          <p>The SellSpace AI demo shows a location-specific command center for coworking leads, tours, proposals, access, billing, and revenue signals.</p>
          <ul>
            <li>Location profile and connected coworking tools.</li>
            <li>Market, pricing, lead, broker, and owner briefing workflows.</li>
            <li>Launch tasks, alerts, revenue ideas, and operator-ready activity feeds.</li>
          </ul>
          <p><a href="/coworking-revenue-leak-audit">Request a live build</a></p>
        </div>
      </main>
    `,
    schema: [
      {
        '@context': 'https://schema.org',
        '@type': 'SoftwareApplication',
        name: 'Coworking Agent Command Center Demo',
        applicationCategory: 'BusinessApplication',
        operatingSystem: 'Web',
        url: `${siteUrl}/demo`,
        description:
          'Explore a shareable SellSpace AI command center demo for market-aware coworking agents, pricing alerts, launch tasks, and owner briefings.',
      },
    ],
  },
  {
    path: '/coworking-revenue-leak-audit',
    priority: '0.9',
    title: 'Coworking Revenue Leak Audit | SellSpace AI',
    description:
      'Request a free Coworking Revenue Leak Audit to find missed leads, slow tour follow-up, support drag, billing handoff gaps, and AI automation wins.',
    keywords: 'coworking revenue leak audit, coworking lead response audit, coworking automation audit',
    crawlHtml: `
      <main class="seo-static-fallback">
        <div class="seo-fallback-shell">
          <img src="/assets/sellspace-logo-lockup.png" alt="SellSpace.ai">
          <h1>Free Coworking Revenue Leak Audit</h1>
          <p>SellSpace AI reviews lead response, tour follow-up, proposal quality, broker vacancy distribution, billing handoffs, and access workflows to find the first revenue leak worth fixing.</p>
          <ul>
            <li>Missed coworking leads and slow speed-to-lead.</li>
            <li>Tour booking, no-show follow-up, and proposal handoff gaps.</li>
            <li>Billing recovery, access-control sync, and daily owner briefing opportunities.</li>
          </ul>
          <form action="/api/revenue-leak-audit" method="post" data-mcp-action="request-revenue-leak-audit" data-mcp-description="Request a free Coworking Revenue Leak Audit from SellSpace AI.">
            <label>Work email <input type="email" name="email" autocomplete="email" required></label>
            <label>Space or company <input type="text" name="company" autocomplete="organization" required></label>
            <label>Current coworking platform <select name="platform"><option>OfficeRnD</option><option>Nexudus</option><option>Coworks</option><option>Other / not sure</option></select></label>
            <label>First workflow to fix <select name="workflow"><option>Lead response and tours</option><option>Member support</option><option>Billing and revenue recovery</option><option>Daily owner brief</option></select></label>
            <button type="submit">Request my audit</button>
          </form>
        </div>
      </main>
    `,
    schema: [
      {
        '@context': 'https://schema.org',
        '@type': 'Service',
        name: 'Free Coworking Revenue Leak Audit',
        provider: {
          '@type': 'Organization',
          name: 'SellSpace AI',
          url: `${siteUrl}/`,
        },
        areaServed: 'US',
        serviceType: 'Coworking AI automation audit',
        url: `${siteUrl}/coworking-revenue-leak-audit`,
        description:
          'Request a free Coworking Revenue Leak Audit to find missed leads, slow tour follow-up, support drag, billing handoff gaps, and AI automation wins.',
      },
    ],
  },
  {
    path: '/community',
    priority: '0.8',
    title: 'SellSpace Community | Open-Source Coworking CRM',
    description:
      'SellSpace Community is the open-source Apache-2.0 CRM for coworking and flexible workspace operators. Run it locally with Docker or on your own Supabase project.',
    keywords: 'open source coworking CRM, self-hosted coworking CRM, SellSpace Community',
    crawlHtml: `
      <main class="seo-static-fallback">
        <div class="seo-fallback-shell">
          <img src="/assets/sellspace-logo-lockup.png" alt="SellSpace.ai">
          <h1>SellSpace Community — open-source CRM built for coworking and flexible workspace operators.</h1>
          <p>Download, customize, and run SellSpace Community under Apache-2.0 with your own infrastructure.</p>
          <ul>
            <li>Open source (Apache-2.0): run locally with Docker or on your own Supabase project.</li>
            <li>Bring the leads you already have by CSV and keep your workspace data in your own database.</li>
            <li>Community contributions through code, documentation, and reproducible bug reports.</li>
          </ul>
          <p><a href="/demo">Try the sample CRM</a></p>
        </div>
      </main>
    `,
    schema: [
      {
        '@context': 'https://schema.org',
        '@type': 'SoftwareApplication',
        name: 'SellSpace Community',
        applicationCategory: 'BusinessApplication',
        operatingSystem: 'Web',
        url: `${siteUrl}/community`,
        description:
          'Open-source Apache-2.0 CRM for coworking and flexible workspace operators.',
        offers: {
          '@type': 'Offer',
          price: '0',
          priceCurrency: 'USD',
          availability: 'https://schema.org/InStock',
        },
      },
    ],
  },
]

function canonicalUrl(path) {
  return path === '/' ? `${siteUrl}/` : `${siteUrl}${path}`
}

function escapeAttribute(value) {
  return value.replaceAll('&', '&amp;').replaceAll('"', '&quot;').replaceAll('<', '&lt;')
}

function renderSeoHead(route) {
  if (!siteUrl) return '<!-- route-seo:start --><meta name="robots" content="noindex,nofollow"><!-- route-seo:end -->'
  const canonical = canonicalUrl(route.path)
  const schema = JSON.stringify(route.schema, null, 2).replaceAll('<', '\\u003c')

  return `<!-- route-seo:start -->
    <link rel="canonical" href="${canonical}">
    <meta name="robots" content="index,follow">
    <meta name="keywords" content="${escapeAttribute(route.keywords)}">
    <meta property="og:type" content="website">
    <meta property="og:site_name" content="SellSpace AI">
    <meta property="og:title" content="${escapeAttribute(route.title)}">
    <meta property="og:description" content="${escapeAttribute(route.description)}">
    <meta property="og:url" content="${canonical}">
    <meta property="og:image" content="${heroImage}">
    <meta name="twitter:card" content="summary_large_image">
    <meta name="twitter:title" content="${escapeAttribute(route.title)}">
    <meta name="twitter:description" content="${escapeAttribute(route.description)}">
    <meta name="twitter:image" content="${heroImage}">
    <script type="application/ld+json" data-route-schema="true">
${schema}
    </script>
    <!-- route-seo:end -->`
}

function injectRoute(baseHtml, route) {
  return baseHtml
    .replace(/<title>[\s\S]*?<\/title>/, `<title>${route.title}</title>`)
    .replace(
      /<meta\s+name="description"\s+content="[\s\S]*?"\s*\/?>/,
      `<meta name="description" content="${escapeAttribute(route.description)}">`,
    )
    .replace(/<!-- route-seo:start -->[\s\S]*?<!-- route-seo:end -->/, renderSeoHead(route))
    .replace(/<div id="root">[\s\S]*?<\/div>/, `<div id="root">${route.crawlHtml}</div>`)
}

function sitemapXml() {
  const urls = routes
    .map(
      (route) => `  <url>
    <loc>${canonicalUrl(route.path)}</loc>
    <changefreq>weekly</changefreq>
    <priority>${route.priority}</priority>
  </url>`,
    )
    .join('\n')

  return `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">
${urls}
</urlset>
`
}

async function writeRoute(baseHtml, route) {
  const html = injectRoute(baseHtml, route)
  const routeDir = route.path === '/' ? distDir : join(distDir, route.path.slice(1))
  await mkdir(routeDir, { recursive: true })
  await writeFile(join(routeDir, 'index.html'), html)
}

const baseHtml = await readFile(join(distDir, 'index.html'), 'utf8')

await Promise.all(routes.map((route) => writeRoute(baseHtml, route)))
await writeFile(join(distDir, 'sitemap.xml'), siteUrl ? sitemapXml() : '<?xml version="1.0" encoding="UTF-8"?><urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9"/>\n')
await writeFile(
  join(distDir, 'robots.txt'),
  !siteUrl ? 'User-agent: *\nDisallow: /\n' : `User-agent: *
Allow: /

User-agent: OAI-SearchBot
Allow: /

User-agent: GPTBot
Allow: /

User-agent: ChatGPT-User
Allow: /

User-agent: PerplexityBot
Allow: /

User-agent: ClaudeBot
Allow: /

User-agent: Claude-Web
Allow: /

User-agent: Google-Extended
Allow: /

Sitemap: ${siteUrl}/sitemap.xml
`,
)
