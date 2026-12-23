import { Component, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { StoreService } from '../../../core/store.service';
import { SalonSettings } from '../../../core/models';
import { PictureEditorComponent } from '../../../shared/picture-editor.component';

@Component({
  selector: 'app-settings-admin', standalone: true, imports: [FormsModule, PictureEditorComponent],
  template: `
    <h1>Salon settings</h1>
    <form class="card" (ngSubmit)="save()">
      <label>Salon name</label><input name="n" [(ngModel)]="form.name" required>
      <label>Tagline</label><input name="tg" [(ngModel)]="form.tagline">
      <div class="grid two">
        <div><label>Phone</label><input name="ph" [(ngModel)]="form.phone"></div>
        <div><label>Telegram</label><input name="tl" [(ngModel)]="form.telegram"></div>
      </div>
      <label>Address</label><input name="ad" [(ngModel)]="form.address">
      <label>Main website photo — choose the focus area</label>
      <app-picture-editor [(imageUrl)]="form.heroImageUrl" alt="Main website photo preview"
        size="hero" focus="person" (uploadingChange)="uploading.set($event)" />
      <label>Or paste a main photo URL</label>
      <input name="hero" [(ngModel)]="form.heroImageUrl">
      <div class="grid two">
        <div><label>Opening time</label><input type="time" name="ot" [(ngModel)]="form.openTime" required></div>
        <div><label>Closing time</label><input type="time" name="ct" [(ngModel)]="form.closeTime" required></div>
        <div><label>Booking slot length (minutes)</label>
          <input type="number" name="sm" min="15" step="15" [(ngModel)]="form.slotMinutes"></div>
      </div>
      <label>Open days</label>
      <div class="row">
        @for (d of days; track d.value) {
          <button type="button" class="chip" [class.on]="form.openDays.includes(d.value)"
                  (click)="toggleDay(d.value)">{{ d.label }}</button>
        }
      </div>
      <p class="muted">Customers see “Open now / Closed now” from these hours, and can only
        book slots between opening and closing on open days.</p>
      @if (msg()) { <p class="ok">{{ msg() }}</p> }
      <p style="margin-top:16px"><button class="btn" type="submit" [disabled]="uploading()">{{ uploading() ? 'Uploading photo…' : 'Save settings' }}</button></p>
    </form>`,
  styles: [`.two { grid-template-columns: 1fr 1fr; } .ok { color: #176b2c; font-weight: 600; }
    @media (max-width: 800px) { .two { grid-template-columns: 1fr; } }`],
})
export class SettingsAdminComponent {
  days = [
    { value: 1, label: 'Mon' }, { value: 2, label: 'Tue' }, { value: 3, label: 'Wed' },
    { value: 4, label: 'Thu' }, { value: 5, label: 'Fri' }, { value: 6, label: 'Sat' },
    { value: 0, label: 'Sun' },
  ];
  form: SalonSettings;
  msg = signal(''); uploading = signal(false);
  constructor(private store: StoreService) {
    this.form = { ...store.settings(), openDays: [...store.settings().openDays],
      heroImageUrl: store.settings().heroImageUrl || 'assets/photos/hair-1.jpg' };
  }
  toggleDay(d: number): void {
    this.form.openDays = this.form.openDays.includes(d)
      ? this.form.openDays.filter((x) => x !== d) : [...this.form.openDays, d].sort();
  }
  save(): void {
    this.store.saveSettings({ ...this.form });
    this.msg.set('Settings saved — the customer site now uses them.');
  }
}
