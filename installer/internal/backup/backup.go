// Package backup owns installer backups: the original game entry files and
// snapshots of previously installed cheat/ payloads.
package backup

import (
	"crypto/sha256"
	"encoding/hex"
	"encoding/json"
	"errors"
	"fmt"
	"os"
	"path/filepath"
	"sort"
	"strings"
	"time"
)

const (
	// DirName is the backup folder created under the game web root.
	DirName = "cheat-installer-backups"
	// OriginalDir stores the untouched game entry files used by uninstall.
	OriginalDir = "original-game"
	// KindOriginal marks the original-game backup.
	KindOriginal = "original-game"
	// KindPlugin marks a plugin version rollback snapshot.
	KindPlugin = "plugin-version"
	// Schema is the manifest format version.
	Schema = 1
	// KeepPluginVersions is how many plugin-version backups are kept.
	KeepPluginVersions = 5

	manifestName = "manifest.json"
	filesDirName = "files"
	pluginPrefix = "plugin-version-"
)

var (
	errPathEscape = errors.New("备份路径超出游戏目录")
	errSymlink    = errors.New("备份中不允许符号链接")
)

// FileEntry describes one file stored under a backup's files/ directory.
type FileEntry struct {
	// Path is relative to the game web root and always uses forward slashes.
	Path   string `json:"path"`
	Mode   uint32 `json:"mode"`
	Size   int64  `json:"size"`
	SHA256 string `json:"sha256"`
}

// Manifest describes one backup directory.
type Manifest struct {
	Schema           int         `json:"schema"`
	Kind             string      `json:"kind"`
	CreatedAt        string      `json:"createdAt"`
	Engine           string      `json:"engine"`
	InstallerVersion string      `json:"installerVersion"`
	PluginVersion    string      `json:"pluginVersion,omitempty"`
	Commit           string      `json:"commit,omitempty"`
	Files            []FileEntry `json:"files"`
}

// BackupInfo is a listed backup with its parsed manifest.
type BackupInfo struct {
	Name     string
	Manifest Manifest
	Error    string
}

// Store manages backups below one game web root.
type Store struct {
	WebRoot string
}

// NewStore creates a backup store for webRoot.
func NewStore(webRoot string) *Store {
	return &Store{WebRoot: webRoot}
}

// Root returns the backup root directory.
func (s *Store) Root() string {
	return filepath.Join(s.WebRoot, DirName)
}

// OriginalPath returns the original-game backup directory.
func (s *Store) OriginalPath() string {
	return filepath.Join(s.Root(), OriginalDir)
}

// HasOriginal reports whether an original-game backup is present.
func (s *Store) HasOriginal() bool {
	return fileExists(filepath.Join(s.OriginalPath(), manifestName))
}

// HasPayload reports whether a complete cheat payload is installed.
func (s *Store) HasPayload() bool {
	return fileExists(filepath.Join(s.WebRoot, "cheat", "init", "setup.js"))
}

// CreateOriginal captures the game entry files before the installer modifies
// them. relPaths are relative to the web root.
func (s *Store) CreateOriginal(engine, installerVersion string, relPaths []string) (Manifest, error) {
	if s.HasOriginal() {
		return Manifest{}, errors.New("原版入口备份已存在")
	}

	sources := make([]sourceFile, 0, len(relPaths))
	for _, rel := range relPaths {
		clean, err := cleanRelativePath(rel)
		if err != nil {
			return Manifest{}, err
		}

		abs := filepath.Join(s.WebRoot, filepath.FromSlash(clean))
		info, err := os.Lstat(abs)
		if err != nil {
			if errors.Is(err, os.ErrNotExist) {
				continue
			}

			return Manifest{}, fmt.Errorf("读取原版文件信息失败 %s: %w", clean, err)
		}

		if info.Mode()&os.ModeSymlink != 0 || !info.Mode().IsRegular() {
			return Manifest{}, fmt.Errorf("%s 不是普通文件", clean)
		}

		sources = append(sources, sourceFile{
			rel:  clean,
			abs:  abs,
			mode: info.Mode().Perm(),
		})
	}

	if len(sources) == 0 {
		return Manifest{}, errors.New("没有可备份的游戏入口文件")
	}

	info, err := s.writeBackup(KindOriginal, engine, installerVersion, "", "", sources)
	if err != nil {
		return Manifest{}, err
	}

	return info.Manifest, nil
}

// SeedOriginalFromLegacy migrates existing <file>.cheat-backup files into the
// original-game snapshot. It returns false when no legacy backup exists.
func (s *Store) SeedOriginalFromLegacy(engine, installerVersion string, relPaths []string) (bool, error) {
	if s.HasOriginal() {
		return false, nil
	}

	sources := make([]sourceFile, 0, len(relPaths))
	for _, rel := range relPaths {
		clean, err := cleanRelativePath(rel)
		if err != nil {
			return false, err
		}

		target := filepath.Join(s.WebRoot, filepath.FromSlash(clean))
		legacy := target + ".cheat-backup"
		info, err := os.Lstat(legacy)
		if err != nil {
			if errors.Is(err, os.ErrNotExist) {
				continue
			}

			return false, fmt.Errorf("读取旧备份失败 %s: %w", legacy, err)
		}

		if info.Mode()&os.ModeSymlink != 0 || info.IsDir() {
			return false, fmt.Errorf("%s 不是普通文件", legacy)
		}

		mode := info.Mode().Perm()
		if targetInfo, statErr := os.Stat(target); statErr == nil && targetInfo.Mode().IsRegular() {
			mode = targetInfo.Mode().Perm()
		}

		sources = append(sources, sourceFile{
			rel:  clean,
			abs:  legacy,
			mode: mode,
		})
	}

	if len(sources) == 0 {
		return false, nil
	}

	if _, err := s.writeBackup(KindOriginal, engine, installerVersion, "", "", sources); err != nil {
		return false, err
	}

	return true, nil
}

// CreatePluginVersion snapshots the currently installed cheat/ directory.
func (s *Store) CreatePluginVersion(engine, installerVersion, pluginVersion, commit string) (BackupInfo, error) {
	if !s.HasPayload() {
		return BackupInfo{}, errors.New("当前没有已安装的作弊插件")
	}

	sources, err := s.collectCheatFiles()
	if err != nil {
		return BackupInfo{}, err
	}

	return s.writeBackup(KindPlugin, engine, installerVersion, pluginVersion, commit, sources)
}

// ListPluginVersions lists plugin-version backups newest first.
func (s *Store) ListPluginVersions() ([]BackupInfo, error) {
	entries, err := os.ReadDir(s.Root())
	if err != nil {
		if errors.Is(err, os.ErrNotExist) {
			return nil, nil
		}

		return nil, err
	}

	names := make([]string, 0, len(entries))
	for _, entry := range entries {
		if !entry.IsDir() || !strings.HasPrefix(entry.Name(), pluginPrefix) {
			continue
		}

		names = append(names, entry.Name())
	}

	sort.Sort(sort.Reverse(sort.StringSlice(names)))

	result := make([]BackupInfo, 0, len(names))
	for _, name := range names {
		info := BackupInfo{Name: name}
		manifest, err := readManifest(filepath.Join(s.Root(), name))
		if err != nil {
			info.Error = err.Error()
		} else {
			info.Manifest = manifest
		}

		result = append(result, info)
	}

	return result, nil
}

// LoadPluginVersion validates one plugin-version backup and returns its
// manifest. The backup's files are verified before returning.
func (s *Store) LoadPluginVersion(name string) (Manifest, error) {
	manifest, _, err := s.loadPluginVersion(name)

	return manifest, err
}

// RestorePluginVersion replaces webroot/cheat with a verified plugin snapshot.
func (s *Store) RestorePluginVersion(name string) (Manifest, error) {
	manifest, payload, err := s.loadPluginVersion(name)
	if err != nil {
		return Manifest{}, err
	}

	stage, err := os.MkdirTemp(s.WebRoot, ".cheat-restore-*")
	if err != nil {
		return Manifest{}, fmt.Errorf("创建恢复临时目录失败: %w", err)
	}
	defer func() { _ = os.RemoveAll(stage) }()

	newRoot := filepath.Join(stage, "new")
	for _, file := range payload {
		dest := filepath.Join(newRoot, filepath.FromSlash(file.entry.Path))
		if err := writeFileAtomic(dest, file.data, os.FileMode(file.entry.Mode).Perm()); err != nil {
			return Manifest{}, fmt.Errorf("写入恢复文件失败 %s: %w", file.entry.Path, err)
		}
	}

	target := filepath.Join(s.WebRoot, "cheat")
	oldTarget := filepath.Join(stage, "old")
	hadTarget := false

	if _, err := os.Lstat(target); err == nil {
		hadTarget = true
		if err := os.Rename(target, oldTarget); err != nil {
			return Manifest{}, fmt.Errorf("移动当前 cheat 目录失败: %w", err)
		}
	} else if !errors.Is(err, os.ErrNotExist) {
		return Manifest{}, fmt.Errorf("读取当前 cheat 目录失败: %w", err)
	}

	if err := os.Rename(filepath.Join(newRoot, "cheat"), target); err != nil {
		if hadTarget {
			_ = os.Rename(oldTarget, target)
		}

		return Manifest{}, fmt.Errorf("替换 cheat 目录失败: %w", err)
	}

	return manifest, nil
}

// VerifyOriginal verifies the original-game backup without changing files.
func (s *Store) VerifyOriginal() (Manifest, error) {
	dir := s.OriginalPath()
	manifest, err := readManifest(dir)
	if err != nil {
		return Manifest{}, err
	}

	if err := validateManifest(manifest, KindOriginal); err != nil {
		return Manifest{}, err
	}

	for _, entry := range manifest.Files {
		if _, _, err := readVerifiedFile(filepath.Join(dir, filesDirName), entry); err != nil {
			return Manifest{}, err
		}
	}

	return manifest, nil
}

// RestoreOriginal restores the files captured in the original-game backup.
// It verifies every file before writing the first target file.
func (s *Store) RestoreOriginal() (Manifest, error) {
	dir := s.OriginalPath()
	manifest, err := readManifest(dir)
	if err != nil {
		return Manifest{}, err
	}

	if err := validateManifest(manifest, KindOriginal); err != nil {
		return Manifest{}, err
	}

	type restoreFile struct {
		entry FileEntry
		data  []byte
	}

	files := make([]restoreFile, 0, len(manifest.Files))
	for _, entry := range manifest.Files {
		data, _, err := readVerifiedFile(filepath.Join(dir, filesDirName), entry)
		if err != nil {
			return Manifest{}, err
		}

		files = append(files, restoreFile{entry: entry, data: data})
	}

	for _, file := range files {
		abs := filepath.Join(s.WebRoot, filepath.FromSlash(file.entry.Path))
		if !isWithin(s.WebRoot, abs) {
			return Manifest{}, errPathEscape
		}

		if err := writeFileAtomic(abs, file.data, os.FileMode(file.entry.Mode).Perm()); err != nil {
			return Manifest{}, fmt.Errorf("恢复文件失败 %s: %w", file.entry.Path, err)
		}
	}

	return manifest, nil
}

// HasLegacyBackup reports whether relPath has a sibling .cheat-backup file.
func (s *Store) HasLegacyBackup(relPath string) bool {
	clean, err := cleanRelativePath(relPath)
	if err != nil {
		return false
	}

	abs := filepath.Join(s.WebRoot, filepath.FromSlash(clean))
	info, err := os.Lstat(abs + ".cheat-backup")

	return err == nil && info.Mode().IsRegular()
}

// RestoreLegacyFile restores one <file>.cheat-backup file to its target.
func (s *Store) RestoreLegacyFile(relPath string) (bool, error) {
	clean, err := cleanRelativePath(relPath)
	if err != nil {
		return false, err
	}

	target := filepath.Join(s.WebRoot, filepath.FromSlash(clean))
	legacy := target + ".cheat-backup"
	info, err := os.Lstat(legacy)
	if err != nil {
		if errors.Is(err, os.ErrNotExist) {
			return false, nil
		}

		return false, err
	}

	if info.Mode()&os.ModeSymlink != 0 || info.IsDir() {
		return false, fmt.Errorf("%s 不是普通文件", legacy)
	}

	data, err := os.ReadFile(legacy)
	if err != nil {
		return false, err
	}

	mode := info.Mode().Perm()
	if targetInfo, statErr := os.Stat(target); statErr == nil && targetInfo.Mode().IsRegular() {
		mode = targetInfo.Mode().Perm()
	}

	if err := writeFileAtomic(target, data, mode); err != nil {
		return false, err
	}

	return true, nil
}

// RemoveLegacyBackup deletes a sibling .cheat-backup file if it exists.
func (s *Store) RemoveLegacyBackup(relPath string) error {
	clean, err := cleanRelativePath(relPath)
	if err != nil {
		return err
	}

	target := filepath.Join(s.WebRoot, filepath.FromSlash(clean))
	if err := os.Remove(target + ".cheat-backup"); err != nil && !errors.Is(err, os.ErrNotExist) {
		return err
	}

	return nil
}

// RemoveOriginal removes the consumed original-game backup.
func (s *Store) RemoveOriginal() error {
	if err := os.RemoveAll(s.OriginalPath()); err != nil {
		return err
	}

	return nil
}

// PrunePluginVersions keeps the newest keep backups and returns removed names.
func (s *Store) PrunePluginVersions(keep int) ([]string, error) {
	versions, err := s.ListPluginVersions()
	if err != nil {
		return nil, err
	}

	if keep < 0 {
		keep = 0
	}

	if len(versions) <= keep {
		return nil, nil
	}

	removed := make([]string, 0, len(versions)-keep)
	for _, version := range versions[keep:] {
		if err := os.RemoveAll(filepath.Join(s.Root(), version.Name)); err != nil {
			return removed, err
		}

		removed = append(removed, version.Name)
	}

	return removed, nil
}

type sourceFile struct {
	rel  string
	abs  string
	mode os.FileMode
}

func (s *Store) collectCheatFiles() ([]sourceFile, error) {
	cheatDir := filepath.Join(s.WebRoot, "cheat")
	result := make([]sourceFile, 0, 32)

	err := filepath.WalkDir(cheatDir, func(path string, entry os.DirEntry, walkErr error) error {
		if walkErr != nil {
			return walkErr
		}

		if path == cheatDir {
			return nil
		}

		info, err := entry.Info()
		if err != nil {
			return err
		}

		if info.Mode()&os.ModeSymlink != 0 {
			return fmt.Errorf("%s: %w", path, errSymlink)
		}

		if info.IsDir() {
			return nil
		}

		if !info.Mode().IsRegular() {
			return fmt.Errorf("%s 不是普通文件", path)
		}

		rel, err := filepath.Rel(s.WebRoot, path)
		if err != nil {
			return err
		}

		clean, err := cleanRelativePath(filepath.ToSlash(rel))
		if err != nil {
			return err
		}

		result = append(result, sourceFile{rel: clean, abs: path, mode: info.Mode().Perm()})

		return nil
	})
	if err != nil {
		return nil, fmt.Errorf("读取当前 cheat 目录失败: %w", err)
	}

	sort.Slice(result, func(i, j int) bool { return result[i].rel < result[j].rel })

	return result, nil
}

func (s *Store) writeBackup(kind, engine, installerVersion, pluginVersion, commit string, sources []sourceFile) (BackupInfo, error) {
	root := s.Root()
	if err := os.MkdirAll(root, 0o755); err != nil {
		return BackupInfo{}, fmt.Errorf("创建备份目录失败: %w", err)
	}

	name := OriginalDir
	if kind == KindPlugin {
		name = s.nextPluginName(pluginVersion, commit)
	}

	temp, err := os.MkdirTemp(root, ".backup-*")
	if err != nil {
		return BackupInfo{}, fmt.Errorf("创建临时备份目录失败: %w", err)
	}
	defer func() { _ = os.RemoveAll(temp) }()

	entries := make([]FileEntry, 0, len(sources))
	for _, source := range sources {
		info, err := os.Lstat(source.abs)
		if err != nil {
			return BackupInfo{}, fmt.Errorf("读取备份源文件失败 %s: %w", source.abs, err)
		}

		if info.Mode()&os.ModeSymlink != 0 || info.IsDir() {
			return BackupInfo{}, fmt.Errorf("%s 不是普通文件", source.abs)
		}

		data, err := os.ReadFile(source.abs)
		if err != nil {
			return BackupInfo{}, fmt.Errorf("读取备份源文件失败 %s: %w", source.abs, err)
		}

		dest := filepath.Join(temp, filesDirName, filepath.FromSlash(source.rel))
		if err := os.MkdirAll(filepath.Dir(dest), 0o755); err != nil {
			return BackupInfo{}, err
		}

		if err := os.WriteFile(dest, data, source.mode); err != nil {
			return BackupInfo{}, fmt.Errorf("写入备份文件失败 %s: %w", source.rel, err)
		}

		entries = append(entries, FileEntry{
			Path:   source.rel,
			Mode:   uint32(source.mode.Perm()),
			Size:   int64(len(data)),
			SHA256: sha256Hex(data),
		})
	}

	manifest := Manifest{
		Schema:           Schema,
		Kind:             kind,
		CreatedAt:        time.Now().UTC().Format(time.RFC3339),
		Engine:           engine,
		InstallerVersion: installerVersion,
		PluginVersion:    pluginVersion,
		Commit:           commit,
		Files:            entries,
	}

	if err := writeManifest(temp, manifest); err != nil {
		return BackupInfo{}, err
	}

	final := filepath.Join(root, name)
	if _, err := os.Lstat(final); err == nil {
		if kind == KindOriginal {
			return BackupInfo{}, errors.New("原版入口备份已存在")
		}

		name = s.nextPluginName(pluginVersion, commit)
		final = filepath.Join(root, name)
	} else if !errors.Is(err, os.ErrNotExist) {
		return BackupInfo{}, err
	}

	if err := os.Rename(temp, final); err != nil {
		return BackupInfo{}, fmt.Errorf("提交备份失败: %w", err)
	}

	return BackupInfo{Name: name, Manifest: manifest}, nil
}

func (s *Store) nextPluginName(pluginVersion, commit string) string {
	base := pluginPrefix + time.Now().Format("20060102-150405")
	suffix := sanitizeNamePart(pluginVersion)
	if suffix == "" {
		suffix = "unknown"
	}

	base += "-v" + suffix
	if c := sanitizeNamePart(commit); c != "" && c != "unknown" {
		base += "-" + c
	}

	name := base
	for index := 2; ; index++ {
		if _, err := os.Lstat(filepath.Join(s.Root(), name)); errors.Is(err, os.ErrNotExist) {
			return name
		}

		name = fmt.Sprintf("%s-%d", base, index)
	}
}

func (s *Store) loadPluginVersion(name string) (Manifest, []stagedFile, error) {
	if name == "" || filepath.Base(name) != name || strings.ContainsAny(name, `/\\`) || !strings.HasPrefix(name, pluginPrefix) {
		return Manifest{}, nil, fmt.Errorf("非法备份名称: %s", name)
	}

	dir := filepath.Join(s.Root(), name)
	manifest, err := readManifest(dir)
	if err != nil {
		return Manifest{}, nil, err
	}

	if err := validateManifest(manifest, KindPlugin); err != nil {
		return Manifest{}, nil, err
	}

	if manifest.Engine != "" && manifest.Engine != "MV" && manifest.Engine != "MZ" {
		return Manifest{}, nil, fmt.Errorf("备份引擎无效: %s", manifest.Engine)
	}

	payload := make([]stagedFile, 0, len(manifest.Files))
	for _, entry := range manifest.Files {
		if !strings.HasPrefix(entry.Path, "cheat/") {
			return Manifest{}, nil, fmt.Errorf("插件备份包含非法路径: %s", entry.Path)
		}

		data, _, err := readVerifiedFile(filepath.Join(dir, filesDirName), entry)
		if err != nil {
			return Manifest{}, nil, err
		}

		payload = append(payload, stagedFile{entry: entry, data: data})
	}

	if len(payload) == 0 {
		return Manifest{}, nil, errors.New("插件备份为空")
	}

	return manifest, payload, nil
}

type stagedFile struct {
	entry FileEntry
	data  []byte
}

func validateManifest(manifest Manifest, kind string) error {
	if manifest.Schema != Schema {
		return fmt.Errorf("不支持的备份版本: %d", manifest.Schema)
	}

	if manifest.Kind != kind {
		return fmt.Errorf("备份类型不匹配: %s", manifest.Kind)
	}

	if len(manifest.Files) == 0 {
		return errors.New("备份不包含文件")
	}

	seen := map[string]bool{}
	for _, entry := range manifest.Files {
		if _, err := cleanRelativePath(entry.Path); err != nil {
			return err
		}

		if entry.Path != filepath.ToSlash(entry.Path) {
			return fmt.Errorf("备份路径格式无效: %s", entry.Path)
		}

		if seen[entry.Path] {
			return fmt.Errorf("备份包含重复文件: %s", entry.Path)
		}

		seen[entry.Path] = true

		if entry.Size < 0 || len(entry.SHA256) != sha256.Size*2 {
			return fmt.Errorf("备份文件信息无效: %s", entry.Path)
		}
	}

	return nil
}

func readVerifiedFile(filesRoot string, entry FileEntry) ([]byte, os.FileMode, error) {
	abs := filepath.Join(filesRoot, filepath.FromSlash(entry.Path))
	info, err := os.Lstat(abs)
	if err != nil {
		return nil, 0, fmt.Errorf("备份文件缺失 %s: %w", entry.Path, err)
	}

	if info.Mode()&os.ModeSymlink != 0 || !info.Mode().IsRegular() {
		return nil, 0, fmt.Errorf("备份文件无效 %s", entry.Path)
	}

	data, err := os.ReadFile(abs)
	if err != nil {
		return nil, 0, fmt.Errorf("读取备份文件失败 %s: %w", entry.Path, err)
	}

	if int64(len(data)) != entry.Size || sha256Hex(data) != entry.SHA256 {
		return nil, 0, fmt.Errorf("备份文件校验失败: %s", entry.Path)
	}

	return data, info.Mode().Perm(), nil
}

func readManifest(dir string) (Manifest, error) {
	data, err := os.ReadFile(filepath.Join(dir, manifestName))
	if err != nil {
		return Manifest{}, fmt.Errorf("读取备份清单失败 %s: %w", dir, err)
	}

	var manifest Manifest
	if err := json.Unmarshal(data, &manifest); err != nil {
		return Manifest{}, fmt.Errorf("解析备份清单失败 %s: %w", dir, err)
	}

	return manifest, nil
}

func writeManifest(dir string, manifest Manifest) error {
	data, err := json.MarshalIndent(manifest, "", "  ")
	if err != nil {
		return err
	}

	data = append(data, '\n')

	return os.WriteFile(filepath.Join(dir, manifestName), data, 0o644)
}

func cleanRelativePath(value string) (string, error) {
	if value == "" || strings.Contains(value, "\\") || strings.ContainsRune(value, 0) {
		return "", errPathEscape
	}

	cleaned := filepath.ToSlash(filepath.Clean(value))
	if cleaned == "." || cleaned == ".." || strings.HasPrefix(cleaned, "../") ||
		strings.HasPrefix(cleaned, "/") || filepath.IsAbs(value) {
		return "", errPathEscape
	}

	parts := strings.Split(cleaned, "/")
	for _, part := range parts {
		if part == "" || part == "." || part == ".." {
			return "", errPathEscape
		}
	}

	if strings.Contains(parts[0], ":") {
		return "", errPathEscape
	}

	return cleaned, nil
}

func isWithin(base, target string) bool {
	rel, err := filepath.Rel(base, target)
	if err != nil || rel == ".." || strings.HasPrefix(rel, ".."+string(filepath.Separator)) || filepath.IsAbs(rel) {
		return false
	}

	return true
}

func writeFileAtomic(path string, data []byte, mode os.FileMode) error {
	if mode == 0 {
		mode = 0o644
	}

	if err := os.MkdirAll(filepath.Dir(path), 0o755); err != nil {
		return err
	}

	tmp, err := os.CreateTemp(filepath.Dir(path), ".cheat-backup-*")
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

func sha256Hex(data []byte) string {
	sum := sha256.Sum256(data)

	return hex.EncodeToString(sum[:])
}

func fileExists(path string) bool {
	info, err := os.Stat(path)

	return err == nil && !info.IsDir()
}

func sanitizeNamePart(value string) string {
	value = strings.TrimSpace(value)
	var builder strings.Builder
	for _, char := range value {
		switch {
		case char >= 'a' && char <= 'z', char >= 'A' && char <= 'Z', char >= '0' && char <= '9', char == '.', char == '_', char == '-':
			builder.WriteRune(char)
		default:
			builder.WriteRune('_')
		}
	}

	return strings.Trim(builder.String(), "._-")
}
