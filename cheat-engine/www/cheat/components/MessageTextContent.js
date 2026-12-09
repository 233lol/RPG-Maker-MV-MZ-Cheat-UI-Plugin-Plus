// @ts-check
import MessageIcon from "./MessageIcon.js";
import { parseMessageTextParts } from "../js/message/MessageParts.js";

export default {
  name: "MessageTextContent",

  components: { MessageIcon },

  props: {
    text: {
      type: String,
      default: "",
    },
  },

  computed: {
    parts() {
      return parseMessageTextParts(this.text);
    },
  },

  template: `
<span class="cheat-message-text">
    <template v-for="(part, index) in parts" :key="index">
        <message-icon
            v-if="part.icon !== undefined"
            :index="part.icon"
            :size="22"></message-icon>
        <span v-else>{{ part.text }}</span>
    </template>
</span>
    `,
};
