/**
 * Greift die Tonspur eines <video> ab und liefert sie in Fenstern als 16-kHz-Mono-PCM
 * (so braucht es Whisper). Funktioniert nur, wenn der Ton CORS-lesbar ist – also über
 * den Stream-Proxy oder bei gleicher Herkunft. Sonst kommen Nullwerte (Stille).
 */
export interface Erfassung {
  stoppe: () => void;
}

const ZIEL_RATE = 16_000;

interface ElementKnoten {
  ctx: AudioContext;
  quelle: MediaElementAudioSourceNode;
}
// createMediaElementSource darf je Element nur einmal aufgerufen werden.
const proElement = new WeakMap<HTMLVideoElement, ElementKnoten>();

function knoten(video: HTMLVideoElement): ElementKnoten {
  const vorhanden = proElement.get(video);
  if (vorhanden) return vorhanden;
  const ctx = new AudioContext();
  const quelle = ctx.createMediaElementSource(video);
  quelle.connect(ctx.destination); // Ton weiterhin hörbar
  const neu = { ctx, quelle };
  proElement.set(video, neu);
  return neu;
}

/** Einfaches Mittelungs-Downsampling auf 16 kHz. */
function aufZielrate(eingabe: Float32Array, quellRate: number): Float32Array {
  if (quellRate <= ZIEL_RATE) return eingabe;
  const faktor = quellRate / ZIEL_RATE;
  const laenge = Math.floor(eingabe.length / faktor);
  const aus = new Float32Array(laenge);
  for (let i = 0; i < laenge; i++) {
    const von = Math.floor(i * faktor);
    const bis = Math.floor((i + 1) * faktor);
    let summe = 0;
    for (let j = von; j < bis && j < eingabe.length; j++) summe += eingabe[j] ?? 0;
    aus[i] = summe / Math.max(1, bis - von);
  }
  return aus;
}

/** Ist das Fenster praktisch still? (dann liest Web Audio den Ton nicht – meist CORS.) */
export function istStille(pcm: Float32Array): boolean {
  let max = 0;
  for (let i = 0; i < pcm.length; i += 64) max = Math.max(max, Math.abs(pcm[i] ?? 0));
  return max < 0.0005;
}

export function erfasseFilmTon(
  video: HTMLVideoElement,
  fensterSek: number,
  beiFenster: (pcm: Float32Array) => void,
  verzoegerungSek = 0,
): Erfassung {
  const { ctx, quelle } = knoten(video);
  void ctx.resume();
  const rate = ctx.sampleRate;
  const prozessor = ctx.createScriptProcessor(4096, 1, 1);
  const puffer: Float32Array[] = [];
  let gesammelt = 0;
  const grenze = rate * fensterSek;

  // Versatz: der hörbare Ton läuft ein paar Sekunden hinterher, während die Erkennung
  // schon den Echtzeit-Ton (vor der Verzögerung) bekommt. So ist die Übersetzung fertig,
  // wenn der verzögerte Ton erklingt, und die Untertitel passen dazu.
  let verzoegerung: DelayNode | null = null;
  if (verzoegerungSek > 0) {
    try {
      quelle.disconnect(ctx.destination);
      verzoegerung = ctx.createDelay(Math.ceil(verzoegerungSek) + 1);
      verzoegerung.delayTime.value = verzoegerungSek;
      quelle.connect(verzoegerung);
      verzoegerung.connect(ctx.destination);
    } catch {
      verzoegerung = null;
    }
  }

  prozessor.onaudioprocess = (e): void => {
    const ein = e.inputBuffer.getChannelData(0);
    puffer.push(new Float32Array(ein));
    gesammelt += ein.length;
    // Ausgabe bleibt still – der hörbare Ton kommt über quelle→destination.
    if (gesammelt < grenze) return;
    const zusammen = new Float32Array(gesammelt);
    let pos = 0;
    for (const teil of puffer) {
      zusammen.set(teil, pos);
      pos += teil.length;
    }
    puffer.length = 0;
    gesammelt = 0;
    beiFenster(aufZielrate(zusammen, rate));
  };

  quelle.connect(prozessor);
  prozessor.connect(ctx.destination);

  return {
    stoppe: () => {
      prozessor.onaudioprocess = null;
      try {
        quelle.disconnect(prozessor);
        prozessor.disconnect();
        if (verzoegerung) {
          quelle.disconnect(verzoegerung);
          verzoegerung.disconnect();
          quelle.connect(ctx.destination); // Passthrough wiederherstellen
        }
      } catch {
        /* schon getrennt */
      }
    },
  };
}
