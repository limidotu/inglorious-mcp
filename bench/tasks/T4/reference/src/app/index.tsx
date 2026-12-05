import type { AppApi } from "#types"

import { Message } from "./message"

export const App = {
  render(api: AppApi) {
    const { isPaused } = api.getEntity("latency")?.realtime ?? {}
    return (
      <div>
        <h1>
          {/* @ts-expect-error - JSX components are entity type names, not imports */}
          <Message entityId="message1" />, <Message entityId="message2" />,{" "}
          {/* @ts-expect-error - JSX components are entity type names, not imports */}
          <Message entityId="message3" />!
        </h1>
        {api.render("latency")}
        <button
          onClick={() =>
            api.notify(isPaused ? "#latency:streamPlay" : "#latency:streamPause")
          }
        >
          {isPaused ? "Play" : "Pause"}
        </button>
      </div>
    )
  },
}
