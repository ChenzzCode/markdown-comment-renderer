# Changelog

## 0.3.0

- Zoom, pan, fit and export Mermaid diagrams as SVG or PNG in Comment Preview.
- Follow the cursor or lock the preview. Keep zoom and scroll position during edits.
- Group editor actions in a submenu and add shortcuts, snippets and marked Doxygen comments.
- Show Mermaid errors in Problems and support theme, diagnostics and refresh settings.
- Share pending renders, cache formulas and release idle workers.

## 0.2.0

- Separate display equations and diagrams in hovers while keeping inline math with the surrounding text.

- Use the official Mermaid 13.0.0 engine in hovers and live previews, with no network requests.
- Support subgraphs and explicit line breaks in flowcharts. Run layout in a worker to keep editing responsive.

## 0.1.0

Initial release of Markdown Comment Renderer for VS Code.

- Preview Markdown and LaTeX equations by hovering over comments marked with `md`.
- Render common Mermaid flowcharts, state diagrams and sequence diagrams offline.
- Open a live side preview or use VS Code's native Markdown preview for advanced diagrams.
- Add or remove Markdown comments from the editor context menu, including multiple selections.
- Adjust the scan limit and maximum hover diagram width in Settings.
