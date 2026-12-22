package main

import (
	"bufio"
	"errors"
	"flag"
	"fmt"
	"os"
	"path/filepath"
	"regexp"
	"strings"

	"rpgmaker-cheat-installer/internal/backup"
	"rpgmaker-cheat-installer/internal/game"
	"rpgmaker-cheat-installer/internal/patch"
)

// Filled in by tools/build-installer.mjs via -ldflags.
var (
	version = "dev"
	commit  = "unknown"
)

const program = "RPG Maker MV/MZ 作弊插件安装器"

const disabledImportStub = `/* RPG Maker Cheat UI Plugin 已卸载（cheat-installer）。
 * 此文件被保留为禁用占位，用于兼容仍引用 cheat/init/import.js 的旧版入口文件。
 */
`

func main() {
	enableUTF8Console()

	code, pause := run(os.Args[1:])
	if pause && isInteractive() {
		waitEnter()
	}

	os.Exit(code)
}

func splitCommand(args []string) (string, []string) {
	if len(args) == 0 {
		return "install", args
	}

	switch args[0] {
	case "install", "status", "restore", "uninstall":
		return args[0], args[1:]
	default:
		return "install", args
	}
}

// run returns the process exit code and whether the caller should wait for
// Enter. Tests call it directly with -no-pause.
func run(args []string) (int, bool) {
	command, rest := splitCommand(args)

	flags := flag.NewFlagSet("cheat-installer", flag.ContinueOnError)
	flags.SetOutput(os.Stderr)

	var pathFlag string

	flags.StringVar(&pathFlag, "path", "", "游戏目录（默认使用程序所在目录）")
	flags.StringVar(&pathFlag, "p", "", "游戏目录（-path 的简写）")

	engineFlag := flags.String("engine", "", "强制指定引擎：mv 或 mz")
	noPause := flags.Bool("no-pause", false, "结束后不等待回车")
	showVersion := flags.Bool("version", false, "显示版本并退出")
	yes := flags.Bool("yes", false, "恢复 / 卸载时跳过确认")
	flags.BoolVar(yes, "y", false, "-yes 的简写")
	cleanSettings := flags.Bool("clean-settings", false, "卸载时同时删除 cheat-settings 目录")
	backupName := flags.String("backup", "", "restore 时指定插件版本备份名称（默认最近一个）")

	flags.Usage = func() {
		fmt.Fprintf(os.Stderr, "%s v%s\n\n", program, displayVersion())
		fmt.Fprintln(os.Stderr, "用法:")
		fmt.Fprintln(os.Stderr, "  cheat-installer [选项] [游戏目录]                  安装 / 更新（默认）")
		fmt.Fprintln(os.Stderr, "  cheat-installer status [选项] [游戏目录]            查看安装与备份状态")
		fmt.Fprintln(os.Stderr, "  cheat-installer restore [选项] [游戏目录]           恢复旧插件版本")
		fmt.Fprintln(os.Stderr, "  cheat-installer uninstall [选项] [游戏目录]         卸载并恢复原版入口")
		fmt.Fprintln(os.Stderr, "\n把程序放到游戏根目录（包含 Game.exe 的目录）后直接运行即可。")
		fmt.Fprintln(os.Stderr, "\n选项:")
		flags.PrintDefaults()
	}

	if err := flags.Parse(rest); err != nil {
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
	if command == "install" {
		fmt.Println("[1/3] 检测游戏...")
	}

	detected, err := findGame(start, override)
	if err != nil {
		fmt.Fprintln(os.Stderr, "错误:", err)

		return 2, !*noPause
	}

	store := backup.NewStore(detected.WebRoot)

	switch command {
	case "status":
		return runStatus(detected, store, *noPause)
	case "restore":
		return runRestore(detected, store, *backupName, *yes, *noPause)
	case "uninstall":
		return runUninstall(detected, store, *yes, *cleanSettings, *noPause)
	default:
		return runInstall(detected, store, *noPause)
	}
}

func runInstall(detected game.Game, store *backup.Store, noPause bool) (int, bool) {
	fmt.Printf("      找到 %s 游戏：%s\n", detected.Engine, detected.WebRoot)

	fmt.Println("[2/3] 安装作弊文件...")

	if err := backupBeforeInstall(detected, store); err != nil {
		fmt.Fprintln(os.Stderr, "错误:", err)

		return 1, !noPause
	}

	count, err := installPayload(detected.WebRoot)
	if err != nil {
		fmt.Fprintln(os.Stderr, "错误:", err)

		return 1, !noPause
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

		return 1, !noPause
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

				return 1, !noPause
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

	return 0, !noPause
}

func backupBeforeInstall(detected game.Game, store *backup.Store) error {
	engineName := detected.Engine.String()
	relPaths := candidateEntryPaths(detected)

	if store.HasPayload() {
		oldVersion, oldCommit := installedVersionInfo(detected.WebRoot)
		if oldVersion == "" {
			oldVersion = "unknown"
		}

		info, err := store.CreatePluginVersion(engineName, displayVersion(), oldVersion, oldCommit)
		if err != nil {
			return fmt.Errorf("备份当前插件版本失败: %w", err)
		}

		fmt.Printf("      已备份当前插件版本 → %s\n", info.Name)

		if removed, err := store.PrunePluginVersions(backup.KeepPluginVersions); err != nil {
			return fmt.Errorf("清理旧插件备份失败: %w", err)
		} else if len(removed) > 0 {
			fmt.Printf("      已清理 %d 个旧插件备份\n", len(removed))
		}
	}

	if store.HasOriginal() {
		return nil
	}

	seeded, err := store.SeedOriginalFromLegacy(engineName, displayVersion(), relPaths)
	if err != nil {
		return fmt.Errorf("迁移旧原版备份失败: %w", err)
	}

	if seeded {
		fmt.Println("      已从 .cheat-backup 迁移原版入口备份")

		return nil
	}

	if hasAnyEntryPatch(detected) {
		// Legacy zip/older installer patches without any original backup: do
		// not pretend the already-modified entry file is the original.
		return nil
	}

	if _, err := store.CreateOriginal(engineName, displayVersion(), relPaths); err != nil {
		return fmt.Errorf("备份原版入口文件失败: %w", err)
	}

	fmt.Println("      已备份原版入口文件")

	return nil
}

func runStatus(detected game.Game, store *backup.Store, noPause bool) (int, bool) {
	semver, commitHash := installedVersionInfo(detected.WebRoot)

	fmt.Println("安装状态:")
	fmt.Printf("  引擎: %s\n", detected.Engine)
	fmt.Printf("  WebRoot: %s\n", detected.WebRoot)

	if store.HasPayload() {
		fmt.Printf("  当前插件版本: %s\n", formatVersion(semver, commitHash))
	} else {
		fmt.Println("  当前插件版本: 未安装")
	}

	if store.HasOriginal() {
		fmt.Println("  原版入口备份: 可用")
	} else {
		fmt.Println("  原版入口备份: 不可用")
	}

	fmt.Println("  入口文件:")
	for _, entry := range candidateEntries(detected) {
		state := "未修改"
		if _, err := os.Stat(entry.path); err != nil {
			state = "不存在"
		} else if isEntryPatched(entry.path) {
			state = "已注入作弊入口"
		}

		fmt.Printf("    - %s: %s\n", entry.rel, state)

		if store.HasLegacyBackup(entry.rel) {
			fmt.Printf("      （存在旧版备份 %s.cheat-backup）\n", entry.rel)
		}
	}

	versions, err := store.ListPluginVersions()
	if err != nil {
		fmt.Fprintln(os.Stderr, "错误:", err)

		return 1, !noPause
	}

	if len(versions) == 0 {
		fmt.Println("  插件版本备份: 无")
	} else {
		fmt.Printf("  插件版本备份 (%d):\n", len(versions))
		for _, item := range versions {
			if item.Error != "" {
				fmt.Printf("    - %s（损坏: %s）\n", item.Name, item.Error)

				continue
			}

			fmt.Printf(
				"    - %s（%s）\n",
				item.Name,
				formatVersion(item.Manifest.PluginVersion, item.Manifest.Commit),
			)
		}
	}

	settingsDir := filepath.Join(detected.WebRoot, "cheat-settings")
	if info, err := os.Stat(settingsDir); err == nil && info.IsDir() {
		fmt.Printf("  设置目录: %s\n", settingsDir)
	} else {
		fmt.Println("  设置目录: 无")
	}

	return 0, !noPause
}

func runRestore(detected game.Game, store *backup.Store, backupName string, yes, noPause bool) (int, bool) {
	versions, err := store.ListPluginVersions()
	if err != nil {
		fmt.Fprintln(os.Stderr, "错误:", err)

		return 1, !noPause
	}

	if len(versions) == 0 {
		fmt.Fprintln(os.Stderr, "错误: 没有可恢复的插件版本备份。")

		return 1, !noPause
	}

	chosen := backupName
	if chosen == "" {
		for _, item := range versions {
			if item.Error == "" {
				chosen = item.Name

				break
			}
		}

		if chosen == "" {
			chosen = versions[0].Name
		}
	}

	manifest, err := store.LoadPluginVersion(chosen)
	if err != nil {
		fmt.Fprintln(os.Stderr, "错误:", err)

		return 1, !noPause
	}

	if manifest.Engine != "" && manifest.Engine != detected.Engine.String() {
		fmt.Fprintf(
			os.Stderr,
			"错误: 备份引擎为 %s，当前游戏为 %s，拒绝恢复。\n",
			manifest.Engine,
			detected.Engine,
		)

		return 1, !noPause
	}

	if !store.HasPayload() && !hasAnyEntryPatch(detected) {
		fmt.Fprintln(os.Stderr, "错误: 当前未检测到已安装的作弊插件，请先运行安装器。")

		return 1, !noPause
	}

	fmt.Printf("找到 %s 游戏：%s\n", detected.Engine, detected.WebRoot)
	fmt.Printf("将恢复插件版本备份: %s（%s）\n", chosen, formatVersion(manifest.PluginVersion, manifest.Commit))
	fmt.Println("恢复只替换 cheat/ 目录，保留入口文件和 cheat-settings/。")

	confirmed, err := confirmAction(yes, "确认恢复该插件版本？")
	if err != nil {
		fmt.Fprintln(os.Stderr, "错误:", err)

		return 1, !noPause
	}

	if !confirmed {
		fmt.Println("已取消。")

		return 0, !noPause
	}

	if store.HasPayload() {
		currentVersion, currentCommit := installedVersionInfo(detected.WebRoot)
		if currentVersion == "" {
			currentVersion = "unknown"
		}

		if _, err := store.CreatePluginVersion(
			detected.Engine.String(),
			displayVersion(),
			currentVersion,
			currentCommit,
		); err != nil {
			fmt.Fprintln(os.Stderr, "错误: 恢复前备份当前版本失败:", err)

			return 1, !noPause
		}
	}

	restored, err := store.RestorePluginVersion(chosen)
	if err != nil {
		fmt.Fprintln(os.Stderr, "错误:", err)

		return 1, !noPause
	}

	if store.HasPayload() {
		_, _ = store.PrunePluginVersions(backup.KeepPluginVersions)
	}

	fmt.Printf(
		"\n恢复完成：%s（%s）\n",
		chosen,
		formatVersion(restored.PluginVersion, restored.Commit),
	)

	return 0, !noPause
}

func runUninstall(detected game.Game, store *backup.Store, yes, cleanSettings, noPause bool) (int, bool) {
	relPaths := candidateEntryPaths(detected)
	hasOriginal := store.HasOriginal()
	legacyPaths := make([]string, 0)
	for _, rel := range relPaths {
		if store.HasLegacyBackup(rel) {
			legacyPaths = append(legacyPaths, rel)
		}
	}

	hasPatches := hasAnyEntryPatch(detected)
	hasPayload := store.HasPayload()

	if !hasOriginal && len(legacyPaths) == 0 && !hasPatches && !hasPayload {
		fmt.Println("未检测到已安装的作弊插件。")

		return 0, !noPause
	}

	var originalManifest backup.Manifest
	if hasOriginal {
		verified, err := store.VerifyOriginal()
		if err != nil {
			fmt.Fprintln(os.Stderr, "错误: 原版入口备份校验失败:", err)

			return 1, !noPause
		}

		originalManifest = verified
	}

	fmt.Printf("找到 %s 游戏：%s\n", detected.Engine, detected.WebRoot)
	fmt.Println("卸载将执行:")

	if hasOriginal {
		fmt.Println("  - 从原版入口备份恢复:")
		for _, file := range originalManifest.Files {
			fmt.Printf("      %s\n", file.Path)
		}
	}

	if len(legacyPaths) > 0 {
		fmt.Println("  - 从旧版 .cheat-backup 恢复:")
		for _, rel := range legacyPaths {
			fmt.Printf("      %s\n", rel)
		}
	}

	if !hasOriginal && len(legacyPaths) == 0 {
		fmt.Println("  - 未找到原版入口备份：将保留入口文件并写入禁用占位文件")
	}

	fmt.Printf("  - 删除插件目录: %s\n", filepath.Join(detected.WebRoot, "cheat"))
	if cleanSettings {
		fmt.Println("  - 删除设置目录: cheat-settings（-clean-settings）")
	} else {
		fmt.Println("  - 保留设置目录: cheat-settings")
	}

	confirmed, err := confirmAction(yes, "确认卸载作弊插件？")
	if err != nil {
		fmt.Fprintln(os.Stderr, "错误:", err)

		return 1, !noPause
	}

	if !confirmed {
		fmt.Println("已取消。")

		return 0, !noPause
	}

	restored := map[string]bool{}
	if hasOriginal {
		manifest, err := store.RestoreOriginal()
		if err != nil {
			fmt.Fprintln(os.Stderr, "错误: 恢复原版入口失败:", err)

			return 1, !noPause
		}

		for _, file := range manifest.Files {
			restored[file.Path] = true
		}
	}

	for _, rel := range relPaths {
		if restored[rel] {
			continue
		}

		ok, err := store.RestoreLegacyFile(rel)
		if err != nil {
			fmt.Fprintln(os.Stderr, "错误: 恢复旧版入口失败:", err)

			return 1, !noPause
		}

		if ok {
			restored[rel] = true
		}
	}

	cheatDir := filepath.Join(detected.WebRoot, "cheat")
	if hasAnyEntryPatch(detected) {
		if err := os.RemoveAll(cheatDir); err != nil {
			fmt.Fprintln(os.Stderr, "错误: 删除 cheat 目录失败:", err)

			return 1, !noPause
		}

		importPath := filepath.Join(cheatDir, "init", "import.js")
		if err := os.MkdirAll(filepath.Dir(importPath), 0o755); err != nil {
			fmt.Fprintln(os.Stderr, "错误: 创建禁用占位目录失败:", err)

			return 1, !noPause
		}

		if err := os.WriteFile(importPath, []byte(disabledImportStub), 0o644); err != nil {
			fmt.Fprintln(os.Stderr, "错误: 写入禁用占位文件失败:", err)

			return 1, !noPause
		}

		fmt.Println("原版入口无备份：已保留入口文件并写入禁用占位文件 → cheat/init/import.js")
	} else if err := os.RemoveAll(cheatDir); err != nil {
		fmt.Fprintln(os.Stderr, "错误: 删除 cheat 目录失败:", err)

		return 1, !noPause
	}

	for rel := range restored {
		if err := store.RemoveLegacyBackup(rel); err != nil {
			fmt.Fprintln(os.Stderr, "警告: 删除旧版备份失败:", err)
		}
	}

	if hasOriginal {
		if err := store.RemoveOriginal(); err != nil {
			fmt.Fprintln(os.Stderr, "警告: 删除原版备份失败:", err)
		}
	}

	if cleanSettings {
		settingsDir := filepath.Join(detected.WebRoot, "cheat-settings")
		if err := os.RemoveAll(settingsDir); err != nil {
			fmt.Fprintln(os.Stderr, "错误: 删除 cheat-settings 失败:", err)

			return 1, !noPause
		}

		fmt.Println("已删除 cheat-settings 目录")
	}

	if len(restored) > 0 {
		fmt.Println("已恢复原版入口文件。")
	}

	fmt.Println("\n卸载完成。")

	return 0, !noPause
}

func confirmAction(preconfirmed bool, prompt string) (bool, error) {
	if preconfirmed {
		return true, nil
	}

	if !isInteractive() {
		return false, errors.New("该操作需要确认；非交互环境请加 -yes")
	}

	fmt.Println()
	fmt.Print(prompt + " 输入 y 确认，其他任意键取消: ")

	reader := bufio.NewReader(os.Stdin)
	line, err := reader.ReadString('\n')
	if err != nil && len(line) == 0 {
		return false, errors.New("未读取到确认输入；非交互环境请加 -yes")
	}

	answer := strings.ToLower(strings.TrimSpace(line))

	return answer == "y" || answer == "yes", nil
}

type entryFile struct {
	rel  string
	path string
}

// candidateEntryPaths returns entry files relative to WebRoot. For MZ this
// includes index.html and the conventional FOSSILindex.html even when the
// latter is currently absent, so legacy backups can still be found.
func candidateEntryPaths(detected game.Game) []string {
	entries := candidateEntries(detected)
	paths := make([]string, 0, len(entries))
	for _, entry := range entries {
		paths = append(paths, entry.rel)
	}

	return paths
}

func candidateEntries(detected game.Game) []entryFile {
	paths := []string{"js/main.js"}
	if detected.Engine == game.EngineMZ {
		paths = append(paths, "index.html")
		for _, entry := range htmlEntries(detected) {
			if rel, err := filepath.Rel(detected.WebRoot, entry.path); err == nil && rel != "." {
				paths = append(paths, filepath.ToSlash(rel))
			}
		}

		paths = append(paths, "FOSSILindex.html")
	}

	seen := map[string]bool{}
	result := make([]entryFile, 0, len(paths))
	for _, rel := range paths {
		rel = filepath.ToSlash(rel)
		if rel == "" || rel == "." || rel == ".." || seen[rel] {
			continue
		}

		seen[rel] = true
		result = append(result, entryFile{
			rel:  rel,
			path: filepath.Join(detected.WebRoot, filepath.FromSlash(rel)),
		})
	}

	return result
}

func isEntryPatched(path string) bool {
	data, err := os.ReadFile(path)
	if err != nil {
		return false
	}

	text := string(data)

	return strings.Contains(text, patch.Marker) || strings.Contains(text, patch.EntryScript)
}

func hasAnyEntryPatch(detected game.Game) bool {
	for _, entry := range candidateEntries(detected) {
		if isEntryPatched(entry.path) {
			return true
		}
	}

	return false
}

var (
	semverPattern = regexp.MustCompile(`RPGSEMVER\s*=\s*"([^"]*)"`)
	commitPattern = regexp.MustCompile(`RPGVERSION\s*=\s*"([^"]*)"`)
)

func installedVersionInfo(webRoot string) (string, string) {
	data, err := os.ReadFile(filepath.Join(webRoot, "cheat", "version.js"))
	if err != nil {
		return "", ""
	}

	text := string(data)
	var semver, commitHash string
	if match := semverPattern.FindStringSubmatch(text); len(match) == 2 {
		semver = match[1]
	}

	if match := commitPattern.FindStringSubmatch(text); len(match) == 2 {
		commitHash = match[1]
	}

	return semver, commitHash
}

func formatVersion(semver, commitHash string) string {
	value := strings.TrimSpace(semver)
	if value == "" || value == "unknown" {
		return "unknown"
	}

	if !strings.HasPrefix(value, "v") {
		value = "v" + value
	}

	trimmedCommit := strings.TrimSpace(commitHash)
	if trimmedCommit == "" || trimmedCommit == "unknown" {
		return value
	}

	return value + "+" + trimmedCommit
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
