package backup

import (
	"os"
	"path/filepath"
	"strings"
	"testing"
)

func writeFile(t *testing.T, root, name, content string) {
	t.Helper()

	path := filepath.Join(root, filepath.FromSlash(name))
	if err := os.MkdirAll(filepath.Dir(path), 0o755); err != nil {
		t.Fatalf("mkdir: %v", err)
	}

	if err := os.WriteFile(path, []byte(content), 0o644); err != nil {
		t.Fatalf("write: %v", err)
	}
}

func TestPrunePluginVersionsKeepsNewest(t *testing.T) {
	root := t.TempDir()
	writeFile(t, root, "cheat/init/setup.js", "// setup")
	writeFile(t, root, "cheat/init/import.js", "// import")
	store := NewStore(root)

	for i := 0; i < 7; i++ {
		if _, err := store.CreatePluginVersion("MV", "1.0.0", "2.1.0", "abc123"); err != nil {
			t.Fatalf("CreatePluginVersion %d: %v", i, err)
		}
	}

	removed, err := store.PrunePluginVersions(3)
	if err != nil {
		t.Fatalf("PrunePluginVersions: %v", err)
	}

	if len(removed) != 4 {
		t.Fatalf("removed = %d, want 4", len(removed))
	}

	versions, err := store.ListPluginVersions()
	if err != nil {
		t.Fatalf("ListPluginVersions: %v", err)
	}

	if len(versions) != 3 {
		t.Fatalf("remaining = %d, want 3", len(versions))
	}
}

func TestVerifyOriginalRejectsTampering(t *testing.T) {
	root := t.TempDir()
	writeFile(t, root, "js/main.js", "original main")
	store := NewStore(root)

	if _, err := store.CreateOriginal("MV", "1.0.0", []string{"js/main.js"}); err != nil {
		t.Fatalf("CreateOriginal: %v", err)
	}

	backupFile := filepath.Join(store.OriginalPath(), "files", "js", "main.js")
	if err := os.WriteFile(backupFile, []byte("tampered"), 0o644); err != nil {
		t.Fatalf("tamper: %v", err)
	}

	if _, err := store.VerifyOriginal(); err == nil || !strings.Contains(err.Error(), "校验失败") {
		t.Fatalf("expected verification error, got %v", err)
	}

	if _, err := store.RestoreOriginal(); err == nil {
		t.Fatal("RestoreOriginal should fail for a tampered backup")
	}
}

func TestCleanRelativePathRejectsEscape(t *testing.T) {
	valid := []string{"js/main.js", "index.html", "cheat/init/import.js"}
	for _, value := range valid {
		if _, err := cleanRelativePath(value); err != nil {
			t.Fatalf("cleanRelativePath(%q) = %v", value, err)
		}
	}

	invalid := []string{"", "../evil.js", "/etc/passwd", `js\main.js`, "C:/evil.js", "a/../../b"}
	for _, value := range invalid {
		if _, err := cleanRelativePath(value); err == nil {
			t.Fatalf("cleanRelativePath(%q) should fail", value)
		}
	}
}

func TestLoadPluginVersionRejectsBadPathsAndNames(t *testing.T) {
	root := t.TempDir()
	store := NewStore(root)

	if _, err := store.LoadPluginVersion("../evil"); err == nil {
		t.Fatal("path traversal backup name should fail")
	}

	badDir := filepath.Join(store.Root(), "plugin-version-20260101-000000-v1")
	if err := os.MkdirAll(badDir, 0o755); err != nil {
		t.Fatalf("mkdir: %v", err)
	}

	manifest := Manifest{
		Schema: Schema,
		Kind:   KindPlugin,
		Engine: "MV",
		Files: []FileEntry{{
			Path:   "../evil.js",
			Mode:   0o644,
			Size:   1,
			SHA256: strings.Repeat("a", 64),
		}},
	}

	if err := writeManifest(badDir, manifest); err != nil {
		t.Fatalf("write manifest: %v", err)
	}

	if _, err := store.LoadPluginVersion("plugin-version-20260101-000000-v1"); err == nil {
		t.Fatal("manifest with path traversal should fail")
	}
}
