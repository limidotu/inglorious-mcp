#!/usr/bin/env node
import { readFileSync } from "node:fs"
import process from "node:process"

import { serveStdio } from "@modelcontextprotocol/server/stdio"

import { createServer } from "./server.js"

const ARGS_FROM = 2 // after node and the script
const HELP = `inglorious-mcp: an MCP server for Inglorious Forge, over stdio.

  inglorious-mcp [--slim]

  --slim   register only search, get-example, get-api and validate-imports
           (no resources, no prompts). Same as INGLORIOUS_MCP_TOOLS=slim.
`

const args = process.argv.slice(ARGS_FROM)
if (args.includes("--help") || args.includes("-h")) {
  process.stdout.write(HELP)
} else {
  const slim =
    args.includes("--slim") || process.env.INGLORIOUS_MCP_TOOLS === "slim"
  const { version } = JSON.parse(
    readFileSync(new URL("../package.json", import.meta.url), "utf8"),
  )
  void serveStdio(() => createServer({ version, slim }))
  console.error(
    `inglorious-mcp ${version}${slim ? " (slim)" : ""} listening on stdio`,
  )
}
