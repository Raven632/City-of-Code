// Logo von City of Code. Mehrere Entwürfe; der aktive steht in ACTIVE_LOGO.
//   bricks:   ein "C" aus Bausteinen, in der Mitte ein farbiger Baustein (dein Gebäude)
//   monogram: "C" mit einem Würfel als "o" darin  →  C·o
//   indent:   eingerückte Codezeilen, die zusammen ein Hochhaus ergeben
//   braces:   geschweifte Klammern mit Würfel (bisheriges Logo, weiterentwickelt)

const LOGOS = {
    bricks: `
        <rect x="2" y="2" width="8" height="8" rx="1.6" fill="currentColor"/>
        <rect x="12" y="2" width="8" height="8" rx="1.6" fill="currentColor"/>
        <rect x="22" y="2" width="8" height="8" rx="1.6" fill="currentColor"/>
        <rect x="2" y="12" width="8" height="8" rx="1.6" fill="currentColor"/>
        <rect x="12" y="12" width="8" height="8" rx="1.6" fill="var(--logo-accent, #5a82d4)"/>
        <rect x="2" y="22" width="8" height="8" rx="1.6" fill="currentColor"/>
        <rect x="12" y="22" width="8" height="8" rx="1.6" fill="currentColor"/>
        <rect x="22" y="22" width="8" height="8" rx="1.6" fill="currentColor"/>`,
    monogram: `
        <path d="M24.5 7.5A12 12 0 1 0 24.5 24.5" fill="none" stroke="currentColor" stroke-width="4.2" stroke-linecap="round"/>
        <path d="M16 11.2l5 2.8v5.6l-5 2.8-5-2.8v-5.6z" fill="var(--logo-accent, #5a82d4)"/>
        <path d="M16 16.8l5-2.8v5.6l-5 2.8z" fill="#000" fill-opacity=".28"/>
        <path d="M11 14l5 2.8 5-2.8" fill="none" stroke="#fff" stroke-opacity=".35" stroke-width=".8"/>`,
    indent: `
        <rect x="3" y="23" width="26" height="6" rx="1.5" fill="currentColor"/>
        <rect x="9" y="15.5" width="20" height="6" rx="1.5" fill="currentColor"/>
        <rect x="15" y="8" width="14" height="6" rx="1.5" fill="currentColor"/>
        <rect x="21" y="2.5" width="8" height="4" rx="1.2" fill="var(--logo-accent, #5a82d4)"/>`,
    braces: `
        <path d="M10 4.5H9C7 4.5 6.4 5.6 6.4 7.4v5c0 1.6-.8 2.8-2.4 3.6 1.6.8 2.4 2 2.4 3.6v5c0 1.8.6 2.9 2.6 2.9h1" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"/>
        <path d="M22 4.5h1c2 0 2.6 1.1 2.6 2.9v5c0 1.6.8 2.8 2.4 3.6-1.6.8-2.4 2-2.4 3.6v5c0 1.8-.6 2.9-2.6 2.9h-1" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"/>
        <path d="M16 11.5l4.4 2.5v5L16 21.5 11.6 19v-5z" fill="var(--logo-accent, #5a82d4)"/>
        <path d="M16 16.5l4.4-2.5v5L16 21.5z" fill="#000" fill-opacity=".28"/>`
};

export const ACTIVE_LOGO = "monogram";

export function logoMark(name = ACTIVE_LOGO, size = null) {
    const dims = size ? ` width="${size}" height="${size}"` : "";
    return `<svg class="brand-mark" viewBox="0 0 32 32"${dims} aria-hidden="true">${LOGOS[name] || LOGOS.bricks}</svg>`;
}

export const BRAND_MARK = logoMark();
export const LOGO_NAMES = Object.keys(LOGOS);

// Logo mit Schriftzug. tag: "button" (Klick → Startseite des Kontos) oder "span"
export function brandHTML(tag = "button") {
    const attrs = tag === "button" ? ` type="button" data-brand` : "";
    return `<${tag} class="brand"${attrs}>${BRAND_MARK}<span class="brand-name">City <span>of</span> Code</span></${tag}>`;
}
