import type { McpServer } from "@modelcontextprotocol/server"

export interface ServerOptions {
  /** The version the server reports to clients. Defaults to `0.0.0`. */
  version?: string
  /**
   * Register only `search`, `get-example`, `get-api` and `validate-imports`, with no resources
   * and no prompts. Defaults to `false`.
   */
  slim?: boolean
}

/** The tools registered in slim mode. */
export const SLIM_TOOLS: readonly string[]

/**
 * Creates the Inglorious Forge MCP server with its 14 tools, the skill and doc resources and the prompts.
 *
 * Connect it to any MCP transport. The `inglorious-mcp` command does it
 * for stdio.
 */
export function createServer(options?: ServerOptions): McpServer
