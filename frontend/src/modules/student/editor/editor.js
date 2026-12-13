// CodeMirror 6 Python editor with the "terminal" look used in the monitor.
import { EditorView, basicSetup } from "codemirror";
import { EditorState } from "@codemirror/state";
import { python } from "@codemirror/lang-python";
import { HighlightStyle, syntaxHighlighting } from "@codemirror/language";
import { tags } from "@lezer/highlight";

const START_CODE = `# City of Code
request_registr["name"] = ""
request_registr["password"] = ""
request_registr["role"] = "student"
request_registr["class_id"] = ""
`;

const terminalTheme = EditorView.theme({
    "&": {
        height: "100%",
        minHeight: "100%",
        backgroundColor: "#16243a",
        color: "#f2f2f2",
        fontSize: "var(--code-font-size, 15px)", // set by monitor.js
        fontFamily: "Consolas, 'Cascadia Mono', 'Courier New', monospace"
    },
    ".cm-scroller": {
        overflow: "auto",
        fontFamily: "inherit",
        lineHeight: "1.4",
        padding: "8px 0"
    },
    ".cm-content": {
        caretColor: "#ffffff",
        padding: "0"
    },
    ".cm-line": {
        padding: "0 12px 0 8px"
    },
    // Line numbers: error messages name the line.
    ".cm-gutters": {
        backgroundColor: "#101c2f",
        color: "#6f88a5",
        border: "none"
    },
    ".cm-activeLineGutter": {
        backgroundColor: "#1c2f4a",
        color: "#ffffff"
    },
    ".cm-activeLine": {
        backgroundColor: "#ffffff08"
    },
    ".cm-selectionBackground, &.cm-focused .cm-selectionBackground": {
        backgroundColor: "#1769aa !important"
    },
    "&.cm-focused": {
        outline: "none"
    },
    ".cm-cursor, .cm-dropCursor": {
        borderLeftColor: "#ffffff",
        borderLeftWidth: "2px"
    },
    ".cm-tooltip": {
        backgroundColor: "#252525",
        color: "#f2f2f2",
        border: "1px solid #666666"
    }
}, { dark: true });

// The default colours of CodeMirror are made for a light background.
const darkHighlighting = HighlightStyle.define([
    { tag: [tags.keyword, tags.operatorKeyword, tags.controlKeyword], color: "#ff9ac1" },
    { tag: [tags.string, tags.special(tags.string)], color: "#b5e48c" },
    { tag: [tags.number, tags.bool, tags.null], color: "#ffc97a" },
    { tag: tags.function(tags.variableName), color: "#7cc7ff" },
    { tag: tags.comment, color: "#8fa3b8", fontStyle: "italic" }
]);

// `onChange(code)` is called after every edit by the user.
export function createEditor(parent, { initialCode = START_CODE, onChange } = {}) {
    const state = EditorState.create({
        doc: initialCode,
        extensions: [
            basicSetup,
            python(),
            EditorView.lineWrapping,
            terminalTheme,
            syntaxHighlighting(darkHighlighting),
            EditorView.updateListener.of(update => {
                if (update.docChanged) onChange?.(update.state.doc.toString());
            })
        ]
    });

    return new EditorView({ state, parent });
}

export function setCode(editor, code) {
    editor.dispatch({ changes: { from: 0, to: editor.state.doc.length, insert: code } });
}

// Inserts at the cursor (or replaces the selection) and continues typing there.
export function insertCode(editor, code) {
    editor.dispatch(editor.state.replaceSelection(code), { scrollIntoView: true });
    editor.focus();
}

export function getCode(editor) {
    return editor.state.doc.toString();
}
