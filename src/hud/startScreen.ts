export class StartScreen {
  readonly element: HTMLDivElement;
  onPlay = () => {};
  constructor(parent: HTMLElement) {
    this.element = document.createElement('div');
    this.element.className = 'start-screen';
    this.element.innerHTML = `
      <div class="start-backdrop"></div>
      <section class="start-card" role="dialog" aria-label="Start Saltline" aria-modal="true">
        <div class="start-logo-wrap">
          <img src="/assets/aistudio/image_a23a73f6.png" alt="Saltline logo" class="start-logo" />
        </div>
        <div class="eyebrow start-eyebrow"><span class="tiny-diamond"></span> COASTAL SANDBOX</div>
        <h1 class="start-title">SALTLINE</h1>
        <p class="start-sub">THE MISSING TIDE</p>
        <button class="start-play" id="start-play">Play <span>→</span></button>
        <div class="start-hint">Press Enter or click Play to begin · Audio &amp; character voices enabled</div>
      </section>
    `;
    parent.append(this.element);
    this.element.querySelector('#start-play')!.addEventListener('click', () => this.launch());
  }
  get visible() { return !this.element.hidden && !this.element.classList.contains('leaving'); }
  launch() {
    if (this.element.hidden || this.element.classList.contains('leaving')) return;
    this.element.classList.add('leaving');
    window.setTimeout(() => { this.element.hidden = true; }, 420);
    this.onPlay();
  }
}
