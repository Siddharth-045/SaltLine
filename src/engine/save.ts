export const SAVE_KEY = 'saltline.save.v1';
export interface SaveData {
  version: 1; x: number; z: number; yaw: number; health: number; cash: number;
  completed: number; stage: number; style: number; hours: number;
  storySeen?: boolean;
  pendingStory?: { speaker: string; text: string }[];
}
export class SaveStore {
  constructor(private storage: Pick<Storage, 'getItem' | 'setItem'>) {}
  load(): SaveData | undefined {
    try {
      const raw=this.storage.getItem(SAVE_KEY); if (!raw) return;
      const s=JSON.parse(raw) as Partial<SaveData>;
      const keys: (keyof SaveData)[]=['x','z','yaw','health','cash','completed','stage','style','hours'];
      if (s.version !== 1 || !keys.every(k => typeof s[k] === 'number' && Number.isFinite(s[k]))) return;
      if (s.x! < -550 || s.x! > 184 || Math.abs(s.z!) > 241 || s.health! <= 0 || s.health! > 100 || s.cash! < 0) return;
      if (s.pendingStory && (!Array.isArray(s.pendingStory) || s.pendingStory.length>10 ||
        !s.pendingStory.every(l=>l && typeof l.speaker==='string' && typeof l.text==='string'))) delete s.pendingStory;
      return s as SaveData;
    } catch { return; }
  }
  write(data: SaveData) {
    try { this.storage.setItem(SAVE_KEY, JSON.stringify(data)); return true; } catch { return false; }
  }
}
