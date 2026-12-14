// SkiHero has its own look, so it is never mistaken for HouseHero on the
// home screen: an ice-blue palette and a mountain icon. These checks keep the
// manifest, the page's theme colour and the stylesheet in step, and make sure
// HouseHero's purple does not creep back in.
import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'

const root = new URL('../', import.meta.url)
const read = (path: string) => readFileSync(new URL(path, root), 'utf8')

const HOUSEHERO_PURPLE = ['#5b4fc4', '#453aa6', '#a49aef', '#100e1f', '#f6f5fa']

/** The value of a custom property in the light (first) or dark :root block. */
function cssVar(css: string, name: string, block: 'light' | 'dark'): string {
  const darkStart = css.indexOf('@media (prefers-color-scheme: dark)')
  const part = block === 'light' ? css.slice(0, darkStart) : css.slice(darkStart)
  const match = part.match(new RegExp(`--${name}:\\s*(#[0-9a-f]{6})`, 'i'))
  if (!match) throw new Error(`--${name} missing in the ${block} block`)
  return match[1].toLowerCase()
}

function luminance(hex: string): number {
  const channels = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255)
  const [r, g, b] = channels.map((c) => (c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4))
  return 0.2126 * r + 0.7152 * g + 0.0722 * b
}

function contrast(a: string, b: string): number {
  const [hi, lo] = [luminance(a), luminance(b)].sort((x, y) => y - x)
  return (hi + 0.05) / (lo + 0.05)
}

/** Width and height from a PNG's IHDR chunk. */
function pngSize(path: string): [number, number] {
  const bytes = readFileSync(new URL(path, root))
  expect(bytes.subarray(1, 4).toString('latin1')).toBe('PNG')
  return [bytes.readUInt32BE(16), bytes.readUInt32BE(20)]
}

describe('SkiHero branding', () => {
  const css = read('src/styles.css')
  const manifest = JSON.parse(read('public/manifest.webmanifest')) as {
    theme_color: string
    background_color: string
    icons: { src: string; sizes: string; purpose: string }[]
  }
  const html = read('index.html')

  it('uses the same accent in the manifest, the page and the stylesheet', () => {
    const accent = cssVar(css, 'accent', 'light')
    expect(manifest.theme_color.toLowerCase()).toBe(accent)
    expect(manifest.background_color.toLowerCase()).toBe(cssVar(css, 'bg', 'light'))
    expect(html).toContain(`content="${accent}" media="(prefers-color-scheme: light)"`)
    expect(html).toContain(`content="${cssVar(css, 'bg', 'dark')}" media="(prefers-color-scheme: dark)"`)
  })

  it("carries none of HouseHero's purple", () => {
    for (const text of [css, html, JSON.stringify(manifest)]) {
      for (const colour of HOUSEHERO_PURPLE) expect(text.toLowerCase()).not.toContain(colour)
    }
  })

  it('keeps text readable in both themes (WCAG AA, 4.5:1)', () => {
    for (const block of ['light', 'dark'] as const) {
      const v = (name: string) => cssVar(css, name, block)
      expect(contrast(v('on-accent'), v('accent'))).toBeGreaterThanOrEqual(4.5)
      expect(contrast(v('text'), v('bg'))).toBeGreaterThanOrEqual(4.5)
      expect(contrast(v('text-muted'), v('bg'))).toBeGreaterThanOrEqual(4.5)
      expect(contrast(v('text-muted'), v('surface-2'))).toBeGreaterThanOrEqual(4.5)
      expect(contrast(v('accent'), v('surface'))).toBeGreaterThanOrEqual(4.5)
      expect(contrast(v('accent'), v('accent-soft'))).toBeGreaterThanOrEqual(4.5)
    }
  })

  it('ships every icon the manifest names, at its stated size', () => {
    for (const icon of manifest.icons) {
      const [w, h] = pngSize(`public/${icon.src.replace('./', '')}`)
      expect(`${w}x${h}`).toBe(icon.sizes)
    }
    expect(manifest.icons.some((icon) => icon.purpose === 'maskable')).toBe(true)
    expect(pngSize('public/icons/badge-96.png')).toEqual([96, 96])
  })
})
