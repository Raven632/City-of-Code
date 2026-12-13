// Soundeffekte (A14) mit der Web Audio API, ohne Audiodateien. Stummschalten wird gespeichert.
const KEY = "cityOfCode_muted";
let context = null;

export const sound = {
    get muted() {
        return localStorage.getItem(KEY) === "1";
    },
    set muted(value) {
        localStorage.setItem(KEY, value ? "1" : "0");
    },

    // Ton-Folge: [Frequenz in Hz, Startzeit in s, Dauer in s]
    play(notes, type = "triangle", volume = 0.12) {
        if (this.muted) return;
        try {
            context ||= new (window.AudioContext || window.webkitAudioContext)();
            if (context.state === "suspended") context.resume();
            const now = context.currentTime;
            for (const [freq, start, length] of notes) {
                const osc = context.createOscillator();
                const gain = context.createGain();
                osc.type = type;
                osc.frequency.value = freq;
                gain.gain.setValueAtTime(0, now + start);
                gain.gain.linearRampToValueAtTime(volume, now + start + 0.02);
                gain.gain.exponentialRampToValueAtTime(0.001, now + start + length);
                osc.connect(gain).connect(context.destination);
                osc.start(now + start);
                osc.stop(now + start + length + 0.05);
            }
        } catch {
            // Audio nicht verfügbar: still weiterspielen
        }
    },

    success() { this.play([[523, 0, 0.18], [659, 0.12, 0.18], [784, 0.24, 0.3], [1047, 0.38, 0.45]]); },
    build() { this.play([[196, 0, 0.12], [262, 0.08, 0.14], [392, 0.18, 0.35]], "square", 0.06); },
    error() { this.play([[220, 0, 0.16], [185, 0.12, 0.22]], "sawtooth", 0.05); },
    click() { this.play([[880, 0, 0.05]], "sine", 0.05); },
    lamp() { this.play([[1320, 0, 0.08]], "sine", 0.06); },
    unlock() { this.play([[392, 0, 0.2], [523, 0.15, 0.2], [659, 0.3, 0.2], [784, 0.45, 0.5]], "triangle", 0.1); }
};
