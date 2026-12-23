//go:build !darwin

package main

import "unsafe"

func hideFullScreenBar() {}

func printPage(window unsafe.Pointer, title string, wide bool) bool { return false }
