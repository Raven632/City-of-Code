import { EditorView, basicSetup } from "codemirror";
import { EditorState } from "@codemirror/state";
import { python } from "@codemirror/lang-python";

export function createCodeMirror(parent) {
    const startCode = `# City of Code
request_registr["name"] = ""
request_registr["password"] = ""
request_registr["role"] = "student"
request_registr["class_id"] = ""
`;

    const terminalTheme = EditorView.theme({
        "&": {
            height: "100%",
            minHeight: "100%",
            backgroundColor: "#424242",
            color: "#f2f2f2",
            fontSize: "14px",
            fontFamily: "Consolas, 'Cascadia Mono', 'Courier New', monospace"
        },
        ".cm-scroller": {
            overflow: "auto",
            fontFamily: "inherit",
            lineHeight: "1.4",
            padding: "8px 10px"
        },
        ".cm-content": {
            caretColor: "#ffffff",
            padding: "0"
        },
        ".cm-line": {
            position: "relative",
            padding: "0 0 0 19px",
            minHeight: "1.4em"
        },
        ".cm-line::before": {
            content: '"$"',
            position: "absolute",
            left: "0",
            top: "0",
            color: "#a6ff4d",
            fontWeight: "700"
        },
        ".cm-gutters": {
            display: "none"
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

    const state = EditorState.create({
        doc: startCode,
        extensions: [
            basicSetup,
            python(),
            EditorView.lineWrapping,
            terminalTheme
        ]
    });

    return new EditorView({ state, parent });
}
