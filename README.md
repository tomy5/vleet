<p align="center">
  <img src="site/images/icon.svg" width="128" height="128" alt="Vleet icon">
</p>

# Vleet

**English** · [日本語](README.ja.md)

Vleet is a browser-based Markdown editor. Open a file or folder on your device and edit the formatted text directly on the page. Switch to the Markdown source whenever you need it.

[Open Vleet](https://unhurriedhelix129.github.io/vleet/) · [Getting started handbook (Japanese)](https://unhurriedhelix129.github.io/vleet/docs/index.html) · [Development guide (Japanese)](docs/README.md)

[Editing](#editing) · [Files and folders](#files-and-folders) · [Saving and recovery](#saving-and-recovery) · [Word and PDF](#word-and-pdf) · [Version history](#version-history) · [Keyboard shortcuts](#keyboard-shortcuts) · [Privacy](#privacy)

## Get started

Choose **New**, **Open file**, or **Open folder** on the home screen. You can also drop a file or folder onto the page. To look around without opening your own files, choose **Open sample**.

The sample opens [Introduction to Markdown](site/samples/Markdown入門.md). The sample folder on the left also contains [Meeting notes](site/samples/議事録.md) and [Development notes](site/samples/開発メモ.md). The samples are in Japanese and reset each time you open them. Save a copy to keep your changes.

Select the Vleet logo to return home and **Back to editor** to resume work. The handbook walks you through writing a short announcement, saving it, and sharing it as a PDF or Word document. You can also open it from **Settings**.

| Home | Source view in dark mode |
| --- | --- |
| ![Home screen with buttons to create a document, open files or folders, and try a sample](site/images/home.jpg) | ![The sample with Markdown headings and code fences visible](site/images/source.jpg) |

Use the moon or sun button to change themes. Vleet remembers your choice in this browser. To change the interface language, close all document tabs and use the language menu on the home screen. Vleet supports English, Japanese, Simplified Chinese, Korean, German, French, Italian, and Spanish. Some messages still appear in Japanese.

### Install Vleet and work offline

Select **Install** on the home screen if available, or install the web app from your browser menu. On supported systems, you can open Markdown files directly in the installed app.

Open Vleet online first. Check the gear menu at the bottom right of the editor and wait until it reports that Vleet is available offline. You can then edit, save in the browser, and export to PDF or Word without a connection. **Keep important documents on your device too.** Clearing site data can remove documents and offline files.

When an update is ready, save your work, close all Vleet tabs and app windows for that site, and reopen Vleet. Updates never reload the editor while you work.

### Moving from the old extension

Development and distribution of the browser extension have ended. **Documents stored in the extension do not transfer automatically. Keep the extension installed until you verify your copies.**

1. Check unsaved tabs and documents stored in the extension. Use **Save as** to save each document you need as a Markdown file on your device.
2. Open each file in the web app or installed app and check its contents. You can open existing local files directly.
3. Choose **Save in browser** if you also want a browser copy.

If you loaded the extension from source, the last version is in `extension/` at commit `5ee5800`. Restore it using the original browser profile and directory. Git can recover the extension code, not your personal documents.

## Editing

![The editor with files and contents on the left, a formatted document in the middle, and styles on the right](site/images/editor.jpg)

**Select a few words and press B under Styles.** Only the selected text becomes bold. Try it on “今日の予定” in the sample. Select part of the bold text and press B again to remove bold from just that part. Other formatting stays in place. One **Undo** reverses the change.

- **Text.** Use bold, italic, strikethrough, or inline code. Vleet places emphasis markers inside punctuation where necessary. For example, formatting `「重要」` in a Japanese sentence produces `これは「**重要**」です`.
- **Headings.** Click a line and choose **Title** or a heading level from 2 to 6. Choose **Body** to remove the heading. The Styles panel allows one title per document. Existing or manually typed level-one headings are left intact.
- **Blocks.** Apply a bulleted list, numbered list, quote, or code block to the current line or several selected lines. Add a language such as `javascript`, `python`, or `sql` to the opening code fence for syntax highlighting.
- **Panels.** Toggle the left and right panels independently from the ends of the header. Drag a divider to resize a panel, or focus it with Tab and use the arrow keys. Vleet remembers open panels at regular widths. On narrow screens they overlay the document.
- **Contents.** Choose a heading to jump to it. Drag it over the upper or lower half of another heading at the same level. The insertion line shows where the section, including its text and subheadings, will move. One **Undo** puts it back. Use **Fold / expand** to collapse or reveal a section.

### Preview and source

In **Preview**, headings, bold, italic, and strikethrough stay formatted as you type. Type `#` at the start of a heading to move it one level deeper. Backspace moves it up one level. Backspace at the start of a title turns it into body text. If a title already exists, a level-two heading goes straight back to body text.

Select **Preview** at the top right to edit the raw Markdown. Select **Source** to return to formatted editing. Switching views leaves the saved text unchanged. Hold down a letter, number, or ASCII punctuation key to repeat it. During text composition, Vleet lets your input method handle the keystrokes.

### Callouts

Open **Callout** in the Styles panel and choose Note (blue), Tip (green), Important (purple), Warning (orange), or Caution (red). Start on a blank line or select text to include the entire selected lines. Place the cursor inside a callout to change its type or choose **Remove callout**.

In source view, put `[!NOTE]`, `[!TIP]`, `[!IMPORTANT]`, `[!WARNING]`, or `[!CAUTION]` on the first line of a block quote by itself. Leave a blank line between callouts. Markers inside code or nested quotes stay literal.

```markdown
> [!WARNING]
> Back up your files before you start.
```

Callout headings follow the interface language. Word and PDF exports use a light background, a colored left border, an icon, and a heading. Readers without GitHub-style callout support show a quote with its marker.

### Tables and images

Place the cursor on a blank line or in a table and choose **Edit table**. Select a cell to add, remove, or move rows and columns, or change column alignment. Choose **Apply** to update the Markdown. The table editor supports up to 30 columns and 200 body rows. Use source view for more complex delimiters. Column widths adapt to the content in the editor and in PDF and Word exports.

Use **Insert image**, paste, or drag a PNG or JPEG into the editor to embed it in the source. The input limit is 8 MiB. After conversion, the longest side is at most 1,600 pixels and the embedded data can contain up to one million characters. Anyone receiving the Markdown also receives the embedded image. Some other editors cannot display embedded images. For large figures, use a relative path such as `![Diagram](assets/diagram.png)` and share the whole folder.

## Files and folders

Select **Open folder** or drop a folder into Vleet. Expand folders in the left panel and select a file to open it. Vleet reads UTF-8 files with the extensions `.md`, `.markdown`, `.mdown`, and `.txt`. It skips dotfiles, hidden directories beginning with a dot, and `node_modules`. Reopen the folder to see added or deleted files.

**Recently opened** lists up to eight files and folders when the browser supports reopening them. You may need to grant access again. **Clear history** clears this list and keeps your files and saved documents.

### Links and folder search

Select text and choose **Edit link**. Link to a heading with `[Overview](#1-overview)` for a heading named “1. Overview”. Punctuation is removed, spaces become hyphens, and duplicate names get `-1`, `-2`, and so on. Vleet reports missing destinations.

A link such as `[Next chapter](notes/Chapter%202.md#overview)` opens a heading in another document. Relative paths are limited to the folder you opened. After moving files, reopen the folder and update the paths.

Press **Ctrl/⌘ Shift F** to search saved documents in the open folder and its subfolders. You can match case, use a regular expression, and filter by part of a path. Choose a result to jump to the match. Vleet displays up to 500 matches. Save pending edits before searching for them across files.

### Find and replace

Select the magnifying glass or press **Ctrl/⌘ F** to search the current document, including Markdown syntax. Selected text fills the search box. Press Enter for the next match, Shift Enter for the previous one, and Esc to close search.

Open the replacement field with the arrow on the left. **Replace** changes one match. **Replace all** asks for confirmation and can be undone in one step.

Use `Aa` to match case and `.*` for regular expressions. For example, replacing `第(\d+)章` with `Chapter $1` changes `第12章` to `Chapter 12`. In a regular expression replacement, `$&` inserts the whole match, `\n` a newline, and `\t` a tab. Plain searches treat these characters literally. Patterns are limited to 1,000 characters. Vleet stops nested repetitions or expressions that take too long.

### Document tabs

Open multiple files at once or choose them from the folder tree. Select **+** or double-click empty space on the tab bar to create a document. The arrows at the right of the bar undo and redo edits. Editing after an undo clears the redo history.

- Switching tabs preserves the text, cursor, scroll position, and undo history of each document. All tabs share the editing mode. Save and export apply to the active tab.
- Drag tabs to reorder them. With a tab focused, use Left or Right to move between tabs, Alt + Left or Right to reorder them, and Delete or Backspace to close one. Closing the last tab returns you home.
- An asterisk marks unsaved changes. Vleet asks before closing an unsaved tab. The clock next to **+** or **Reopen closed tab** on the home screen restores the last ten closed tabs, newest first. Unsaved edits and undo history survive only while the page stays open. If the file is already open, Vleet restores a separate copy.

## Saving and recovery

**Save** updates the current file or asks where to save a new document. To keep the original, choose **Save as** from the arrow beside **Save** and pick a new filename. If your browser cannot write directly, you can select a destination again or download a copy. Vleet cannot verify a download, so the unsaved indicator remains.

Vleet preserves existing LF and CRLF line endings, even in a mixed file. New lines use the first line ending found in the document.

### External changes

Vleet checks the original file before writing and again before completing a normal save. If it detects an external change, it stops. Reopen the document from the list to load the latest version. Switching tabs alone does not reload it. If there are unsaved edits, you can keep them or discard them and reload. This also applies to documents saved in the browser.

Choose **Show changes** to review differences. To keep both versions, save your edits under a new name, open both documents, and choose **Compare documents**.

> [!WARNING]
> Some browsers empty an existing file as soon as you confirm replacement in **Save as**. Always use a new filename for a backup. If the selected file is open in another tab and becomes empty, Vleet tries to restore the last version loaded or saved by that tab and reports the result. External changes may be lost.

### Save in browser

Choose **Save in browser** from the save menu and enter a document name. Select the Vleet logo to return home. Reopen your work under **Documents in this browser**. Returning home refreshes the list and retains button focus when the list has not changed.

- **Save** or Ctrl/⌘ S updates the browser copy without writing to the original local file.
- **Save a copy in browser** creates a separate document. **Save as** writes a file to your device. Once that succeeds, subsequent saves go to that file.
- To remove a document, select **Delete** beside its name and confirm. This also deletes the document’s browser-based version history.

The installed app and web app share documents when they use the same browser profile and site storage. Separate browsers, devices, and local servers on different ports do not sync automatically. Clearing site data or ending private browsing can remove documents. Keep a file copy of important work.

### Draft recovery

Vleet backs up unsaved changes to IndexedDB roughly every 0.8 seconds. It leaves the original file and any saved browser copy untouched. After the previous session ends, use **Unsaved drafts** on the home screen to restore or discard a draft. Restored drafts open in new unsaved tabs with no destination attached.

Each window and tab has its own draft, even for identical names. A successful save, undoing all unsaved changes, or explicitly closing a document tab removes the draft. Backups continue after download-only saves because Vleet cannot verify completion. The last few keystrokes may be missing after an abrupt exit. Storage limits and clearing site data can prevent recovery.

### Restore a session

After reloading, choose **Restore previous tabs** on the home screen. Vleet tries to restore tab order, the active tab, selections, and scroll positions from the same browser tab. It opens the latest browser copies, reads accessible recent files from disk, and restores available unsaved drafts separately. It never writes drafts back to the original locations automatically.

Session references live in `sessionStorage`. Restoration may be incomplete if the browser discarded the session, access needs to be granted again, or edits were not backed up in time. Check **Unsaved drafts** as well. Reloading clears undo history.

## Word and PDF

Open the arrow beside **Save** and choose an export format. Both formats include the entire current document, including unsaved edits, in either editing mode. **Save the Markdown separately** to keep those edits in the source file.

- **Save as Word** downloads an editable `.docx` file. Fonts and page breaks may vary by viewer.
- **Save as PDF** downloads an A4 `.pdf` directly. To print the whole document instead, press Ctrl/⌘ P in the editor. Printing is disabled on the home screen and in dialogs.

**Include contents** is on by default for both formats. Turn it off in the save menu to omit the table of contents. Vleet skips it when the title is the only heading. Chapters appear in bold, subsections are indented, and dotted lines lead to page numbers. Select a heading or page number to jump to the section. Level-two headings have a fine underline and code blocks have a light gray background. The table of contents reflects the headings at export time and stays out of the Markdown.

Word uses cross-reference fields for page numbers. The initial numbers are estimates. If pagination changes, select the whole document in desktop Word and update the fields.

Both exports run locally and support PNG and JPEG images. If an image cannot be loaded or appears inside a heading, table, link, or formatted span, you can continue with its description or cancel.

PDF export includes fallback glyphs for circled numbers, arrows, box drawing, and characters such as 髙, 﨑, and 𠮷. Box drawing in code uses a monospace font. If any characters are unsupported, including some emoji, Vleet lists them before export. Cancel to edit the text or continue knowing those characters may be missing.

### Fonts

Open **Settings** with the gear at the bottom right. Choose **Serif** or **Sans serif** separately for headings and body text, then select **Apply**. **Cancel** or Esc discards changes. The defaults are serif headings and sans-serif body text. Preferences apply to all tabs in this browser without changing the Markdown.

Word and PDF use the heading font for the title, headings, and contents title. Body text and contents entries use the body font. Latin letters and numbers in code blocks stay monospaced. Word embeds regular and bold fonts, so even a short document can be several megabytes. Viewers that do not support embedded fonts may substitute other fonts.

Vleet bundles Zen Kaku Gothic New for sans serif, Zen Old Mincho for serif, Outfit Bold for the logo, Inter for Latin interface text, and JetBrains Mono for Latin text in code and source view. No font installation or external font service is required. Emoji and missing glyphs depend on your system.

## Version history

Vleet uses Git to keep versions of a document. **Saving and recording a version are separate actions.** Local history works offline.

### Documents saved in the browser

Open a saved document and choose **Version history → Start version history**. Follow steps 3–5 below to record, compare, and restore versions.

The document lives in IndexedDB. Each document has its own Git history in the browser’s Origin Private File System (OPFS). Saving a copy under another name starts without the original history. **Deleting a browser document deletes its history too.** Check the name before confirming. Choose **Cancel** or press Esc to keep it. Clearing site data or browser storage cleanup can also remove history.

Use a dedicated GitHub branch for each browser document. On another device, save an empty browser document with the same name, start version history, and pull before making the first commit. For a different filename or a history containing multiple documents, use a folder instead.

### Local folders

1. In Chrome or Edge, choose **Open folder** and select a document. For an existing repository, open the folder containing `.git`.
2. Open **Version history** in the left panel. To create a repository, choose **Start version history** and grant write access.
3. Enter a message such as “First draft” or “Revise conclusion” and choose **Commit changes**. If needed, choose **Save and commit** to save first. Only the current document is committed.
4. Select a version to compare it with the current editor text. Use **Compare to** to compare two earlier versions. A plus sign marks added lines and a minus sign marks removed lines.
5. Choose **Restore selected version** to put the selected text back in the editor. The file on disk stays unchanged until you save. You can undo the restoration.

Versions are numbered from 1 in chronological order and shown newest first. Timestamps use your device’s local time, for example `2026-12-28 14:35`. Numbers may change after combining versions or switching branches.

To combine recent commits, choose **Combine last 2** or another available count, enter a message, and select **Combine**. Only consecutive commits at the tip of the branch that changed this document alone qualify. You cannot cross a merge. The original commits remain on a `vleet-backup-…` branch accessible with standard Git. **Combine before pushing. Rewriting shared history causes branches to diverge.**

History follows the first parent of the current branch and tracks the same file path. Commits use `Vleet <vleet@localhost>` as the author. Vleet supports regular Git working directories with SHA-1 and a version 2 index. Finish other Git operations and resolve any staged changes first. Do not run another Git operation in the same folder at the same time. Samples and read-only folders are excluded. Deleting a file does not erase old versions from Git.

### Sync with GitHub

After starting version history, open **Version history → GitHub** and enter the owner, repository, and remote branch. You do not need to install Git.

- **Prepare the repository.** GitHub needs at least one branch. Initialize a new repository with a README. If you already have local commits, push them to a new branch such as `vleet`.
- **Push.** Record a version, choose **Push**, and check the repository’s visibility and the number of commits. The upload can include other files on the branch, previously deleted content, and author information.
- **Pull.** On another device, start version history in an empty folder, enter the same destination, and choose **Pull**. Pull before editing, then commit and push your changes.
- **Authenticate.** Public pulls need no token. Otherwise use a fine-grained personal access token restricted to the repository. Grant **Contents** read access for pulls or read and write access for pushes. Vleet does not store the token.

Vleet supports linear document history. Pull can update regular Markdown and text documents. Vleet stops on diverging history, mismatched commit IDs, signatures, or unsupported merges. Use standard Git to reconcile branches.

## Keyboard shortcuts

Hover over a button to see its action and shortcut. Press Ctrl/⌘ K or use the keyboard button at the bottom right to search for commands such as “Bold”, “Heading”, or “PDF”. Use Up and Down to choose one, Enter to run it, and Esc to close the list. Select text first when applying a style.

Vleet suppresses the browser context menu and some shortcuts for reload, find, and bookmarks. Copy, paste, and zoom remain available. Your browser or operating system may reserve some keys.

| Action | Mac | Windows |
| --- | --- | --- |
| Find | ⌘ F | Ctrl F |
| Toggle replace | ⌘ ⌥ F | Ctrl H |
| Next / previous match | ⌘ G / ⌘ Shift G | F3 / Shift F3 |
| Replace all from the replacement field | ⌘ Enter | Ctrl Enter |
| Reopen closed tab | ⌘ ⌥ Shift T | Ctrl Alt Shift T |
| Undo | ⌘ Z | Ctrl Z |
| Redo | ⌘ Shift Z | Ctrl Y or Ctrl Shift Z |
| New tab | ⌘ ⌥ T | Ctrl Alt T |
| Previous / next tab | ⌘ ⌥ ↑ / ↓ | Ctrl Alt ↑ / ↓ |
| Move tab left / right | ⌘ ⌥ Shift ↑ / ↓ | Ctrl Alt Shift ↑ / ↓ |
| Close tab | ⌘ ⌥ Delete (⌫) | Ctrl Alt Backspace |
| Toggle left / right panel | ⌘ ⌥ 1 / 2 | Ctrl Alt 1 / 2 |
| Open folder | ⌘ ⌥ O | Ctrl Alt O |
| Save in browser | ⌘ ⌥ S | Ctrl Alt S |
| New paragraph | Enter | Enter |
| Line break in a paragraph | Shift Enter | Shift Enter |
| Indent | Tab | Tab |
| Outdent | Shift Tab | Shift Tab |
| Toggle light and dark mode | Control Shift L | Ctrl Shift L |
| Open file | ⌘ O | Ctrl O |
| Toggle preview and source | ⌘ Enter | Ctrl Enter |
| Save | ⌘ S | Ctrl S |
| Save as | ⌘ Shift S | Ctrl Shift S |

In body text, Enter inserts a blank line between paragraphs. Shift Enter adds two trailing spaces and a line break within the paragraph. Indentation carries over to the next line. In a list, Enter starts the next item and Shift Enter continues the current one. In a code block, both keys start an indented line.

| Context | Tab | Shift Tab |
| --- | --- | --- |
| Body text | Add one full-width space at the start of the line | Remove one leading full-width space |
| Bulleted or numbered list | Nest under the previous item | Move up one level |
| Code block | Insert a tab character | Remove one level of indentation |

These actions apply to the current line or selected lines. Press Esc followed by Tab to move focus out of the editor. Vleet preserves existing tab characters. Markdown may interpret a leading tab as a code block. To indent a paragraph instead, remove the leading tab and press Tab in body text.

## Privacy

Vleet processes documents in your browser. Saved browser documents and drafts use IndexedDB. Recent items store file or folder handles, identifiers, and timestamps. Vleet does not request access to your browsing history or other pages.

Raw HTML appears as text. Vleet does not fetch remote images automatically. External links open when you click them. Relative paths stay within the selected folder. See [GitHub sync](#sync-with-github) for what you share when pushing a branch.

[Local data and how to remove it](.github/PRIVACY.md) · [Security policy](.github/SECURITY.md) · [Report a vulnerability privately](https://github.com/unhurriedhelix129/vleet/security/advisories/new)

## Development

See the [development, testing, and release guide](docs/README.md) for setup instructions.

| Directory | Contents |
| --- | --- |
| `app/web/public/` | HTML, CSS, images, and licenses |
| `app/web/src/` | Editor, interface, storage, and export |
| `app/web/pwa/` | Manifest, installation, and offline service worker |
| `app/web/tools/` | Site, icon, and font generation |
| `app/web/tests/` | Automated tests and browser test pages |
| `app/web/e2e/` | Playwright browser tests |
| `site/handbook/` | Getting started guide |
| `site/images/` | App icon and README screenshots |
| `site/samples/` | Bundled Markdown documents |
| `docs/` | Development, verification, and release instructions |
| `app/web/dist/` | Generated distribution for the web and installed app |

## License

Vleet is available under the [Apache License 2.0](LICENSE). You can also read the [copyright notices](NOTICE) and bundled library and font licenses offline under **Settings → Licenses**.
