//go:build windows

package main

import "syscall"

// enableUTF8Console switches the Windows console to UTF-8 so the Chinese
// status messages are readable in both conhost and Windows Terminal.
func enableUTF8Console() {
	kernel32 := syscall.NewLazyDLL("kernel32.dll")

	outputCP := kernel32.NewProc("SetConsoleOutputCP")
	_, _, _ = outputCP.Call(uintptr(65001))

	inputCP := kernel32.NewProc("SetConsoleCP")
	_, _, _ = inputCP.Call(uintptr(65001))
}
