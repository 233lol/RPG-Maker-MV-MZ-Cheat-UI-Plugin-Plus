//go:build !windows

package main

// enableUTF8Console is a no-op on Linux, macOS and other platforms where the
// terminal is expected to already use UTF-8.
func enableUTF8Console() {}
