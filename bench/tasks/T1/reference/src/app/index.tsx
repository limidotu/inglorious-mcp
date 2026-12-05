import { Message } from "./message"
import { Todos } from "./todos"

export const App = {
  render() {
    return (
      <div>
        <h1>
          {/* @ts-expect-error - JSX components are entity type names, not imports */}
          <Message entityId="message1" />, <Message entityId="message2" />,{" "}
          {/* @ts-expect-error - JSX components are entity type names, not imports */}
          <Message entityId="message3" />!
        </h1>
        {/* @ts-expect-error - JSX components are entity type names, not imports */}
        <Todos entityId="todos" />
      </div>
    )
  },
}
