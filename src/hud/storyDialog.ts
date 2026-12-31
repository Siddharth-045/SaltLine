import type { StoryLine } from '../world/story';
export class StoryDialog {
  readonly element: HTMLDivElement;
  private lines: StoryLine[]=[];
  private index=0;
  onClose = () => {};
  onLine: (line: StoryLine) => void = () => {};
  constructor(parent: HTMLElement) {
    this.element = document.createElement('div'); this.element.className = 'story-dialog'; this.element.hidden = true;
    this.element.innerHTML = `<section class="story-card" role="dialog" aria-label="Story dialogue" aria-modal="true">
      <div class="eyebrow">SALTLINE / THE MISSING TIDE <span class="voice-badge">VOICE</span></div><div class="story-count"></div>
      <h2 class="story-speaker"></h2><p class="story-text"></p><button>Continue <span>→</span></button></section>`;
    parent.append(this.element); this.element.querySelector('button')!.onclick = () => this.next();
  }
  show(lines: StoryLine[]) { this.lines = lines; this.index = 0; this.element.hidden = false; this.render(); }
  next() {
    if (this.element.hidden) return;
    this.index++; if (this.index >= this.lines.length) { this.element.hidden = true; this.onClose(); } else this.render();
  }
  private render() {
    const l = this.lines[this.index];
    this.element.querySelector('.story-speaker')!.textContent = l.speaker;
    this.element.querySelector('.story-text')!.textContent = l.text;
    this.element.querySelector('.story-count')!.textContent = `${this.index + 1} / ${this.lines.length}`;
    this.element.querySelector('button')!.textContent = this.index === this.lines.length - 1 ? 'Resume · Enter' : 'Continue · Enter';
    this.onLine(l);
  }
}
