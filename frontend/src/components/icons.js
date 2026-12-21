// Linien-Icons (16 × 16, ein Strichstil). Nur dort, wo sie das Erkennen erleichtern.
const svg = (body, fill = false) => `<svg viewBox="0 0 16 16" width="16" height="16" aria-hidden="true" ${fill
    ? 'fill="currentColor"'
    : 'fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"'}>${body}</svg>`;

export const ICONS = {
    play: svg('<path d="M4.5 2.8v10.4L13 8z"/>', true),
    stop: svg('<rect x="3.5" y="3.5" width="9" height="9" rx="1.5"/>', true),
    bulb: svg('<path d="M6 12.5h4M6.5 14.5h3M8 1.5a4.5 4.5 0 0 0-2.6 8.2c.4.3.6.7.6 1.2v.6h4v-.6c0-.5.2-.9.6-1.2A4.5 4.5 0 0 0 8 1.5z"/>'),
    undo: svg('<path d="M3 6.5h6.5a3.5 3.5 0 0 1 0 7H6"/><path d="M5.5 3.5 2.5 6.5l3 3"/>'),
    minimize: svg('<path d="M3.5 8h9"/>'),
    expand: svg('<path d="M9.5 2.5h4v4M6.5 13.5h-4v-4M13.5 2.5 9 7M2.5 13.5 7 9"/>'),
    book: svg('<path d="M2.5 3.2c1.8-.6 3.7-.4 5.5.8v9.5c-1.8-1.2-3.7-1.4-5.5-.8zM13.5 3.2c-1.8-.6-3.7-.4-5.5.8v9.5c1.8-1.2 3.7-1.4 5.5-.8z"/>'),
    soundOn: svg('<path d="M2.5 6v4h2.5l3.5 3V3L5 6z"/><path d="M11 5.5a3.5 3.5 0 0 1 0 5M12.8 3.5a6 6 0 0 1 0 9"/>'),
    soundOff: svg('<path d="M2.5 6v4h2.5l3.5 3V3L5 6z"/><path d="M11 6l3.5 4M14.5 6 11 10"/>'),
    hammer: svg('<path d="M9.5 2.5 13.5 6.5 11.8 8.2 7.8 4.2z"/><path d="M8.6 5 2.5 11.1a1.3 1.3 0 0 0 1.9 1.9L10.5 7"/>'),
    chevronDown: svg('<path d="M4 6l4 4 4-4"/>'),
    chevronLeft: svg('<path d="M10 3.5 5.5 8l4.5 4.5"/>'),
    arrowLeft: svg('<path d="M13 8H3.5M7.5 4 3.5 8l4 4"/>'),
    external: svg('<path d="M7 3.5H3.5v9h9V9M9.5 2.5h4v4M13.5 2.5 8 8"/>'),
    chevronRight: svg('<path d="M6 3.5 10.5 8 6 12.5"/>'),
    plus: svg('<path d="M8 3v10M3 8h10"/>'),
    minus: svg('<path d="M3 8h10"/>'),
    fit: svg('<path d="M2.5 6V2.5H6M10 2.5h3.5V6M13.5 10v3.5H10M6 13.5H2.5V10"/>'),
    check: svg('<path d="M3.5 8.5 6.5 11.5 12.5 4.5"/>'),
    cross: svg('<path d="M4.5 4.5l7 7M11.5 4.5l-7 7"/>'),
    coin: svg('<circle cx="8" cy="8" r="5.5"/><path d="M8 5.2v5.6M6.3 6.6c0-.8.8-1.3 1.7-1.3s1.7.4 1.7 1.2c0 1.6-3.4 1-3.4 2.7 0 .8.8 1.3 1.7 1.3s1.7-.5 1.7-1.3"/>')
};
