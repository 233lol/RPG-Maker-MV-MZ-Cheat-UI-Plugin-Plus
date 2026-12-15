package patch

import (
	"bytes"
	"os"
	"path/filepath"
	"strings"
	"testing"
)

const stockIndexHTML = `<!DOCTYPE html>
<html>
<head>
  <meta charset="UTF-8">
  <title>Game</title>
  <script src="js/main.js"></script>
</head>
<body>
</body>
</html>
`

const stockFossilHTML = `<!DOCTYPE html>
<html>
<head>
  <meta charset="UTF-8">
  <title>Game</title>
</head>
<body>
  <script type="text/javascript" src="js/plugins/FOSSIL.js"></script>
</body>
</html>
`

func writeHTML(t *testing.T, content string) string {
	t.Helper()

	path := filepath.Join(t.TempDir(), "index.html")
	if err := os.WriteFile(path, []byte(content), 0o644); err != nil {
		t.Fatalf("write index.html: %v", err)
	}

	return path
}

func TestApplyHTMLBeforeScript(t *testing.T) {
	path := writeHTML(t, stockIndexHTML)

	result, err := ApplyHTML(path, "js/main.js")
	if err != nil {
		t.Fatalf("ApplyHTML: %v", err)
	}

	if !result.Changed || !result.BackupCreated || result.AlreadyPatched {
		t.Fatalf("unexpected result: %+v", result)
	}

	backup, err := os.ReadFile(path + BackupSuffix)
	if err != nil {
		t.Fatalf("read backup: %v", err)
	}

	if string(backup) != stockIndexHTML {
		t.Fatal("backup does not match the original HTML")
	}

	patched, err := os.ReadFile(path)
	if err != nil {
		t.Fatalf("read patched: %v", err)
	}

	text := string(patched)
	tagIndex := strings.Index(text, EntryScript)
	scriptIndex := strings.Index(text, `<script src="js/main.js"></script>`)

	if tagIndex < 0 {
		t.Fatal("bootstrap tag missing")
	}

	if scriptIndex < 0 || tagIndex > scriptIndex {
		t.Fatal("bootstrap tag must come before js/main.js")
	}

	if !strings.Contains(text, "  "+htmlBootstrapTag) {
		t.Fatal("bootstrap tag did not keep the script indentation")
	}

	if !bytes.HasPrefix(patched, []byte("<!DOCTYPE html>")) {
		t.Fatal("HTML prefix changed")
	}
}

func TestApplyHTMLBeforeFossilScript(t *testing.T) {
	path := writeHTML(t, stockFossilHTML)

	if _, err := ApplyHTML(path, "FOSSIL.js"); err != nil {
		t.Fatalf("ApplyHTML: %v", err)
	}

	patched, err := os.ReadFile(path)
	if err != nil {
		t.Fatalf("read patched: %v", err)
	}

	text := string(patched)
	tagIndex := strings.Index(text, EntryScript)
	fossilIndex := strings.Index(text, "js/plugins/FOSSIL.js")

	if tagIndex < 0 || fossilIndex < 0 || tagIndex > fossilIndex {
		t.Fatalf("bootstrap tag must come before FOSSIL.js:\n%s", text)
	}
}

func TestApplyHTMLIsIdempotent(t *testing.T) {
	path := writeHTML(t, stockIndexHTML)

	first, err := ApplyHTML(path, "js/main.js")
	if err != nil {
		t.Fatalf("first ApplyHTML: %v", err)
	}

	if !first.Changed {
		t.Fatal("first run should change index.html")
	}

	patched, err := os.ReadFile(path)
	if err != nil {
		t.Fatalf("read patched: %v", err)
	}

	second, err := ApplyHTML(path, "js/main.js")
	if err != nil {
		t.Fatalf("second ApplyHTML: %v", err)
	}

	if second.Changed || !second.AlreadyPatched {
		t.Fatalf("second run should be a no-op: %+v", second)
	}

	again, err := os.ReadFile(path)
	if err != nil {
		t.Fatalf("read second: %v", err)
	}

	if !bytes.Equal(patched, again) {
		t.Fatal("second run modified index.html")
	}

	if strings.Count(string(again), EntryScript) != 1 {
		t.Fatal("bootstrap tag was duplicated")
	}
}

func TestApplyHTMLFallbackToBody(t *testing.T) {
	path := writeHTML(t, `<!DOCTYPE html>
<html>
<body>
  <div id="game"></div>
</body>
</html>
`)

	if _, err := ApplyHTML(path, "js/main.js"); err != nil {
		t.Fatalf("ApplyHTML: %v", err)
	}

	patched, err := os.ReadFile(path)
	if err != nil {
		t.Fatalf("read patched: %v", err)
	}

	text := string(patched)
	if strings.Index(text, EntryScript) > strings.Index(text, "</body>") {
		t.Fatalf("bootstrap tag must come before </body>:\n%s", text)
	}
}

func TestApplyHTMLPreservesBOMAndCRLF(t *testing.T) {
	content := string(utf8BOM) + strings.ReplaceAll(stockIndexHTML, "\n", "\r\n")
	path := writeHTML(t, content)

	if _, err := ApplyHTML(path, "js/main.js"); err != nil {
		t.Fatalf("ApplyHTML: %v", err)
	}

	patched, err := os.ReadFile(path)
	if err != nil {
		t.Fatalf("read patched: %v", err)
	}

	if !bytes.HasPrefix(patched, utf8BOM) {
		t.Fatal("UTF-8 BOM was not preserved")
	}

	if !strings.Contains(string(patched), htmlBootstrapTag+"\r\n") {
		t.Fatal("inserted tag did not use CRLF")
	}

	if strings.Count(string(patched), "\n") != strings.Count(string(patched), "\r\n") {
		t.Fatal("mixed line endings after patching")
	}
}

func TestApplyHTMLKeepsExistingBackup(t *testing.T) {
	path := writeHTML(t, stockIndexHTML)

	if err := os.WriteFile(path+BackupSuffix, []byte("older backup"), 0o644); err != nil {
		t.Fatalf("write backup: %v", err)
	}

	result, err := ApplyHTML(path, "js/main.js")
	if err != nil {
		t.Fatalf("ApplyHTML: %v", err)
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

func TestApplyHTMLMissingFile(t *testing.T) {
	path := filepath.Join(t.TempDir(), "index.html")

	if _, err := ApplyHTML(path, "js/main.js"); err == nil {
		t.Fatal("expected an error for a missing index.html")
	}
}

func TestApplyHTMLAppendsWhenNoAnchor(t *testing.T) {
	path := writeHTML(t, "<html><head></head></html>")

	if _, err := ApplyHTML(path, "js/main.js"); err != nil {
		t.Fatalf("ApplyHTML: %v", err)
	}

	patched, err := os.ReadFile(path)
	if err != nil {
		t.Fatalf("read patched: %v", err)
	}

	if !strings.Contains(string(patched), EntryScript) {
		t.Fatal("bootstrap tag missing")
	}

	if !strings.HasSuffix(string(patched), htmlBootstrapTag+"\n") {
		t.Fatalf("tag was not appended cleanly:\n%s", string(patched))
	}
}

func TestApplyHTMLDirectoryAndAlreadyPatchedWithoutBackup(t *testing.T) {
	dir := t.TempDir()
	if _, err := ApplyHTML(dir, "js/main.js"); err == nil {
		t.Fatal("expected an error when the entry path is a directory")
	}

	patched := "<html>\n<body>\n" + htmlBootstrapTag + "\n</body>\n</html>"
	path := writeHTML(t, patched)
	result, err := ApplyHTML(path, "js/main.js")
	if err != nil {
		t.Fatalf("ApplyHTML: %v", err)
	}

	if !result.AlreadyPatched || result.Changed {
		t.Fatalf("unexpected result: %+v", result)
	}

	if _, err := os.Stat(path + BackupSuffix); !os.IsNotExist(err) {
		t.Fatal("already patched file must not create a backup")
	}
}

func TestApplyHTMLEmptyFileAndNoScriptAnchor(t *testing.T) {
	path := writeHTML(t, "")
	if _, err := ApplyHTML(path, "js/main.js"); err != nil {
		t.Fatalf("ApplyHTML empty: %v", err)
	}

	patched, err := os.ReadFile(path)
	if err != nil {
		t.Fatalf("read patched: %v", err)
	}

	if string(patched) != htmlBootstrapTag+"\n" {
		t.Fatalf("unexpected empty-file result: %q", string(patched))
	}

	path = writeHTML(t, "<html><body>\n</body></html>")
	result, err := ApplyHTML(path, "")
	if err != nil || !result.Changed {
		t.Fatalf("ApplyHTML without anchor: result=%+v err=%v", result, err)
	}
}
