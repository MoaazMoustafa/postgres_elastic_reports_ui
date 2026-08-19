/**
 * A JSON parser that keeps track of where things are.
 *
 * `JSON.parse` throws away every offset, so a violation found by walking the
 * parsed tree cannot be pointed at in the editor. This parser keeps the byte
 * range of each value and of each object key, which is what turns "aggregation
 * size may not exceed 1000" into a squiggle under the offending number.
 *
 * It is not a validating parser: it assumes the text is already known-good JSON
 * (the editor runs CodeMirror's own syntax linter first) and simply returns
 * null if it trips over anything.
 */

export interface JsonNode {
  value: unknown
  /** Offset of the first character of this value. */
  from: number
  /** Offset just past the last character of this value. */
  to: number
  /** Present for objects, in source order. */
  props?: JsonProp[]
  /** Present for arrays. */
  items?: JsonNode[]
}

export interface JsonProp {
  name: string
  /** Range of the quoted key token, including its quotes. */
  keyFrom: number
  keyTo: number
  node: JsonNode
}

class Reader {
  pos = 0
  readonly text: string

  constructor(text: string) {
    this.text = text
  }

  ws(): void {
    while (this.pos < this.text.length && /\s/.test(this.text[this.pos])) this.pos++
  }

  peek(): string {
    return this.text[this.pos]
  }

  expect(char: string): void {
    if (this.text[this.pos] !== char) throw new Error(`expected ${char} at ${this.pos}`)
    this.pos++
  }
}

function parseValue(r: Reader): JsonNode {
  r.ws()
  const from = r.pos
  const char = r.peek()

  if (char === '{') return parseObject(r, from)
  if (char === '[') return parseArray(r, from)
  if (char === '"') {
    const value = parseString(r)
    return { value, from, to: r.pos }
  }

  // Numbers, true, false, null: scan to the next structural character.
  const end = findLiteralEnd(r.text, r.pos)
  const raw = r.text.slice(r.pos, end)
  r.pos = end
  return { value: JSON.parse(raw) as unknown, from, to: end }
}

function findLiteralEnd(text: string, start: number): number {
  let i = start
  while (i < text.length && !/[,}\]\s]/.test(text[i])) i++
  return i
}

function parseString(r: Reader): string {
  const start = r.pos
  r.expect('"')
  while (r.pos < r.text.length) {
    const char = r.text[r.pos]
    if (char === '\\') {
      r.pos += 2
      continue
    }
    r.pos++
    if (char === '"') break
  }
  return JSON.parse(r.text.slice(start, r.pos)) as string
}

function parseObject(r: Reader, from: number): JsonNode {
  r.expect('{')
  const props: JsonProp[] = []
  const value: Record<string, unknown> = {}

  r.ws()
  if (r.peek() === '}') {
    r.pos++
    return { value, from, to: r.pos, props }
  }

  for (;;) {
    r.ws()
    const keyFrom = r.pos
    const name = parseString(r)
    const keyTo = r.pos
    r.ws()
    r.expect(':')
    const node = parseValue(r)
    props.push({ name, keyFrom, keyTo, node })
    value[name] = node.value

    r.ws()
    if (r.peek() === ',') {
      r.pos++
      continue
    }
    r.expect('}')
    break
  }

  return { value, from, to: r.pos, props }
}

function parseArray(r: Reader, from: number): JsonNode {
  r.expect('[')
  const items: JsonNode[] = []
  const value: unknown[] = []

  r.ws()
  if (r.peek() === ']') {
    r.pos++
    return { value, from, to: r.pos, items }
  }

  for (;;) {
    const node = parseValue(r)
    items.push(node)
    value.push(node.value)

    r.ws()
    if (r.peek() === ',') {
      r.pos++
      continue
    }
    r.expect(']')
    break
  }

  return { value, from, to: r.pos, items }
}

/** Returns null when the text is not parseable rather than throwing. */
export function parseWithPositions(text: string): JsonNode | null {
  try {
    const reader = new Reader(text)
    const node = parseValue(reader)
    reader.ws()
    return reader.pos === text.length ? node : null
  } catch {
    return null
  }
}
