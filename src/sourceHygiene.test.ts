import { readdirSync, readFileSync, statSync } from 'node:fs'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'

// A merge conflict left in a file can still build: in CSS the browser simply
// drops the rules around the markers (that is how the week card's hidden day
// labels once showed on screen). So no file may carry the markers.

const root = join(import.meta.dirname ?? __dirname, '..')
const DIRS = ['src', 'e2e', 'supabase', 'public']
const EXTENSIONS = /\.(ts|tsx|css|sql|html|json|js|md)$/

function files(dir: string): string[] {
  let found: string[] = []
  let names: string[] = []
  try {
    names = readdirSync(dir)
  } catch {
    return found
  }
  for (const name of names) {
    if (name === 'node_modules' || name.startsWith('.')) continue
    const path = join(dir, name)
    if (statSync(path).isDirectory()) found = found.concat(files(path))
    else if (EXTENSIONS.test(name)) found.push(path)
  }
  return found
}

describe('the source files', () => {
  it('carry no merge-conflict markers', () => {
    const marked = DIRS.flatMap((dir) => files(join(root, dir))).filter((path) =>
      /^(<{7} |={7}$|>{7} )/m.test(readFileSync(path, 'utf8')),
    )
    expect(marked).toEqual([])
  })

  it('keep the stylesheet\'s braces balanced', () => {
    const css = readFileSync(join(root, 'src', 'styles.css'), 'utf8').replace(/\/\*[\s\S]*?\*\//g, '')
    expect(css.split('{').length).toBe(css.split('}').length)
  })

  it('keep the rule that hides text from the eye but not from screen readers', () => {
    const css = readFileSync(join(root, 'src', 'styles.css'), 'utf8')
    expect(css).toMatch(/^\.visually-hidden \{[^}]*clip: rect\(0 0 0 0\)/m)
  })
})
