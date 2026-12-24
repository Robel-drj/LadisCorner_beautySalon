import { Component, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import { StoreService } from '../../core/store.service';
import { parsePictureFrame, resolvePictureSrc } from '../../shared/picture.component';

/**
 * Elegant entry ("getting") page shown first at the root route, in the
 * style Robel asked for: full-screen photo, salon name in large letters,
 * themed Book now, outline Visit site / View services. Colors come from the
 * owner's Website colors theme variables (same as the main page), with the
 * photo overlay tinted from the owner's background so text stays readable
 * for light and dark presets/custom colors; visitor dark mode applies its
 * own dark palette through the same variables. It uses the owner's
 * own salon name, tagline, phone and main hero photo (Website content /
 * Salon settings), so owner edits reflect here automatically.
 * Fresh direct links (/home, /booking, /owner/login, /owner) bypass it;
 * reloading a public page returns here (reload-to-entry.guard.ts), while
 * owner pages are never trapped. Typography: Robel's chosen Pinyon
 * Script ONLY for the big salon-name title (set large because Pinyon is
 * delicate); top brand keeps the elegant entry serif and the welcome
 * eyebrow, tagline, buttons and menu keep readable Jost.
 */
@Component({
  selector: 'app-entry',
  standalone: true,
  imports: [RouterLink],
  template: `
  <section class="entry">
    @if (photo()) {
      <img class="bg" [src]="photo()" [alt]="store.settings().name"
           [style.object-position]="photoPosition()" [style.transform]="photoTransform()"
           [style.transform-origin]="photoPosition()">
    }
    <div class="shade"></div>

    <header class="topbar">
      <button type="button" class="iconbtn" (click)="menu.set(!menu())"
              [attr.aria-expanded]="menu()" aria-label="Open menu">{{ menu() ? '✕' : '☰' }}</button>
      <a class="brand" routerLink="/home">
        <span class="brandname">{{ store.content().headerBrand }}</span>
        <small>{{ store.content().headerSubtitle }}</small>
      </a>
      @if (store.settings().phone) {
        <a class="iconbtn phone" [href]="telHref()" [attr.aria-label]="'Call ' + store.settings().phone">✆</a>
      } @else { <span class="iconbtn" aria-hidden="true"></span> }
    </header>

    @if (menu()) {
      <nav class="menu" (click)="menu.set(false)">
        <a routerLink="/home">Visit site</a>
        <a routerLink="/home" fragment="services">{{ store.content().navServices }}</a>
        <a routerLink="/home" fragment="gallery">{{ store.content().navGallery }}</a>
        <a routerLink="/home" fragment="prices">{{ store.content().navPrices }}</a>
        <a routerLink="/home" fragment="team">{{ store.content().navTeam }}</a>
        <a routerLink="/home" fragment="reviews">{{ store.content().navReviews }}</a>
        <a routerLink="/home" fragment="visit">{{ store.content().navVisit }}</a>
        <a routerLink="/booking">Book now</a>
      </nav>
    }

    <div class="centre">
      @if (store.content().heroEyebrow) { <p class="eyebrow">{{ store.content().heroEyebrow }}</p> }
      <h1>{{ store.settings().name }}</h1>
      @if (store.settings().tagline) { <p class="tagline">{{ store.settings().tagline }}</p> }
      <p class="openline"><i [class.open]="store.isOpenNow()"></i>{{ store.openLabel() }}@if (store.settings().address) { · {{ store.settings().address.split('\n')[0] }} }</p>
      <div class="actions">
        <a class="gold" routerLink="/booking">Book now</a>
        <a class="outline" routerLink="/home">Visit site</a>
        <a class="outline" routerLink="/home" fragment="services">View services</a>
      </div>
      <a class="smalllink" routerLink="/home" fragment="reviews">What our clients say</a>
    </div>
  </section>`,
  styles: [`
    :host { display: block; }
    .entry {
      position: fixed; inset: 0; z-index: 60; overflow-y: auto;
      display: flex; flex-direction: column;
      background: var(--bg); color: var(--text);
      transition: background .3s ease, color .3s ease;
      font-family: var(--font-entry-sans);
    }
    .bg {
      position: fixed; inset: 0;
      width: 100%; height: 100%;
      /* Cover 100% of the screen with no side gaps and no blur. */
      object-fit: cover;
    }
    .shade {
      position: fixed; inset: 0; pointer-events: none;
      /* Overlay tint = owner's background color, so the landing page
         changes color together with the main page. Text uses --text,
         which the owner theme keeps readable against --bg. */
      background: linear-gradient(180deg,
                  color-mix(in srgb, var(--bg) 70%, transparent) 0%,
                  color-mix(in srgb, var(--bg) 58%, transparent) 34%,
                  color-mix(in srgb, var(--bg) 78%, transparent) 68%,
                  color-mix(in srgb, var(--bg) 90%, transparent) 100%);
      transition: background .3s ease;
    }
    .topbar {
      position: relative; z-index: 3;
      display: flex; align-items: center; justify-content: space-between;
      padding: calc(14px + env(safe-area-inset-top)) clamp(18px, 4vw, 44px) 10px;
    }
    .iconbtn {
      width: 48px; height: 48px; display: grid; place-items: center;
      background: color-mix(in srgb, var(--bg) 55%, transparent); border: 0; border-radius: 50%;
      color: var(--text); font-size: 27px;
      transition: background .2s ease, color .2s ease;
      cursor: pointer; text-decoration: none; line-height: 1;
    }
    .phone { font-size: 25px; }
    .iconbtn:hover, .iconbtn:focus-visible { color: var(--primary); background: color-mix(in srgb, var(--surface-alt) 75%, transparent); }
    .brand { text-align: center; text-decoration: none; color: var(--accent); line-height: 1.05;
      /* Top label only: sit a little lower; icons/centre do not move. */
      transform: translateY(9px);
      text-shadow: 0 1px 14px color-mix(in srgb, var(--bg) 85%, transparent); }
    .brandname {
      font-family: var(--font-entry-serif); font-size: clamp(26px, 4vw, 38px);
      font-weight: 600; letter-spacing: .05em; word-spacing: .02em; line-height: 1.05;
      text-transform: uppercase;
    }
    .brand small {
      display: block; margin-top: 3px; color: var(--muted);
      font-size: 10px; font-weight: 500; letter-spacing: .14em; word-spacing: .02em; text-transform: uppercase;
    }
    .menu {
      position: relative; z-index: 3; margin: 6px clamp(18px, 4vw, 44px) 0;
      display: grid; gap: 2px; padding: 12px;
      background: color-mix(in srgb, var(--surface) 94%, transparent);
      border: 1px solid var(--border);
      border-radius: 18px; box-shadow: 0 18px 44px rgba(0,0,0,.22);
    }
    .menu a {
      color: var(--text); text-decoration: none; font-weight: 500; font-size: 15px;
      letter-spacing: .08em; word-spacing: .02em; text-transform: uppercase;
      padding: 10px 14px; border-radius: 12px; min-height: 48px;
      display: flex; align-items: center;
    }
    .menu a:hover, .menu a:focus-visible { background: var(--surface-alt); color: var(--primary); }
    .centre {
      position: relative; z-index: 2; text-align: center;
      flex: 1; width: 100%; max-width: 980px; margin: 0 auto;
      display: flex; flex-direction: column; align-items: center; justify-content: center;
      padding: 12px 22px calc(24px + env(safe-area-inset-bottom));
    }
    .eyebrow {
      margin: 0 0 8px; color: var(--accent); font-family: var(--font-entry-sans);
      font-weight: 500; font-size: clamp(13px, 2vw, 15px); line-height: 1.4;
      text-shadow: 0 1px 12px color-mix(in srgb, var(--bg) 85%, transparent);
      letter-spacing: .12em; word-spacing: .02em; text-transform: uppercase;
    }
    h1 {
      margin: 0; padding: 0 .08em; color: var(--text);
      font-family: var(--font-entry-script); font-weight: 400;
      font-size: clamp(64px, 13vw, 138px); line-height: .95;
      letter-spacing: 0; word-spacing: .02em;
      text-shadow: 0 3px 26px color-mix(in srgb, var(--bg) 88%, transparent);
    }
    .tagline {
      margin: 16px auto 0; max-width: 640px; color: color-mix(in srgb, var(--text) 94%, transparent);
      text-shadow: 0 1px 12px color-mix(in srgb, var(--bg) 85%, transparent);
      font-size: clamp(14px, 2.4vw, 19px); font-weight: 500;
      letter-spacing: .10em; word-spacing: .02em; text-transform: uppercase; line-height: 1.5;
    }
    .openline { margin: 12px 0 0; color: var(--muted);
      text-shadow: 0 1px 10px color-mix(in srgb, var(--bg) 85%, transparent); font-size: 13px; font-weight: 500; letter-spacing: .06em; word-spacing: .02em; text-transform: uppercase; }
    .openline i {
      display: inline-block; width: 9px; height: 9px; border-radius: 50%;
      background: #d93a2b; margin-right: 8px;
      box-shadow: 0 0 0 2px color-mix(in srgb, var(--bg) 80%, transparent);
    }
    .openline i.open { background: #1d9e4b; }
    .actions {
      display: grid; gap: 10px; justify-items: center;
      margin-top: 20px;
    }
    .gold, .outline {
      width: min(340px, 88vw); min-height: 58px;
      display: inline-flex; align-items: center; justify-content: center;
      padding: 15px 30px; text-decoration: none; text-align: center;
      font-weight: 500; letter-spacing: .12em; word-spacing: .02em; text-transform: uppercase; font-size: 14px;
      transition: transform .18s ease, background .18s ease, color .18s ease;
    }
    .gold { background: var(--primary); color: var(--primary-text); border: 1px solid var(--primary);
      box-shadow: 0 10px 26px color-mix(in srgb, var(--primary) 38%, transparent); }
    .gold:hover, .gold:focus-visible { filter: brightness(1.1); transform: translateY(-1px); }
    .outline { background: color-mix(in srgb, var(--bg) 55%, transparent); color: var(--text);
      border: 1px solid color-mix(in srgb, var(--text) 72%, transparent); }
    .outline:hover, .outline:focus-visible { background: color-mix(in srgb, var(--primary) 16%, transparent);
      border-color: var(--primary); color: var(--primary); transform: translateY(-1px); }
    .smalllink {
      display: inline-block; margin-top: 14px; color: var(--text);
      text-shadow: 0 1px 10px color-mix(in srgb, var(--bg) 85%, transparent); font-size: 16px; font-weight: 400; letter-spacing: .02em;
      text-decoration: underline; text-underline-offset: 5px; padding: 10px;
    }
    .smalllink:hover, .smalllink:focus-visible { color: var(--primary); }
    @media (min-width: 900px) {
      .actions { grid-template-columns: repeat(3, minmax(0, 280px)); justify-content: center; }
      .gold, .outline { width: 100%; }
      .menu { max-width: 420px; }
    }
    @media (max-width: 520px) {
      .centre { padding-top: 8px; }
      .tagline { letter-spacing: .08em; }
      .gold, .outline { letter-spacing: .10em; }
    }
    @media (prefers-reduced-motion: reduce) {
      .gold, .outline { transition: none; }
    }
  `],
})
export class EntryComponent {
  menu = signal(false);
  constructor(public store: StoreService) {}

  private heroUrl(): string {
    return this.store.settings().heroImageUrl || '';
  }
  photo(): string { return resolvePictureSrc(this.heroUrl()); }
  photoPosition(): string {
    const f = parsePictureFrame(this.heroUrl());
    if (!f) return '50% 28%';
    // Landing only: a larger object-position y moves the crop window
    // down the photo, so her face sits a little upper on screen.
    // Small shift only; keep owner's horizontal focus and never move
    // framing back down.
    const y = Math.max(f.y, Math.min(0.38, f.y + 0.10));
    return `${f.x * 100}% ${y * 100}%`;
  }
  photoTransform(): string {
    const f = parsePictureFrame(this.heroUrl());
    return f && f.zoom > 1 ? `scale(${f.zoom})` : 'none';
  }
  telHref(): string {
    const digits = (this.store.settings().phone || '').replace(/[^\d+]/g, '');
    return 'tel:' + (digits.startsWith('0') ? '+251' + digits.slice(1) : digits);
  }
}
