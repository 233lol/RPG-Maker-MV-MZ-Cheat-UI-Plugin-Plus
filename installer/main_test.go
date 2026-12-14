package main

import (
	"archive/zip"
	"bytes"
	"os"
	"path/filepath"
	"testing"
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
