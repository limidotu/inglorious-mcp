// A short, readable excerpt of a long declaration: the outline of its blocks (the lines nearest the
// top level first, and the first lines of every block before the later lines of any one), with
// `// ...` where lines were left out. Short declarations are returned whole.
import { FIRST, NEXT, NONE, NOT_FOUND, TOP_LEVEL } from "../numbers.js"
import { blankComments } from "./scan.js"

const OPENERS = new Set(["{", "[", "("])
const CLOSERS = new Set(["}", "]", ")"])
const GAP_ROOM = 4

/** `{ text, from, to, elided }` for the lines of `code` (1-based, inclusive) that are shown. */
export function excerptOf(code, maxLines) {
  const lines = code.split("\n")
  if (lines.length <= maxLines)
    return { text: code, from: NEXT, to: lines.length, elided: NONE }
  const info = outline(lines)
  const order = lines
    .map((_, at) => at)
    .filter((at) => lines[at].trim() !== "")
    .sort(
      (a, b) =>
        info[a].depth - info[b].depth || info[a].rank - info[b].rank || a - b,
    )
  let keep = maxLines
  let picked = pick(order, info, keep)
  while (picked.size > maxLines && keep > NEXT) {
    keep--
    picked = pick(order, info, keep)
  }
  const out = []
  let previous = NOT_FOUND
  for (const at of [...picked].sort((a, b) => a - b)) {
    if (previous !== NOT_FOUND && skipsCode(lines, previous, at))
      out.push(`${indentOf(lines[at])}// ...`)
    out.push(lines[at])
    previous = at
  }
  if (previous < lines.length - NEXT) out.push("// ...")
  return {
    text: out.join("\n"),
    from: NEXT,
    to: lines.length,
    elided: lines.length - picked.size,
  }
}

function pick(order, info, keep) {
  const picked = new Set(order.slice(FIRST, keep))
  picked.add(FIRST)
  for (const at of [...picked]) {
    const closer = info[at].closer
    if (closer !== NOT_FOUND && picked.size < keep + GAP_ROOM)
      picked.add(closer)
  }
  return picked
}

function indentOf(line) {
  return /^\s*/.exec(line)[FIRST]
}

// For every line: the bracket depth it starts at (a line that begins with a closer counts as the
// outer level), its position among the lines of that block, and the line closing the block it opens.
function outline(lines) {
  const blank = blankComments(lines.join("\n")).split("\n")
  const info = lines.map(() => ({
    depth: TOP_LEVEL,
    rank: NONE,
    closer: NOT_FOUND,
  }))
  const counters = [NONE]
  const openers = []
  let depth = TOP_LEVEL
  blank.forEach((line, at) => {
    const lead = leadingClosers(line)
    const start = Math.max(TOP_LEVEL, depth - lead)
    counters[start] ??= NONE
    info[at].depth = start
    info[at].rank = counters[start]++
    for (const char of stripStrings(line)) {
      if (OPENERS.has(char)) {
        depth++
        counters[depth] = NONE
        openers.push({ at, depth })
      } else if (CLOSERS.has(char)) {
        const open = openers.pop()
        if (open && open.at !== at) info[open.at].closer = at
        depth = Math.max(TOP_LEVEL, depth - NEXT)
      }
    }
  })
  return info
}

function leadingClosers(line) {
  const match = /^\s*[}\])]+/.exec(line)
  return match ? match[FIRST].trim().length : NONE
}

function stripStrings(line) {
  return line.replace(/(["'`])(?:\\.|(?!\1).)*\1/g, "")
}

// Whether any line with code in it lies between two shown lines.
function skipsCode(lines, from, to) {
  return lines.slice(from + NEXT, to).some((line) => line.trim() !== "")
}
