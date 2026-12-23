import { Component, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { StoreService } from '../../../core/store.service';
import { CATEGORIES, Category, Worker } from '../../../core/models';
import { PictureComponent } from '../../../shared/picture.component';
import { PictureEditorComponent } from '../../../shared/picture-editor.component';

const blank = (branchId = ''): Worker => ({ id: '', branchId, name: '', role: '', specialties: ['Hair'],
  bio: '', rating: 5, imageUrl: 'assets/photos/worker-meron.jpg', active: true });

@Component({
  selector: 'app-workers-admin', standalone: true, imports: [FormsModule, PictureComponent, PictureEditorComponent],
  template: `
    <h1>Workers</h1>
    <form class="card" (ngSubmit)="save()">
      <h2>{{ form.id ? 'Edit worker' : 'Add a worker' }}</h2>
      <div class="grid two">
        <div>
          <label>Name</label><input name="n" [(ngModel)]="form.name" required>
          <label>Role</label><input name="r" [(ngModel)]="form.role" placeholder="e.g. Nail Technician">
          <label>Branch</label>
          <select name="br" [(ngModel)]="form.branchId" required>
            <option value="" disabled>Choose her branch</option>
            @for (b of store.allBranches(); track b.id) {
              <option [value]="b.id">{{ b.name }}{{ b.isActive ? '' : ' (inactive)' }}</option>
            }
          </select>
          <p class="muted hint">Customers who choose this branch will see her when booking.</p>
          <label>Rating (0–5)</label>
          <input name="rt" type="number" min="0" max="5" step="0.1" [(ngModel)]="form.rating">
          <label>Specialties</label>
          <div class="row">
            @for (c of categories; track c) {
              <button type="button" class="chip" [class.on]="form.specialties.includes(c)"
                      (click)="toggle(c)">{{ c }}</button>
            }
          </div>
        </div>
        <div>
          <label>Bio</label><textarea name="b" rows="3" [(ngModel)]="form.bio"></textarea>
          <label>Worker photo — choose the focus area</label>
          <app-picture-editor [(imageUrl)]="form.imageUrl" alt="Worker photo preview"
            size="team" focus="person" (uploadingChange)="uploading.set($event)" />
          <label>Or paste a picture URL</label>
          <input name="img" [(ngModel)]="form.imageUrl">
          <label class="check"><input type="checkbox" name="a" [(ngModel)]="form.active">
            Visible & bookable</label>
        </div>
      </div>
      @if (msg()) { <p class="ok">{{ msg() }}</p> }
      <p class="row" style="margin-top:16px">
        <button class="btn" type="submit" [disabled]="uploading()">
          {{ uploading() ? 'Uploading photo…' : (form.id ? 'Save changes' : 'Add worker') }}</button>
        @if (form.id) { <button class="btn ghost" type="button" (click)="cancelEdit()">Cancel edit</button> }
      </p>
    </form>

    <div class="grid cols4" style="margin-top:20px">
      @for (w of store.workers(); track w.id) {
        <article class="card">
          <app-picture [src]="w.imageUrl" [alt]="w.name" size="thumb" focus="person" />
          <h3 style="margin-top:12px">{{ w.name }}</h3>
          <p class="muted">{{ w.role }} • ★ {{ w.rating }}
            @if (!w.active) { • <span class="badge closed">hidden</span> }</p>
          @if (store.workerBranchLabel(w)) {
            <p><span class="badge">{{ store.workerBranchLabel(w) }}</span></p>
          } @else { <p><span class="badge closed">no branch — edit to choose one</span></p> }
          <p class="row">@for (s of w.specialties; track s) { <span class="badge">{{ s }}</span> }</p>
          <p class="row">
            <button class="btn small" (click)="edit(w)">Edit</button>
            <button class="btn small danger" (click)="remove(w)">Delete</button>
          </p>
        </article>
      }
    </div>`,
  styles: [`.two { grid-template-columns: 1fr 1fr; } .hint { font-size: 14px; margin: 4px 0 0; }
    .check { display: flex; gap: 8px; align-items: center; }
    .check input { width: auto; } .ok { color: #176b2c; font-weight: 600; }
    @media (max-width: 800px) { .two { grid-template-columns: 1fr; } }`],
})
export class WorkersAdminComponent {
  categories = CATEGORIES; blank = blank; form = blank(); msg = signal('');
  uploading = signal(false);
  constructor(public store: StoreService) {
    this.form = blank(this.defaultBranchId());
    void store.reloadOwnerBranches().then(() => {
      // Real branch ids may replace the placeholders after opening.
      if (!this.form.id && !store.branchById(this.form.branchId)) {
        this.form = { ...this.form, branchId: this.defaultBranchId() };
      }
    });
  }
  private defaultBranchId(): string {
    return this.store.activeBranches()[0]?.id ?? this.store.allBranches()[0]?.id ?? '';
  }
  toggle(c: Category): void {
    this.form.specialties = this.form.specialties.includes(c)
      ? this.form.specialties.filter((x) => x !== c) : [...this.form.specialties, c];
  }
  edit(w: Worker): void {
    this.form = { ...w, branchId: w.branchId ?? '', specialties: [...w.specialties] };
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }
  cancelEdit(): void { this.form = blank(this.defaultBranchId()); }
  save(): void {
    if (!this.form.name.trim()) return;
    const branchId = this.store.branchById(this.form.branchId)?.id
      ?? this.store.resolveBranchId(this.form.branchId) ?? '';
    if (!branchId) {
      this.msg.set('Please choose her branch first (Branches tab if none exists yet).');
      return;
    }
    this.store.saveWorker({ ...this.form, branchId,
      branchName: this.store.branchName(branchId),
      id: this.form.id || `w${Date.now()}` });
    this.msg.set(`Saved “${this.form.name}” at ${this.store.branchName(branchId)}.`);
    this.form = blank(this.defaultBranchId());
  }
  remove(w: Worker): void {
    if (confirm(`Delete worker “${w.name}”?`)) this.store.deleteWorker(w.id);
  }
}
