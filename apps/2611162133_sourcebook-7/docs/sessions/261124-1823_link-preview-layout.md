# Link cards and library format 2

Sourcebook 7 now shows the standard LINK badge, the site favicon and domain, and a fallback card with the page title. The Details sidebar includes a clickable URL and the original file's modification time. Downloads use the current Name and the stored file extension. Rebuild preview and Rebuild name run independently.

The gallery and Quick Look share one WebP per item. Sourcebook caps generated previews at 1,600 px on the long edge and keeps the existing Thum.io capture dimensions. Quick Look fills the available space by default and offers Fit and zoom. A failed screenshot leaves the last good preview in place.

Format 2 moves preview information into resource metadata, reads text from originals, and consolidates ID counters and completed operation receipts under settings. New Markdown edits use temporary recovery copies in staging. Existing Markdown history remains in revisions/.

Built v7.0.12 and smoke-tested in Chrome with disposable browser filesystem libraries. Testing covered offline reload, a cross-tab name edit during title lookup, a repeated upload receipt, Markdown recovery after interrupted save, a recorded Thum.io error image, PDF page navigation, and the video poster and playback. Interrupted the upgrade of a copy of the migrated library, then verified successful retry and a second offline open. Compared SHA-256 hashes for all 106 originals and six archived Markdown versions. Verified that the upgrade preserved the staged inbox item and both completed upload receipts, and that the next ID allocation respected the consolidated counter. Evidence is under `test-artifacts/261124-1823_link-preview-layout`.
