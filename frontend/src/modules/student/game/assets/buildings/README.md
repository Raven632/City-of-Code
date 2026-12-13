# Gebäudegrafiken (Leon)

Datei in diesen Ordner legen, `npm run dev` neu starten, fertig. Es ist kein Code nötig.
Solange ein Bild fehlt, zeigt das Spiel einen farbigen Block.

**Format**
- PNG oder WebP mit transparentem Hintergrund
- isometrisch, Kacheln im Verhältnis 2:1 (64 × 32 Pixel pro Kachel)
- Breite des Bildes = Breite der Grundfläche: Die linke Ecke der Grundfläche liegt am linken
  Bildrand, die rechte am rechten Bildrand
- Die vordere (untere) Ecke der Grundfläche liegt genau unten in der Mitte
- Höhe beliebig, das Gebäude darf nach oben hinausragen
- Das Spiel skaliert auf die richtige Breite. Doppelte Größe zeichnen, damit es beim Zoomen scharf bleibt

| Größe | Breite im Spiel | empfohlene Bildbreite | Dateinamen |
|---|---|---|---|
| 1×1 | 64 px | 128 px | `ortsschild` |
| 2×2 | 128 px | 256 px | `wohnhaus`, `strassenmeisterei` |
| 3×3 | 192 px | 384 px | `bauamt`, `lagerhaus`, `stromstation`, `buergerbuero`, `bank`, `feuerwehr`, `verkehrszentrale`, `forstbetrieb`, `notrufzentrale` |
| 4×4 | 256 px | 512 px | `rathaus`, `wohnkomplex`, `recyclingzentrum`, `schule` |
| 5×5 | 320 px | 640 px | `fabrik`, `stadtpark`, `krankenhaus` |
| 6×6 | 384 px | 768 px | `universitaet` |

**Vorhanden:** aus dem Figma-PDF „City of Code Web“ ausgeschnitten: `bauamt`, `buergerbuero`,
`lagerhaus`, `ortsschild`, `rathaus`, `stromstation`, `universitaet`, `wohnhaus`. Sie sind kleiner als
empfohlen (117–222 px breit) und beim Zoomen unscharf. Die Originale können sie einfach ersetzen;
die alte Datei dann löschen, damit es pro Gebäude nur eine gibt.

Der Dateiname muss genau so heißen, z. B. `rathaus.png` (entspricht `asset_key` in der Datenbank).
