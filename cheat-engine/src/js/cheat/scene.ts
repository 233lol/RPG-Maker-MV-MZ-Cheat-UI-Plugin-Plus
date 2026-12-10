import { Alert } from "../AlertHelper.js";
import { requireGameReady } from "../GameState.js";
import { t } from "../strings.js";

export class SceneCheat {
  static gotoTitle() {
    SceneManager.goto(Scene_Title);
  }

  static toggleSaveScene() {
    const scene = SceneManager._scene;

    if (scene instanceof Scene_Save) {
      SceneManager.pop();
    } else if (scene instanceof Scene_Load) {
      SceneManager.goto(Scene_Save);
    } else {
      SceneManager.push(Scene_Save);
    }
  }

  static toggleLoadScene() {
    const scene = SceneManager._scene;

    if (scene instanceof Scene_Load) {
      SceneManager.pop();
    } else if (scene instanceof Scene_Save) {
      SceneManager.goto(Scene_Load);
    } else {
      SceneManager.push(Scene_Load);
    }
  }

  static async quickSave(slot = 1) {
    if (!requireGameReady(t("features.quickSave"))) {
      return false;
    }

    try {
      $gameSystem.onBeforeSave();
      const result = await DataManager.saveGame(slot);

      if (result === false) {
        throw new Error(t("alerts.saveRejected"));
      }

      Alert.success(t("alerts.quickSaved", { slot }));
      return true;
    } catch (error: any) {
      console.warn("[cheat plugin] 快速保存失败", error);
      Alert.error(t("alerts.quickSaveFailed", { slot }), error);
      return false;
    }
  }

  // 读档成功后补齐 Scene_Load 原本会做的收尾。
  //
  // 直接 DataManager.loadGame() + SceneManager.goto(Scene_Map) 会漏掉：
  //   - MZ 的 Scene_Load.reloadMapIfUpdated()：游戏更新过地图数据后，
  //     读档仍会停留在旧地图上；
  //   - MZ 的 $gameSystem.onAfterLoad()：部分插件依赖它做读档后的初始化；
  //   - 当前场景的 fadeOutAll()：读档时的淡出过渡。
  // 这些步骤都不影响「存档已经加载成功」这个结果，所以任何一步失败都只
  // 打警告，不把一次成功的读档判成失败。
  static finishLoadIntoMap() {
    const scene = SceneManager._scene;

    try {
      if (scene && typeof scene.fadeOutAll === "function") {
        scene.fadeOutAll();
      }
    } catch (error: any) {
      console.warn("[cheat plugin] 读档淡出失败", error);
    }

    try {
      if (
        typeof Scene_Load !== "undefined" &&
        Scene_Load.prototype &&
        typeof Scene_Load.prototype.reloadMapIfUpdated === "function"
      ) {
        // 当前场景通常不是 Scene_Load（可能在地图上按快捷键读档）。
        // 用 Scene_Load 的原型对象做 this，插件若在方法里访问
        // this.fadeOutAll() 之类的场景方法仍能找到。
        const loadScene =
          scene instanceof Scene_Load
            ? scene
            : Object.create(Scene_Load.prototype);

        Scene_Load.prototype.reloadMapIfUpdated.call(loadScene);
      }
    } catch (error: any) {
      console.warn("[cheat plugin] 读档后重载地图失败", error);
    }

    SceneManager.goto(Scene_Map);

    try {
      if (
        typeof $gameSystem !== "undefined" &&
        $gameSystem &&
        typeof $gameSystem.onAfterLoad === "function"
      ) {
        $gameSystem.onAfterLoad();
      }
    } catch (error: any) {
      console.warn("[cheat plugin] 读档后 onAfterLoad 失败", error);
    }
  }

  static async quickLoad(slot = 1) {
    try {
      const result = await DataManager.loadGame(slot);

      if (result === false) {
        throw new Error(t("alerts.loadRejected"));
      }

      this.finishLoadIntoMap();
      Alert.success(t("alerts.quickLoaded", { slot }));
      return true;
    } catch (error: any) {
      console.warn("[cheat plugin] 快速加载失败", error);
      Alert.error(t("alerts.quickLoadFailed", { slot }), error);
      return false;
    }
  }
}
