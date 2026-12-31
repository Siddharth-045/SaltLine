export type CheatCode = 'DAYBREAK' | 'NIGHTFALL' | 'FULLREST' | 'CASHFLOW';
const codes: CheatCode[] = ['DAYBREAK','NIGHTFALL','FULLREST','CASHFLOW'];
export class CheatConsole {
  readonly element: HTMLDivElement;
  onClose = () => {};
  onCode: (code: CheatCode) => void = () => {};
  constructor(parent: HTMLElement) {
    this.element=document.createElement('div'); this.element.className='city-map'; this.element.hidden=true;
    this.element.innerHTML=`<section class="map-card cheat-card"><header><div><div class="eyebrow">SALTLINE / 100% COMPLETE</div><h2>Cheat console</h2></div><button type="button" data-close>Close</button></header>
      <p>Enter an unlocked code.</p><form><input aria-label="Cheat code" placeholder="Enter code" maxlength="24" autocomplete="off" spellcheck="false"><button>Apply</button></form>
      <p class="cheat-result" aria-live="polite"></p><div class="cheat-list">DAYBREAK · Daylight<br>NIGHTFALL · Night<br>FULLREST · Restore health<br>CASHFLOW · Add $2,500</div></section>`;
    parent.append(this.element);
    this.element.querySelector<HTMLButtonElement>('[data-close]')!.onclick=()=>this.onClose();
    this.element.querySelector('form')!.onsubmit=e=>{
      e.preventDefault(); const input=this.element.querySelector('input')!, value=input.value.trim().toUpperCase();
      const result=this.element.querySelector('.cheat-result')!;
      if (codes.includes(value as CheatCode)) { this.onCode(value as CheatCode); result.textContent='Code applied.'; }
      else result.textContent='Unknown code.';
      input.value='';
    };
  }
  open() { this.element.hidden=false; this.element.querySelector('input')!.focus(); }
  close() { this.element.hidden=true; }
}
