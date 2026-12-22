import { Component, computed, signal } from '@angular/core';
import { StoreService } from '../../core/store.service';
import { CATEGORIES, Category } from '../../core/models';
import { PictureComponent } from '../../shared/picture.component';

@Component({
  selector: 'app-gallery', standalone: true, imports: [PictureComponent],
  template: `
    <section class="block wrap">
      <p class="eyebrow">Our work</p><h1>Recent work</h1>
      <p class="muted">Real clients, real hair. Tap a photo to see it bigger, and show us the style you like when you come.</p>
      <div class="row" style="margin:16px 0 24px">
        <button class="chip" [class.on]="cat() === 'All'" (click)="cat.set('All')">All</button>
        @for (c of categories; track c) {
          <button class="chip" [class.on]="cat() === c" (click)="cat.set(c)">{{ c }}</button>
        }
      </div>
      <!-- Three columns on desktop, two on phones, same margins as other sections. -->
      <div class="gallery">
        @for (g of filtered(); track g.id) {
          <figure class="gfig">
            <div class="pic">
              <app-picture [src]="g.imageUrl" [alt]="g.title" size="gallery" [focus]="g.category === 'Nails' ? 'nails' : 'person'" />
            </div>
            <figcaption>
              <span class="gtitle"><strong>{{ g.title }}</strong>
                <span class="badge">{{ g.category }}</span></span>
              @if (g.caption) { <span class="gcaption">{{ g.caption }}</span> }
            </figcaption>
          </figure>
        }
      </div>
      @if (filtered().length === 0) { <p class="card">No pictures in this category yet.</p> }
    </section>`,
  styles: [`
    .gallery { display: grid; grid-template-columns: repeat(2,minmax(0,1fr)); gap: 20px; }
    @media (min-width:1024px) { .gallery { grid-template-columns: repeat(3,minmax(0,1fr)); } }
    .gfig { margin: 0; background: var(--surface); border: 1px solid var(--border);
      border-radius: 22px; overflow: hidden; box-shadow: 0 8px 24px rgba(69,50,39,.08);
      transition: transform .25s ease, box-shadow .25s ease; }
    .gfig:hover { transform: translateY(-4px); box-shadow: 0 16px 34px rgba(69,50,39,.15); }
    .gallery > *:nth-child(4n+2) { background: color-mix(in srgb,var(--surface-alt) 26%,var(--surface)); }
    .gallery > *:nth-child(4n+3) { border-color: color-mix(in srgb,var(--accent) 38%,var(--border)); }
    .pic { position: relative; overflow: hidden; }
    .pic ::ng-deep .frame { border-radius: 0; }
    figcaption { padding: 16px 18px 18px; }
    .gtitle { display:flex; align-items:flex-start; justify-content:space-between; gap:10px; }
    .gtitle strong { font-family:var(--font-heading); font-size:21px; line-height:1.3; }
    .gcaption { display:block; margin-top:6px; color:var(--muted); font-size:16px;
      line-height:1.5; display:-webkit-box; -webkit-line-clamp:2;
      -webkit-box-orient:vertical; overflow:hidden; }
    @media (max-width:767px) {
      .gallery { gap:10px; } .gfig { border-radius:17px; }
      figcaption { padding:13px 14px 14px; }
      .gtitle { display:block; } .gtitle strong { font-size:18px; }
      .gtitle .badge { margin-top:6px; } .gcaption { font-size:14.5px; }
    }
    @media (prefers-reduced-motion:reduce) {
      .gfig { transition:none; } .gfig:hover { transform:none; }
    }

  `],
})
export class GalleryComponent {
  categories = CATEGORIES;
  cat = signal<'All' | Category>('All');
  filtered = computed(() => this.store.gallery()
    .filter((g) => this.cat() === 'All' || g.category === this.cat()));
  constructor(public store: StoreService) {}
}
