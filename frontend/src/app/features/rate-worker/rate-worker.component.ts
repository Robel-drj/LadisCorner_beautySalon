import { Component, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { StoreService } from '../../core/store.service';

@Component({
  selector: 'app-rate-worker', standalone: true, imports: [FormsModule],
  template: `
    <section id="rate-worker" class="block wrap">
      <div class="card rate-card">
        <p class="eyebrow">After your visit</p>
        <h2>Rate your worker</h2>
        <p class="muted">Use the booking code and phone number from your appointment.
          You can rate after your appointment is finished. One rating per booking —
          sending again updates your rating.</p>
        <form (ngSubmit)="submit()">
          <div class="grid2">
            <label>Booking code
              <input name="code" [(ngModel)]="code" required autocomplete="off"
                     placeholder="Example: LUL-7K4QX2">
            </label>
            <label>Phone number
              <input name="phone" [(ngModel)]="phone" required inputmode="tel"
                     autocomplete="tel" placeholder="09...">
            </label>
          </div>
          <fieldset>
            <legend>Your stars</legend>
            <div class="stars" role="radiogroup" aria-label="Choose 1 to 5 stars">
              @for (n of [1,2,3,4,5]; track n) {
                <button type="button" class="star" [class.on]="stars() >= n"
                        [attr.aria-checked]="stars() === n" role="radio"
                        [attr.aria-label]="n + (n === 1 ? ' star' : ' stars')"
                        (click)="stars.set(n)">★</button>
              }
              <span class="muted">{{ stars() ? stars() + ' of 5' : 'Tap a star' }}</span>
            </div>
          </fieldset>
          <div class="grid2">
            <label>Your name to show (optional)
              <input name="displayName" [(ngModel)]="displayName" maxlength="80"
                     placeholder="Leave empty to stay private">
            </label>
            <label>Short comment (optional)
              <input name="comment" [(ngModel)]="comment" maxlength="500"
                     placeholder="How was your visit?">
            </label>
          </div>
          @if (error()) { <p class="msg err" role="alert">{{ error() }}</p> }
          @if (success()) { <p class="msg ok" role="status">{{ success() }}</p> }
          <button class="btn" type="submit" [disabled]="busy()">
            {{ busy() ? 'Saving…' : 'Send my rating' }}
          </button>
        </form>
      </div>
    </section>`,
  styles: [`
    .rate-card{padding:28px}.rate-card h2{margin-top:0}
    form{display:grid;gap:16px;margin-top:18px}
    label{display:grid;gap:6px;font-weight:600}
    .grid2{display:grid;gap:16px}
    fieldset{border:0;padding:0;margin:0}legend{font-weight:600;margin-bottom:6px}
    .stars{display:flex;align-items:center;gap:4px;flex-wrap:wrap}
    .star{border:0;background:none;cursor:pointer;font-size:38px;line-height:1;
      min-width:48px;min-height:48px;color:var(--border);padding:2px}
    .star.on{color:var(--accent)}
    .star:focus-visible{outline:3px solid var(--accent);outline-offset:2px;border-radius:8px}
    .msg{margin:0;padding:12px 14px;border-radius:12px}
    .err{background:color-mix(in srgb,#c0392b 12%,var(--surface));color:var(--text)}
    .ok{background:color-mix(in srgb,var(--accent) 16%,var(--surface));color:var(--text)}
    form .btn{justify-self:start}
    @media(min-width:768px){.grid2{grid-template-columns:1fr 1fr}}
    @media(max-width:767px){.rate-card{padding:20px}form .btn{width:100%}}
  `],
})
export class RateWorkerComponent {
  code = ''; phone = ''; comment = ''; displayName = '';
  stars = signal(0); busy = signal(false);
  error = signal(''); success = signal('');
  constructor(private store: StoreService) {}

  async submit(): Promise<void> {
    this.error.set(''); this.success.set('');
    if (!this.code.trim() || !this.phone.trim()) {
      this.error.set('Please write your booking code and phone number.'); return;
    }
    if (this.stars() < 1) { this.error.set('Please tap the stars first.'); return; }
    this.busy.set(true);
    try {
      const res = await this.store.rateWorker({
        code: this.code.trim(), phone: this.phone.trim(), stars: this.stars(),
        comment: this.comment.trim(), displayName: this.displayName.trim(),
      });
      this.success.set(res.message || 'Thank you! Your rating is saved.');
    } catch (e: any) {
      this.error.set(e?.error?.error?.message
        || 'We could not save your rating. Check your booking code and phone, then try again.');
    } finally { this.busy.set(false); }
  }
}
