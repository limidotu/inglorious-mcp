import type { AppApi } from "#types"

import { Message } from "./message"

export const App = {
  render(api: AppApi) {
    return (
      <div>
        <h1>
          {/* @ts-expect-error - JSX components are entity type names, not imports */}
          <Message entityId="message1" />, <Message entityId="message2" />,{" "}
          {/* @ts-expect-error - JSX components are entity type names, not imports */}
          <Message entityId="message3" />!
        </h1>
        <div class="iw-theme-bootstrap iw-theme-light">
          {api.render("categoryFilter")}
          {api.render("stock")}
          <button onClick={() => api.notify("#stock:restock")}>
            Restock low items
          </button>
        </div>
      </div>
    )
  },
}
