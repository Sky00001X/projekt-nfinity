import type { StoryNote } from './types';

export interface BilingualLine {
  speaker: string;
  en: string; // Spoken audio in English
  de: string; // On-screen subtitle in German
}

export const STORY_NOTES: StoryNote[] = [
  {
    id: 'note_checkpoint',
    title: 'Befehl: Evakuierung Ost',
    author: 'Hauptmann M. Brenner',
    date: '14. Oktober, Tag 12',
    body: 'Die Nordbrücke ist gefallen. Alle verbliebenen Zivilisten sollen sich zum Notfall-Funksender hinter dem überfluteten Platz durchschlagen. Für den Neustart des Senders werden drei Energiezellen benötigt. Bleibt lautlos — die Klicker hören jeden Schritt im Wasser.',
  },
  {
    id: 'note_elena',
    title: 'Elenas Tagebuchseite',
    author: 'Elena K.',
    date: '02. November, Tag 31',
    body: 'Die Natur nimmt sich die Straße zurück schneller als erwartet. Farn wächst durch den Asphalt und die Sporen hängen morgens im Gegenlicht wie Goldstaub. Dr. Vogel meinte, das Licht unserer Taschenlampe irritiert die Schleicher. Wir warten am Krankenwagen.',
  },
  {
    id: 'note_water',
    title: 'Warnung am Beckenrand',
    author: 'Unbekannt',
    date: '19. November, Tag 48',
    body: 'Wer hier durchrennt, ist tot. Das tiefe Regenwasser trägt jedes Geräusch über den ganzen Platz. Werf eine leere Flasche [G] ins Schilf, wenn der Koloss den Zugang versperrt.',
  },
  {
    id: 'note_vogel',
    title: 'Labornotiz #4',
    author: 'Dr. Lukas Vogel',
    date: '07. Dezember, Tag 66',
    body: 'Die letzte Energiezelle liegt im alten Backsteinhof im Westen. Ich habe das Funkgerät oben auf der Terrassenrampe verkabelt. Sobald der Strom steht, hält das Signal dreißig Sekunden bis zur Bestätigung vom Küstenbunker.',
  },
  {
    id: 'note_last',
    title: 'Abschiedsbrief',
    author: 'Elena K.',
    date: '18. Dezember, Tag 77',
    body: 'Falls jemand das hier liest: Lauf nicht ins Licht zurück. Atme ruhig, bleib geduckt und vertraue auf dein Gehör. Am Ende dieser Straße gibt es noch eine Stimme im Rauschen. Ich habe das Licht für dich brennen lassen.',
  },
];

export const CHAPTER_TITLES: Record<number, string> = {
  1: 'Kapitel 1 · Der Weg zur Brücke',
  2: 'Kapitel 2 · Die geflutete Passage',
  3: 'Kapitel 3 · Der überwucherte Hof',
  4: 'Kapitel 4 · Das letzte Signal',
};

export const RADIO_OPENING_LINES: BilingualLine[] = [
  {
    speaker: 'Funk · Coastal Bunker',
    en: 'This is Coastal Bunker Sector Four. If anyone is still out there, the emergency transmitter past the north bridge needs three power cells.',
    de: 'Hier spricht der Küstenbunker Sektor Vier. Wenn noch jemand lebt — der Notsender hinter der Nordbrücke braucht drei Energiezellen.',
  },
  {
    speaker: 'Du',
    en: 'The whole city is swallowed by moss and water. I need to stay quiet and check my phone map.',
    de: 'Die ganze Stadt liegt unter Moos und Wasser. Ich muss leise bleiben und auf meinem Handy nach dem Weg schauen.',
  },
];

export const STORY_EVENT_LINES: Record<string, BilingualLine> = {
  battery_1: {
    speaker: 'Du',
    en: 'First power cell secured. Two more to go.',
    de: 'Erste Energiezelle gesichert. Noch zwei übrig.',
  },
  battery_2: {
    speaker: 'Funk · Coastal Bunker',
    en: 'Good work. One last cell remains in the brick courtyard to the west. Watch for clickers.',
    de: 'Gute Arbeit. Die letzte Zelle liegt im Backsteinhof im Westen. Pass auf die Klicker auf.',
  },
  battery_3: {
    speaker: 'Du',
    en: 'All three cells ready. Heading to the radio station behind the broken bridge.',
    de: 'Alle drei Zellen bereit. Ich gehe jetzt zum Funksender hinter der zerstörten Brücke.',
  },
  radio_on: {
    speaker: 'Funk · Coastal Bunker',
    en: 'Signal locked! Hold your position for thirty seconds while we trace your coordinates!',
    de: 'Signal empfangen! Halte die Stellung dreißig Sekunden lang — wir orten deine Position!',
  },
  evac_10: {
    speaker: 'Funk · Coastal Bunker',
    en: 'Ten seconds left! Stay alive, extraction team is standing by!',
    de: 'Noch zehn Sekunden! Bleib am Leben, die Rettung ist bereit!',
  },
  ammo_empty: {
    speaker: 'Du',
    en: 'Empty clip. Switching to the knife.',
    de: 'Magazin leer. Ich muss das Messer benutzen.',
  },
  heal_start: {
    speaker: 'Du',
    en: 'Patching up. Hold still for a second.',
    de: 'Verband wird angelegt. Kurz stillhalten.',
  },
  heal_done: {
    speaker: 'Du',
    en: 'That should hold.',
    de: 'Wunde versorgt.',
  },
  bottle_throw: {
    speaker: 'Du',
    en: 'Distraction out. Keep low.',
    de: 'Flasche geworfen — leise bleiben.',
  },
};
