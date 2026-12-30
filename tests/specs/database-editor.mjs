import assert from "node:assert/strict";

// 数据库编辑器 / TCG 信息卡 / 角色档案的端到端冒烟测试。
// 所有修改都通过面板自己的 apply / reset 流程，并断言游戏全局对象真的发生变化。
export function registerDatabaseEditor({ test, page }) {
  test("数据库编辑器：敌人 / 技能 / 职业字段写回、草稿与重置", async () => {
    const result = await page.evaluate(async () => {
      const api = window.__cheatTest;

      const openDatabase = async (nav, kind, allowEmpty = false) => {
        const panel = await api.openPanel(nav, "DatabaseEditorPanel");
        const ready = await api.waitFor(
          () =>
            panel.databaseKind === kind &&
            panel.state &&
            (allowEmpty || (panel.rows.length > 0 && panel.draft)),
          10000,
          100,
        );

        if (!ready) {
          throw new Error(`${kind} 数据库面板没有加载数据`);
        }

        return panel;
      };

      const enemyPanel = await openDatabase("enemy-database-panel", "enemy");
      const enemyRow = enemyPanel.rows.find((row) => row.id > 0);

      if (!enemyRow) {
        throw new Error("测试游戏没有敌人记录");
      }

      enemyPanel.select(enemyRow.id);
      const enemyId = enemyPanel.state.selectedId;
      const enemyData = $dataEnemies[enemyId];
      const enemyOriginal = JSON.parse(JSON.stringify(enemyData));
      const enemyBaseline = {
        name: enemyData.name,
        exp: enemyData.exp,
        param0: enemyData.params && enemyData.params[0],
      };
      const enemyResult = {};

      try {
        enemyPanel.draft.name = enemyBaseline.name + " · cheat-test";
        enemyPanel.draft.exp = enemyBaseline.exp + 7;

        if (
          Array.isArray(enemyPanel.draft.params) &&
          enemyPanel.draft.params[0]
        ) {
          enemyPanel.draft.params[0] = Number(enemyPanel.draft.params[0]) + 3;
        }

        const draftChanged = enemyPanel.hasDraftChanges;
        enemyPanel.apply();

        enemyResult.draftChanged = draftChanged;
        enemyResult.applied = {
          name: $dataEnemies[enemyId].name,
          exp: $dataEnemies[enemyId].exp,
          param0: $dataEnemies[enemyId].params[0],
          edited: enemyPanel.state.edited,
        };

        // 非法字段不会写回游戏数据，并会给出错误信息。
        enemyPanel.draft.exp = -1;
        enemyPanel.apply();
        enemyResult.invalid = {
          error: !!enemyPanel.error,
          exp: $dataEnemies[enemyId].exp,
        };
        enemyPanel.discard();

        // 未应用的草稿可以被丢弃。
        enemyPanel.draft.name = "discarded-name";
        const dirtyBeforeDiscard = enemyPanel.hasDraftChanges;
        enemyPanel.discard();
        enemyResult.discard = {
          dirtyBeforeDiscard,
          name: enemyPanel.draft.name,
        };

        // 搜索框按 id / 名称过滤行。
        enemyPanel.search = String(enemyId);
        const searchHit = enemyPanel.filteredRows.some(
          (row) => row.id === enemyId,
        );
        enemyPanel.search = "__no_such_enemy__";
        const searchMiss = enemyPanel.filteredRows.length === 0;
        enemyPanel.search = "";
        enemyResult.search = { searchHit, searchMiss };

        // 重置回到数据库原值。
        enemyPanel.confirmReset();
        const confirmShown = !!enemyPanel.confirmation;
        enemyPanel.proceed();
        enemyResult.reset = {
          confirmShown,
          name: $dataEnemies[enemyId].name,
          exp: $dataEnemies[enemyId].exp,
          edited: enemyPanel.state.edited,
        };
      } finally {
        Object.assign($dataEnemies[enemyId], enemyOriginal);
        enemyPanel.initializeVariables(false);
      }

      const skillPanel = await openDatabase("skill-database-panel", "skill");
      const skillRow = skillPanel.rows.find((row) => row.id > 0);

      if (!skillRow) {
        throw new Error("测试游戏没有技能记录");
      }

      skillPanel.select(skillRow.id);
      const skillId = skillPanel.state.selectedId;
      const skillOriginal = JSON.parse(JSON.stringify($dataSkills[skillId]));
      const skillResult = {};

      try {
        skillPanel.draft.name = skillPanel.draft.name + " · cheat-test";
        skillPanel.draft.mpCost = Number(skillPanel.draft.mpCost || 0) + 2;
        skillPanel.apply();
        skillResult.applied = {
          name: $dataSkills[skillId].name,
          mpCost: $dataSkills[skillId].mpCost,
        };

        skillPanel.confirmReset();
        skillPanel.proceed();
        skillResult.reset = {
          name: $dataSkills[skillId].name,
          mpCost: $dataSkills[skillId].mpCost,
          edited: skillPanel.state.edited,
        };
      } finally {
        Object.assign($dataSkills[skillId], skillOriginal);
        skillPanel.initializeVariables(false);
      }

      const classPanel = await openDatabase("class-database-panel", "class");
      const classRow = classPanel.rows.find((row) => row.id > 0);

      if (!classRow) {
        throw new Error("测试游戏没有职业记录");
      }

      classPanel.select(classRow.id);
      const classId = classPanel.state.selectedId;
      const classOriginal = JSON.parse(JSON.stringify($dataClasses[classId]));
      const classResult = {
        maxLevel: classPanel.maxLevel,
      };

      try {
        classPanel.level = 2;
        classPanel.normalizeLevel();
        const curveBefore = classPanel.curveValue(0);
        classPanel.setCurve(0, curveBefore + 5);
        const curveDraft = classPanel.curveValue(0);
        classPanel.draft.name = classPanel.draft.name + " · cheat-test";
        classPanel.apply();

        classResult.applied = {
          name: $dataClasses[classId].name,
          curveBefore,
          curveDraft,
          curveGame:
            $dataClasses[classId].params &&
            $dataClasses[classId].params[0] &&
            $dataClasses[classId].params[0][classPanel.validLevel],
        };

        classPanel.confirmReset();
        classPanel.proceed();
        classResult.reset = {
          name: $dataClasses[classId].name,
          edited: classPanel.state.edited,
        };
      } finally {
        Object.assign($dataClasses[classId], classOriginal);
        classPanel.initializeVariables(false);
      }

      const itemPanel = await openDatabase("item-database-panel", "item");
      const itemRow = itemPanel.rows.find((row) => row.id > 0);

      if (!itemRow) {
        throw new Error("测试游戏没有道具记录");
      }

      itemPanel.select(itemRow.id);
      const itemId = itemPanel.state.selectedId;
      const itemOriginal = JSON.parse(JSON.stringify($dataItems[itemId]));
      const itemResult = {};

      try {
        itemPanel.draft.name =
          String(itemPanel.draft.name || "") + " · cheat-test";
        itemPanel.draft.price = Number(itemPanel.draft.price || 0) + 11;
        itemPanel.apply();
        itemResult.applied = {
          name: $dataItems[itemId].name,
          price: $dataItems[itemId].price,
        };
        itemPanel.confirmReset();
        itemPanel.proceed();
        itemResult.reset = {
          name: $dataItems[itemId].name,
          price: $dataItems[itemId].price,
          edited: itemPanel.state.edited,
        };
      } finally {
        Object.assign($dataItems[itemId], itemOriginal);
        itemPanel.initializeVariables(false);
      }

      const weaponPanel = await openDatabase(
        "weapon-database-panel",
        "weapon",
        true,
      );
      const weaponRow = weaponPanel.rows.find((row) => row.id > 0);
      const weaponResult = {};

      if (weaponRow) {
        weaponPanel.select(weaponRow.id);
        const weaponId = weaponPanel.state.selectedId;
        const weaponOriginal = JSON.parse(
          JSON.stringify($dataWeapons[weaponId]),
        );

        try {
          weaponPanel.draft.name =
            String(weaponPanel.draft.name || "") + " · cheat-test";
          weaponPanel.draft.params[2] =
            Number(weaponPanel.draft.params[2] || 0) + 4;
          weaponPanel.apply();
          weaponResult.applied = {
            name: $dataWeapons[weaponId].name,
            atk: $dataWeapons[weaponId].params[2],
          };
          weaponPanel.confirmReset();
          weaponPanel.proceed();
          weaponResult.reset = {
            name: $dataWeapons[weaponId].name,
            atk: $dataWeapons[weaponId].params[2],
            edited: weaponPanel.state.edited,
          };
        } finally {
          Object.assign($dataWeapons[weaponId], weaponOriginal);
          weaponPanel.initializeVariables(false);
        }
      }

      const armorPanel = await openDatabase(
        "armor-database-panel",
        "armor",
        true,
      );
      const armorRow = armorPanel.rows.find((row) => row.id > 0);
      const armorResult = {};

      if (armorRow) {
        armorPanel.select(armorRow.id);
        const armorId = armorPanel.state.selectedId;
        const armorOriginal = JSON.parse(JSON.stringify($dataArmors[armorId]));

        try {
          armorPanel.draft.description =
            String(armorPanel.draft.description || "") + "e2e";
          armorPanel.apply();
          armorResult.applied = $dataArmors[armorId].description;
          armorPanel.confirmReset();
          armorPanel.proceed();
          armorResult.reset = {
            description: $dataArmors[armorId].description,
            edited: armorPanel.state.edited,
          };
        } finally {
          Object.assign($dataArmors[armorId], armorOriginal);
          armorPanel.initializeVariables(false);
        }
      }

      return {
        enemyId,
        enemyBaseline,
        enemyResult,
        skillResult,
        classResult,
        itemResult,
        weaponResult,
        armorResult,
      };
    });

    assert.equal(
      result.enemyResult.draftChanged,
      true,
      "修改草稿后没有标记变化",
    );
    assert.equal(
      result.enemyResult.applied.name,
      result.enemyBaseline.name + " · cheat-test",
      "敌人名称没有写回 $dataEnemies",
    );
    assert.equal(
      result.enemyResult.applied.exp,
      result.enemyBaseline.exp + 7,
      "敌人经验没有写回 $dataEnemies",
    );
    assert.equal(
      result.enemyResult.applied.edited,
      true,
      "敌人记录没有标记为已修改",
    );
    assert.equal(result.enemyResult.invalid.error, true, "非法字段没有报错");
    assert.equal(
      result.enemyResult.invalid.exp,
      result.enemyBaseline.exp + 7,
      "非法字段仍然写入了游戏数据",
    );
    assert.equal(result.enemyResult.discard.dirtyBeforeDiscard, true);
    assert.equal(
      result.enemyResult.discard.name,
      result.enemyBaseline.name + " · cheat-test",
      "丢弃草稿后没有回到已应用的值",
    );
    assert.equal(
      result.enemyResult.search.searchHit,
      true,
      "按 ID 搜索没有命中",
    );
    assert.equal(
      result.enemyResult.search.searchMiss,
      true,
      "无匹配时仍返回行",
    );
    assert.equal(
      result.enemyResult.reset.confirmShown,
      true,
      "重置没有确认提示",
    );
    assert.equal(
      result.enemyResult.reset.name,
      result.enemyBaseline.name,
      "重置没有恢复敌人名称",
    );
    assert.equal(
      result.enemyResult.reset.exp,
      result.enemyBaseline.exp,
      "重置没有恢复敌人经验",
    );
    assert.equal(
      result.enemyResult.reset.edited,
      false,
      "重置后仍标记为已修改",
    );

    assert.match(
      result.skillResult.applied.name,
      /cheat-test$/,
      "技能名称没有写回 $dataSkills",
    );
    assert.equal(
      result.skillResult.reset.name,
      result.skillResult.applied.name.replace(/ · cheat-test$/, ""),
      "技能重置没有恢复名称",
    );
    assert.equal(result.skillResult.reset.edited, false);

    assert.ok(result.classResult.maxLevel > 1, "职业最大等级异常");
    assert.match(
      result.classResult.applied.name,
      /cheat-test$/,
      "职业名称没有写回 $dataClasses",
    );
    assert.equal(
      result.classResult.applied.curveGame,
      result.classResult.applied.curveDraft,
      "职业成长曲线没有写回 $dataClasses",
    );
    assert.equal(result.classResult.reset.edited, false);

    assert.match(
      result.itemResult.applied.name,
      /cheat-test$/,
      "道具名称没有写回 $dataItems",
    );
    assert.equal(
      result.itemResult.reset.name,
      result.itemResult.applied.name.replace(/ · cheat-test$/, ""),
      "道具重置没有恢复名称",
    );
    assert.equal(result.itemResult.reset.edited, false);

    if (result.weaponResult.applied) {
      assert.match(
        result.weaponResult.applied.name,
        /cheat-test$/,
        "武器名称没有写回 $dataWeapons",
      );
      assert.equal(result.weaponResult.applied.atk > 0, true);
      assert.equal(
        result.weaponResult.reset.name,
        result.weaponResult.applied.name.replace(/ · cheat-test$/, ""),
        "武器重置没有恢复名称",
      );
      assert.equal(result.weaponResult.reset.edited, false);
    }

    if (result.armorResult.applied !== undefined) {
      assert.match(
        result.armorResult.applied,
        /e2e$/,
        "防具说明没有写回 $dataArmors",
      );
      assert.equal(result.armorResult.reset.edited, false);
    }
  });

  test("TCG 信息卡与角色 / 敌人档案：打开、翻面与关闭", async () => {
    const result = await page.evaluate(async () => {
      const api = window.__cheatTest;

      // 敌人编辑器只提供档案，不显示不受支持的 TCG 卡片入口。
      const enemyPanel = await api.openPanel(
        "enemy-database-panel",
        "DatabaseEditorPanel",
      );
      await api.waitFor(
        () =>
          enemyPanel.state && enemyPanel.rows.length > 0 && enemyPanel.draft,
        10000,
        100,
      );

      const enemyRow = enemyPanel.rows.find((row) => row.id > 0);
      enemyPanel.select(enemyRow.id);
      const enemyHasCard = !!document.querySelector(
        ".database-editor .tcg-card-anchor",
      );

      enemyPanel.openProfile();
      await enemyPanel.$nextTick();
      const enemyProfile = document.querySelector(".profile-sheet--enemy");
      const enemyProfileInfo = {
        open: !!enemyProfile,
        name:
          enemyProfile
            ?.querySelector(".profile-sheet__name")
            ?.textContent?.trim() || "",
        stats: enemyProfile?.querySelectorAll(".profile-sheet__stat").length,
      };

      enemyProfile?.querySelector(".profile-sheet__close")?.click();
      enemyProfileInfo.closed = !!(await api.waitFor(
        () => !document.querySelector(".profile-sheet--enemy"),
        3000,
        50,
      ));

      // 技能编辑器支持 TCG 信息卡。
      const skillPanel = await api.openPanel(
        "skill-database-panel",
        "DatabaseEditorPanel",
      );
      await api.waitFor(
        () =>
          skillPanel.databaseKind === "skill" &&
          skillPanel.state &&
          skillPanel.rows.length > 0 &&
          skillPanel.draft,
        10000,
        100,
      );

      const skillRow =
        skillPanel.rows.find((row) => {
          const record = $dataSkills && $dataSkills[row.id];

          return (
            row.id > 0 &&
            record &&
            (Number(record.mpCost) > 0 || Number(record.tpCost) > 0)
          );
        }) ??
        skillPanel.rows.find(
          (row) => row.id > 0 && row.name && !String(row.name).startsWith("#"),
        ) ??
        skillPanel.rows.find((row) => row.id > 0);
      skillPanel.select(skillRow.id);
      await skillPanel.$nextTick();

      const anchor = document.querySelector(
        ".database-editor .tcg-card-anchor",
      );

      if (!anchor) {
        throw new Error("技能编辑器没有 TCG 卡片入口");
      }

      anchor.click();
      const card = await api.waitFor(
        () => document.querySelector(".tcg-card-layer .tcg-card"),
        5000,
        50,
      );

      if (!card) {
        throw new Error("TCG 信息卡没有打开");
      }

      const cardInfo = {
        title: card.querySelector(".tcg-card__name")?.textContent?.trim() || "",
        aria: card.getAttribute("aria-label") || "",
        stats: card.querySelectorAll(".tcg-card__stat").length,
        facts: card.querySelectorAll(".tcg-card__fact").length,
        sections: card.querySelectorAll(".tcg-card__section").length,
        flippedBefore: card.classList.contains("is-flipped"),
      };

      card.querySelector(".tcg-card__flip")?.click();
      await new Promise((resolve) => setTimeout(resolve, 50));
      cardInfo.flippedAfter = card.classList.contains("is-flipped");

      card.dispatchEvent(
        new KeyboardEvent("keydown", {
          key: "Escape",
          bubbles: true,
          cancelable: true,
        }),
      );

      cardInfo.closed = !!(await api.waitFor(
        () => !document.querySelector(".tcg-card-layer .tcg-card"),
        5000,
        50,
      ));

      // 角色档案
      const party = await api.openPanel("party-panel", "PartyPanel");
      await api.waitFor(() => party.partyRows.length > 0, 5000, 50);
      const row = party.partyRows[0];
      party.openActorProfile(row);
      await party.$nextTick();
      const actorProfile = document.querySelector(".profile-sheet");
      const actorProfileInfo = {
        open: !!actorProfile,
        name:
          actorProfile
            ?.querySelector(".profile-sheet__name")
            ?.textContent?.trim() || "",
        tags: actorProfile?.querySelectorAll(".profile-sheet__tag").length,
      };

      actorProfile?.querySelector(".profile-sheet__close")?.click();
      actorProfileInfo.closed = !!(await api.waitFor(
        () => !document.querySelector(".profile-sheet"),
        3000,
        50,
      ));

      return {
        enemyName: enemyPanel.draft.name,
        enemyHasCard,
        skillName: skillPanel.draft.name || "#" + skillRow.id,
        cardInfo,
        enemyProfileInfo,
        actorProfileInfo,
      };
    });

    assert.equal(result.enemyHasCard, false, "敌人编辑器显示不可用的 TCG 卡片");
    assert.equal(
      result.cardInfo.title,
      result.skillName,
      "TCG 卡片标题与技能名称不一致",
    );
    assert.match(result.cardInfo.aria, /:/, "TCG 卡片缺少 aria-label");
    assert.ok(
      result.cardInfo.stats + result.cardInfo.facts > 0,
      "TCG 卡片没有任何数值 / 信息",
    );
    assert.ok(result.cardInfo.sections > 0, "TCG 卡片背面没有内容");
    assert.equal(result.cardInfo.flippedBefore, false);
    assert.equal(result.cardInfo.flippedAfter, true, "点击翻面没有生效");
    assert.equal(result.cardInfo.closed, true, "Escape 没有关闭卡片");

    assert.equal(result.enemyProfileInfo.open, true, "敌人档案没有打开");
    assert.equal(
      result.enemyProfileInfo.name,
      result.enemyName,
      "敌人档案名称不正确",
    );
    assert.ok(result.enemyProfileInfo.stats > 0, "敌人档案没有属性");
    assert.equal(result.enemyProfileInfo.closed, true, "敌人档案没有关闭");

    assert.equal(result.actorProfileInfo.open, true, "角色档案没有打开");
    assert.ok(result.actorProfileInfo.name, "角色档案名称为空");
    assert.ok(result.actorProfileInfo.tags > 0, "角色档案没有标签");
    assert.equal(result.actorProfileInfo.closed, true, "角色档案没有关闭");
  });
}
