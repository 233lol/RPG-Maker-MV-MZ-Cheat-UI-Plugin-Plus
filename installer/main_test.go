package main

import (
	"archive/zip"
	"bytes"
	"os"
	"path/filepath"
	"strings"
	"testing"

	"rpgmaker-cheat-installer/internal/game"
)

const testMVMain = `// main.js

PluginManager.setup($plugins);

window.onload = function () {
  SceneManager.run(Scene_Boot);
};
`

const testMZMain = `// main.js v1.10.0

const scriptUrls = [
  "js/rmmz_core.js",
  "js/plugins.js",
];

class Main {
  run() {
    this.loadMainScripts();
  }
}

const main = new Main();
main.run();
`

func writeFixtureFile(t *testing.T, root, name, content string) {
	t.Helper()

	path := filepath.Join(root, filepath.FromSlash(name))
	if err := os.MkdirAll(filepath.Dir(path), 0o755); err != nil {
		t.Fatalf("mkdir %s: %v", path, err)
	}

	if err := os.WriteFile(path, []byte(content), 0o644); err != nil {
		t.Fatalf("write %s: %v", path, err)
	}
}

func mvFixture(t *testing.T) string {
	t.Helper()

	root := t.TempDir()
	writeFixtureFile(t, root, "www/index.html", `<script src="js/rpg_core.js"></script>`)
	writeFixtureFile(t, root, "www/js/main.js", testMVMain)
	writeFixtureFile(t, root, "www/js/rpg_core.js", "// core")

	return root
}

func mzFixture(t *testing.T) string {
	t.Helper()

	root := t.TempDir()
	writeFixtureFile(t, root, "index.html", `<script src="js/main.js"></script>`)
	writeFixtureFile(t, root, "js/main.js", testMZMain)
	writeFixtureFile(t, root, "js/rmmz_core.js", "// core")

	return root
}

func TestRunInstallsMV(t *testing.T) {
	root := mvFixture(t)

	code, pause := run([]string{"-path", root, "-no-pause"})
	if code != 0 || pause {
		t.Fatalf("run returned code=%d pause=%v", code, pause)
	}

	if _, err := os.Stat(filepath.Join(root, "www", "cheat", "init", "import.js")); err != nil {
		t.Fatalf("payload was not installed: %v", err)
	}

	mainJS := filepath.Join(root, "www", "js", "main.js")

	backup, err := os.ReadFile(mainJS + ".cheat-backup")
	if err != nil {
		t.Fatalf("backup missing: %v", err)
	}

	if string(backup) != testMVMain {
		t.Fatal("backup does not match the original main.js")
	}

	patched, err := os.ReadFile(mainJS)
	if err != nil {
		t.Fatalf("read patched main.js: %v", err)
	}

	if !bytes.Contains(patched, []byte("cheat/init/import.js")) {
		t.Fatal("main.js was not patched")
	}

	// A second run updates files but leaves main.js and the backup untouched.
	if code, _ := run([]string{"-path", root, "-no-pause"}); code != 0 {
		t.Fatalf("second run failed with code %d", code)
	}

	again, err := os.ReadFile(mainJS)
	if err != nil {
		t.Fatalf("read main.js: %v", err)
	}

	if !bytes.Equal(patched, again) {
		t.Fatal("second run modified main.js")
	}

	backupAgain, err := os.ReadFile(mainJS + ".cheat-backup")
	if err != nil {
		t.Fatalf("read backup: %v", err)
	}

	if !bytes.Equal(backup, backupAgain) {
		t.Fatal("second run changed the backup")
	}
}

func TestRunInstallsMZ(t *testing.T) {
	root := mzFixture(t)

	code, _ := run([]string{"-path", root, "-no-pause"})
	if code != 0 {
		t.Fatalf("run returned code=%d", code)
	}

	if _, err := os.Stat(filepath.Join(root, "cheat", "init", "setup.js")); err != nil {
		t.Fatalf("payload was not installed: %v", err)
	}

	patched, err := os.ReadFile(filepath.Join(root, "js", "main.js"))
	if err != nil {
		t.Fatalf("read main.js: %v", err)
	}

	if !bytes.Contains(patched, []byte("__RPG_CHEAT_UI_ERROR_GUARD__")) {
		t.Fatal("MZ error guard missing")
	}

	index, err := os.ReadFile(filepath.Join(root, "index.html"))
	if err != nil {
		t.Fatalf("read index.html: %v", err)
	}

	tagIndex := bytes.Index(index, []byte("cheat/init/import.js"))
	scriptIndex := bytes.Index(index, []byte(`src="js/main.js"`))

	if tagIndex < 0 || scriptIndex < 0 || tagIndex > scriptIndex {
		t.Fatalf("index.html bootstrap tag missing or misplaced:\n%s", index)
	}

	if _, err := os.Stat(filepath.Join(root, "index.html.cheat-backup")); err != nil {
		t.Fatalf("index.html backup missing: %v", err)
	}

	// A second run must not duplicate the HTML bootstrap tag.
	if code, _ := run([]string{"-path", root, "-no-pause"}); code != 0 {
		t.Fatalf("second run failed with code %d", code)
	}

	again, err := os.ReadFile(filepath.Join(root, "index.html"))
	if err != nil {
		t.Fatalf("read index.html: %v", err)
	}

	if !bytes.Equal(index, again) {
		t.Fatal("second run modified index.html")
	}
}

func TestRunInstallsMZFossil(t *testing.T) {
	root := mzFixture(t)

	fossilHTML := `<!DOCTYPE html>
<html>
<head><meta charset="UTF-8"><title>Game</title></head>
<body>
  <script type="text/javascript" src="js/plugins/FOSSIL.js"></script>
</body>
</html>
`
	writeFixtureFile(t, root, "FOSSILindex.html", fossilHTML)

	code, _ := run([]string{"-path", root, "-no-pause"})
	if code != 0 {
		t.Fatalf("run returned code=%d", code)
	}

	for _, name := range []string{"index.html", "FOSSILindex.html"} {
		content, err := os.ReadFile(filepath.Join(root, name))
		if err != nil {
			t.Fatalf("read %s: %v", name, err)
		}

		if !bytes.Contains(content, []byte("cheat/init/import.js")) {
			t.Fatalf("%s was not patched", name)
		}

		if _, err := os.Stat(filepath.Join(root, name+".cheat-backup")); err != nil {
			t.Fatalf("%s backup missing: %v", name, err)
		}
	}

	fossil, err := os.ReadFile(filepath.Join(root, "FOSSILindex.html"))
	if err != nil {
		t.Fatalf("read FOSSILindex.html: %v", err)
	}

	if bytes.Index(fossil, []byte("cheat/init/import.js")) > bytes.Index(fossil, []byte("js/plugins/FOSSIL.js")) {
		t.Fatal("FOSSIL bootstrap tag must come before the FOSSIL script")
	}
}

func TestRunLeavesMVHtmlUnchanged(t *testing.T) {
	root := mvFixture(t)

	indexPath := filepath.Join(root, "www", "index.html")

	before, err := os.ReadFile(indexPath)
	if err != nil {
		t.Fatalf("read index.html: %v", err)
	}

	if code, _ := run([]string{"-path", root, "-no-pause"}); code != 0 {
		t.Fatalf("run returned code=%d", code)
	}

	after, err := os.ReadFile(indexPath)
	if err != nil {
		t.Fatalf("read index.html: %v", err)
	}

	if !bytes.Equal(before, after) {
		t.Fatal("MV install must not patch index.html")
	}
}

func TestRunRejectsUnknownDirectory(t *testing.T) {
	root := t.TempDir()

	code, _ := run([]string{"-path", root, "-no-pause"})
	if code != 2 {
		t.Fatalf("exit code = %d, want 2", code)
	}
}

func buildZip(t *testing.T, names ...string) []byte {
	t.Helper()

	var buffer bytes.Buffer

	writer := zip.NewWriter(&buffer)

	for _, name := range names {
		entry, err := writer.Create(name)
		if err != nil {
			t.Fatalf("zip entry: %v", err)
		}

		if _, err := entry.Write([]byte("// " + name)); err != nil {
			t.Fatalf("zip write: %v", err)
		}
	}

	if err := writer.Close(); err != nil {
		t.Fatalf("zip close: %v", err)
	}

	return buffer.Bytes()
}

func TestUninstallRestoresOriginalMV(t *testing.T) {
	root := mvFixture(t)

	if code, _ := run([]string{"-path", root, "-no-pause"}); code != 0 {
		t.Fatalf("install failed with code %d", code)
	}

	settingsDir := filepath.Join(root, "www", "cheat-settings")
	if err := os.MkdirAll(settingsDir, 0o755); err != nil {
		t.Fatalf("mkdir settings: %v", err)
	}

	settingsFile := filepath.Join(settingsDir, "locale.json")
	if err := os.WriteFile(settingsFile, []byte(`{"locale":"en"}`), 0o644); err != nil {
		t.Fatalf("write settings: %v", err)
	}

	if code, _ := run([]string{"uninstall", "-path", root, "-no-pause", "-yes"}); code != 0 {
		t.Fatalf("uninstall failed with code %d", code)
	}

	mainJS := filepath.Join(root, "www", "js", "main.js")
	restored, err := os.ReadFile(mainJS)
	if err != nil {
		t.Fatalf("read main.js: %v", err)
	}

	if string(restored) != testMVMain {
		t.Fatalf("main.js was not restored:\n%s", restored)
	}

	if _, err := os.Stat(filepath.Join(root, "www", "cheat")); !os.IsNotExist(err) {
		t.Fatalf("cheat directory still exists: %v", err)
	}

	if _, err := os.Stat(mainJS + ".cheat-backup"); !os.IsNotExist(err) {
		t.Fatalf("legacy backup should be removed: %v", err)
	}

	if _, err := os.Stat(filepath.Join(root, "www", "cheat-installer-backups", "original-game")); !os.IsNotExist(err) {
		t.Fatalf("consumed original backup should be removed: %v", err)
	}

	if data, err := os.ReadFile(settingsFile); err != nil || string(data) != `{"locale":"en"}` {
		t.Fatalf("cheat-settings should be preserved: data=%q err=%v", string(data), err)
	}

	// Repeating uninstall is harmless.
	if code, _ := run([]string{"uninstall", "-path", root, "-no-pause", "-yes"}); code != 0 {
		t.Fatalf("repeated uninstall failed with code %d", code)
	}

	// A fresh install after uninstall captures the new original again.
	if code, _ := run([]string{"-path", root, "-no-pause"}); code != 0 {
		t.Fatalf("reinstall failed")
	}

	if _, err := os.Stat(filepath.Join(root, "www", "cheat-installer-backups", "original-game", "manifest.json")); err != nil {
		t.Fatalf("reinstall did not recreate original backup: %v", err)
	}
}

func TestUninstallRestoresMZFossilAndCleanSettings(t *testing.T) {
	root := mzFixture(t)

	fossilHTML := `<script type="text/javascript" src="js/plugins/FOSSIL.js"></script>` + "\n"
	writeFixtureFile(t, root, "FOSSILindex.html", fossilHTML)

	if code, _ := run([]string{"-path", root, "-no-pause"}); code != 0 {
		t.Fatalf("install failed with code %d", code)
	}

	settingsDir := filepath.Join(root, "cheat-settings")
	writeFixtureFile(t, root, "cheat-settings/locale.json", `{"locale":"ja"}`)

	if code, _ := run([]string{"uninstall", "-path", root, "-no-pause", "-yes", "-clean-settings"}); code != 0 {
		t.Fatalf("uninstall failed with code %d", code)
	}

	for name, want := range map[string]string{
		"index.html":       `<script src="js/main.js"></script>`,
		"FOSSILindex.html": fossilHTML,
		"js/main.js":       testMZMain,
	} {
		data, err := os.ReadFile(filepath.Join(root, filepath.FromSlash(name)))
		if err != nil {
			t.Fatalf("read %s: %v", name, err)
		}

		if string(data) != want {
			t.Fatalf("%s was not restored:\n%s", name, data)
		}

		if _, err := os.Stat(filepath.Join(root, filepath.FromSlash(name)) + ".cheat-backup"); !os.IsNotExist(err) {
			t.Fatalf("%s legacy backup should be removed", name)
		}
	}

	if _, err := os.Stat(filepath.Join(root, "cheat")); !os.IsNotExist(err) {
		t.Fatalf("cheat directory still exists")
	}

	if _, err := os.Stat(settingsDir); !os.IsNotExist(err) {
		t.Fatalf("cheat-settings should be deleted with -clean-settings")
	}
}

func TestUninstallRestoresLegacyBackup(t *testing.T) {
	root := mvFixture(t)
	mainJS := filepath.Join(root, "www", "js", "main.js")
	legacyPatched := testMVMain + "\nPluginManager.loadScript(\"cheat/init/import.js\");\n"

	if err := os.WriteFile(mainJS, []byte(legacyPatched), 0o644); err != nil {
		t.Fatalf("write patched main.js: %v", err)
	}

	if err := os.WriteFile(mainJS+".cheat-backup", []byte(testMVMain), 0o644); err != nil {
		t.Fatalf("write legacy backup: %v", err)
	}

	writeFixtureFile(t, root, "www/cheat/init/import.js", "// import")
	writeFixtureFile(t, root, "www/cheat/init/setup.js", "// setup")

	if code, _ := run([]string{"uninstall", "-path", root, "-no-pause", "-yes"}); code != 0 {
		t.Fatalf("uninstall failed with code %d", code)
	}

	data, err := os.ReadFile(mainJS)
	if err != nil || string(data) != testMVMain {
		t.Fatalf("main.js was not restored from legacy backup: data=%q err=%v", string(data), err)
	}

	if _, err := os.Stat(filepath.Join(root, "www", "cheat")); !os.IsNotExist(err) {
		t.Fatalf("cheat directory still exists")
	}

	if _, err := os.Stat(mainJS + ".cheat-backup"); !os.IsNotExist(err) {
		t.Fatalf("legacy backup should be removed")
	}
}

func TestUninstallLegacyReplacementWithoutBackupWritesStub(t *testing.T) {
	root := mvFixture(t)
	mainJS := filepath.Join(root, "www", "js", "main.js")
	legacyPatched := testMVMain + "\nPluginManager.loadScript(\"cheat/init/import.js\");\n"

	if err := os.WriteFile(mainJS, []byte(legacyPatched), 0o644); err != nil {
		t.Fatalf("write patched main.js: %v", err)
	}

	writeFixtureFile(t, root, "www/cheat/init/import.js", "// import")
	writeFixtureFile(t, root, "www/cheat/init/setup.js", "// setup")

	if code, _ := run([]string{"uninstall", "-path", root, "-no-pause", "-yes"}); code != 0 {
		t.Fatalf("uninstall failed with code %d", code)
	}

	if data, err := os.ReadFile(mainJS); err != nil || string(data) != legacyPatched {
		t.Fatalf("legacy main.js should be left untouched: data=%q err=%v", string(data), err)
	}

	stub, err := os.ReadFile(filepath.Join(root, "www", "cheat", "init", "import.js"))
	if err != nil {
		t.Fatalf("disabled stub missing: %v", err)
	}

	if !strings.Contains(string(stub), "已卸载") {
		t.Fatalf("unexpected stub content: %s", stub)
	}

	if _, err := os.Stat(filepath.Join(root, "www", "cheat", "init", "setup.js")); !os.IsNotExist(err) {
		t.Fatalf("setup.js should be removed")
	}

	if code, _ := run([]string{"uninstall", "-path", root, "-no-pause", "-yes"}); code != 0 {
		t.Fatalf("repeated legacy uninstall failed with code %d", code)
	}
}

func TestRestorePluginVersionAndCorruption(t *testing.T) {
	root := mvFixture(t)

	if code, _ := run([]string{"-path", root, "-no-pause"}); code != 0 {
		t.Fatalf("first install failed")
	}

	setupPath := filepath.Join(root, "www", "cheat", "init", "setup.js")
	oldContent := "// old version setup\n"
	if err := os.WriteFile(setupPath, []byte(oldContent), 0o644); err != nil {
		t.Fatalf("write old setup: %v", err)
	}

	if code, _ := run([]string{"-path", root, "-no-pause"}); code != 0 {
		t.Fatalf("second install failed")
	}

	backupsDir := filepath.Join(root, "www", "cheat-installer-backups")
	entries, err := os.ReadDir(backupsDir)
	if err != nil {
		t.Fatalf("read backups: %v", err)
	}

	var pluginBackupName string
	for _, entry := range entries {
		if entry.IsDir() && strings.HasPrefix(entry.Name(), "plugin-version-") {
			pluginBackupName = entry.Name()
			break
		}
	}

	if pluginBackupName == "" {
		t.Fatal("plugin-version backup was not created")
	}

	if code, _ := run([]string{"restore", "-path", root, "-no-pause", "-yes"}); code != 0 {
		t.Fatalf("restore failed with code %d", code)
	}

	restored, err := os.ReadFile(setupPath)
	if err != nil || string(restored) != oldContent {
		t.Fatalf("old setup was not restored: data=%q err=%v", string(restored), err)
	}

	// Corrupt the oldest plugin backup and verify restore refuses it without
	// touching the current cheat directory.
	backupFile := filepath.Join(backupsDir, pluginBackupName, "files", "cheat", "init", "setup.js")
	if err := os.WriteFile(backupFile, []byte("tampered"), 0o644); err != nil {
		t.Fatalf("tamper backup: %v", err)
	}

	current, _ := os.ReadFile(setupPath)
	if code, _ := run([]string{"restore", "-path", root, "-no-pause", "-yes", "-backup", pluginBackupName}); code != 1 {
		t.Fatalf("corrupt backup restore code = %d, want 1", code)
	}

	after, _ := os.ReadFile(setupPath)
	if !bytes.Equal(current, after) {
		t.Fatal("failed restore modified current cheat files")
	}

	if code, _ := run([]string{"restore", "-path", root, "-no-pause", "-yes", "-backup", "../evil"}); code != 1 {
		t.Fatalf("path traversal backup name code = %d, want 1", code)
	}
}

func TestRestoreAndUninstallRequireConfirmationNonInteractive(t *testing.T) {
	root := mvFixture(t)

	if code, _ := run([]string{"-path", root, "-no-pause"}); code != 0 {
		t.Fatalf("install failed")
	}

	// Second install creates a plugin-version backup for restore testing.
	if code, _ := run([]string{"-path", root, "-no-pause"}); code != 0 {
		t.Fatalf("second install failed")
	}

	if code, _ := run([]string{"uninstall", "-path", root, "-no-pause"}); code != 1 {
		t.Fatalf("uninstall without -yes code = %d, want 1", code)
	}

	if _, err := os.Stat(filepath.Join(root, "www", "cheat", "init", "setup.js")); err != nil {
		t.Fatalf("uninstall without confirmation should not modify files: %v", err)
	}

	if code, _ := run([]string{"restore", "-path", root, "-no-pause"}); code != 1 {
		t.Fatalf("restore without -yes code = %d, want 1", code)
	}

	if _, err := os.Stat(filepath.Join(root, "www", "cheat", "init", "setup.js")); err != nil {
		t.Fatalf("restore without confirmation should not modify files: %v", err)
	}
}

func TestStatusAndFormatting(t *testing.T) {
	root := mvFixture(t)

	if code, pause := run([]string{"status", "-path", root, "-no-pause"}); code != 0 || pause {
		t.Fatalf("status failed: code=%d pause=%v", code, pause)
	}

	if code, _ := run([]string{"-path", root, "-no-pause"}); code != 0 {
		t.Fatalf("install failed")
	}

	if code, _ := run([]string{"status", "-path", root, "-no-pause"}); code != 0 {
		t.Fatalf("installed status failed")
	}

	if got := formatVersion("", ""); got != "unknown" {
		// Keep the exact formatting contract used by the status output.
		t.Fatalf("formatVersion empty = %q", got)
	}

	if got := formatVersion("2.1.0", "abc123"); got != "v2.1.0+abc123" {
		t.Fatalf("formatVersion = %q", got)
	}
}

func TestExtractPayloadRejectsTraversal(t *testing.T) {
	for _, name := range []string{"../evil.js", "/evil.js", "other/evil.js"} {
		root := t.TempDir()
		if _, err := extractPayload(buildZip(t, name), root); err == nil {
			t.Fatalf("%q was accepted", name)
		}
	}
}

func TestExtractPayloadWritesFiles(t *testing.T) {
	root := t.TempDir()

	count, err := extractPayload(
		buildZip(t, "cheat/init/import.js", "cheat/init/setup.js"),
		root,
	)
	if err != nil {
		t.Fatalf("extractPayload: %v", err)
	}

	if count != 2 {
		t.Fatalf("count = %d, want 2", count)
	}

	for _, name := range []string{"import.js", "setup.js"} {
		path := filepath.Join(root, "cheat", "init", name)
		if _, err := os.Stat(path); err != nil {
			t.Fatalf("%s missing: %v", path, err)
		}
	}
}

func TestParseEngine(t *testing.T) {
	cases := []struct {
		input   string
		want    game.Engine
		wantErr bool
	}{
		{"", game.EngineUnknown, false},
		{"mv", game.EngineMV, false},
		{"MV", game.EngineMV, false},
		{" mz ", game.EngineMZ, false},
		{"MZ", game.EngineMZ, false},
		{"bad", game.EngineUnknown, true},
	}

	for _, tc := range cases {
		got, err := parseEngine(tc.input)
		if tc.wantErr {
			if err == nil {
				t.Fatalf("parseEngine(%q) expected error", tc.input)
			}
			continue
		}

		if err != nil {
			t.Fatalf("parseEngine(%q): %v", tc.input, err)
		}

		if got != tc.want {
			t.Fatalf("parseEngine(%q) = %v, want %v", tc.input, got, tc.want)
		}
	}
}

func TestDisplayVersion(t *testing.T) {
	oldVersion, oldCommit := version, commit
	defer func() {
		version, commit = oldVersion, oldCommit
	}()

	cases := []struct {
		version string
		commit  string
		want    string
	}{
		{"", "", "dev"},
		{"  ", "unknown", "dev"},
		{"2.0.0", "", "2.0.0"},
		{"2.0.0", "unknown", "2.0.0"},
		{" 2.0.0 ", " abc123 ", "2.0.0+abc123"},
	}

	for _, tc := range cases {
		version, commit = tc.version, tc.commit
		if got := displayVersion(); got != tc.want {
			t.Fatalf("displayVersion(%q, %q) = %q, want %q", tc.version, tc.commit, got, tc.want)
		}
	}
}

func TestResolveStart(t *testing.T) {
	root := t.TempDir()

	if got, err := resolveStart("explicit", []string{"ignored"}); err != nil || got != "explicit" {
		t.Fatalf("resolveStart flag = %q err=%v", got, err)
	}

	if got, err := resolveStart("", nil); err != nil || got != "" {
		t.Fatalf("resolveStart empty = %q err=%v", got, err)
	}

	if got, err := resolveStart("", []string{root}); err != nil || got != root {
		t.Fatalf("resolveStart dir = %q err=%v", got, err)
	}

	if _, err := resolveStart("", []string{filepath.Join(root, "missing")}); err == nil {
		t.Fatal("expected missing positional directory to fail")
	}

	file := filepath.Join(root, "file.txt")
	if err := os.WriteFile(file, []byte("x"), 0o644); err != nil {
		t.Fatalf("write file: %v", err)
	}

	if _, err := resolveStart("", []string{file}); err == nil {
		t.Fatal("expected file positional argument to fail")
	}
}

func TestFindGameAndHtmlEntries(t *testing.T) {
	if _, err := findGame(t.TempDir(), game.EngineUnknown); err == nil {
		t.Fatal("expected findGame to fail for an empty directory")
	}

	root := mzFixture(t)
	oldCwd, err := os.Getwd()
	if err != nil {
		t.Fatalf("getwd: %v", err)
	}
	if err := os.Chdir(root); err != nil {
		t.Fatalf("chdir: %v", err)
	}
	defer func() {
		_ = os.Chdir(oldCwd)
	}()

	detected, err := findGame("", game.EngineUnknown)
	if err != nil {
		t.Fatalf("findGame: %v", err)
	}
	if detected.Engine != game.EngineMZ || detected.WebRoot != root {
		t.Fatalf("detected = %+v", detected)
	}

	indexPath := filepath.Join(root, "index.html")
	fossilPath := filepath.Join(root, "FOSSILindex.html")
	entry := game.Game{Root: root, WebRoot: root, Entry: indexPath, Engine: game.EngineMZ}

	entries := htmlEntries(entry)
	if len(entries) != 1 || entries[0].path != indexPath || entries[0].anchor != "js/main.js" {
		t.Fatalf("entries without FOSSIL = %+v", entries)
	}

	if err := os.WriteFile(fossilPath, []byte("<html></html>"), 0o644); err != nil {
		t.Fatalf("write FOSSIL: %v", err)
	}

	entries = htmlEntries(entry)
	if len(entries) != 2 || entries[1].path != fossilPath || entries[1].anchor != "FOSSIL.js" {
		t.Fatalf("entries with FOSSIL = %+v", entries)
	}

	entry.Entry = fossilPath
	entries = htmlEntries(entry)
	if len(entries) != 1 || entries[0].path != fossilPath || entries[0].anchor != "js/main.js" {
		t.Fatalf("entries when Entry is FOSSIL = %+v", entries)
	}

	entry.Entry = ""
	entries = htmlEntries(entry)
	if len(entries) != 1 || entries[0].path != fossilPath {
		t.Fatalf("entries with empty Entry = %+v", entries)
	}
}

func TestRunFlagsAndPositionalPath(t *testing.T) {
	if code, pause := run([]string{"-version"}); code != 0 || pause {
		t.Fatalf("-version returned code=%d pause=%v", code, pause)
	}

	if code, pause := run([]string{"-engine", "bad", "-no-pause"}); code != 1 || pause {
		t.Fatalf("invalid engine returned code=%d pause=%v", code, pause)
	}

	root := mvFixture(t)

	if code, pause := run([]string{"-no-pause", root}); code != 0 || pause {
		t.Fatalf("positional path returned code=%d pause=%v", code, pause)
	}

	if code, pause := run([]string{"-no-pause", filepath.Join(root, "missing")}); code != 2 || pause {
		t.Fatalf("missing positional path returned code=%d pause=%v", code, pause)
	}

	second := mvFixture(t)
	if code, pause := run([]string{"-path", second}); code != 0 || !pause {
		t.Fatalf("default pause returned code=%d pause=%v", code, pause)
	}
}

func TestRunAutoDetectsFromWorkingDirectory(t *testing.T) {
	root := mzFixture(t)
	oldCwd, err := os.Getwd()
	if err != nil {
		t.Fatalf("getwd: %v", err)
	}
	if err := os.Chdir(root); err != nil {
		t.Fatalf("chdir: %v", err)
	}
	defer func() {
		_ = os.Chdir(oldCwd)
	}()

	if code, pause := run([]string{"-no-pause"}); code != 0 || pause {
		t.Fatalf("auto-detect returned code=%d pause=%v", code, pause)
	}
}

func TestExtractPayloadEdgeCases(t *testing.T) {
	if _, err := extractPayload([]byte("not a zip"), t.TempDir()); err == nil {
		t.Fatal("expected invalid zip to fail")
	}

	if _, err := extractPayload(buildZip(t), t.TempDir()); err == nil {
		t.Fatal("expected empty zip to fail")
	}

	if _, err := extractPayload(buildZip(t, "cheat/init/setup.js"), t.TempDir()); err == nil {
		t.Fatal("expected missing import.js to fail")
	}

	var symlinkBuf bytes.Buffer
	symlinkWriter := zip.NewWriter(&symlinkBuf)
	symlinkHeader := &zip.FileHeader{Name: "cheat/link", Method: zip.Store}
	symlinkHeader.SetMode(os.ModeSymlink | 0o777)
	symlinkEntry, err := symlinkWriter.CreateHeader(symlinkHeader)
	if err != nil {
		t.Fatalf("create symlink entry: %v", err)
	}
	if _, err := symlinkEntry.Write([]byte("target")); err != nil {
		t.Fatalf("write symlink entry: %v", err)
	}
	if err := symlinkWriter.Close(); err != nil {
		t.Fatalf("close symlink zip: %v", err)
	}
	if _, err := extractPayload(symlinkBuf.Bytes(), t.TempDir()); err == nil || !strings.Contains(err.Error(), "符号链接") {
		t.Fatalf("expected symlink error, got %v", err)
	}

	var dirBuf bytes.Buffer
	dirWriter := zip.NewWriter(&dirBuf)
	dirHeader := &zip.FileHeader{Name: "cheat/init/", Method: zip.Store}
	dirHeader.SetMode(os.ModeDir | 0o755)
	if _, err := dirWriter.CreateHeader(dirHeader); err != nil {
		t.Fatalf("create dir entry: %v", err)
	}
	importEntry, err := dirWriter.Create("cheat/init/import.js")
	if err != nil {
		t.Fatalf("create import entry: %v", err)
	}
	if _, err := importEntry.Write([]byte("// import")); err != nil {
		t.Fatalf("write import entry: %v", err)
	}
	if err := dirWriter.Close(); err != nil {
		t.Fatalf("close dir zip: %v", err)
	}

	root := t.TempDir()
	count, err := extractPayload(dirBuf.Bytes(), root)
	if err != nil {
		t.Fatalf("extract zip with dir entry: %v", err)
	}
	if count != 1 {
		t.Fatalf("count = %d, want 1", count)
	}
	if _, err := os.Stat(filepath.Join(root, "cheat", "init", "import.js")); err != nil {
		t.Fatalf("import.js missing: %v", err)
	}
}

func TestWithin(t *testing.T) {
	base := filepath.Join(t.TempDir(), "cheat")

	if !within(base, base) {
		t.Fatal("base should be within itself")
	}
	if !within(base, filepath.Join(base, "init", "import.js")) {
		t.Fatal("child path should be within base")
	}
	if within(base, filepath.Join(base, "..", "other")) {
		t.Fatal("parent traversal should be rejected")
	}
	if within(base, "relative/path") {
		t.Fatal("relative path should be rejected")
	}
}
