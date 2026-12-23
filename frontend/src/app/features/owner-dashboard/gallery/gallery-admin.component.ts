import { Component, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { StoreService } from '../../../core/store.service';
import { CATEGORIES, GalleryItem } from '../../../core/models';
import { PictureComponent } from '../../../shared/picture.component';
import { PictureEditorComponent } from '../../../shared/picture-editor.component';

const blank = (): GalleryItem => ({ id: '', title: '', category: 'Hair',
  imageUrl: 'assets/photos/albaso.jpg', caption: '' });

@Component({
  selector: 'app-gallery-admin', standalone: true, imports: [FormsModule, PictureComponent, PictureEditorComponent],
  template: `
    <h1>Gallery</h1>
    <p class="muted">Choose a photo, then drag and zoom to manage which part shows on the website. Person pictures start focused on head and shoulders; nails pictures stay centred on the hands.</p>
    <form class="card" (ngSubmit)="save()">
      <h2>{{ form.id ? 'Edit picture' : 'Add a picture' }}</h2>
      <div class="grid two">
        <div>
          <label>Title</label><input name="t" [(ngModel)]="form.title" required>
          <label>Category</label>
          <select name="c" [(ngModel)]="form.category">
            @for (c of categories; track c) { <option [value]="c">{{ c }}</option> }
          </select>
          <label>Caption</label><input name="cap" [(ngModel)]="form.caption">
          <label>Or paste a picture URL</label><input name="img" [(ngModel)]="form.imageUrl" required>
        </div>
        <div><label>Gallery picture — choose the focus area</label>
          <app-picture-editor [(imageUrl)]="form.imageUrl" alt="Gallery picture preview"
            size="gallery" [focus]="form.category === 'Nails' ? 'nails' : 'person'"
            (uploadingChange)="uploading.set($event)" /></div>
      </div>
      @if (msg()) { <p class="ok">{{ msg() }}</p> }
      <p class="row" style="margin-top:16px">
        <button class="btn" type="submit" [disabled]="uploading()">{{ uploading() ? 'Uploading photo…' : (form.id ? 'Save changes' : 'Add picture') }}</button>
        @if (form.id) { <button class="btn ghost" type="button" (click)="form = blank()">Cancel edit</button> }
      </p>
    </form>

    <div class="gallery" style="margin-top:20px">
      @for (g of store.gallery(); track g.id) {
        <figure class="card">
          <app-picture [src]="g.imageUrl" [alt]="g.title" size="owner-gallery" [focus]="g.category === 'Nails' ? 'nails' : 'person'" />
          <figcaption><strong>{{ g.title }}</strong> <span class="badge">{{ g.category }}</span><br>
            <span class="muted">{{ g.caption }}</span></figcaption>
          <p class="row">
            <button class="btn small" (click)="edit(g)">Edit</button>
            <button class="btn small danger" (click)="remove(g)">Delete</button>
          </p>
        </figure>
      }
    </div>`,
  styles: [`.two { grid-template-columns: 1fr 1fr; }
    .gallery { display: grid; grid-template-columns: 1fr 1fr; gap: 20px; }
    figure { margin: 0; } figcaption { padding: 12px 2px; }
    .ok { color: #176b2c; font-weight: 600; }
    @media (max-width: 800px) { .two, .gallery { grid-template-columns: 1fr; } }`],
})
export class GalleryAdminComponent {
  categories = CATEGORIES; blank = blank; form = blank(); msg = signal(''); uploading = signal(false);
  constructor(public store: StoreService) {}
  edit(g: GalleryItem): void { this.form = { ...g }; window.scrollTo({ top: 0, behavior: 'smooth' }); }
  save(): void {
    if (!this.form.title.trim() || !this.form.imageUrl.trim()) return;
    this.store.saveGallery({ ...this.form, id: this.form.id || `g${Date.now()}` });
    this.msg.set(`Saved “${this.form.title}”.`); this.form = blank();
  }
  remove(g: GalleryItem): void {
    if (confirm(`Delete picture “${g.title}”?`)) this.store.deleteGallery(g.id);
  }
}
