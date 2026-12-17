import { siteOrigin } from './siteOrigin.mjs'

export const SITE_URL = siteOrigin(import.meta.env.VITE_SITE_URL)

export type SeoRoute = {
  path: string
  title: string
  description: string
  keywords: string[]
}

export const seoRoutes: SeoRoute[] = [
  {
    path: '/',
    title: 'SellSpace — Coworking Revenue Leak Recovery Platform',
    description:
      'Coworking CRM for leads, tours, proposals and move-ins. Bring existing records in by CSV from OfficeRnD, Nexudus, HubSpot or Pipedrive; live sync is not included.',
    keywords: [
      'coworking CRM',
      'coworking revenue platform',
      'flex space sales software',
      'coworking lead and tour management',
    ],
  },
  {
    path: '/demo',
    title: 'SellSpace — Sample Coworking Operator Console',
    description:
      'Explore a sample SellSpace operator console for coworking lead response, tour follow-up, proposal recovery, and occupancy intelligence.',
    keywords: [
      'coworking demo',
      'coworking revenue tool demo',
      'coworking automation demo',
    ],
  },
  {
    path: '/coworking-revenue-leak-audit',
    title: 'SellSpace — Free Coworking Revenue Leak Teardown',
    description:
      'Get a free revenue-leak teardown to identify missed leads, tour follow-up issues, and available suite vacancies.',
    keywords: [
      'coworking revenue leak audit',
      'coworking lead response audit',
      'coworking automation audit',
    ],
  },
  {
    path: '/community',
    title: 'SellSpace Community — Open-Source Coworking CRM (Apache-2.0)',
    description:
      'SellSpace Community is the open-source Apache-2.0 CRM for coworking and flexible workspace operators. Run it locally with Docker or on your own Supabase project.',
    keywords: [
      'open source coworking CRM',
      'self-hosted coworking CRM',
      'SellSpace Community',
      'open source flex space software',
    ],
  },
  {
    path: '/app',
    title: 'SellSpace — Coworking Operator Console',
    description:
      'The SellSpace coworking operator console for lead response, tour follow-up, proposal recovery, and revenue visibility.',
    keywords: [
      'coworking CRM',
      'workspace CRM platform',
      'coworking sales dashboard',
      'flexible workspace pipeline',
    ],
  },
]

export function normalizePath(pathname: string) {
  if (!pathname || pathname === '/') {
    return '/'
  }

  return pathname.replace(/\/+$/, '') || '/'
}

export function getSeoRoute(pathname: string) {
  const normalizedPath = normalizePath(pathname)
  return seoRoutes.find((route) => route.path === normalizedPath) ?? seoRoutes[0]
}

export function canonicalUrl(pathname: string) {
  if (!SITE_URL) return null
  const normalizedPath = normalizePath(pathname)
  return normalizedPath === '/' ? `${SITE_URL}/` : `${SITE_URL}${normalizedPath}`
}

// Homepage FAQ — kept in sync with the visible FAQ in HormoziFunnel.tsx and the
// FAQPage JSON-LD in scripts/prerender-seo.mjs (required: schema must match visible copy).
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

function faqPageSchema() {
  return {
    '@context': 'https://schema.org',
    '@type': 'FAQPage',
    mainEntity: homepageFaqs.map((item) => ({
      '@type': 'Question',
      name: item.q,
      acceptedAnswer: { '@type': 'Answer', text: item.a },
    })),
  }
}

export function structuredDataForRoute(route: SeoRoute) {
  if (!SITE_URL || route.path === '/app') return []
  const organization = {
    '@context': 'https://schema.org',
    '@type': 'Organization',
    name: 'SellSpace AI',
    url: `${SITE_URL}/`,
  }

  const product = {
    '@context': 'https://schema.org',
    '@type': 'SoftwareApplication',
    name: 'SellSpace AI',
    applicationCategory: 'BusinessApplication',
    operatingSystem: 'Web',
    url: canonicalUrl(route.path),
    description: route.description,
    offers: {
      '@type': 'Offer',
      priceCurrency: 'USD',
      availability: 'https://schema.org/InStock',
    },
  }

  if (route.path === '/coworking-revenue-leak-audit') {
    return [
      organization,
      {
        '@context': 'https://schema.org',
        '@type': 'Service',
        name: 'Free Coworking Revenue Leak Audit',
        provider: {
          '@type': 'Organization',
          name: 'SellSpace AI',
          url: `${SITE_URL}/`,
        },
        areaServed: 'US',
        serviceType: 'Coworking AI automation audit',
        url: canonicalUrl(route.path),
        description: route.description,
      },
    ]
  }

  if (route.path === '/app') {
    return [
      organization,
      {
        '@context': 'https://schema.org',
        '@type': 'SoftwareApplication',
        name: 'Coworking CRM & SellSpace AI Command Console',
        provider: {
          '@type': 'Organization',
          name: 'SellSpace AI',
          url: `${SITE_URL}/`,
        },
        url: canonicalUrl(route.path),
        description: route.description,
      },
    ]
  }

  if (route.path === '/') {
    return [organization, product, faqPageSchema()]
  }

  return [organization, product]
}
