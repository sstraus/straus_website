---
title: Install metadata-free NAS packaging in the operational Makefile
status: complete
priority: P1
---

Assignment: 608967d7-cce6-452c-99a4-41986d57494d.

The 1 December patch existed only in an isolated worktree. The operational main checkout still ran tar without metadata exclusion. Apply the same two-line packaging history on the current source baseline; code commit 8266971. Install only Makefile after a verified byte backup. Preserve all unrelated work.

The actual installed Makefile now uses COPYFILE_DISABLE=1 and tar --no-xattrs. A macOS xattr fixture reproduces AppleDouble and unsupported PAX headers before the correction; the corrected archive has neither. The complete deploy recipe transfers 441 files into a fresh non-served NAS directory, emits no stderr and preserves an existing apps sentinel. The active website is unchanged. Generated blog outputs from this isolated test remain uncommitted.

The backup and inverse patch restore the original Makefile byte for byte. Evidence, installed hash and rollback receipt: /Users/stefano/OMB/_developer/notturna-20261202/.
