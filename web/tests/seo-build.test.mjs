import { existsSync } from 'node:fs'
import { readFile } from 'node:fs/promises'
import { describe, it } from 'node:test'
import assert from 'node:assert/strict'
import { URL } from 'node:url'

const distUrl = new URL('../dist/', import.meta.url)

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
    assert.match(robots, /User-agent: OAI-SearchBot/)
    assert.match(robots, /Sitemap: https:\/\/www\.sellspace\.ai\/sitemap\.xml/)

    assert.match(sitemap, /<loc>https:\/\/www\.sellspace\.ai\/<\/loc>/)
    assert.match(sitemap, /<loc>https:\/\/www\.sellspace\.ai\/demo<\/loc>/)
    assert.match(
      sitemap,
      /<loc>https:\/\/www\.sellspace\.ai\/coworking-revenue-leak-audit<\/loc>/,
    )
  })

  it('prerenders the home page with crawlable copy, canonical metadata, and schema', async () => {
    const html = await readDist('index.html')

    assert.match(html, /Your coworking space is leaking revenue between inquiry and move-in\./)
    assert.match(html, /<title>SellSpace — The revenue layer for coworking operators<\/title>/)
    assert.match(html, /<link rel="canonical" href="https:\/\/www\.sellspace\.ai\/">/)
    assert.match(html, /<meta property="og:title" content="SellSpace — The revenue layer for coworking operators">/)
    assert.match(html, /class="seo-static-fallback"/)
    assert.match(html, /background: #090D1A/)
    assert.doesNotMatch(html, /CoworkingSpace\.ai/)
    assert.match(html, /<script type="application\/ld\+json">/)
    assert.match(html, /"@type": "SoftwareApplication"/)
    // AEO/GEO: FAQ content + FAQPage schema must be present for answer engines.
    assert.match(html, /"@type": "FAQPage"/)
    assert.match(html, /Does SellSpace replace OfficeRnD or Nexudus\?/)
  })

  it('publishes an llms.txt guide for AI crawlers', async () => {
    const llms = await readDist('llms.txt')

    assert.match(llms, /# SellSpace AI/)
    assert.match(llms, /Coworking CRM/)
    assert.match(llms, /https:\/\/www\.sellspace\.ai\//)
  })

  it('prerenders the shareable demo route as a distinct canonical page', async () => {
    const html = await readDist('demo/index.html')

    assert.match(html, /Coworking Agent Command Center/)
    assert.match(html, /<title>Coworking Agent Command Center Demo \| SellSpace AI<\/title>/)
    assert.match(html, /<link rel="canonical" href="https:\/\/www\.sellspace\.ai\/demo">/)
  })

  it('prerenders the revenue leak audit route with an agent-friendly form target', async () => {
    const html = await readDist('coworking-revenue-leak-audit/index.html')

    assert.match(html, /Free Coworking Revenue Leak Audit/)
    assert.match(html, /<title>Coworking Revenue Leak Audit \| SellSpace AI<\/title>/)
    assert.match(
      html,
      /<link rel="canonical" href="https:\/\/www\.sellspace\.ai\/coworking-revenue-leak-audit">/,
    )
    assert.match(html, /data-mcp-action="request-revenue-leak-audit"/)
    assert.match(html, /action="\/api\/revenue-leak-audit"/)
  })
})
