// Terminal command "tools": Python building blocks to insert into the editor, plus
// editor settings. Blocks of later modules appear once the module is open.
import { escapeHTML } from "../../../core/utilities/html.js";
import { t } from "../../../core/language/language.js";
import { CHAPTERS } from "../tasks/levels.js";

const SNIPPETS = {
    1: ['print("Text")', 'name = "Text"', "x = 5", "x += 1"],
    2: [
        'text = input("? ")',
        'x = int(input("? "))',
        'x = float(input("? "))',
        'print(f"x = {x}")',
        'if x >= 10:\n    print("A")\nelse:\n    print("B")',
        'if x == 1:\n    print("A")\nelif x == 2:\n    print("B")\nelse:\n    print("C")',
        "a and not b",
        "a or b"
    ],
    3: ["for i in range(5):\n    print(i)", "x = 0\nwhile x < 5:\n    x += 1"],
    4: [
        'def name():\n    print("Text")',
        "def name(x):\n    return x * 2",
        'liste = ["A", "B"]',
        'liste.append("C")',
        "len(liste)",
        'daten = {"key": 1}',
        'daten["key"]'
    ]
};

// `actions`: insertCode(code), resetCode(), changeFontSize(step) of the monitor.
export function showTools(area, openChapter, actions) {
    const chapters = CHAPTERS.filter(chapter => chapter.number <= openChapter);

    area.innerHTML = `
        <div class="tools-actions">
            <button type="button" class="workspace-button" data-font="-1" aria-label="${t("tools_font_smaller")}" title="${t("tools_font_smaller")}">A−</button>
            <button type="button" class="workspace-button" data-font="1" aria-label="${t("tools_font_larger")}" title="${t("tools_font_larger")}">A+</button>
            <button type="button" class="workspace-button" data-reset>↺ ${t("task_reset")}</button>
        </div>
        <p>${t("tools_text")}</p>
        ${chapters.map(chapter => `
            <h3>${t(chapter.nameKey)}</h3>
            <div class="tools-snippets">
                ${SNIPPETS[chapter.number].map((code, index) => `
                    <button type="button" class="workspace-button" data-snippet="${chapter.number}.${index}"><pre>${escapeHTML(code)}</pre></button>
                `).join("")}
            </div>
        `).join("")}
    `;

    area.onclick = event => {
        const button = event.target.closest("button");
        if (!button) return;

        if (button.dataset.snippet) {
            const [chapter, index] = button.dataset.snippet.split(".");
            actions.insertCode(SNIPPETS[chapter][index]);
        } else if (button.dataset.font) {
            actions.changeFontSize(Number(button.dataset.font));
        } else {
            actions.resetCode();
        }
    };
}
