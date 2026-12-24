import { Component } from '@angular/core';
import { Router, RouterLink, RouterLinkActive, RouterOutlet } from '@angular/router';
import { AuthService } from '../../core/auth.service';
import { StoreService } from '../../core/store.service';
import { ThemeService } from '../../core/theme.service';

@Component({
  selector: 'app-dashboard', standalone: true,
  imports: [RouterOutlet, RouterLink, RouterLinkActive],
  template: `
    <section class="wrap layout">
      <aside class="card">
        <p class="eyebrow">Owner dashboard</p>
        <h2>{{ store.settings().name }} — owner dashboard</h2><p class='muted'>New bookings appear here by themselves. A booked time is disabled for other customers until you cancel it or finish and release it.</p>
        <p><span class="badge" [class.open]="store.apiOnline()" [class.closed]="!store.apiOnline()">
          {{ store.apiOnline() ? 'API connected' : 'API offline' }}</span></p>
        <nav>
          <a routerLink="bookings" routerLinkActive="on">Bookings</a>
          <a routerLink="services" routerLinkActive="on">Services & prices</a>
          <a routerLink="workers" routerLinkActive="on">Workers</a>
          <a routerLink="branches" routerLinkActive="on">Branches</a>
          <a routerLink="finance" routerLinkActive="on">Income &amp; expenses</a>
          <a routerLink="worker-ratings" routerLinkActive="on">Worker ratings</a>
          <a routerLink="gallery" routerLinkActive="on">Gallery pictures</a>
          <a routerLink="content" routerLinkActive="on">Website content</a>
          <a routerLink="settings" routerLinkActive="on">Salon settings</a>
          <a routerLink="theme" routerLinkActive="on">Website colors</a>
        </nav>
        <p class="row">
          <a class="btn small ghost" routerLink="/home">View website</a>
          <button type="button" class="btn small ghost" (click)="theme.toggleMode()" [attr.aria-pressed]="theme.mode()==='dark'">{{ theme.mode()==='dark' ? '☀ Light mode' : '☾ Dark mode' }}</button>
          <button class="btn small danger" (click)="logout()">Log out</button>
        </p>
      </aside>
      <div class="main"><router-outlet /></div>
    </section>`,
  styles: [`
    .layout { display: grid; grid-template-columns: 260px 1fr; gap: 24px;
      padding-top: 32px; align-items: start; }
    aside { position: sticky; top: 92px; }
    nav { display: grid; gap: 6px; margin: 18px 0; }
    nav a { padding: 10px 14px; border-radius: 12px; text-decoration: none;
      color: var(--text); font-weight: 600; }
    nav a.on { background: var(--primary); color: var(--primary-text); }
    .main { min-width: 0; }
    @media (max-width: 860px) { .layout { grid-template-columns: 1fr; }
      aside { position: static; } nav { grid-template-columns: repeat(auto-fit, minmax(120px, 1fr)); } }
  @media(max-width:767px){.layout{gap:14px;padding-top:14px;padding-bottom:20px}aside{padding:14px;border-radius:18px}nav{display:flex!important;overflow-x:auto;gap:8px;padding-bottom:4px;-webkit-overflow-scrolling:touch}nav a,nav button{flex:0 0 auto;min-height:44px;display:flex;align-items:center}main{min-width:0}}`],
})
export class DashboardComponent {
  constructor(public store: StoreService, public theme: ThemeService, private auth: AuthService, private router: Router) {}
  logout(): void { this.auth.logout(); void this.router.navigate(['/']); }
}
