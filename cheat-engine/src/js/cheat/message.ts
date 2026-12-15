import { GameSpeedCheat } from "./game-speed.js";

export class MessageCheat {
  declare static __initialized: boolean;
  declare static skip: boolean;

  static initialize() {
    // 重复调用会把已经包过的方法再包一层，栈越来越深。
    if (this.__initialized) {
      return;
    }

    this.__initialized = true;
    this.skip = false;

    // Skip message display animation
    // It seems to be executed whenever each character is output in the message window
    const _Window_Message_updateShowFast =
      Window_Message.prototype.updateShowFast;
    Window_Message.prototype.updateShowFast = function () {
      _Window_Message_updateShowFast.call(this);
      if (MessageCheat.skip) {
        this._showFast = true;
        this._pauseSkip = true;
      }
    };

    // Skip waiting for input after displaying text
    // It seems to always run every few ms
    const _Window_Message_updateInput = Window_Message.prototype.updateInput;
    Window_Message.prototype.updateInput = function () {
      const ret = _Window_Message_updateInput.call(this);

      if (this.pause && MessageCheat.skip) {
        this.pause = false;

        if (!this._textState) {
          this.terminateMessage();
        }
        return true;
      }

      return ret;
    };

    // Accelerates the scrolling message speed
    const Window_ScrollText_scrollSpeed =
      Window_ScrollText.prototype.scrollSpeed;
    Window_ScrollText.prototype.scrollSpeed = function () {
      let ret = Window_ScrollText_scrollSpeed.call(this);

      if (MessageCheat.skip) {
        ret *= 100;
      }

      return ret;
    };

    // Accelerates the battle log output speed
    const _Window_BattleLog_messageSpeed =
      Window_BattleLog.prototype.messageSpeed;
    Window_BattleLog.prototype.messageSpeed = function () {
      let ret = _Window_BattleLog_messageSpeed.call(this);

      if (MessageCheat.skip) {
        ret = 1;
      }

      return ret;
    };
  }

  static startSkip(gameSpeed: any) {
    const rate = Number(gameSpeed);

    // 旧配置可能缺少 accelerate（undefined）或被改成 0 / NaN。
    // 这种情况只跳过消息、不加速；同时清掉上一次可能残留的覆盖。
    if (Number.isFinite(rate) && rate > 1) {
      GameSpeedCheat.pushOverride(
        "skip-message",
        rate,
        GameSpeedCheat.sceneOptions().all,
      );
    } else {
      GameSpeedCheat.popOverride("skip-message");
    }

    this.skip = true;
  }

  static stopSkip() {
    GameSpeedCheat.popOverride("skip-message");
    this.skip = false;
  }
}
