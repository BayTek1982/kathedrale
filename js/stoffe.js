// Farben und Eigenschaften je Material: [Farbe, Rauheit, Metall]. Bild und Lichtrechnung benutzen dieselben Farben.
export const STOFFE = {
  stein: [0xdbd4c6, 0.9, 0], rippe: [0xddd6c9, 0.85, 0], gewoelbe: [0xe0dacd, 0.92, 0], boden: [0xb8b0a2, 0.8, 0],   // heller Kalkstein: wirft viel Licht zurück
  glas: [0x101018, 0.3, 0], holz: [0x96703f, 0.55, 0], eisen: [0x2a2a28, 0.6, 0.4], dach: [0x2a2622, 1, 0],
  tuch: [0xe4ddcc, 0.9, 0], wachs: [0xe9dfc4, 0.55, 0], messing: [0xc9a650, 0.36, 0.3], flamme: [0xffa040, 1, 0],
};
// Große Flächen bekommen eine eigene Lichtkarte, alles andere fragt das Lichtgitter im Raum ab.
export const LICHTKARTE = ['stein', 'gewoelbe', 'boden'];
// Lichtgitter: an jedem Punkt Licht aus sechs Richtungen
export const GITTER = { von: [-16.2, 0.3, -38.2], bis: [16.2, 42.6, -0.2], zahl: [23, 29, 27] };
// Licht: Sonne in lux-artigen Einheiten (three.js = Blender), Himmel als Leuchtdichte. Alles Licht kommt durch die Glasfenster.
// "schein" bleibt 0: Der helle Fleck um die Sonne ginge sonst ein zweites Mal durch die Fenster.
export const LICHT = { sonneFarbe: [1, 0.9, 0.74], sonne: 18, zenit: [0.5, 0.66, 0.95], horizont: [0.95, 0.9, 0.82], schein: [1, 0.8, 0.5], himmel: 5, scheinStaerke: 0, raum: 2.6, obenFarbe: 0xfff1dc, untenFarbe: 0x6b6257 };
// Diese Teile dichten nur von außen ab und werden im Bild nicht gebraucht
export const NUR_LICHT = [];
