package patch

import (
	"bytes"
	"os"
	"path/filepath"
	"strings"
	"testing"

	"rpgmaker-cheat-installer/internal/game"
)

const stockMVMain = `//=============================================================================
// main.js
//=============================================================================

PluginManager.setup($plugins);

window.onload = function () {
  SceneManager.run(Scene_Boot);
};
`

const stockMZMain = `//=============================================================================
// main.js v1.10.0
//=============================================================================

const scriptUrls = [
  "js/libs/pixi.js",
  "js/rmmz_core.js",
  "js/plugins.js",
];
const effekseerWasmUrl = "js/libs/effekseer.wasm";

class Main {
  run() {
    this.loadMainScripts();
  }
}

const main = new Main();
main.run();
`

func writeMain(t *testing.T, content string) string {
	t.Helper()

	path := filepath.Join(t.TempDir(), "main.js")
	if err := os.WriteFile(path, []byte(content), 0o644); err != nil {
		t.Fatalf("write main.js: %v", err)
	}

	return path
}

func TestApplyMV(t *testing.T) {
	path := writeMain(t, stockMVMain)

	result, err := Apply(path, game.EngineMV, "1.4.1+abc123")
	if err != nil {
		t.Fatalf("Apply: %v", err)
	}

	if !result.Changed || !result.BackupCreated {
		t.Fatalf("unexpected result: %+v", result)
	}

	backup, err := os.ReadFile(path + BackupSuffix)
	if err != nil {
		t.Fatalf("read backup: %v", err)
	}

	if string(backup) != stockMVMain {
		t.Fatal("backup does not match the original main.js")
	}

	patched, err := os.ReadFile(path)
	if err != nil {
		t.Fatalf("read patched: %v", err)
	}

	text := string(patched)
	if !strings.Contains(text, Marker) {
		t.Fatal("marker missing")
	}

	if !strings.Contains(text, EntryScript) {
		t.Fatal("entry script missing")
	}

	if !strings.Contains(text, "__RPG_CHEAT_UI_PATCH_LOADING__") {
		t.Fatal("loader missing")
	}

	if strings.Contains(text, "__RPG_CHEAT_UI_ERROR_GUARD__") {
		t.Fatal("MV patch must not install the MZ error guard")
	}

	if !strings.HasPrefix(text, stockMVMain) {
		t.Fatal("MV patch must append to main.js, not rewrite it")
	}

	if !strings.HasSuffix(text, "})();\n") {
		t.Fatal("unexpected trailing newline")
	}
}

func TestApplyMZ(t *testing.T) {
	path := writeMain(t, stockMZMain)

	if _, err := Apply(path, game.EngineMZ, "1.4.1+abc123"); err != nil {
		t.Fatalf("Apply: %v", err)
	}

	patched, err := os.ReadFile(path)
	if err != nil {
		t.Fatalf("read patched: %v", err)
	}

	text := string(patched)
	if !strings.Contains(text, "__RPG_CHEAT_UI_ERROR_GUARD__") {
		t.Fatal("MZ error guard missing")
	}

	guardIndex := strings.Index(text, "__RPG_CHEAT_UI_ERROR_GUARD__")
	classIndex := strings.Index(text, "class Main")
	runIndex := strings.LastIndex(text, "main.run()")

	if guardIndex < 0 || classIndex < 0 || runIndex < 0 {
		t.Fatal("patch did not contain the expected sections")
	}

	if guardIndex > classIndex {
		t.Fatal("MZ guard must run before the game registers its own error handler")
	}

	if strings.Index(text, EntryScript) < runIndex {
		t.Fatal("MZ loader must be appended after main.run()")
	}
}

func TestApplyIsIdempotent(t *testing.T) {
	path := writeMain(t, stockMZMain)

	first, err := Apply(path, game.EngineMZ, "1.4.1")
	if err != nil {
		t.Fatalf("first Apply: %v", err)
	}

	if !first.Changed {
		t.Fatal("first run should change main.js")
	}

	patched, err := os.ReadFile(path)
	if err != nil {
		t.Fatalf("read patched: %v", err)
	}

	second, err := Apply(path, game.EngineMZ, "1.4.1")
	if err != nil {
		t.Fatalf("second Apply: %v", err)
	}

	if second.Changed || !second.AlreadyPatched {
		t.Fatalf("second run should be a no-op: %+v", second)
	}

	again, err := os.ReadFile(path)
	if err != nil {
		t.Fatalf("read second: %v", err)
	}

	if !bytes.Equal(patched, again) {
		t.Fatal("second run modified main.js")
	}
}

func TestApplySkipsLegacyReplacement(t *testing.T) {
	legacy := `PluginManager.setup($plugins);
PluginManager.loadScript("../../cheat/init/import.js");
window.onload = function () {
  SceneManager.run(Scene_Boot);
};
`
	path := writeMain(t, legacy)

	result, err := Apply(path, game.EngineMV, "1.4.1")
	if err != nil {
		t.Fatalf("Apply: %v", err)
	}

	if result.Changed || !result.AlreadyPatched {
		t.Fatalf("legacy replacement should be skipped: %+v", result)
	}

	if _, err := os.Stat(path + BackupSuffix); !os.IsNotExist(err) {
		t.Fatal("skipping a legacy replacement must not create a backup")
	}

	content, err := os.ReadFile(path)
	if err != nil {
		t.Fatalf("read main.js: %v", err)
	}

	if string(content) != legacy {
		t.Fatal("legacy main.js was modified")
	}
}

func TestApplyKeepsExistingBackup(t *testing.T) {
	path := writeMain(t, stockMVMain)

	if err := os.WriteFile(path+BackupSuffix, []byte("older backup"), 0o644); err != nil {
		t.Fatalf("write backup: %v", err)
	}

	result, err := Apply(path, game.EngineMV, "1.4.1")
	if err != nil {
		t.Fatalf("Apply: %v", err)
	}

	if result.BackupCreated {
		t.Fatal("existing backup must not be replaced")
	}

	backup, err := os.ReadFile(path + BackupSuffix)
	if err != nil {
		t.Fatalf("read backup: %v", err)
	}

	if string(backup) != "older backup" {
		t.Fatalf("backup changed to %q", string(backup))
	}
}

func TestApplyPreservesBOM(t *testing.T) {
	content := string(utf8BOM) + stockMZMain
	path := writeMain(t, content)

	if _, err := Apply(path, game.EngineMZ, "1.4.1"); err != nil {
		t.Fatalf("Apply: %v", err)
	}

	patched, err := os.ReadFile(path)
	if err != nil {
		t.Fatalf("read patched: %v", err)
	}

	if !bytes.HasPrefix(patched, utf8BOM) {
		t.Fatal("UTF-8 BOM was not preserved")
	}

	if !strings.Contains(string(patched), Marker) {
		t.Fatal("marker missing")
	}
}

func TestApplyUsesCRLF(t *testing.T) {
	content := strings.ReplaceAll(stockMVMain, "\n", "\r\n")
	path := writeMain(t, content)

	if _, err := Apply(path, game.EngineMV, "1.4.1"); err != nil {
		t.Fatalf("Apply: %v", err)
	}

	patched, err := os.ReadFile(path)
	if err != nil {
		t.Fatalf("read patched: %v", err)
	}

	if !strings.Contains(string(patched), "script.src = \"cheat/init/import.js\";\r\n") {
		t.Fatal("injected snippet did not use CRLF")
	}

	if strings.Count(string(patched), "\n") != strings.Count(string(patched), "\r\n") {
		t.Fatal("mixed line endings after patching")
	}
}

func TestApplyKeepsUseStrictDirective(t *testing.T) {
	content := "\"use strict\";\n" + stockMZMain
	path := writeMain(t, content)

	if _, err := Apply(path, game.EngineMZ, "1.4.1"); err != nil {
		t.Fatalf("Apply: %v", err)
	}

	patched, err := os.ReadFile(path)
	if err != nil {
		t.Fatalf("read patched: %v", err)
	}

	text := string(patched)
	if !strings.HasPrefix(text, "\"use strict\";") {
		t.Fatal("use strict directive moved away from the top")
	}

	if strings.Index(text, "__RPG_CHEAT_UI_ERROR_GUARD__") < len("\"use strict\";") {
		t.Fatal("MZ guard must be inserted after the use strict directive")
	}
}

func TestApplyMissingFile(t *testing.T) {
	path := filepath.Join(t.TempDir(), "main.js")

	if _, err := Apply(path, game.EngineMV, "1.4.1"); err == nil {
		t.Fatal("expected an error for a missing main.js")
	}
}
