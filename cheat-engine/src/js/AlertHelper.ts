const MAX_PENDING = 20;

interface PendingAlert {
  level: string;
  msg: any;
  err: any;
  timeout: number;
}

type AlertHandler = (
  level: string,
  msg: any,
  err?: any,
  timeout?: number,
) => void;

export class Alert {
  // 由 AlertSnackbar 挂载时安装；在此之前使用控制台 + 队列，
  // 不再调用阻塞的原生 alert()（启动期读配置失败会卡住整个游戏）。
  static handler: AlertHandler | null = null;
  static pending: PendingAlert[] = [];

  static setHandler(handler: any): void {
    this.handler = typeof handler === "function" ? handler : null;

    if (!this.handler || this.pending.length === 0) {
      return;
    }

    const pending = this.pending.slice();
    this.pending = [];

    for (const item of pending) {
      try {
        this.handler(item.level, item.msg, item.err, item.timeout);
      } catch (error: any) {
        console.error("[cheat plugin] 显示提示失败", error);
      }
    }
  }

  static clearHandler(handler: any): void {
    if (this.handler === handler) {
      this.handler = null;
    }
  }

  static alertInternal(
    level: string,
    msg: any,
    err: any = null,
    timeout = 1500,
  ): void {
    if (this.handler) {
      this.handler(level, msg, err, timeout);
      return;
    }

    const text = `[cheat plugin ${level}] ${msg}`;

    if (err) {
      console.error(text, err);
    } else if (level === "error" || level === "warn") {
      console.warn(text);
    } else {
      console.log(text);
    }

    this.pending.push({ level, msg, err, timeout });

    if (this.pending.length > MAX_PENDING) {
      this.pending.shift();
    }
  }

  static success(msg: any, err: any = null, timeout = 1500): void {
    this.alertInternal("success", msg, err, timeout);
  }

  static info(msg: any, err: any = null, timeout = 1500): void {
    this.alertInternal("info", msg, err, timeout);
  }

  static warn(msg: any, err: any = null, timeout = 1500): void {
    this.alertInternal("warn", msg, err, timeout);
  }

  static error(msg: any, err: any = null, timeout = 1500): void {
    this.alertInternal("error", msg, err, timeout);
  }
}
