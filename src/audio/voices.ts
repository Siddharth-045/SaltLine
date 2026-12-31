export interface VoiceProfile {
  pitch: number;
  rate: number;
  preferFemale?: boolean;
  toneFreq: number;
  label?: string;
}

const PROFILES: Record<string, VoiceProfile> = {
  'Alex': { pitch: 1.02, rate: 1.03, toneFreq: 310 },
  'Nina': { pitch: 1.18, rate: 1.0, preferFemale: true, toneFreq: 420 },
  'Maya': { pitch: 1.12, rate: .95, preferFemale: true, toneFreq: 390 },
  'Leo': { pitch: .84, rate: .94, toneFreq: 215 },
  'Leo Mercer': { pitch: .84, rate: .94, toneFreq: 215 },
  'Dorian': { pitch: .78, rate: .88, toneFreq: 185 },
  'Dorian Veyra': { pitch: .78, rate: .88, toneFreq: 185 },
  'Merchant': { pitch: .96, rate: 1.06, toneFreq: 270 },
  'Unknown message': { pitch: .72, rate: .92, toneFreq: 165 },
  'SALTLINE · The Missing Tide': { pitch: .88, rate: .91, toneFreq: 240 },
  'Police': { pitch: .9, rate: 1.12, toneFreq: 235 },
  'Driver': { pitch: 1.06, rate: 1.14, toneFreq: 295 },
  'Pedestrian': { pitch: 1.24, rate: 1.18, preferFemale: true, toneFreq: 460 },
};

const PEDESTRIAN_BARKS = [
  'Watch out!',
  'Hey! Careful!',
  'Move, move!',
  'Whoa, get out of the way!',
  'Somebody stop them!',
];

const DRIVER_BARKS = [
  'Hey! Stay in your lane!',
  'Watch the paint!',
  'Are you kidding me?!',
  'Easy! Brakes, buddy!',
  'Nice turn signal!',
];

const POLICE_CHASE_BARKS = [
  'Dispatch, suspect spotted. Engaging!',
  'All units, maintain visual!',
  'Pull the vehicle over now!',
  'Closing on the last known position!',
];

const POLICE_EVADE_BARKS = [
  'Visual lost. Sweeping the grid.',
  'Hold perimeter, watch the intersections.',
  'Suspect slipped the block. Searching.',
];

export class Voices {
  enabled = true;
  private available: SpeechSynthesisVoice[] = [];
  private cooldowns = new Map<string, number>();
  private lastSpoken = '';
  onBark: (speaker: string, text: string) => void = () => {};
  onPulse?: (freq: number) => void;

  constructor() {
    this.refreshVoices();
    if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
      window.speechSynthesis.addEventListener?.('voiceschanged', () => this.refreshVoices());
    }
  }

  private refreshVoices() {
    if (typeof window === 'undefined' || !('speechSynthesis' in window)) return;
    try {
      const list = window.speechSynthesis.getVoices();
      this.available = list.filter(v => /^en/i.test(v.lang));
    } catch {
      this.available = [];
    }
  }

  private pickVoice(profile: VoiceProfile): SpeechSynthesisVoice | undefined {
    if (!this.available.length) this.refreshVoices();
    if (!this.available.length) return undefined;
    if (profile.preferFemale) {
      return this.available.find(v => /female|samantha|zira|victoria|karen|aria|jenny|ava|emma|libby/i.test(v.name))
        ?? this.available[Math.min(1, this.available.length - 1)];
    }
    return this.available.find(v => /male|david|mark|daniel|guy|alex|matthew|ryan|thomas/i.test(v.name))
      ?? this.available[0];
  }

  private profileFor(speaker: string): VoiceProfile {
    if (PROFILES[speaker]) return PROFILES[speaker];
    const lower = speaker.toLowerCase();
    for (const [key, prof] of Object.entries(PROFILES)) {
      if (lower.includes(key.toLowerCase())) return prof;
    }
    return { pitch: 1.0, rate: 1.0, toneFreq: 300 };
  }

  unlock() {
    this.refreshVoices();
  }

  stop() {
    if (typeof window === 'undefined' || !('speechSynthesis' in window)) return;
    try { window.speechSynthesis.cancel(); } catch { /* ignore */ }
  }

  speak(speaker: string, text: string, interrupt = false) {
    if (!this.enabled || !text.trim()) return;
    const profile = this.profileFor(speaker);
    this.onPulse?.(profile.toneFreq);
    if (typeof window === 'undefined' || !('speechSynthesis' in window)) return;
    try {
      if (interrupt) window.speechSynthesis.cancel();
      const utter = new SpeechSynthesisUtterance(text);
      const voice = this.pickVoice(profile);
      if (voice) utter.voice = voice;
      utter.pitch = profile.pitch;
      utter.rate = profile.rate;
      utter.volume = .9;
      utter.lang = 'en-US';
      window.speechSynthesis.speak(utter);
    } catch { /* ignore speech synthesis errors */ }
  }

  bark(kind: 'pedestrian' | 'driver' | 'police_chase' | 'police_evade', now: number) {
    if (!this.enabled) return;
    const minGap = kind === 'police_chase' || kind === 'police_evade' ? 9.5 : 5.2;
    const prev = this.cooldowns.get(kind) ?? -99;
    if (now - prev < minGap) return;
    this.cooldowns.set(kind, now);
    const pool = kind === 'pedestrian' ? PEDESTRIAN_BARKS
      : kind === 'driver' ? DRIVER_BARKS
      : kind === 'police_chase' ? POLICE_CHASE_BARKS
      : POLICE_EVADE_BARKS;
    let line = pool[Math.floor(Math.random() * pool.length)];
    if (line === this.lastSpoken && pool.length > 1) line = pool[(pool.indexOf(line) + 1) % pool.length];
    this.lastSpoken = line;
    const speaker = kind === 'pedestrian' ? 'Pedestrian' : kind === 'driver' ? 'Driver' : 'Police';
    this.onBark(speaker, line);
    this.speak(speaker, line, false);
  }
}
