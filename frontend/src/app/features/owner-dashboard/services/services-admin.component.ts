import { Component, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { StoreService } from '../../../core/store.service';
import { CATEGORIES, Service } from '../../../core/models';
import { PictureComponent } from '../../../shared/picture.component';
import { PictureEditorComponent } from '../../../shared/picture-editor.component';

const blank = (): Service => ({ id: '', name: '', category: 'Hair', description: '',
  price: 0, durationMin: 60, imageUrl: 'assets/photos/albaso.jpg', active: true });

@Component({
  selector: 'app-services-admin', standalone: true, imports: [FormsModule, PictureComponent, PictureEditorComponent],
  template: `
    <h1>Services</h1>
    <form class="card" (ngSubmit)="save()">
      <h2>{{ form.id ? 'Edit service' : 'Add a service' }}</h2>
      <div class="grid two">
        <div>
          <label>Name</label><input name="n" [(ngModel)]="form.name" required>
          <label>Category</label>
          <select name="c" [(ngModel)]="form.category">
            @for (c of categories; track c) { <option [value]="c">{{ c }}</option> }
          </select>
          <label>Price (birr)</label>
          <input name="p" type="number" min="0" [(ngModel)]="form.price" required>
          <label>Duration (minutes)</label>
          <input name="d" type="number" min="5" step="5" [(ngModel)]="form.durationMin" required>
        </div>
        <div>
          <label>Description</label><textarea name="desc" rows="3" [(ngModel)]="form.description"></textarea>
          <label>Service picture — choose the focus area</label>
          <app-picture-editor [(imageUrl)]="form.imageUrl" alt="Service picture preview"
            size="service" [focus]="form.category === 'Nails' ? 'nails' : 'person'"
            (uploadingChange)="uploading.set($event)" />
          <label>Or paste a picture URL</label>
          <input name="img" [(ngModel)]="form.imageUrl">
          <label class="check"><input type="checkbox" name="a" [(ngModel)]="form.active">
            Visible to customers</label>
        </div>
      </div>
      @if (msg()) { <p class="ok">{{ msg() }}</p> }
      <p class="row" style="margin-top:16px">
        <button class="btn" type="submit" [disabled]="uploading()">{{ uploading() ? 'Uploading photo…' : (form.id ? 'Save changes' : 'Add service') }}</button>
        @if (form.id) { <button class="btn ghost" type="button" (click)="form = blank()">Cancel edit</button> }
      </p>
    </form>

    <div class="grid cols3" style="margin-top:20px">
      @for (s of store.services(); track s.id) {
        <article class="card">
          <app-picture [src]="s.imageUrl" [alt]="s.name" size="owner-service" [focus]="s.category === 'Nails' ? 'nails' : 'person'" />
          <h3 style="margin-top:12px">{{ s.name }}</h3>
          <p class="muted">{{ s.category }} • {{ s.durationMin }} min
            @if (!s.active) { • <span class="badge closed">hidden</span> }</p>
          <p class="price">{{ s.price.toLocaleString() }} birr</p>
          <p class="row">
            <button class="btn small" (click)="edit(s)">Edit</button>
            <button class="btn small danger" (click)="remove(s)">Delete</button>
          </p>
        </article>
      }
    </div>`,
  styles: [`.two { grid-template-columns: 1fr 1fr; } .check { display: flex; gap: 8px; align-items: center; }
    .check input { width: auto; } .ok { color: #176b2c; font-weight: 600; }
    @media (max-width: 800px) { .two { grid-template-columns: 1fr; } }`],
})
export class ServicesAdminComponent {
  categories = CATEGORIES; blank = blank; form = blank(); msg = signal(''); uploading = signal(false);
  constructor(public store: StoreService) {}
  edit(s: Service): void { this.form = { ...s }; window.scrollTo({ top: 0, behavior: 'smooth' }); }
  save(): void {
    if (!this.form.name.trim()) return;
    this.store.saveService({ ...this.form, id: this.form.id || `s${Date.now()}` });
    this.msg.set(`Saved “${this.form.name}”.`); this.form = blank();
  }
  remove(s: Service): void {
    if (confirm(`Delete service “${s.name}”?`)) this.store.deleteService(s.id);
  }
}
