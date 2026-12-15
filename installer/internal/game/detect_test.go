package game

import (
	"os"
	"path/filepath"
	"testing"
)

const testMVMain = `PluginManager.setup($plugins);
window.onload = function () {
  SceneManager.run(Scene_Boot);
};
`

const testMZMain = `const scriptUrls = ["js/rmmz_core.js", "js/plugins.js"];
const main = new Main();
main.run();
`

func writeTestFile(t *testing.T, root string, files map[string]string) {
	t.Helper()

	for name, content := range files {
		path := filepath.Join(root, filepath.FromSlash(name))

		if err := os.MkdirAll(filepath.Dir(path), 0o755); err != nil {
			t.Fatalf("mkdir %s: %v", path, err)
		}

		if err := os.WriteFile(path, []byte(content), 0o644); err != nil {
			t.Fatalf("write %s: %v", path, err)
		}
	}
}

func TestDetectMVInWWW(t *testing.T) {
	root := t.TempDir()
	writeTestFile(t, root, map[string]string{
		"www/index.html":        `<script src="js/rpg_core.js"></script>`,
		"www/js/main.js":        testMVMain,
		"www/js/rpg_core.js":    `// core`,
		"www/js/rpg_objects.js": `// objects`,
	})

	detected, err := Detect(root, EngineUnknown)
	if err != nil {
		t.Fatalf("Detect: %v", err)
	}

	if detected.Engine != EngineMV {
		t.Fatalf("engine = %s, want MV", detected.Engine)
	}

	if want := filepath.Join(root, "www"); detected.WebRoot != want {
		t.Fatalf("web root = %s, want %s", detected.WebRoot, want)
	}
}

func TestDetectMVWhenWWWIsPassed(t *testing.T) {
	root := t.TempDir()
	writeTestFile(t, root, map[string]string{
		"index.html":     `<script src="js/rpg_core.js"></script>`,
		"js/main.js":     testMVMain,
		"js/rpg_core.js": `// core`,
	})

	detected, err := Detect(root, EngineUnknown)
	if err != nil {
		t.Fatalf("Detect: %v", err)
	}

	if detected.Engine != EngineMV || detected.WebRoot != root {
		t.Fatalf("got engine=%s webRoot=%s", detected.Engine, detected.WebRoot)
	}
}

func TestDetectMZAtRoot(t *testing.T) {
	root := t.TempDir()
	writeTestFile(t, root, map[string]string{
		"index.html":         `<script src="js/main.js"></script>`,
		"js/main.js":         testMZMain,
		"js/rmmz_core.js":    `// core`,
		"js/rmmz_windows.js": `// windows`,
	})

	detected, err := Detect(root, EngineUnknown)
	if err != nil {
		t.Fatalf("Detect: %v", err)
	}

	if detected.Engine != EngineMZ || detected.WebRoot != root {
		t.Fatalf("got engine=%s webRoot=%s", detected.Engine, detected.WebRoot)
	}
}

func TestDetectMZInWWW(t *testing.T) {
	root := t.TempDir()
	writeTestFile(t, root, map[string]string{
		"www/index.html":      `<script src="js/rmmz_core.js"></script>`,
		"www/js/main.js":      testMZMain,
		"www/js/rmmz_core.js": `// core`,
	})

	detected, err := Detect(root, EngineUnknown)
	if err != nil {
		t.Fatalf("Detect: %v", err)
	}

	if detected.Engine != EngineMZ {
		t.Fatalf("engine = %s, want MZ", detected.Engine)
	}

	if want := filepath.Join(root, "www"); detected.WebRoot != want {
		t.Fatalf("web root = %s, want %s", detected.WebRoot, want)
	}
}

func TestDetectUsesPackageJSONMain(t *testing.T) {
	root := t.TempDir()
	writeTestFile(t, root, map[string]string{
		"package.json":       `{"name":"Game","main":"www/index.html"}`,
		"www/index.html":     `<script src="js/rpg_core.js"></script>`,
		"www/js/main.js":     testMVMain,
		"www/js/rpg_core.js": `// core`,
	})

	detected, err := Detect(root, EngineUnknown)
	if err != nil {
		t.Fatalf("Detect: %v", err)
	}

	if detected.Engine != EngineMV {
		t.Fatalf("engine = %s, want MV", detected.Engine)
	}

	if want := filepath.Join(root, "www"); detected.WebRoot != want {
		t.Fatalf("web root = %s, want %s", detected.WebRoot, want)
	}
}

func TestDetectEngineFromEntryHTML(t *testing.T) {
	// No core script on disk; the entry page still names it.
	root := t.TempDir()
	writeTestFile(t, root, map[string]string{
		"index.html": `<script src="js/rmmz_core.js"></script>`,
		"js/main.js": testMZMain,
	})

	detected, err := Detect(root, EngineUnknown)
	if err != nil {
		t.Fatalf("Detect: %v", err)
	}

	if detected.Engine != EngineMZ {
		t.Fatalf("engine = %s, want MZ", detected.Engine)
	}
}

func TestDetectEngineFromMainJS(t *testing.T) {
	// No core script and no reference in the entry page.
	root := t.TempDir()
	writeTestFile(t, root, map[string]string{
		"index.html": `<script src="js/main.js"></script>`,
		"js/main.js": testMZMain,
	})

	detected, err := Detect(root, EngineUnknown)
	if err != nil {
		t.Fatalf("Detect: %v", err)
	}

	if detected.Engine != EngineMZ {
		t.Fatalf("engine = %s, want MZ", detected.Engine)
	}
}

func TestDetectUnknownEngine(t *testing.T) {
	root := t.TempDir()
	writeTestFile(t, root, map[string]string{
		"index.html": `<html></html>`,
		"js/main.js": `console.log("hello");`,
	})

	if _, err := Detect(root, EngineUnknown); err == nil {
		t.Fatal("expected an unknown engine error")
	}
}

func TestDetectMissingMainJS(t *testing.T) {
	root := t.TempDir()
	writeTestFile(t, root, map[string]string{
		"index.html": `<html></html>`,
	})

	if _, err := Detect(root, EngineUnknown); err == nil {
		t.Fatal("expected a missing main.js error")
	}
}

func TestDetectOverride(t *testing.T) {
	root := t.TempDir()
	writeTestFile(t, root, map[string]string{
		"index.html": `<html></html>`,
		"js/main.js": `console.log("hello");`,
	})

	detected, err := Detect(root, EngineMV)
	if err != nil {
		t.Fatalf("Detect: %v", err)
	}

	if detected.Engine != EngineMV {
		t.Fatalf("engine = %s, want MV", detected.Engine)
	}
}

func TestEngineString(t *testing.T) {
	cases := []struct {
		engine Engine
		want   string
	}{
		{EngineMV, "MV"},
		{EngineMZ, "MZ"},
		{EngineUnknown, "未知"},
		{Engine(99), "未知"},
	}

	for _, tc := range cases {
		if got := tc.engine.String(); got != tc.want {
			t.Fatalf("Engine(%d).String() = %q, want %q", tc.engine, got, tc.want)
		}
	}
}

func TestDetectRejectsInvalidRoots(t *testing.T) {
	missing := filepath.Join(t.TempDir(), "missing")
	if _, err := Detect(missing, EngineUnknown); err == nil {
		t.Fatal("expected an error for a missing directory")
	}

	file := filepath.Join(t.TempDir(), "game.txt")
	if err := os.WriteFile(file, []byte("x"), 0o644); err != nil {
		t.Fatalf("write file: %v", err)
	}

	if _, err := Detect(file, EngineUnknown); err == nil {
		t.Fatal("expected an error for a non-directory path")
	}

	empty := t.TempDir()
	if _, err := Detect(empty, EngineUnknown); err == nil {
		t.Fatal("expected an error for a directory without an entry point")
	}

	noMain := t.TempDir()
	writeTestFile(t, noMain, map[string]string{"index.html": "<html></html>"})
	if _, err := Detect(noMain, EngineUnknown); err == nil {
		t.Fatal("expected an error when js/main.js is missing")
	}
}

func TestFindEntryPackageJSONFallback(t *testing.T) {
	cases := map[string]string{
		"invalid json": `{not json`,
		"empty main":   `{"main":""}`,
		"absolute":     `{"main":"/etc/passwd"}`,
		"missing file": `{"main":"www/missing.html"}`,
	}

	for name, meta := range cases {
		t.Run(name, func(t *testing.T) {
			root := t.TempDir()
			writeTestFile(t, root, map[string]string{
				"package.json": meta,
				"js/main.js":   testMVMain,
			})

			if _, err := Detect(root, EngineUnknown); err == nil {
				t.Fatal("expected detection to fail")
			}
		})
	}
}

func TestDetectEngineFallbacks(t *testing.T) {
	t.Run("both core files prefer MZ", func(t *testing.T) {
		root := t.TempDir()
		writeTestFile(t, root, map[string]string{
			"index.html":      `<script src="js/main.js"></script>`,
			"js/main.js":      `console.log("no markers");`,
			"js/rmmz_core.js": `// core`,
			"js/rpg_core.js":  `// core`,
		})

		detected, err := Detect(root, EngineUnknown)
		if err != nil {
			t.Fatalf("Detect: %v", err)
		}

		if detected.Engine != EngineMZ {
			t.Fatalf("engine = %s, want MZ", detected.Engine)
		}
	})

	t.Run("entry html names MV core", func(t *testing.T) {
		root := t.TempDir()
		writeTestFile(t, root, map[string]string{
			"index.html": `<script src="js/rpg_core.js"></script>`,
			"js/main.js": `console.log("main");`,
		})

		detected, err := Detect(root, EngineUnknown)
		if err != nil {
			t.Fatalf("Detect: %v", err)
		}

		if detected.Engine != EngineMV {
			t.Fatalf("engine = %s, want MV", detected.Engine)
		}
	})

	t.Run("main.js PluginManager marker names MV", func(t *testing.T) {
		root := t.TempDir()
		writeTestFile(t, root, map[string]string{
			"index.html": `<script src="js/main.js"></script>`,
			"js/main.js": testMVMain,
		})

		detected, err := Detect(root, EngineUnknown)
		if err != nil {
			t.Fatalf("Detect: %v", err)
		}

		if detected.Engine != EngineMV {
			t.Fatalf("engine = %s, want MV", detected.Engine)
		}
	})
}
