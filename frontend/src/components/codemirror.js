import { EditorView, basicSetup } from "codemirror";
import { EditorState } from "@codemirror/state";
import { python } from "@codemirror/lang-python";

const theme = EditorView.theme({
    "&": {
        height: "100%",
        backgroundColor: "#0f1216",
        color: "#e4e8ee",
        fontSize: "14px"
    },
    ".cm-scroller": {
        fontFamily: "\"JetBrains Mono\", \"Cascadia Code\", Consolas, monospace",
        lineHeight: "1.6"
    },
    ".cm-gutters": {
        backgroundColor: "#0f1216",
        color: "#4a5361",
        border: "none"
    },
    ".cm-activeLine, .cm-activeLineGutter": { backgroundColor: "#ffffff08" },
    "&.cm-focused": { outline: "none" },
    ".cm-cursor": { borderLeftColor: "#4fa8ff", borderLeftWidth: "2px" },
    ".cm-selectionBackground, &.cm-focused .cm-selectionBackground": { backgroundColor: "#1f4a75 !important" },
    ".cm-tooltip": { backgroundColor: "#161a20", border: "1px solid #2a313b" }
}, { dark: true });

export function createCodeMirror(parent, doc = "") {
    const state = EditorState.create({
        doc,
        extensions: [basicSetup, python(), EditorView.lineWrapping, theme]
    });

    return new EditorView({ state, parent });
}
