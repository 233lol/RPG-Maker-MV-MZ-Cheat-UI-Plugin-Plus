// @ts-check
import {
  CONTINUATION_CODES,
  BLOCK_END_CODES,
  formatBranchCondition,
  formatCommandLabel,
} from "./EventAnalyzerCommands.js";

/**
 * 把扁平的事件指令列表解析成树：
 *   command / branch / choices / loop / battle
 */
export class CommandParser {
  /**
   * @param {any[]} commands
   * @param {any | null} db
   * @param {any | null} dataSystem
   */
  constructor(commands, db, dataSystem) {
    this.commands = Array.isArray(commands) ? commands : [];
    this.db = db;
    this.dataSystem = dataSystem;
    this.i = 0;
  }

  /** @returns {any[]} */
  parse() {
    this.i = 0;
    return this._parseBlock(-1);
  }

  /**
   * @param {number} parentIndent
   * @returns {any[]}
   */
  _parseBlock(parentIndent) {
    const nodes = [];

    while (this.i < this.commands.length) {
      const before = this.i;
      const cmd = this.commands[this.i];

      if (!cmd) {
        break;
      }

      if (cmd.code === 0) {
        if (cmd.indent === 0) {
          break;
        }

        this.i++;
        continue;
      }

      if (parentIndent >= 0 && cmd.indent <= parentIndent) {
        break;
      }

      const node = this._parseNextCommand();

      if (node !== null) {
        nodes.push(node);
      }

      // 损坏 / 手改的数据可能留下没有父级消费的块结束指令。
      if (this.i === before) {
        this.i++;
      }
    }

    return nodes;
  }

  /** @returns {any | null} */
  _parseNextCommand() {
    if (this.i >= this.commands.length) {
      return null;
    }

    const cmd = this.commands[this.i];

    if (!cmd || cmd.code === 0) {
      return null;
    }

    if (CONTINUATION_CODES.has(cmd.code)) {
      this.i++;
      return null;
    }

    if (BLOCK_END_CODES.has(cmd.code)) {
      return null;
    }

    switch (cmd.code) {
      case 111:
        return this._parseConditionalBranch();
      case 112:
        return this._parseLoop();
      case 102:
        return this._parseShowChoices();
      case 301:
        return this._parseBattleProcessing();
      case 101:
        return this._parseShowText(101, 401);
      case 105:
        return this._parseShowText(105, 405);
      case 108:
        return this._parseShowText(108, 408);
      default: {
        const commandIndex = this.i;
        this.i++;
        return {
          kind: "command",
          code: cmd.code,
          commandIndex,
          params: cmd.parameters || [],
          indent: cmd.indent,
          label: formatCommandLabel(cmd, this.db, this.dataSystem),
        };
      }
    }
  }

  /** @returns {any} */
  _parseBattleProcessing() {
    const commandIndex = this.i;
    const cmd = this.commands[this.i];
    const battleIndent = cmd.indent;
    this.i++;

    const sections = [];
    const sectionLabels = { 601: "Win", 602: "Escape", 603: "Lose" };

    while (this.i < this.commands.length) {
      const section = this.commands[this.i];

      if (!section) {
        break;
      }

      if (section.code === 604 && section.indent === battleIndent) {
        this.i++;
        break;
      }

      if (
        section.indent === battleIndent &&
        Object.prototype.hasOwnProperty.call(sectionLabels, section.code)
      ) {
        const kind = sectionLabels[section.code];
        this.i++;
        const nodes = this._parseBlock(battleIndent);

        if (
          this.i < this.commands.length &&
          this.commands[this.i].code === 0 &&
          this.commands[this.i].indent > battleIndent
        ) {
          this.i++;
        }

        sections.push({ label: kind, kind, nodes });
        continue;
      }

      break;
    }

    return {
      kind: "battle",
      commandIndex,
      indent: battleIndent,
      params: cmd.parameters || [],
      sections,
    };
  }

  /**
   * @param {number} headerCode
   * @param {number} continuationCode
   * @returns {any}
   */
  _parseShowText(headerCode, continuationCode) {
    const commandIndex = this.i;
    const cmd = this.commands[this.i];
    const headerParams = cmd.parameters || [];
    this.i++;

    const textLines = [];

    while (
      this.i < this.commands.length &&
      this.commands[this.i].code === continuationCode
    ) {
      textLines.push(String(this.commands[this.i].parameters[0] || ""));
      this.i++;
    }

    const enriched = { ...cmd, parameters: headerParams, textLines };

    return {
      kind: "command",
      code: headerCode,
      commandIndex,
      params: headerParams,
      textLines,
      indent: cmd.indent,
      label: formatCommandLabel(enriched, this.db, this.dataSystem),
    };
  }

  /** @returns {any} */
  _parseConditionalBranch() {
    const commandIndex = this.i;
    const cmd = this.commands[this.i];
    const branchIndent = cmd.indent;
    const condition = formatBranchCondition(
      cmd.parameters || [],
      this.dataSystem,
    );
    this.i++;

    const trueNodes = this._parseBlock(branchIndent);
    let falseNodes = [];

    if (
      this.i < this.commands.length &&
      this.commands[this.i].code === 411 &&
      this.commands[this.i].indent === branchIndent
    ) {
      this.i++;
      falseNodes = this._parseBlock(branchIndent);
    }

    if (
      this.i < this.commands.length &&
      this.commands[this.i].code === 412 &&
      this.commands[this.i].indent === branchIndent
    ) {
      this.i++;
    }

    return {
      kind: "branch",
      commandIndex,
      condition,
      trueNodes,
      falseNodes,
      indent: branchIndent,
    };
  }

  /** @returns {any} */
  _parseLoop() {
    const commandIndex = this.i;
    const cmd = this.commands[this.i];
    const loopIndent = cmd.indent;
    this.i++;

    const bodyNodes = this._parseBlock(loopIndent);

    if (
      this.i < this.commands.length &&
      this.commands[this.i].code === 413 &&
      this.commands[this.i].indent === loopIndent
    ) {
      this.i++;
    }

    return { kind: "loop", commandIndex, bodyNodes, indent: loopIndent };
  }

  /** @returns {any} */
  _parseShowChoices() {
    const commandIndex = this.i;
    const cmd = this.commands[this.i];
    const choiceIndent = cmd.indent;
    const choiceTexts = cmd.parameters[0] || [];
    const cancelType = cmd.parameters[1];
    this.i++;

    const branches = [];

    while (this.i < this.commands.length) {
      const c = this.commands[this.i];

      if (c.code === 404 && c.indent === choiceIndent) {
        this.i++;
        break;
      }

      if (c.code === 402 && c.indent === choiceIndent) {
        const choiceIdx = c.parameters[0];
        const choiceLabel = choiceTexts[choiceIdx] || `Choice ${choiceIdx + 1}`;
        this.i++;
        branches.push({
          label: choiceLabel,
          nodes: this._parseBlock(choiceIndent),
        });
        continue;
      }

      if (c.code === 403 && c.indent === choiceIndent) {
        this.i++;
        branches.push({
          label: "Cancel",
          nodes: this._parseBlock(choiceIndent),
        });
        continue;
      }

      this.i++;
    }

    return {
      kind: "choices",
      commandIndex,
      choiceTexts,
      cancelType,
      branches,
      indent: choiceIndent,
    };
  }
}
