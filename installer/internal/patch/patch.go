// Package patch injects the cheat loader into an existing game main.js instead
// of replacing the whole file, so other main.js modifications stay intact.
package patch

import (
	"bytes"
	"errors"
	"fmt"
	"os"
	"path/filepath"
	"strings"

	"rpgmaker-cheat-installer/internal/game"
)

const (
	// BackupSuffix is appended to main.js for the untouched original file.
	BackupSuffix = ".cheat-backup"
	// Marker identifies a main.js patched by this installer.
	Marker = "RPG Maker Cheat UI Plugin Patch"
	// EntryScript is the loader the injected snippet requests.
	EntryScript = "cheat/init/import.js"
)

var utf8BOM = []byte{0xEF, 0xBB, 0xBF}

// Result describes what Apply changed.
type Result struct {
	// Changed reports whether main.js was rewritten.
	Changed bool
	// AlreadyPatched reports whether main.js already contained a cheat entry.
	AlreadyPatched bool
	// BackupPath is always the conventional backup location.
	BackupPath string
	// BackupCreated reports whether this run created the backup file.
	BackupCreated bool
}

// IsPatched reports whether the file already loads the cheat module. The plain
// path check also matches main.js files replaced by the older zip installers.
func IsPatched(content []byte) bool {
	text := string(content)

	return strings.Contains(text, Marker) || strings.Contains(text, EntryScript)
}

// Apply injects the cheat loader into mainJSPath. It backs the original file up
// once and leaves already patched files untouched.
func Apply(mainJSPath string, engine game.Engine, version string) (Result, error) {
	original, err := os.ReadFile(mainJSPath)
	if err != nil {
		return Result{}, fmt.Errorf("读取 main.js 失败: %w", err)
	}

	backupPath := mainJSPath + BackupSuffix

	if IsPatched(original) {
		return Result{AlreadyPatched: true, BackupPath: backupPath}, nil
	}

	info, err := os.Stat(mainJSPath)
	if err != nil {
		return Result{}, fmt.Errorf("读取 main.js 信息失败: %w", err)
	}

	mode := info.Mode().Perm()
	result := Result{BackupPath: backupPath}

	// Keep the very first original file: re-running the installer after a manual
	// restore must not replace the backup with an already modified main.js.
	if _, err := os.Stat(backupPath); errors.Is(err, os.ErrNotExist) {
		if writeErr := os.WriteFile(backupPath, original, mode); writeErr != nil {
			return Result{}, fmt.Errorf("备份 main.js 失败: %w", writeErr)
		}

		result.BackupCreated = true
	} else if err != nil {
		return Result{}, fmt.Errorf("检查备份文件失败: %w", err)
	}

	patched := buildPatched(original, engine, version)

	if err := writeFileAtomic(mainJSPath, patched, mode); err != nil {
		return Result{}, fmt.Errorf("写入 main.js 失败: %w", err)
	}

	result.Changed = true

	return result, nil
}

func buildPatched(content []byte, engine game.Engine, version string) []byte {
	eol := detectEOL(content)

	body := content

	var bom []byte

	if bytes.HasPrefix(body, utf8BOM) {
		bom = utf8BOM
		body = body[len(utf8BOM):]
	}

	loader := renderSnippet(loaderTemplate, version, eol)

	if engine == game.EngineMZ {
		// MZ decides whether to start the game from the first window error, so the
		// guard must be registered before main.run() adds its own listener. It also
		// has to come after a leading "use strict" directive to keep strict mode.
		body = prependSnippet(body, renderSnippet(guardTemplate, version, eol), eol)
	}

	body = appendSnippet(body, loader, eol)

	out := make([]byte, 0, len(bom)+len(body))
	out = append(out, bom...)
	out = append(out, body...)

	return out
}

func prependSnippet(body []byte, snippet, eol string) []byte {
	at := directiveEnd(body)

	var builder bytes.Buffer

	if at > 0 {
		builder.Write(body[:at])

		if body[at-1] != '\n' {
			builder.WriteString(eol)
		}
	}

	builder.WriteString(snippet)
	builder.WriteString(eol)
	builder.Write(body[at:])

	return builder.Bytes()
}

func appendSnippet(body []byte, snippet, eol string) []byte {
	var builder bytes.Buffer

	builder.Write(body)

	if len(body) > 0 && body[len(body)-1] != '\n' {
		builder.WriteString(eol)
	}

	builder.WriteString(eol)
	builder.WriteString(snippet)
	builder.WriteString(eol)

	return builder.Bytes()
}

// directiveEnd returns the byte offset just past a leading "use strict"
// directive (comments and whitespace may precede it), or 0 when there is none.
func directiveEnd(body []byte) int {
	i := 0

	for i < len(body) {
		switch {
		case body[i] == ' ' || body[i] == '\t' || body[i] == '\r' || body[i] == '\n':
			i++
		case i+1 < len(body) && body[i] == '/' && body[i+1] == '/':
			for i < len(body) && body[i] != '\n' {
				i++
			}
		case i+1 < len(body) && body[i] == '/' && body[i+1] == '*':
			end := bytes.Index(body[i+2:], []byte("*/"))
			if end < 0 {
				return 0
			}

			i += 2 + end + 2
		default:
			return strictDirectiveEnd(body, i)
		}
	}

	return 0
}

func strictDirectiveEnd(body []byte, start int) int {
	if start >= len(body) || (body[start] != '"' && body[start] != '\'') {
		return 0
	}

	quote := body[start]

	end := start + 1
	for end < len(body) && body[end] != quote && body[end] != '\n' {
		end++
	}

	if end >= len(body) || body[end] != quote || string(body[start+1:end]) != "use strict" {
		return 0
	}

	end++

	for end < len(body) && (body[end] == ' ' || body[end] == '\t') {
		end++
	}

	if end < len(body) && body[end] == ';' {
		end++
	}

	return end
}

func detectEOL(content []byte) string {
	crlf := bytes.Count(content, []byte("\r\n"))
	lf := bytes.Count(content, []byte("\n")) - crlf

	if crlf > lf {
		return "\r\n"
	}

	return "\n"
}

func renderSnippet(template, version, eol string) string {
	if version == "" {
		version = "dev"
	}

	snippet := fmt.Sprintf(template, Marker, version)

	return strings.ReplaceAll(snippet, "\n", eol)
}

func writeFileAtomic(path string, data []byte, mode os.FileMode) error {
	dir := filepath.Dir(path)

	tmp, err := os.CreateTemp(dir, ".main.js-cheat-*")
	if err != nil {
		return err
	}

	tmpName := tmp.Name()

	defer func() {
		_ = tmp.Close()
		_ = os.Remove(tmpName)
	}()

	if err := tmp.Chmod(mode); err != nil {
		return err
	}

	if _, err := tmp.Write(data); err != nil {
		return err
	}

	if err := tmp.Sync(); err != nil {
		return err
	}

	if err := tmp.Close(); err != nil {
		return err
	}

	return os.Rename(tmpName, path)
}

const loaderTemplate = `/*! %s v%s (cheat-installer) */
(function () {
  if (window.__RPG_CHEAT_UI_PATCH_LOADING__) return;
  window.__RPG_CHEAT_UI_PATCH_LOADING__ = true;
  var script = document.createElement("script");
  script.type = "text/javascript";
  script.src = "cheat/init/import.js";
  script.async = false;
  script.onerror = function () {
    window.__RPG_CHEAT_UI_PATCH_LOADING__ = false;
    try { console.error("[cheat plugin] 加载 cheat/init/import.js 失败"); } catch (error) {}
  };
  (document.body || document.head || document.documentElement).appendChild(script);
})();`

const guardTemplate = `/*! %s v%s (cheat-installer) */
(function () {
  if (window.__RPG_CHEAT_UI_ERROR_GUARD__) return;
  window.__RPG_CHEAT_UI_ERROR_GUARD__ = true;
  var isCheatFile = /(?:^|[\/\\])cheat[\/\\]/;
  window.addEventListener("error", function (event) {
    var filename = String((event && event.filename) || "");
    if (!isCheatFile.test(filename)) return;
    if (typeof event.preventDefault === "function") event.preventDefault();
    if (typeof event.stopImmediatePropagation === "function") event.stopImmediatePropagation();
    try {
      console.warn("[cheat plugin] 作弊模块加载失败，游戏继续启动", event && event.error);
    } catch (error) {}
  }, true);
})();`
