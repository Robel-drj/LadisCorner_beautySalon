import { Component, computed, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { ActivatedRoute, RouterLink } from '@angular/router';
import { StoreService } from '../../core/store.service';
import { CATEGORIES, Category } from '../../core/models';
import { PictureComponent } from '../../shared/picture.component';

@Component({
  selector: 'app-services', standalone: true, imports: [FormsModule, RouterLink, PictureComponent],
  template: `
    <section class="block wrap">
      <p class="eyebrow">Menu</p><h1>Our services</h1>
      <p class="muted">Honest prices in birr. If your hair needs something different, we tell you before we start — no surprises at the till.</p>
      <div class="row tools">
        <input class="search" type="search" placeholder="Search services… e.g. braids"
               [(ngModel)]="query" (ngModelChange)="querySig.set($event)">
      </div>
      <div class="row" style="margin:16px 0 24px">
        <button class="chip" [class.on]="cat() === 'All'" (click)="cat.set('All')">All</button>
        @for (c of categories; track c) {
          <button class="chip" [class.on]="cat() === c" (click)="cat.set(c)">{{ c }}</button>
        }
      </div>
      @if (filtered().length === 0) { <p class="card">No services match your search.</p> }
      <div class="grid compact-grid">
        @for (s of filtered(); track s.id) {
          <article class="card service-card">
            <div class="pic">
              <app-picture [src]="s.imageUrl" [alt]="s.name" size="service" [focus]="s.category === 'Nails' ? 'nails' : 'person'" />
              <span class="pic-chip">{{ s.category }}</span>
              @if (s.popular) { <span class="pic-chip popular-chip">Popular</span> }
            </div>
            <div class="pad">
              <h3>{{ s.name }}</h3><p class="muted service-desc">{{ s.description }}</p>
              <p class="row price-row">
                <span class="price">{{ s.price.toLocaleString() }} birr</span>
                <span class="time-chip">{{ s.durationMin }} min</span></p>
              <a class="btn small bookbtn" [routerLink]="['/booking']" [queryParams]="{ service: s.id }">Book this service</a>
            </div>
          </article>
        }
      </div>
    </section>`,
  styles: [`
    .search { max-width: 440px; }
    .compact-grid { gap: 20px; grid-template-columns: repeat(2,minmax(0,1fr)); }
    @media (min-width:1024px) { .compact-grid { grid-template-columns: repeat(3,minmax(0,1fr)); } }
    .service-card { padding: 0; overflow: hidden; display: flex; flex-direction: column;
      border-radius: 22px; box-shadow: 0 8px 24px rgba(69,50,39,.08);
      transition: transform .25s ease, box-shadow .25s ease; }
    .service-card:hover { transform: translateY(-4px); box-shadow: 0 16px 34px rgba(69,50,39,.15); }
    .compact-grid > *:nth-child(4n+2) { background: color-mix(in srgb,var(--surface-alt) 26%,var(--surface)); }
    .compact-grid > *:nth-child(4n+3) { border-color: color-mix(in srgb,var(--accent) 38%,var(--border)); }
    .pic { position: relative; overflow: hidden; }
    .pic ::ng-deep .frame { border-radius: 0; }
    .pic-chip { position:absolute; top:12px; left:12px; z-index:2; padding:4px 11px;
      border-radius:999px; background:color-mix(in srgb,var(--surface) 94%,transparent);
      color:var(--text); border:1px solid var(--border); font-size:13px; font-weight:700;
      box-shadow:0 4px 14px rgba(0,0,0,.12); }
    .popular-chip { left:auto; right:12px; background:var(--primary);
      color:var(--primary-text); border-color:transparent; }
    .pad { padding:18px; flex:1; display:flex; flex-direction:column; gap:9px; }
    .pad h3 { font-size:23px; margin:0; }
    .service-desc { margin:0; font-size:16.5px; line-height:1.55; display:-webkit-box;
      -webkit-line-clamp:3; -webkit-box-orient:vertical; overflow:hidden; }
    .price-row { justify-content:space-between; margin:2px 0 4px; }
    .price { font-size:21px; }
    .time-chip { padding:3px 9px; border-radius:999px; background:var(--surface-alt);
      color:var(--muted); font-size:14px; font-weight:600; }
    .bookbtn { margin-top:auto; align-self:flex-start; padding:9px 20px; font-size:15px; }
    @media (max-width:767px) {
      .compact-grid { gap:10px; } .service-card { border-radius:17px; }
      .pad { padding:14px; gap:7px; } .pad h3 { font-size:19px; }
      .service-desc { font-size:15px; line-height:1.45; }
      .price { font-size:18px; } .time-chip { font-size:12.5px; padding:3px 8px; }
      .pic-chip { top:8px; left:8px; padding:4px 9px; font-size:12px; }
      .popular-chip { left:auto; right:8px; }
      .bookbtn { align-self:stretch; text-align:center; padding:8px 12px; font-size:14.5px; }
    }
    @media (prefers-reduced-motion:reduce) {
      .service-card { transition:none; } .service-card:hover { transform:none; }
    }
  `],
})
export class ServicesComponent {
  categories = CATEGORIES;
  query = '';
  querySig = signal('');
  cat = signal<'All' | Category>('All');
  filtered = computed(() => {
    const q = this.querySig().trim().toLowerCase();
    return this.store.services().filter((s) => s.active &&
      (this.cat() === 'All' || s.category === this.cat()) &&
      (!q || `${s.name} ${s.description} ${s.category}`.toLowerCase().includes(q)));
  });
  constructor(public store: StoreService, route: ActivatedRoute) {
    const c = route.snapshot.queryParamMap.get('category');
    if (c && (CATEGORIES as string[]).includes(c)) this.cat.set(c as Category);
  }
}
