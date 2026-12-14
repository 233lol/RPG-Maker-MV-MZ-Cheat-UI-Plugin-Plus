import test from "node:test";
import assert from "node:assert/strict";
import { readdirSync, readFileSync, statSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { parse } from "@vue/compiler-sfc";

import zhCN from "../../cheat-engine/www/cheat/js/locales/zh-CN.js";
import en from "../../cheat-engine/www/cheat/js/locales/en.js";
import ja from "../../cheat-engine/www/cheat/js/locales/ja.js";
import ko from "../../cheat-engine/www/cheat/js/locales/ko.js";

const repoRoot = path.resolve(
  path.dirname(fileURLToPath(import.meta.url)),
  "../..",
);
// 直接扫描源码：SFC 的模板在构建时会被编译成 render 函数，产物里已经没有
// template 字面量；文案 / key 检查必须针对 .ts / .vue 源文件。
const sourceRoot = path.join(repoRoot, "cheat-engine", "src");

function collectFiles(dir) {
  const files = [];

  for (const name of readdirSync(dir)) {
    const full = path.join(dir, name);

    if (statSync(full).isDirectory()) {
      if (name === "libs" || name === "locales") continue;
      files.push(...collectFiles(full));
    } else if (
      (name.endsWith(".ts") || name.endsWith(".vue")) &&
      !name.endsWith(".d.ts")
    ) {
      files.push(full);
    }
  }

  return files;
}

function collectKeys(value, prefix = "", result = new Map()) {
  for (const [key, child] of Object.entries(value)) {
    const pathText = prefix ? `${prefix}.${key}` : key;

    if (child && typeof child === "object" && !Array.isArray(child)) {
      collectKeys(child, pathText, result);
    } else {
      result.set(pathText, child);
    }
  }

  return result;
}

function readKey(keys, key) {
  // 支持直接命中，或命中复数条目的子形式
  if (keys.has(key)) {
    return true;
  }

  return ["one", "two", "few", "many", "other", "zero"].some((form) =>
    keys.has(`${key}.${form}`),
  );
}

test('源码里用到的 t("...") key 都存在于四种语言文案里', () => {
  const zhKeys = collectKeys(zhCN);
  const enKeys = collectKeys(en);
  const jaKeys = collectKeys(ja);
  const koKeys = collectKeys(ko);
  const used = new Map();

  for (const file of collectFiles(sourceRoot)) {
    const source = readFileSync(file, "utf8");
    const regex = /\bt\(\s*["']([\w.]+)["']/g;
    let match;

    while ((match = regex.exec(source)) !== null) {
      const key = match[1];
      const list = used.get(key) || [];
      list.push(path.relative(repoRoot, file));
      used.set(key, list);
    }
  }

  assert.ok(used.size > 100, `扫描到的 key 太少: ${used.size}`);

  for (const [key, files] of used) {
    const where = `${key}（${[...new Set(files)].join(", ")}）`;

    assert.equal(readKey(zhKeys, key), true, `中文缺少 ${where}`);
    assert.equal(readKey(enKeys, key), true, `英文缺少 ${where}`);
    assert.equal(readKey(jaKeys, key), true, `日文缺少 ${where}`);
    assert.equal(readKey(koKeys, key), true, `韩文缺少 ${where}`);
  }
});

test("四种语言文案的 key 保持一致", () => {
  const zhKeys = collectKeys(zhCN);
  const dictionaries = [
    ["英文", collectKeys(en)],
    ["日文", collectKeys(ja)],
    ["韩文", collectKeys(ko)],
  ];

  for (const [name, keys] of dictionaries) {
    for (const key of zhKeys.keys()) {
      assert.equal(readKey(keys, key), true, `${name}缺少 ${key}`);
    }
  }
});

// 配置对象里的 nameKey / labelKey 等由运行时 t(key) 间接调用，不会出现在
// t("...") 的字面量扫描里；单独校验一遍，避免重命名 locale key 后 UI 直接
// 显示原始 key。
test("配置对象里的 *Key 文案 key 都存在于四种语言文案里", () => {
  const zhKeys = collectKeys(zhCN);
  const enKeys = collectKeys(en);
  const jaKeys = collectKeys(ja);
  const koKeys = collectKeys(ko);
  const used = new Map();
  const regex =
    /\b(?:nameKey|descKey|labelKey|titleKey|descTitleKey)\s*:\s*["']([\w.]+)["']/g;

  for (const file of collectFiles(sourceRoot)) {
    const source = readFileSync(file, "utf8");
    let match;

    while ((match = regex.exec(source)) !== null) {
      const key = match[1];
      const list = used.get(key) || [];
      list.push(path.relative(repoRoot, file));
      used.set(key, list);
    }
  }

  assert.ok(used.size > 40, `扫描到的配置 key 太少: ${used.size}`);

  for (const [key, files] of used) {
    const where = `${key}（${[...new Set(files)].join(", ")}）`;

    assert.equal(readKey(zhKeys, key), true, `中文缺少 ${where}`);
    assert.equal(readKey(enKeys, key), true, `英文缺少 ${where}`);
    assert.equal(readKey(jaKeys, key), true, `日文缺少 ${where}`);
    assert.equal(readKey(koKeys, key), true, `韩文缺少 ${where}`);
  }
});

const CJK = /[\u3000-\u303f\u4e00-\u9fff\uff00-\uffef]/;

test("面板模板里不再写死中日韩文案", () => {
  const offenders = [];
  let templateCount = 0;

  for (const file of collectFiles(sourceRoot)) {
    if (!file.endsWith(".vue")) continue;

    const source = readFileSync(file, "utf8");
    const { descriptor } = parse(source, { filename: file });
    const template = descriptor.template?.content;

    if (!template) continue;
    templateCount++;

    // 去掉模板里的 HTML 注释，只检查真正会渲染的文本
    const cleaned = template.replace(/<!--[\s\S]*?-->/g, "");

    for (const line of cleaned.split(/\r?\n/)) {
      const text = line.trim();

      if (!CJK.test(text)) continue;

      offenders.push(`${path.relative(repoRoot, file)}: ${text.slice(0, 80)}`);
    }
  }

  assert.ok(templateCount > 30, `扫描到的 .vue 模板太少: ${templateCount}`);
  assert.deepEqual(offenders, []);
});

test("面向用户的提示（Alert / ConfirmDialog / prompt）不再写死中文", () => {
  const offenders = [];

  for (const file of collectFiles(sourceRoot)) {
    const source = readFileSync(file, "utf8");

    source.split(/\r?\n/).forEach((line, index) => {
      if (!CJK.test(line)) return;
      if (line.includes("console.")) return;
      if (!/Alert\.|ConfirmDialog\.|window\.prompt|\.prompt\(/.test(line))
        return;

      offenders.push(
        `${path.relative(repoRoot, file)}:${index + 1}: ${line.trim()}`,
      );
    });
  }

  assert.deepEqual(offenders, []);
});
