// 运行时 import 的是预构建的 cheat/libs/vuetify.js（入口见 tools/vuetify-entry.js）。
// 这里按该入口的导出面复述一遍类型，类型本体仍来自 npm 包 vuetify。
export * from "vuetify";
export * as components from "vuetify/components";
export * as directives from "vuetify/directives";
export { aliases, mdi } from "vuetify/iconsets/mdi";
