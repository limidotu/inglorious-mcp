import "@inglorious/ui/base.css"
import "@inglorious/ui/themes/bootstrap.css"
import "@inglorious/ui/data-grid.css"
import "@inglorious/ui/combobox.css"

import { mount } from "@inglorious/web"

import { App } from "./app"
import { store } from "./store"

mount(store, App.render, document.getElementById("root")!)
