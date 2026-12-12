// Package game locates an RPG Maker MV/MZ web root and tells the two engines
// apart without executing any game code.
package game

import (
	"encoding/json"
	"fmt"
	"os"
	"path/filepath"
	"strings"
)

// Engine identifies the RPG Maker engine a game was built with.
type Engine int

const (
	EngineUnknown Engine = iota
	EngineMV
	EngineMZ
)

func (e Engine) String() string {
	switch e {
	case EngineMV:
		return "MV"
	case EngineMZ:
		return "MZ"
	default:
		return "未知"
	}
}

// Game is a detected RPG Maker game.
type Game struct {
	// Root is the directory detection started from (absolute).
	Root string
	// WebRoot is the directory that contains index.html and js/ (absolute).
	WebRoot string
	// Entry is the absolute path of the HTML entry point.
	Entry  string
	Engine Engine
}

type location struct {
	webRoot string
	entry   string
}

// Detect finds the web root below start and determines the engine. A non-zero
// override skips the automatic engine detection (useful for unusual layouts).
func Detect(start string, override Engine) (Game, error) {
	abs, err := filepath.Abs(start)
	if err != nil {
		return Game{}, fmt.Errorf("解析游戏目录失败: %w", err)
	}

	info, err := os.Stat(abs)
	if err != nil {
		return Game{}, fmt.Errorf("游戏目录不存在: %w", err)
	}

	if !info.IsDir() {
		return Game{}, fmt.Errorf("不是目录: %s", abs)
	}

	locations := locate(abs)

	if len(locations) == 0 {
		return Game{}, fmt.Errorf(
			"在 %s 中没有找到 index.html + js/main.js（也检查了 www/ 子目录）",
			abs,
		)
	}

	if override != EngineUnknown {
		loc := locations[0]

		return Game{Root: abs, WebRoot: loc.webRoot, Entry: loc.entry, Engine: override}, nil
	}

	var lastErr error

	for _, loc := range locations {
		engine, err := detectEngine(loc)
		if err != nil {
			lastErr = err

			continue
		}

		return Game{Root: abs, WebRoot: loc.webRoot, Entry: loc.entry, Engine: engine}, nil
	}

	return Game{}, lastErr
}

// locate returns every candidate web root below abs, in preference order:
// the directory itself first, then its www/ child.
func locate(abs string) []location {
	candidates := []string{abs, filepath.Join(abs, "www")}
	seen := map[string]bool{}
	locations := make([]location, 0, len(candidates))

	for _, dir := range candidates {
		entry, ok := findEntry(dir)
		if !ok {
			continue
		}

		webRoot := filepath.Dir(entry)
		if seen[webRoot] {
			continue
		}

		if !fileExists(filepath.Join(webRoot, "js", "main.js")) {
			continue
		}

		seen[webRoot] = true
		locations = append(locations, location{webRoot: webRoot, entry: entry})
	}

	return locations
}

// findEntry prefers index.html and falls back to the package.json "main" field
// so deployments that point NW.js at another HTML file still work.
func findEntry(dir string) (string, bool) {
	index := filepath.Join(dir, "index.html")
	if fileExists(index) {
		return index, true
	}

	data, err := os.ReadFile(filepath.Join(dir, "package.json"))
	if err != nil {
		return "", false
	}

	var meta struct {
		Main string `json:"main"`
	}

	if err := json.Unmarshal(data, &meta); err != nil || meta.Main == "" {
		return "", false
	}

	main := filepath.FromSlash(meta.Main)
	if filepath.IsAbs(main) {
		return "", false
	}

	entry := filepath.Join(dir, main)
	if fileExists(entry) {
		return entry, true
	}

	return "", false
}

func detectEngine(loc location) (Engine, error) {
	jsDir := filepath.Join(loc.webRoot, "js")
	hasMZCore := fileExists(filepath.Join(jsDir, "rmmz_core.js"))
	hasMVCore := fileExists(filepath.Join(jsDir, "rpg_core.js"))

	// The core script next to main.js is the strongest signal.
	if hasMZCore != hasMVCore {
		if hasMZCore {
			return EngineMZ, nil
		}

		return EngineMV, nil
	}

	// Both (or neither) core files exist: let the entry page decide.
	if entry, err := os.ReadFile(loc.entry); err == nil {
		text := string(entry)
		hasMZScript := strings.Contains(text, "rmmz_core.js")
		hasMVScript := strings.Contains(text, "rpg_core.js")

		if hasMZScript != hasMVScript {
			if hasMZScript {
				return EngineMZ, nil
			}

			return EngineMV, nil
		}
	}

	// Last resort: the shape of main.js itself.
	if main, err := os.ReadFile(filepath.Join(jsDir, "main.js")); err == nil {
		text := string(main)
		hasScriptURLs := strings.Contains(text, "scriptUrls")
		hasPluginManager := strings.Contains(text, "PluginManager.setup")

		if hasScriptURLs != hasPluginManager {
			if hasScriptURLs {
				return EngineMZ, nil
			}

			return EngineMV, nil
		}
	}

	// rmmz_core.js is the more specific marker when both are present.
	if hasMZCore {
		return EngineMZ, nil
	}

	return EngineUnknown, fmt.Errorf(
		"无法判断引擎：%s 下既没有 rmmz_core.js 也没有 rpg_core.js",
		jsDir,
	)
}

func fileExists(path string) bool {
	info, err := os.Stat(path)

	return err == nil && !info.IsDir()
}
