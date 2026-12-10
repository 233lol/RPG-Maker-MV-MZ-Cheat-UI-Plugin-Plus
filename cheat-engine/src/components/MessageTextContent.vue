<template>
  <span class="cheat-message-text">
    <template v-for="(part, index) in parts" :key="index">
      <message-icon
        v-if="part.icon !== undefined"
        :index="part.icon"
        :size="22"
      ></message-icon>
      <span v-else>{{ part.text }}</span>
    </template>
  </span>
</template>

<script lang="ts">
import { defineComponent } from "../libs/vue.js";
import MessageIcon from "./MessageIcon.vue";
import { parseMessageTextParts } from "../js/message/MessageParts.js";

export default defineComponent({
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
});
</script>
