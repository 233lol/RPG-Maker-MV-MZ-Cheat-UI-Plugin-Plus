package patch

import (
	"bytes"
	"errors"
	"fmt"
	"os"
	"strings"
)

// HTMLResult describes what ApplyHTML changed.
type HTMLResult struct {
	// Path is the absolute path that was patched.
	Path string
	// Changed reports whether the HTML file was rewritten.
	Changed bool
	// AlreadyPatched reports whether the file already loaded the cheat module.
	AlreadyPatched bool
	// BackupPath is always the conventional backup location.
	BackupPath string
	// BackupCreated reports whether this run created the backup file.
	BackupCreated bool
}

const htmlBootstrapTag = `<script type="text/javascript" src="cheat/init/import.js"></script>`

// ApplyHTML inserts the cheat bootstrap <script> tag into an HTML entry file.
//
// MZ games that boot through FOSSIL do not load js/main.js, so injecting the
// loader into main.js is not enough. FOSSIL builds FOSSILindex.html from
// index.html on boot, so patching index.html covers regenerated files, while an
// existing FOSSILindex.html is patched as well for games that launch it
// directly. The tag is inserted before anchor (a script that starts the game),
// falling back to the end of <body> and finally to the end of the file.
func ApplyHTML(htmlPath, anchor string) (HTMLResult, error) {
	original, err := os.ReadFile(htmlPath)
	if err != nil {
		return HTMLResult{Path: htmlPath}, fmt.Errorf("读取 HTML 入口失败: %w", err)
	}

	result := HTMLResult{Path: htmlPath, BackupPath: htmlPath + BackupSuffix}

	if strings.Contains(string(original), EntryScript) {
		result.AlreadyPatched = true

		return result, nil
	}

	info, err := os.Stat(htmlPath)
	if err != nil {
		return HTMLResult{Path: htmlPath}, fmt.Errorf("读取 HTML 入口信息失败: %w", err)
	}

	backupCreated, err := backupOnce(htmlPath, original, info.Mode().Perm())
	if err != nil {
		return HTMLResult{Path: htmlPath}, fmt.Errorf("备份 HTML 入口失败: %w", err)
	}

	result.BackupCreated = backupCreated

	patched := buildPatchedHTML(original, anchor)

	if err := writeFileAtomic(htmlPath, patched, info.Mode().Perm()); err != nil {
		return HTMLResult{Path: htmlPath}, fmt.Errorf("写入 HTML 入口失败: %w", err)
	}

	result.Changed = true

	return result, nil
}

func buildPatchedHTML(content []byte, anchor string) []byte {
	eol := detectEOL(content)

	body := content

	var bom []byte

	if bytes.HasPrefix(body, utf8BOM) {
		bom = utf8BOM
		body = body[len(utf8BOM):]
	}

	text := string(body)

	// Keep CRLF files consistent: each split line still carries its trailing
	// "\r", so inserted lines need the same suffix before joining with "\n".
	suffix := ""
	if eol == "\r\n" {
		suffix = "\r"
	}

	lines := strings.Split(text, "\n")
	at := bootstrapInsertIndex(lines, anchor)

	if at < 0 {
		// No body/script anchor: append the tag on its own line.
		if text != "" && !strings.HasSuffix(text, "\n") {
			text += eol
		}

		text += htmlBootstrapTag + eol
	} else {
		indent := leadingWhitespace(strings.TrimSuffix(lines[at], "\r"))
		lines = append(lines, "")
		copy(lines[at+1:], lines[at:])
		lines[at] = indent + htmlBootstrapTag + suffix
		text = strings.Join(lines, "\n")
	}

	out := make([]byte, 0, len(bom)+len(text))
	out = append(out, bom...)
	out = append(out, text...)

	return out
}

// bootstrapInsertIndex finds the line to insert the loader before: the script
// line that contains anchor, else the first </body>, else -1.
func bootstrapInsertIndex(lines []string, anchor string) int {
	if anchor != "" {
		for index, line := range lines {
			if !strings.Contains(line, anchor) {
				continue
			}

			stripped := strings.ToLower(strings.TrimSpace(line))
			if strings.HasPrefix(stripped, "<script") || strings.HasPrefix(stripped, "</script") {
				return index
			}
		}
	}

	for index, line := range lines {
		if strings.Contains(strings.ToLower(line), "</body>") {
			return index
		}
	}

	return -1
}

func leadingWhitespace(line string) string {
	trimmed := strings.TrimLeft(line, " \t")

	return line[:len(line)-len(trimmed)]
}

func backupOnce(path string, content []byte, mode os.FileMode) (bool, error) {
	backupPath := path + BackupSuffix

	if _, err := os.Stat(backupPath); errors.Is(err, os.ErrNotExist) {
		if writeErr := os.WriteFile(backupPath, content, mode); writeErr != nil {
			return false, writeErr
		}

		return true, nil
	} else if err != nil {
		return false, err
	}

	return false, nil
}
