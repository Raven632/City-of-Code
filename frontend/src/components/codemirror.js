import { EditorView, basicSetup } from "codemirror";
import { EditorState, Prec } from "@codemirror/state";
import { indentUnit, syntaxHighlighting, HighlightStyle } from "@codemirror/language";
import { tags } from "@lezer/highlight";
import { keymap } from "@codemirror/view";
import { indentWithTab } from "@codemirror/commands";
import { python } from "@codemirror/lang-python";

// Editor-Optik passend zur Oberfläche (fast schwarz, gedecktes Blau)
const theme = EditorView.theme({
    "&": {
        height: "100%",
        backgroundColor: "#0c0e12",
        color: "#e6e8ec",
        fontSize: "14px"
    },
    ".cm-scroller": {
        fontFamily: "\"JetBrains Mono\", \"Cascadia Code\", Consolas, monospace",
        lineHeight: "1.6"
    },
    ".cm-content": { caretColor: "#93abd9" },
    ".cm-gutters": {
        backgroundColor: "#0c0e12",
        color: "#4d5562",
        border: "none",
        borderRight: "1px solid #1c2028"
    },
    ".cm-activeLine": { backgroundColor: "#ffffff06" },
    ".cm-activeLineGutter": { backgroundColor: "#ffffff08", color: "#a7adb8" },
    "&.cm-focused": { outline: "none" },
    ".cm-cursor": { borderLeftColor: "#93abd9", borderLeftWidth: "2px" },
    ".cm-selectionBackground, &.cm-focused .cm-selectionBackground": { backgroundColor: "#2a3a5c !important" },
    ".cm-tooltip": { backgroundColor: "#181c23", border: "1px solid #333a46" },
    ".cm-tooltip-autocomplete ul li[aria-selected]": { backgroundColor: "#4a72c433" }
}, { dark: true });

// Ruhige Syntaxfarben statt der grellen Standardfarben
const highlight = HighlightStyle.define([
    { tag: [tags.keyword, tags.controlKeyword, tags.operatorKeyword, tags.definitionKeyword], color: "#a49ad0" },
    { tag: [tags.string, tags.special(tags.string)], color: "#a3be8c" },
    { tag: [tags.number, tags.bool, tags.null], color: "#d0a77a" },
    { tag: tags.comment, color: "#5f6774", fontStyle: "italic" },
    { tag: [tags.function(tags.variableName), tags.function(tags.propertyName)], color: "#8fb0de" },
    { tag: [tags.definition(tags.variableName), tags.definition(tags.function(tags.variableName))], color: "#d8dee9" },
    { tag: [tags.className, tags.standard(tags.variableName)], color: "#88b4c0" },
    { tag: [tags.operator, tags.punctuation, tags.bracket], color: "#9aa3b0" },
    { tag: tags.invalid, color: "#c96a6a" }
]);

// label / describedBy: Name und Beschreibung des Eingabefelds für Screenreader (z. B. der Hinweis,
// wie man mit der Tastatur aus dem Editor kommt: Tab rückt ein, Esc und dann Tab verlässt ihn)
export function createCodeMirror(parent, doc = "", { onChange, onRun, label, describedBy } = {}) {
    const state = EditorState.create({
        doc,
        extensions: [
            basicSetup,
            python(),
            syntaxHighlighting(highlight),
            indentUnit.of("    "),
            keymap.of([indentWithTab]),
            // Strg+Enter (Mac: Cmd+Enter) führt aus. Höchste Priorität, sonst fügt die
            // Standardbelegung von CodeMirror vorher eine Leerzeile ein und die Zeilennummern verrutschen.
            ...(onRun ? [Prec.highest(keymap.of([{ key: "Mod-Enter", preventDefault: true, run: () => { onRun(); return true; } }]))] : []),
            EditorView.lineWrapping,
            ...(label || describedBy ? [EditorView.contentAttributes.of({
                ...(label ? { "aria-label": label } : {}),
                ...(describedBy ? { "aria-describedby": describedBy } : {})
            })] : []),
            theme,
            EditorView.updateListener.of(update => {
                if (update.docChanged && onChange) onChange(update.state.doc.toString());
            })
        ]
    });

    const view = new EditorView({ state, parent });

    view.getCode = () => view.state.doc.toString();
    view.setCode = code => view.dispatch({ changes: { from: 0, to: view.state.doc.length, insert: code } });
    // Fehlerzeile markieren (A07): Zeile auswählen und hineinscrollen
    view.selectLine = number => {
        if (!number || number > view.state.doc.lines) return;
        const line = view.state.doc.line(number);
        view.dispatch({ selection: { anchor: line.from }, scrollIntoView: true });
        view.focus();
    };
    return view;
}
