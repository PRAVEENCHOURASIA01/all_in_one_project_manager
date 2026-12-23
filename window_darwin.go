package main

/*
#cgo CFLAGS: -x objective-c
#cgo LDFLAGS: -framework Cocoa -framework WebKit
#import <Cocoa/Cocoa.h>
#import <WebKit/WebKit.h>
#include <stdlib.h>

static void hideFullScreenBar(void) {
	dispatch_async(dispatch_get_main_queue(), ^{
		[[NSNotificationCenter defaultCenter] addObserverForName:NSWindowDidEnterFullScreenNotification object:nil queue:nil usingBlock:^(NSNotification *note) {
			for (NSWindow *window in NSApp.windows) {
				if (![window.className isEqualToString:@"NSToolbarFullScreenWindow"]) continue;
				window.contentView.hidden = YES;
				window.opaque = NO;
				window.backgroundColor = NSColor.clearColor;
				window.hasShadow = NO;
				window.ignoresMouseEvents = YES;
			}
		}];
	});
}

static WKWebView *webIn(NSView *view) {
	if ([view isKindOfClass:WKWebView.class]) return (WKWebView *)view;
	for (NSView *inside in view.subviews) {
		WKWebView *found = webIn(inside);
		if (found) return found;
	}
	return nil;
}

static void printPage(void *handle, const char *title, bool wide) {
	NSString *name = [[NSString alloc] initWithUTF8String:title];
	NSWindow *window = (NSWindow *)handle;
	dispatch_async(dispatch_get_main_queue(), ^{
		WKWebView *web = webIn(window.contentView);
		if (web) {
			NSPrintInfo *info = [[[NSPrintInfo sharedPrintInfo] copy] autorelease];
			info.orientation = wide ? NSPaperOrientationLandscape : NSPaperOrientationPortrait;
			info.horizontallyCentered = NO;
			info.verticallyCentered = NO;
			info.topMargin = info.bottomMargin = 50;
			info.leftMargin = info.rightMargin = 54;
			NSPrintOperation *work = [web printOperationWithPrintInfo:info];
			work.jobTitle = name;
			work.printPanel.options |= NSPrintPanelShowsPaperSize | NSPrintPanelShowsOrientation | NSPrintPanelShowsScaling;
			work.view.frame = web.bounds;
			[work runOperationModalForWindow:window delegate:nil didRunSelector:nil contextInfo:nil];
		}
		[name release];
	});
}
*/
import "C"
import "unsafe"

func hideFullScreenBar() {
	C.hideFullScreenBar()
}

func printPage(window unsafe.Pointer, title string, wide bool) bool {
	name := C.CString(title)
	defer C.free(unsafe.Pointer(name))
	C.printPage(window, name, C.bool(wide))
	return true
}
