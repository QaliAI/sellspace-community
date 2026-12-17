import { existsSync } from 'node:fs'
import { readFile } from 'node:fs/promises'
import { describe, it } from 'node:test'
import assert from 'node:assert/strict'
import { URL } from 'node:url'
import { fileURLToPath } from 'node:url'
import { loadEnv } from 'vite'
import { siteOrigin } from '../src/siteOrigin.mjs'

const distUrl = new URL('../dist/', import.meta.url)
const origin = siteOrigin(loadEnv('production', fileURLToPath(new URL('..', import.meta.url))).VITE_SITE_URL)

async function readDist(path) {
  const fileUrl = new URL(path, distUrl)
  assert.ok(existsSync(fileUrl), `Expected ${path} to exist in dist`)
  return readFile(fileUrl, 'utf8')
}

describe('SEO build artifacts', () => {
  it('publishes crawl directives and a canonical sitemap', async () => {
    const robots = await readDist('robots.txt')
    const sitemap = await readDist('sitemap.xml')

    assert.match(robots, /User-agent: \*/)
    if (origin) {
      assert.match(robots, /User-agent: OAI-SearchBot/)
      assert.ok(robots.includes(`Sitemap: ${origin}/sitemap.xml`))
      for (const path of ['/', '/demo', '/community', '/coworking-revenue-leak-audit']) {
        assert.ok(sitemap.includes(`<loc>${origin}${path}</loc>`))
      }
    } else {
      assert.match(robots, /Disallow: \//)
      assert.doesNotMatch(sitemap, /<loc>/)
    }
  })

  it('prerenders the home page with crawlable copy, canonical metadata, and schema', async () => {
    const html = await readDist('index.html')

    assert.match(html, /Your coworking space is leaking revenue between inquiry and move-in\./)
    assert.match(html, /<title>SellSpace — The revenue layer for coworking operators<\/title>/)
    if (origin) {
      assert.ok(html.includes(`<link rel="canonical" href="${origin}/">`))
      assert.match(html, /<meta property="og:title" content="SellSpace — The revenue layer for coworking operators">/)
      assert.match(html, /"@type": "SoftwareApplication"/)
      assert.match(html, /"@type": "FAQPage"/)
    } else {
      assert.match(html, /noindex,nofollow/)
      assert.doesNotMatch(html, /rel="canonical"|application\/ld\+json|fonts\.(googleapis|gstatic)\.com|www\.sellspace\.ai/)
    }
    assert.match(html, /class="seo-static-fallback"/)
    assert.match(html, /background: #090D1A/)
    assert.doesNotMatch(html, /CoworkingSpace\.ai/)
    assert.match(html, /Does SellSpace replace OfficeRnD or Nexudus\?/)
  })

  it('publishes an llms.txt guide for AI crawlers', async () => {
    const llms = await readDist('llms.txt')

    assert.match(llms, /# SellSpace AI/)
    assert.match(llms, /Coworking CRM/)
    assert.match(llms, /Operator demo \(no login\): \/demo/)
  })

  it('prerenders the shareable demo route as a distinct canonical page', async () => {
    const html = await readDist('demo/index.html')

    assert.match(html, /Coworking Agent Command Center/)
    assert.match(html, /<title>Coworking Agent Command Center Demo \| SellSpace AI<\/title>/)
    if (origin) assert.ok(html.includes(`<link rel="canonical" href="${origin}/demo">`))
    else assert.doesNotMatch(html, /rel="canonical"/)
  })

  it('prerenders the revenue leak audit route with an agent-friendly form target', async () => {
    const html = await readDist('coworking-revenue-leak-audit/index.html')

    assert.match(html, /Free Coworking Revenue Leak Audit/)
    assert.match(html, /<title>Coworking Revenue Leak Audit \| SellSpace AI<\/title>/)
    if (origin) assert.ok(html.includes(`<link rel="canonical" href="${origin}/coworking-revenue-leak-audit">`))
    else assert.doesNotMatch(html, /rel="canonical"/)
    assert.match(html, /data-mcp-action="request-revenue-leak-audit"/)
    assert.match(html, /action="\/api\/revenue-leak-audit"/)
  })
})
