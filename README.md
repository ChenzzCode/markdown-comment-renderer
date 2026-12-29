<p align="center">
  <img src="https://raw.githubusercontent.com/ChenzzCode/markdown-comment-renderer/main/media/icon.png" width="112" alt="Markdown Comment Renderer logo">
</p>

# Markdown Comment Renderer

By [Chenzhanzhan](https://github.com/ChenzzCode) · Publisher **ChenzzCode**

Preview **Markdown, LaTeX formulas, and Mermaid diagrams** directly in VS Code source comments. Hover for a quick check, or open a live side preview while you edit the code.

**Original project:** [Comment Markdown Render](https://github.com/AxelDlv00/comment-markdown-render) by [Axel Delaval](https://github.com/AxelDlv00). This extension follows the original project's `md` comment convention and adds Mermaid diagrams, a live **Comment Preview** panel, and configurable scan and diagram limits.

**Extension ID:** `ChenzzCode.markdown-comment-renderer`

## Quick start

1. In VS Code 1.109.0 or later, select **Install** on the extension page. For a local package, use **Extensions → … → Install from VSIX…** and select `markdown-comment-renderer-0.3.0.vsix`.
2. Paste the example below into a `.cpp` file. Hover over any line inside the comment.
3. Select **Open Preview to the Side**. Change the label `Reduce current` and watch the preview update.

````cpp
/** md
 * ## Charging power
 *
 * For a balanced three-phase load, $U$ is the line-to-line RMS voltage.
 *
 * $$ P = \sqrt{3}\, U I \cos\varphi $$
 *
 * ```mermaid
 * flowchart TD
 *     A[Read power] --> B{Above limit?}
 *     B -->|Yes| C[Reduce current]
 *     B -->|No| D[Keep current]
 *     C --> E[Send command]
 *     D --> E
 * ```
 */
void updateChargingPower();
````

The comment stays in the source file. The hover shows a heading, a typeset equation, and the following decision flow.

```mermaid
flowchart TD
    A[Read power] --> B{Above limit?}
    B -->|Yes| C[Reduce current]
    B -->|No| D[Keep current]
    C --> E[Send command]
    D --> E
```

See [examples/power.cpp](https://github.com/ChenzzCode/markdown-comment-renderer/blob/main/examples/power.cpp) for a longer control loop, a state machine, and a message exchange.

## Quick comment actions

Select code or Markdown text in an editable file and choose **Markdown Comment Renderer** from the context menu. Each action works on whole lines and can be undone with one **Undo**.

| Action | Result |
| --- | --- |
| **Add MD Block Comment** | Wrap the lines in a single C-style block starting with `/** md` and ending with `*/`. |
| **Add MD Line Comments** | Prefix each line with `// md`, including blank lines. |
| **Remove MD Comment** | Unwrap the enclosing MD block or remove the selected MD line prefixes. |

To remove a whole comment without selecting it, place the cursor inside the block or a consecutive group of MD lines. Ordinary comments are left alone. Use line comments when the selected text contains a block terminator. These commands insert C-style markers even in plain text and Markdown files.

### Keyboard shortcuts and snippets

Press **Ctrl+Alt+M** (**Cmd+Alt+M** on macOS), release, then press **P** for preview, **B** for a block, **L** for line comments, or **U** to uncomment.

In C-style languages such as C++, type `mdcomment`, `mdflow`, `mdseq` or `mdmath` and choose the snippet from IntelliSense. Press Tab to edit each placeholder. Doxygen-style `/// md`, `//! md` and `/*! md ... */` also work. Ordinary Doxygen comments stay unchanged.

## Writing comments

Place lowercase `md` immediately after the comment delimiter, allowing optional whitespace. A colon after `md` is optional. Ordinary comments are left alone.

### Block comments

Mark the opening line once. In C-style blocks, the leading `*` on each following line is optional. Leave a blank line around tables, equations, and fenced code blocks.

```cpp
/** md
 * ### Exponential moving average
 *
 * $$ y_k = \alpha x_k + (1-\alpha)y_{k-1} $$
 *
 * | Symbol | Meaning |
 * | --- | --- |
 * | $x_k$ | Current sample |
 * | $y_{k-1}$ | Previous output |
 * | $\alpha$ | Smoothing factor |
 */
float filter(float sample, float previous, float alpha);
```

Use single dollar signs for inline math and double dollar signs for display math. The bundled MathJax renderer supports the TeX base and AMS packages. Fenced code stays literal unless its language is `mermaid`.

### Consecutive single-line comments

Repeat the marker on **every line**, including blank lines within the same block. An unmarked line ends the group.

```python
# md ### Sample validation
# md
# md - Reject missing samples.
# md - Keep values in the range $0 \leq x \leq 1$.
def valid(x):
    return x is not None and 0 <= x <= 1
```

### Supported comment styles

| Form | Example languages |
| --- | --- |
| `/* md ... */`, `/** md ... */` | C, C++, Java, JavaScript, TypeScript, CSS |
| `""" md ... """`, `''' md ... '''` | Python |
| `/- md ... -/` | Lean |
| `// md` | C++, C#, Rust, Go, JavaScript |
| `# md` | Python, Ruby, Bash, YAML |
| `-- md` | Lua, SQL, Haskell |
| `; md`, `;; md` | Assembly, Lisp |
| `% md` | MATLAB, Octave |
| `' md` | Visual Basic |

Detection uses text patterns. Triple-quoted strings still follow the host language's string rules. In Python, prefer `# md` for formulas containing backslashes. The extension skips hover previews in Markdown documents.

## Mermaid examples

Put the diagram type on the first line inside a `mermaid` fence. Hover and Comment Preview use the bundled official Mermaid 13.0.0 engine offline. Flowcharts support subgraphs, chained arrows, and explicit line breaks such as `A["Prepare<br/>Compute limits"]`.

### State transitions

````cpp
/** md
 * ```mermaid
 * stateDiagram-v2
 *     [*] --> Idle
 *     Idle --> Charging : Start
 *     Charging --> Idle : Complete
 *     Charging --> Fault : Error
 *     Fault --> Idle : Reset
 * ```
 */
void updateState();
````

### Message exchange

````cpp
// md ```mermaid
// md sequenceDiagram
// md     participant EMS as Energy manager
// md     participant EV as Charger
// md     EMS->>EV: Set power limit
// md     EV-->>EMS: Report measured power
// md ```
void exchangeData();
````

## Choosing a preview

| View | How to open it | Best for |
| --- | --- | --- |
| Hover | Rest the pointer on a marked comment | Reading a formula or small diagram without leaving the code |
| Comment Preview | Select **Open Preview to the Side** in the hover or editor context menu | Keeping one comment visible while editing it |
| Native Markdown Preview | Run **Markdown Comment Renderer: Open Native Markdown Preview** from the Command Palette | Trying Mermaid syntax using the editor's own renderer |

Place the cursor inside the comment before running a command. The Command Palette also offers **Markdown Comment Renderer: Open Preview to the Side**.

**Comment Preview** reuses one panel. Moving the cursor leaves the selected comment visible. Editing the comment refreshes the panel after a short pause. Open a different comment to switch the panel to it. If you move an entire block, reopen it from its new location.

In the side panel, click **Locked** to follow the cursor between marked comments. Click **Following cursor** to pin the current comment. Moving outside a marked comment keeps the last preview visible.

Use **+**, **-**, or Ctrl/Cmd + mouse wheel to zoom. Drag a zoomed diagram to pan. Double-click to toggle enlarged and fitted views. **Fit** adapts to the panel and **100%** restores the original size. **SVG** and **PNG** open a save dialog for the entire diagram. PNG export uses up to twice the original dimensions, capped at 4096 pixels per side.

Mermaid syntax errors appear alongside the original source. Hover over a comment or open its preview to see errors in **Problems**. Line and column markers use the positions supplied by Mermaid. Editing a file clears previous diagnostics until the next preview.

The native preview uses VS Code's Markdown features. Its title follows the editor language, and its diagram support depends on the installed Markdown renderer.

## Settings

Upgrading from the previous extension? Disable the old extension to avoid duplicate hovers. Rename the prefix `commentMarkdownPlus.` to `markdownCommentRenderer.` in settings and custom keybindings.

Search for `Markdown Comment Renderer` in Settings, or add these entries to `settings.json`.

```json
{
  "markdownCommentRenderer.maxLines": 300,
  "markdownCommentRenderer.maxWidth": 480,
  "markdownCommentRenderer.followCursor": false,
  "markdownCommentRenderer.diagnostics": true,
  "markdownCommentRenderer.refreshDelay": 180,
  "markdownCommentRenderer.mermaidTheme": "auto"
}
```

| Setting | Default | Range | Effect |
| --- | ---: | ---: | --- |
| `markdownCommentRenderer.maxLines` | 300 | 10–1500 | Maximum lines scanned for one comment, including the opening and closing lines |
| `markdownCommentRenderer.maxWidth` | 480 | 220–900 | Maximum width in pixels of each diagram in the hover |
| `markdownCommentRenderer.followCursor` | false | true / false | Follow the cursor when opening the panel |
| `markdownCommentRenderer.diagnostics` | true | true / false | Show Mermaid errors in Problems |
| `markdownCommentRenderer.refreshDelay` | 180 | 50-1500 | Wait after editing, in milliseconds |
| `markdownCommentRenderer.mermaidTheme` | auto | auto, default, dark, forest, neutral | Select the diagram theme |

Small diagrams keep their natural size. Wider diagrams shrink proportionally. Raising `maxWidth` does not enlarge a small diagram. VS Code controls the hover frame. To give a large chart more room, open **Comment Preview** and drag the editor group divider.

## Troubleshooting

| Symptom | What to check |
| --- | --- |
| No hover | Check the `md` marker, closing delimiter, and `maxLines`. Make sure editor hovers are enabled. |
| Two previews appear in one hover | If the original extension is also enabled, disable one of the two extensions for that workspace. |
| Diagram source appears instead of a chart | Check the closing fence and diagram header. Try **Open Native Markdown Preview** to compare with the editor's Mermaid version. |
| Side panel shows plain text | Check that VS Code's built-in **Markdown Language Features** extension is enabled. |
| Preview stopped following edits | Place the cursor in the updated block and run **Open Preview to the Side** again. |

The hover and custom panel accept up to 64,000 characters per comment and 8,000 per diagram. Rendering runs in a separate worker with an eight-second timeout. When a diagram cannot be rendered, its source stays visible.

## Build from source

Use Node.js 20 or later, npm, and Python 3.9 or later. Installing the packaged VSIX requires no separate Node.js or Python setup.

From a fresh checkout, run the following commands to build the offline extension.

```sh
npm install --omit=optional --ignore-scripts
npm test
python3 scripts/package.py
```

On Windows, use `py -3 scripts/package.py` if your Python installation provides the `py` launcher. The package is written to `dist/`.


## Credits and license

- Original project by Axel Delaval - [https://github.com/AxelDlv00/comment-markdown-render](https://github.com/AxelDlv00/comment-markdown-render)
- Formula rendering - [MathJax](https://github.com/mathjax/MathJax), Apache-2.0
- Diagram rendering - [Mermaid](https://github.com/mermaid-js/mermaid), MIT

Markdown Comment Renderer is distributed under the [MIT License](https://github.com/ChenzzCode/markdown-comment-renderer/blob/main/LICENSE). Third-party components retain their own licenses.
