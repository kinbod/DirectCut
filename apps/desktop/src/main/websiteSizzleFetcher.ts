// Copyright (c) 2026 方知微 (Fang Zhiwei) — DirectCut
// Author: 方知微 (@superfang119) | GPL-3.0-or-later OR Commercial

import dns from 'node:dns'
import http from 'node:http'
import https from 'node:https'
import net from 'node:net'
import type {
  FetchWebsiteSnapshotOptions,
  ValidatePublicSizzleUrlResult,
  WebsiteSizzleSnapshot
} from '../shared/overnightSizzleTypes'

const DEFAULT_TIMEOUT_MS = 8_000
const DEFAULT_MAX_BYTES = 512 * 1024
const DEFAULT_MAX_REDIRECTS = 3
const DEFAULT_SNIPPET_CHARS = 4_000
const DEFAULT_USER_AGENT = 'DirectCut-SizzleFetcher/2.4 (+https://github.com/superfang-119/DirectCut)'

function normalizeHostname(raw: string): string {
  let host = raw.trim().toLowerCase()
  if (host.startsWith('[') && host.endsWith(']')) {
    host = host.slice(1, -1)
  }
  while (host.endsWith('.')) {
    host = host.slice(0, -1)
  }
  return host
}

function parseIpv4Octets(ip: string): [number, number, number, number] | null {
  const parts = ip.split('.')
  if (parts.length !== 4) return null
  const out: number[] = []
  for (const part of parts) {
    if (!/^\d+$/.test(part)) return null
    const n = Number(part)
    if (!Number.isInteger(n) || n < 0 || n > 255) return null
    out.push(n)
  }
  return [out[0], out[1], out[2], out[3]]
}

function expandIpv6ToGroups(ip: string): number[] | null {
  let clean = ip.trim().toLowerCase()
  const zoneIdx = clean.indexOf('%')
  if (zoneIdx >= 0) {
    clean = clean.slice(0, zoneIdx)
  }

  // Handle trailing dotted-quad IPv4 inside IPv6 (e.g. ::ffff:127.0.0.1)
  const lastColon = clean.lastIndexOf(':')
  if (lastColon >= 0 && clean.includes('.')) {
    const ipv4Tail = clean.slice(lastColon + 1)
    const octets = parseIpv4Octets(ipv4Tail)
    if (!octets) return null
    const hi = ((octets[0] << 8) | octets[1]).toString(16)
    const lo = ((octets[2] << 8) | octets[3]).toString(16)
    clean = `${clean.slice(0, lastColon + 1)}${hi}:${lo}`
  }

  const dblParts = clean.split('::')
  if (dblParts.length > 2) return null

  const left = dblParts[0] ? dblParts[0].split(':').filter(Boolean) : []
  const right = dblParts.length === 2 && dblParts[1] ? dblParts[1].split(':').filter(Boolean) : []

  let fullHex: string[]
  if (dblParts.length === 2) {
    const missing = 8 - (left.length + right.length)
    if (missing < 0) return null
    fullHex = [...left, ...new Array<string>(missing).fill('0'), ...right]
  } else {
    if (left.length !== 8) return null
    fullHex = left
  }

  if (fullHex.length !== 8) return null
  const groups: number[] = []
  for (const seg of fullHex) {
    if (!/^[0-9a-f]{1,4}$/.test(seg)) return null
    groups.push(Number.parseInt(seg, 16))
  }
  return groups
}

function getBlockedIpv4Reason(octets: [number, number, number, number], allowLoopback: boolean): string | null {
  const [a, b] = octets
  if (a === 0) return 'Blocked unspecified/current network (0.0.0.0/8)'
  if (a === 10) return 'Blocked private network (10.0.0.0/8)'
  if (a === 100 && b >= 64 && b <= 127) return 'Blocked carrier-grade NAT network (100.64.0.0/10)'
  if (a === 127) {
    return allowLoopback ? null : 'Blocked loopback address (127.0.0.0/8)'
  }
  if (a === 169 && b === 254) return 'Blocked link-local / cloud metadata address (169.254.0.0/16)'
  if (a === 172 && b >= 16 && b <= 31) return 'Blocked private network (172.16.0.0/12)'
  if (a === 192 && b === 168) return 'Blocked private network (192.168.0.0/16)'
  if (a >= 224) return 'Blocked multicast/reserved IPv4 address'
  return null
}

function getBlockedIpReason(rawIp: string, allowLoopback: boolean): string | null {
  const ip = rawIp.trim().toLowerCase()
  const family = net.isIP(ip)
  if (family === 4) {
    const octets = parseIpv4Octets(ip)
    if (!octets) return 'Invalid IPv4 address'
    return getBlockedIpv4Reason(octets, allowLoopback)
  }
  if (family === 6) {
    const groups = expandIpv6ToGroups(ip)
    if (!groups) return 'Invalid IPv6 address'

    const isAllZero = groups.every((g) => g === 0)
    if (isAllZero) return 'Blocked unspecified IPv6 address (::)'

    const isLoopback = groups.slice(0, 7).every((g) => g === 0) && groups[7] === 1
    if (isLoopback) {
      return allowLoopback ? null : 'Blocked loopback IPv6 address (::1)'
    }

    // IPv4-mapped IPv6 ::ffff:0:0/96
    const isIpv4Mapped =
      groups[0] === 0 &&
      groups[1] === 0 &&
      groups[2] === 0 &&
      groups[3] === 0 &&
      groups[4] === 0 &&
      groups[5] === 0xffff
    if (isIpv4Mapped) {
      const octets: [number, number, number, number] = [
        (groups[6] >> 8) & 0xff,
        groups[6] & 0xff,
        (groups[7] >> 8) & 0xff,
        groups[7] & 0xff
      ]
      return getBlockedIpv4Reason(octets, allowLoopback)
    }

    // 6to4 2002::/16 carrying embedded IPv4
    if (groups[0] === 0x2002) {
      const octets: [number, number, number, number] = [
        (groups[1] >> 8) & 0xff,
        groups[1] & 0xff,
        (groups[2] >> 8) & 0xff,
        groups[2] & 0xff
      ]
      const v4Reason = getBlockedIpv4Reason(octets, allowLoopback)
      if (v4Reason) return `Blocked 6to4 embedded IPv4: ${v4Reason}`
    }

    const first = groups[0]
    if (first >= 0xfc00 && first <= 0xfdff) {
      return 'Blocked unique local IPv6 address (fc00::/7)'
    }
    if (first >= 0xfe80 && first <= 0xfebf) {
      return 'Blocked link-local IPv6 address (fe80::/10)'
    }
    if (first >= 0xff00) {
      return 'Blocked multicast IPv6 address (ff00::/8)'
    }
    return null
  }
  return 'Invalid IP address'
}

export async function validatePublicSizzleUrl(
  rawUrl: string,
  allowLoopback = false
): Promise<ValidatePublicSizzleUrlResult> {
  if (typeof rawUrl !== 'string' || !rawUrl.trim()) {
    return { ok: false, errorCode: 'INVALID_URL', error: 'URL must be a non-empty string' }
  }

  let parsed: URL
  try {
    parsed = new URL(rawUrl.trim())
  } catch {
    return { ok: false, errorCode: 'INVALID_URL', error: `Invalid URL: ${rawUrl}` }
  }

  if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
    return {
      ok: false,
      errorCode: 'PROTOCOL_BLOCKED',
      error: `Blocked protocol "${parsed.protocol}"; only http: and https: are allowed`
    }
  }

  if (parsed.username || parsed.password) {
    return {
      ok: false,
      errorCode: 'CREDENTIALS_BLOCKED',
      error: 'Blocked URL containing embedded credentials'
    }
  }

  const hostname = normalizeHostname(parsed.hostname)
  if (!hostname) {
    return { ok: false, errorCode: 'INVALID_HOST', error: 'URL hostname is empty' }
  }

  if (hostname.endsWith('.local') || hostname.endsWith('.internal')) {
    return {
      ok: false,
      errorCode: 'HOST_BLOCKED',
      error: `Blocked internal hostname: ${hostname}`
    }
  }

  const isLocalhostName = hostname === 'localhost' || hostname.endsWith('.localhost')
  if (isLocalhostName && !allowLoopback) {
    return {
      ok: false,
      errorCode: 'HOST_BLOCKED',
      error: `Blocked localhost hostname: ${hostname}`
    }
  }

  const ipFamily = net.isIP(hostname)
  if (ipFamily !== 0) {
    const blocked = getBlockedIpReason(hostname, allowLoopback)
    if (blocked) {
      return { ok: false, errorCode: 'IP_BLOCKED', error: `${blocked} (${hostname})` }
    }
    return {
      ok: true,
      url: parsed,
      hostname,
      resolvedAddresses: [hostname]
    }
  }

  let records: Array<{ address: string; family: number }>
  try {
    records = await dns.promises.lookup(hostname, { all: true, verbatim: true })
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err)
    return {
      ok: false,
      errorCode: 'DNS_FAILED',
      error: `DNS lookup failed for ${hostname}: ${msg}`
    }
  }

  if (!Array.isArray(records) || records.length === 0) {
    return {
      ok: false,
      errorCode: 'DNS_EMPTY',
      error: `DNS lookup returned no addresses for ${hostname}`
    }
  }

  const resolvedAddresses: string[] = []
  for (const record of records) {
    const blocked = getBlockedIpReason(record.address, allowLoopback)
    if (blocked) {
      return {
        ok: false,
        errorCode: 'IP_BLOCKED',
        error: `${blocked} (resolved ${hostname} -> ${record.address})`
      }
    }
    resolvedAddresses.push(record.address)
  }

  return {
    ok: true,
    url: parsed,
    hostname,
    resolvedAddresses
  }
}

function decodeHtmlEntities(input: string): string {
  return input
    .replace(/&nbsp;/gi, ' ')
    .replace(/&amp;/gi, '&')
    .replace(/&lt;/gi, '<')
    .replace(/&gt;/gi, '>')
    .replace(/&quot;/gi, '"')
    .replace(/&#39;|&apos;/gi, "'")
    .replace(/&#(\d+);/g, (_, num: string) => {
      const code = Number.parseInt(num, 10)
      return Number.isFinite(code) && code > 0 && code <= 0x10ffff
        ? String.fromCodePoint(code)
        : _
    })
    .replace(/&#x([0-9a-f]+);/gi, (_, hex: string) => {
      const code = Number.parseInt(hex, 16)
      return Number.isFinite(code) && code > 0 && code <= 0x10ffff
        ? String.fromCodePoint(code)
        : _
    })
}

function stripTagsAndNormalize(html: string): string {
  const withoutScripts = html
    .replace(/<script\b[\s\S]*?<\/script>/gi, ' ')
    .replace(/<style\b[\s\S]*?<\/style>/gi, ' ')
    .replace(/<noscript\b[\s\S]*?<\/noscript>/gi, ' ')
    .replace(/<!--[\s\S]*?-->/g, ' ')
  const withoutTags = withoutScripts.replace(/<[^>]+>/g, ' ')
  return decodeHtmlEntities(withoutTags).replace(/\s+/g, ' ').trim()
}

function parseAttributes(tagStr: string): Record<string, string> {
  const attrs: Record<string, string> = {}
  const attrRe = /([a-zA-Z_:][\w:.-]*)\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s"'=<>`]+))/g
  let match: RegExpExecArray | null
  while ((match = attrRe.exec(tagStr)) !== null) {
    const key = match[1].toLowerCase()
    const val = match[2] ?? match[3] ?? match[4] ?? ''
    attrs[key] = decodeHtmlEntities(val).trim()
  }
  return attrs
}

function normalizeHexColor(raw?: string): string | undefined {
  if (!raw) return undefined
  const m = raw.trim().match(/^#([0-9a-f]{3}|[0-9a-f]{6})$/i)
  if (!m) return undefined
  const hex = m[1].toLowerCase()
  if (hex.length === 3) {
    return `#${hex[0]}${hex[0]}${hex[1]}${hex[1]}${hex[2]}${hex[2]}`
  }
  return `#${hex}`
}

function extractBrandColor(html: string, metas: Array<Record<string, string>>): string | undefined {
  // 1. Meta theme-color / msapplication-TileColor
  for (const meta of metas) {
    const name = (meta.name || meta.property || '').toLowerCase()
    if (name === 'theme-color' || name === 'msapplication-tilecolor') {
      const normalized = normalizeHexColor(meta.content)
      if (normalized) return normalized
    }
  }

  // 2. Semantic CSS custom properties inside <style> or inline styles
  const cssVarRe =
    /--(?:brand|primary|accent)(?:-[a-z0-9-]+)?\s*:\s*(#[0-9a-f]{3,6})\b/gi
  const cssVarMatch = cssVarRe.exec(html)
  if (cssVarMatch) {
    const normalized = normalizeHexColor(cssVarMatch[1])
    if (normalized) return normalized
  }

  // 3. Fallback non-monochrome hex inside <style> tags
  const styleBlocks = html.match(/<style\b[\s\S]*?<\/style>/gi) || []
  for (const block of styleBlocks) {
    const hexRe = /#([0-9a-f]{6}|[0-9a-f]{3})\b/gi
    let m: RegExpExecArray | null
    while ((m = hexRe.exec(block)) !== null) {
      const normalized = normalizeHexColor(`#${m[1]}`)
      if (normalized && normalized !== '#ffffff' && normalized !== '#000000') {
        return normalized
      }
    }
  }

  return undefined
}

function extractHtmlFields(html: string): {
  title: string
  description: string
  brandColor?: string
  headings: string[]
  bullets: string[]
  rawHtmlSnippet: string
} {
  const metas: Array<Record<string, string>> = []
  const metaRe = /<meta\b[^>]*>/gi
  let metaMatch: RegExpExecArray | null
  while ((metaMatch = metaRe.exec(html)) !== null) {
    metas.push(parseAttributes(metaMatch[0]))
  }

  const titleMatch = html.match(/<title\b[^>]*>([\s\S]*?)<\/title>/i)
  let title = titleMatch ? stripTagsAndNormalize(titleMatch[1]) : ''
  if (!title) {
    const ogTitle = metas.find(
      (m) => (m.property || m.name || '').toLowerCase() === 'og:title'
    )
    title = ogTitle?.content?.trim() || ''
  }

  const descMeta = metas.find((m) => (m.name || '').toLowerCase() === 'description')
  const ogDescMeta = metas.find(
    (m) => (m.property || m.name || '').toLowerCase() === 'og:description'
  )
  const description = (descMeta?.content || ogDescMeta?.content || '').trim()

  const brandColor = extractBrandColor(html, metas)

  const headings: string[] = []
  const seenHeadings = new Set<string>()
  const headingRe = /<h[1-3]\b[^>]*>([\s\S]*?)<\/h[1-3]>/gi
  let hMatch: RegExpExecArray | null
  while ((hMatch = headingRe.exec(html)) !== null && headings.length < 12) {
    const text = stripTagsAndNormalize(hMatch[1])
    if (text && !seenHeadings.has(text)) {
      seenHeadings.add(text)
      headings.push(text)
    }
  }

  const bullets: string[] = []
  const seenBullets = new Set<string>()
  const liRe = /<li\b[^>]*>([\s\S]*?)<\/li>/gi
  let liMatch: RegExpExecArray | null
  while ((liMatch = liRe.exec(html)) !== null && bullets.length < 20) {
    const text = stripTagsAndNormalize(liMatch[1])
    if (text.length >= 2 && !seenBullets.has(text)) {
      seenBullets.add(text)
      bullets.push(text)
    }
  }

  const rawHtmlSnippet = html.slice(0, DEFAULT_SNIPPET_CHARS)

  return {
    title,
    description,
    ...(brandColor ? { brandColor } : {}),
    headings,
    bullets,
    rawHtmlSnippet
  }
}

interface RawHopResponse {
  statusCode: number
  headers: http.IncomingHttpHeaders
  body: Buffer
  byteLength: number
  truncated: boolean
}

function performPinnedHttpGet(
  targetUrl: URL,
  pinnedAddresses: string[],
  timeoutMs: number,
  maxBytes: number,
  userAgent: string,
  extraHeaders: Record<string, string> | undefined,
  signal?: AbortSignal
): Promise<RawHopResponse> {
  return new Promise<RawHopResponse>((resolve, reject) => {
    if (signal?.aborted) {
      reject(new Error('Website fetch aborted'))
      return
    }

    const isHttps = targetUrl.protocol === 'https:'
    const client = isHttps ? https : http

    const pinnedLookup = (
      _hostname: string,
      options: { all?: boolean } | number | undefined,
      callback: (
        err: NodeJS.ErrnoException | null,
        address: string | dns.LookupAddress[],
        family?: number
      ) => void
    ): void => {
      const wantAll = typeof options === 'object' && options !== null && options.all === true
      if (wantAll) {
        const list: dns.LookupAddress[] = pinnedAddresses.map((addr) => ({
          address: addr,
          family: net.isIP(addr) === 6 ? 6 : 4
        }))
        callback(null, list)
        return
      }
      const first = pinnedAddresses[0]
      callback(null, first, net.isIP(first) === 6 ? 6 : 4)
    }

    let settled = false
    const finishResolve = (val: RawHopResponse): void => {
      if (settled) return
      settled = true
      cleanup()
      resolve(val)
    }
    const finishReject = (err: Error): void => {
      if (settled) return
      settled = true
      cleanup()
      reject(err)
    }

    const onAbort = (): void => {
      req.destroy(new Error('Website fetch aborted'))
      finishReject(new Error('Website fetch aborted'))
    }

    const req = client.request(
      {
        protocol: targetUrl.protocol,
        hostname: targetUrl.hostname.replace(/^\[|\]$/g, ''),
        port: targetUrl.port || (isHttps ? 443 : 80),
        path: `${targetUrl.pathname}${targetUrl.search}`,
        method: 'GET',
        lookup: pinnedLookup,
        headers: {
          'User-Agent': userAgent,
          Accept: 'text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8',
          'Accept-Encoding': 'identity',
          ...(extraHeaders ?? {})
        }
      },
      (res) => {
        const statusCode = res.statusCode ?? 0
        if (statusCode >= 300 && statusCode < 400 && res.headers.location) {
          res.resume()
          finishResolve({
            statusCode,
            headers: res.headers,
            body: Buffer.alloc(0),
            byteLength: 0,
            truncated: false
          })
          return
        }

        const chunks: Buffer[] = []
        let totalBytes = 0
        let truncated = false

        res.on('data', (chunk: Buffer | string) => {
          if (settled) return
          const buf = Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk)
          const remaining = maxBytes - totalBytes
          if (remaining <= 0) {
            truncated = true
            res.destroy()
            finishResolve({
              statusCode,
              headers: res.headers,
              body: Buffer.concat(chunks, totalBytes),
              byteLength: totalBytes,
              truncated: true
            })
            return
          }
          if (buf.length > remaining) {
            chunks.push(buf.subarray(0, remaining))
            totalBytes += remaining
            truncated = true
            res.destroy()
            finishResolve({
              statusCode,
              headers: res.headers,
              body: Buffer.concat(chunks, totalBytes),
              byteLength: totalBytes,
              truncated: true
            })
            return
          }
          chunks.push(buf)
          totalBytes += buf.length
        })

        res.on('end', () => {
          finishResolve({
            statusCode,
            headers: res.headers,
            body: Buffer.concat(chunks, totalBytes),
            byteLength: totalBytes,
            truncated
          })
        })

        res.on('error', (err) => {
          if (truncated) {
            finishResolve({
              statusCode,
              headers: res.headers,
              body: Buffer.concat(chunks, totalBytes),
              byteLength: totalBytes,
              truncated: true
            })
            return
          }
          finishReject(err instanceof Error ? err : new Error(String(err)))
        })
      }
    )

    const timer = setTimeout(() => {
      req.destroy(new Error(`Website fetch timed out after ${timeoutMs}ms`))
      finishReject(new Error(`Website fetch timed out after ${timeoutMs}ms`))
    }, timeoutMs)

    const cleanup = (): void => {
      clearTimeout(timer)
      if (signal) {
        signal.removeEventListener('abort', onAbort)
      }
    }

    if (signal) {
      signal.addEventListener('abort', onAbort, { once: true })
    }

    req.on('error', (err) => {
      finishReject(err instanceof Error ? err : new Error(String(err)))
    })

    req.end()
  })
}

export async function fetchSafeWebsiteSnapshot(
  rawUrl: string,
  opts?: FetchWebsiteSnapshotOptions
): Promise<WebsiteSizzleSnapshot> {
  const allowLoopback = opts?.allowLoopback === true
  const timeoutMs =
    typeof opts?.timeoutMs === 'number' && Number.isFinite(opts.timeoutMs) && opts.timeoutMs > 0
      ? Math.floor(opts.timeoutMs)
      : DEFAULT_TIMEOUT_MS
  const maxBytes =
    typeof opts?.maxBytes === 'number' && Number.isFinite(opts.maxBytes) && opts.maxBytes > 0
      ? Math.floor(opts.maxBytes)
      : DEFAULT_MAX_BYTES
  const maxRedirects =
    typeof opts?.maxRedirects === 'number' && Number.isFinite(opts.maxRedirects) && opts.maxRedirects >= 0
      ? Math.floor(opts.maxRedirects)
      : DEFAULT_MAX_REDIRECTS
  const userAgent = opts?.userAgent?.trim() || DEFAULT_USER_AGENT
  const deadline = Date.now() + timeoutMs

  let currentUrl = rawUrl
  const redirectChain: string[] = []

  for (let hop = 0; hop <= maxRedirects; hop += 1) {
    const remainingMs = deadline - Date.now()
    if (remainingMs <= 0) {
      throw new Error(`Website fetch timed out after ${timeoutMs}ms`)
    }

    const validation = await validatePublicSizzleUrl(currentUrl, allowLoopback)
    if (!validation.ok || !validation.url || !validation.resolvedAddresses?.length) {
      throw new Error(
        `SSRF_BLOCKED: ${validation.error || 'URL validation failed'} [${validation.errorCode || 'BLOCKED'}]`
      )
    }

    const hopRes = await performPinnedHttpGet(
      validation.url,
      validation.resolvedAddresses,
      remainingMs,
      maxBytes,
      userAgent,
      opts?.headers,
      opts?.signal
    )

    if (hopRes.statusCode >= 300 && hopRes.statusCode < 400 && hopRes.headers.location) {
      if (hop >= maxRedirects) {
        throw new Error(`Too many redirects (exceeded ${maxRedirects})`)
      }
      const nextUrl = new URL(hopRes.headers.location, validation.url).toString()
      redirectChain.push(validation.url.toString())
      currentUrl = nextUrl
      continue
    }

    const contentTypeHeader = hopRes.headers['content-type']
    const contentType = Array.isArray(contentTypeHeader)
      ? contentTypeHeader[0] || ''
      : contentTypeHeader || ''

    const html = hopRes.body.toString('utf8')
    const extracted = extractHtmlFields(html)

    return {
      requestedUrl: rawUrl,
      finalUrl: validation.url.toString(),
      redirectChain,
      statusCode: hopRes.statusCode,
      contentType,
      fetchedAt: Date.now(),
      byteLength: hopRes.byteLength,
      truncated: hopRes.truncated,
      ...extracted
    }
  }

  throw new Error(`Too many redirects (exceeded ${maxRedirects})`)
}
