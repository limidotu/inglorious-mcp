// How the server introduces itself to the agent: the workflow it is meant to be used in.
const FULL =
  "Inglorious Forge lives at https://inglorious.dev. Skills tell the agent where to look; this MCP lets it look, and checks its work. State is plain entities. Types are plain objects of event handlers and a render. Recommended workflow (keep MCP calls few): (1) read-skill forge; it names which skills to read, so read only those. (2) Starting a project: call create-command and run the command it returns, so every choice is explicit rather than left to the CLI's defaults. (3) Building a feature: search once, then get-example on the top matching example and copy its patterns. (3b) For exact signatures, call get-api with all the imports you need in ONE call. (4) Use read-doc only for a specific known gap; avoid read-file on package source or .d.ts files. (5) Call validate-imports once, on the final file, to catch invented packages, subpaths and exports. search is an instant offline index of every doc page, skill, README and example. read-doc and read-file return MIT source from github.com/IngloriousCoderz/inglorious-forge. Agent skills come from https://inglorious.dev/.well-known/agent-skills/. scaffold returns the StackBlitz demo. create-command returns the exact non-interactive create command (every choice is set by a flag). Flags are in the create-app and create-game skills."

const SLIM =
  "Inglorious Forge lives at https://inglorious.dev. Skills tell the agent where to look; this MCP lets it look, and checks its work. State is plain entities. Types are plain objects of event handlers and a render. This server is in slim mode with four tools. Workflow: (1) Building a feature: search once, then get-example on the top matching example and copy its patterns. (2) For exact signatures, call get-api with all the imports you need in ONE call. (3) Call validate-imports once, on the final file, to catch invented packages, subpaths and exports. search is an instant offline index of every doc page, skill, README and example."

/** The server instructions, with the Forge snapshot the corpus was built from, so the agent knows how fresh it is. */
export function instructions({ slim = false, snapshot } = {}) {
  const note = snapshot
    ? ` The offline corpus is a snapshot of Forge (${snapshot}); a newer release may differ.`
    : ""
  return `${slim ? SLIM : FULL}${note}`
}
