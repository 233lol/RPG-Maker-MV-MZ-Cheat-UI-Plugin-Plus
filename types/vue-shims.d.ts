// tsc（TypeScript 7）不解析 .vue 单文件组件，这里给出一个宽松声明，
// 让纯 TS 侧的检查可以 import 组件。完整的模板 / 组件类型检查由
// `pnpm run typecheck:vue`（vue-tsc）负责，那个 tsconfig 不包含本文件。
declare module "*.vue" {
  const component: any;
  export default component;
}
