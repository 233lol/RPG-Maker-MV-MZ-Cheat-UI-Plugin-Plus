import { decodeMessage, playerMessageMetadata } from "./MessageText.js";
import { captureMessageStyle } from "./MessagePresentation.js";

/**
 * Observe confirmed engine choices; never replace or invoke the event callback.
 */
export function createMessageChoices(
  game: any,
  capture: (queue: any, selected: any) => any,
): { clear: (queue?: any) => void; install: (proto: any) => void } {
  const pending = new WeakMap<any, any[]>();

  return {
    clear(queue) {
      if (queue) {
        pending.delete(queue);
      }
    },

    install(proto) {
      const setChoices = proto.setChoices;
      const onChoice = proto.onChoice;

      if (typeof setChoices !== "function" || typeof onChoice !== "function") {
        return;
      }

      proto.setChoices = function (values: any) {
        const result = setChoices.apply(this, arguments);

        pending.delete(this);

        try {
          const actual =
            typeof this.choices === "function" ? this.choices() : values;

          if (Array.isArray(actual)) {
            pending.set(
              this,
              actual.map((raw) => ({
                raw: String(raw),
                decoded: decodeMessage(game, raw),
              })),
            );
          }
        } catch (error: any) {
          // Optional history must not prevent a choice prompt.
        }

        return result;
      };

      proto.onChoice = function (index: any) {
        const options = pending.get(this);

        pending.delete(this);

        let selected;
        let commit;

        try {
          if (
            (!game.$gameMessage || this === game.$gameMessage) &&
            options &&
            Number.isInteger(index) &&
            index >= 0 &&
            index < options.length
          ) {
            const scene = game.SceneManager && game.SceneManager._scene;
            const messageWindow = scene && scene._messageWindow;

            selected = Object.assign({}, options[index], {
              metadata: playerMessageMetadata(game),
              textStyle: captureMessageStyle(
                messageWindow && messageWindow._choiceWindow,
              ),
            });
          }
        } catch (error: any) {
          // Preserve the normal callback even if metadata fails.
        }

        if (selected) {
          try {
            commit = capture(this, selected);
          } catch (error: any) {
            // History cannot block the callback.
          }
        }

        const result = onChoice.apply(this, arguments);

        if (commit) {
          try {
            commit();
          } catch (error: any) {
            // Never interrupt event execution.
          }
        }

        return result;
      };
    },
  };
}
