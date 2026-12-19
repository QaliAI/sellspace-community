// Runs after `vite build`. A copy that carries its own public website under
// scripts/site/ pre-renders those pages here. The Community Edition has none,
// so the build is the CRM alone and this does nothing.
import { existsSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath, pathToFileURL } from 'node:url'

const sitePrerender = join(dirname(fileURLToPath(import.meta.url)), 'site', 'prerender-seo.mjs')
if (existsSync(sitePrerender)) await import(pathToFileURL(sitePrerender).href)
