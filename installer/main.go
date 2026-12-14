package main

import (
	"bufio"
	"errors"
	"flag"
	"fmt"
	"os"
	"path/filepath"
	"strings"

	"rpgmaker-cheat-installer/internal/game"
	"rpgmaker-cheat-installer/internal/patch"
)

// Filled in by tools/build-installer.mjs via -ldflags.
var (
	version = "dev"
	commit  = "unknown"
)

const program = "RPG Maker MV/MZ 作弊插件安装器"

func main() {
	enableUTF8Console()

	code, pause := run(os.Args[1:])
	if pause && isInteractive() {
		waitEnter()
	}

	os.Exit(code)
}

// run returns the process exit code and whether the caller should wait for
// Enter. Tests call it directly with -no-pause.
func run(args []string) (int, bool) {
	flags := flag.NewFlagSet("cheat-installer", flag.ContinueOnError)
	flags.SetOutput(os.Stderr)

	var pathFlag string

	flags.StringVar(&pathFlag, "path", "", "游戏目录（默认使用程序所在目录）")
	flags.StringVar(&pathFlag, "p", "", "游戏目录（-path 的简写）")

	engineFlag := flags.String("engine", "", "强制指定引擎：mv 或 mz")
	noPause := flags.Bool("no-pause", false, "结束后不等待回车")
	showVersion := flags.Bool("version", false, "显示版本并退出")

	flags.Usage = func() {
		fmt.Fprintf(os.Stderr, "%s v%s\n\n", program, displayVersion())
		fmt.Fprintln(os.Stderr, "用法: cheat-installer [选项] [游戏目录]")
		fmt.Fprintln(os.Stderr, "把程序放到游戏根目录（包含 Game.exe 的目录）后直接运行即可。")
		fmt.Fprintln(os.Stderr, "\n选项:")
		flags.PrintDefaults()
	}

	if err := flags.Parse(args); err != nil {
		return 1, false
	}

	if *showVersion {
		fmt.Printf("%s v%s\n", program, displayVersion())

		return 0, false
	}

	override, err := parseEngine(*engineFlag)
	if err != nil {
		fmt.Fprintln(os.Stderr, "错误:", err)

		return 1, !*noPause
	}

	start, err := resolveStart(pathFlag, flags.Args())
	if err != nil {
		fmt.Fprintln(os.Stderr, "错误:", err)
		flags.Usage()

		return 2, !*noPause
	}

	fmt.Printf("%s v%s\n\n", program, displayVersion())
	fmt.Println("[1/3] 检测游戏...")

	detected, err := findGame(start, override)
	if err != nil {
		fmt.Fprintln(os.Stderr, "错误:", err)

		return 2, !*noPause
	}

	fmt.Printf("      找到 %s 游戏：%s\n", detected.Engine, detected.WebRoot)

	fmt.Println("[2/3] 安装作弊文件...")

	count, err := installPayload(detected.WebRoot)
	if err != nil {
		fmt.Fprintln(os.Stderr, "错误:", err)

		return 1, !*noPause
	}

	fmt.Printf(
		"      已写入 %d 个文件 → %s\n",
		count,
		filepath.Join(detected.WebRoot, "cheat"),
	)

	fmt.Println("[3/3] 注入作弊入口...")

	mainJSPath := filepath.Join(detected.WebRoot, "js", "main.js")

	result, err := patch.Apply(mainJSPath, detected.Engine, displayVersion())
	if err != nil {
		fmt.Fprintln(os.Stderr, "错误:", err)
		fmt.Fprintln(os.Stderr, "如果游戏正在运行，请先关闭游戏再试。")

		return 1, !*noPause
	}

	switch {
	case result.AlreadyPatched:
		fmt.Println("      main.js 已经包含作弊入口，跳过修改")
	case result.Changed:
		if result.BackupCreated {
			fmt.Printf("      已备份原文件 → %s\n", result.BackupPath)
		} else {
			fmt.Printf("      原备份已存在，保持不变 → %s\n", result.BackupPath)
		}

		fmt.Println("      已注入作弊入口")
	}

	// MZ 的 FOSSIL 插件从 FOSSILindex.html 启动游戏，不会执行 js/main.js，
	// 因此还需要在 HTML 入口里插入 cheat/init/import.js。
	if detected.Engine == game.EngineMZ {
		for _, entry := range htmlEntries(detected) {
			htmlResult, err := patch.ApplyHTML(entry.path, entry.anchor)
			if err != nil {
				fmt.Fprintln(os.Stderr, "错误:", err)

				return 1, !*noPause
			}

			name := filepath.Base(entry.path)

			switch {
			case htmlResult.AlreadyPatched:
				fmt.Printf("      %s 已经包含作弊入口，跳过修改\n", name)
			case htmlResult.Changed:
				if htmlResult.BackupCreated {
					fmt.Printf("      已备份原文件 → %s\n", htmlResult.BackupPath)
				}

				fmt.Printf("      已为 FOSSIL 兼容修改 %s\n", name)
			}
		}
	}

	fmt.Println("\n安装完成，启动游戏后即可打开作弊菜单。")

	return 0, !*noPause
}

type htmlEntry struct {
	path   string
	anchor string
}

// htmlEntries lists the MZ HTML entry points that need the cheat loader.
// FOSSIL regenerates FOSSILindex.html from index.html on boot, so index.html is
// always patched; an existing FOSSILindex.html is patched too for games that
// launch it directly.
func htmlEntries(detected game.Game) []htmlEntry {
	entries := make([]htmlEntry, 0, 2)

	if detected.Entry != "" {
		entries = append(entries, htmlEntry{path: detected.Entry, anchor: "js/main.js"})
	}

	fossil := filepath.Join(detected.WebRoot, "FOSSILindex.html")
	if filepath.Clean(fossil) == filepath.Clean(detected.Entry) {
		return entries
	}

	if info, err := os.Stat(fossil); err == nil && !info.IsDir() {
		entries = append(entries, htmlEntry{path: fossil, anchor: "FOSSIL.js"})
	}

	return entries
}

func parseEngine(value string) (game.Engine, error) {
	switch strings.ToLower(strings.TrimSpace(value)) {
	case "":
		return game.EngineUnknown, nil
	case "mv":
		return game.EngineMV, nil
	case "mz":
		return game.EngineMZ, nil
	default:
		return game.EngineUnknown, fmt.Errorf("-engine 只支持 mv 或 mz")
	}
}

// resolveStart returns the explicitly requested directory, or "" to let
// findGame use the executable directory and the current working directory.
func resolveStart(pathFlag string, positional []string) (string, error) {
	if pathFlag != "" {
		return pathFlag, nil
	}

	if len(positional) == 0 {
		return "", nil
	}

	info, err := os.Stat(positional[0])
	if err != nil {
		return "", fmt.Errorf("指定的游戏目录不存在: %s", positional[0])
	}

	if !info.IsDir() {
		return "", fmt.Errorf("指定的路径不是目录: %s", positional[0])
	}

	return positional[0], nil
}

func findGame(start string, override game.Engine) (game.Game, error) {
	var candidates []string

	if start != "" {
		candidates = []string{start}
	} else {
		// Double-clicking the executable normally makes its own directory the
		// game root. Also check one parent and the working directory so running
		// from a terminal elsewhere still works.
		if executable, err := os.Executable(); err == nil {
			dir := filepath.Dir(executable)
			candidates = append(candidates, dir, filepath.Dir(dir))
		}

		if cwd, err := os.Getwd(); err == nil {
			candidates = append(candidates, cwd)
		}
	}

	seen := map[string]bool{}
	checked := make([]string, 0, len(candidates))
	var lastErr error

	for _, candidate := range candidates {
		abs, err := filepath.Abs(candidate)
		if err != nil || seen[abs] {
			continue
		}

		seen[abs] = true
		checked = append(checked, abs)

		detected, err := game.Detect(abs, override)
		if err == nil {
			return detected, nil
		}

		lastErr = err
	}

	message := "未找到 RPG Maker MV/MZ 游戏。\n" +
		"请把本程序放到游戏根目录（包含 Game.exe 的目录）后运行，或用 -path 指定目录。"

	if len(checked) > 0 {
		message += "\n检查过的目录：\n  " + strings.Join(checked, "\n  ")
	}

	if lastErr != nil {
		message += "\n原因：" + lastErr.Error()
	}

	return game.Game{}, errors.New(message)
}

func displayVersion() string {
	v := strings.TrimSpace(version)
	if v == "" {
		v = "dev"
	}

	c := strings.TrimSpace(commit)
	if c == "" || c == "unknown" {
		return v
	}

	return v + "+" + c
}

func isInteractive() bool {
	info, err := os.Stdin.Stat()
	if err != nil {
		return false
	}

	return info.Mode()&os.ModeCharDevice != 0
}

func waitEnter() {
	fmt.Print("\n按回车键退出...")

	reader := bufio.NewReader(os.Stdin)
	_, _ = reader.ReadString('\n')
}
