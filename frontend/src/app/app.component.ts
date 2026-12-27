import { Component, OnInit, effect, signal } from '@angular/core';
import { NavigationEnd, Router, RouterLink, RouterOutlet } from '@angular/router';
import { filter } from 'rxjs';
import { StoreService } from './core/store.service';
import { ThemeService } from './core/theme.service';
import { ScrollRevealService } from './core/scroll-reveal.service';
@Component({selector:'app-root',standalone:true,imports:[RouterOutlet,RouterLink],template:`
@if(!isOwner() && store.publicState()!=='ready'){
<section class="loadscreen" aria-live="polite">
  <div class="loadcard">
    <p class="loadbrand">{{store.settings().name}}</p>
    @if(store.publicState()==='loading'){
      <div class="spinner" aria-hidden="true"></div>
      <p>Loading…</p>
      <p class="muted">Please wait a moment.</p>
    } @else {
      <p>{{store.publicLoadError()}}</p>
      <p class="row load-actions">
        <button type="button" class="btn" (click)="store.retryPublicLoad()">Try again</button>
        <a class="btn ghost" routerLink="/owner/login">Owner login</a>
      </p>
    }
  </div>
</section>
} @else {
@if(!isEntry()){
<div class="topstrip"><div class="wrap strip">
<span><i [class.open]="store.isOpenNow()"></i>{{store.openLabel()}}</span>
<span class="centre">{{store.content().topStripText}}</span>
@if(store.settings().phone){<a [href]="telHref()">Call {{store.settings().phone}}</a>}</div></div>
<header><div class="wrap bar">
<a class="brand" routerLink="/home"><span class="logo">{{store.content().headerBrand}}</span><small>{{store.content().headerSubtitle}}</small></a>
<nav class="desktop"><a routerLink="/home" fragment="services">{{store.content().navServices}}</a><a routerLink="/home" fragment="gallery">{{store.content().navGallery}}</a><a routerLink="/home" fragment="prices">{{store.content().navPrices}}</a><a routerLink="/home" fragment="team">{{store.content().navTeam}}</a><a routerLink="/home" fragment="reviews">{{store.content().navReviews}}</a><a routerLink="/home" fragment="visit">{{store.content().navVisit}}</a></nav>
<div class="row actions"><button type="button" class="btn ghost small modebtn" (click)="theme.toggleMode()" [attr.aria-pressed]="theme.mode()==='dark'" [attr.aria-label]="theme.mode()==='dark'?'Switch to light mode':'Switch to dark mode'">{{theme.mode()==='dark'?'☀ Light':'☾ Dark'}}</button><a class="btn ghost small" routerLink="/owner/login">{{store.content().ownerButton}}</a><a class="btn small" routerLink="/home" fragment="book">{{store.content().bookButton}}</a><button class="burger" (click)="menu.set(!menu())">{{menu()?'✕':'☰'}}</button></div>
</div>@if(menu()){<nav class="mobile wrap"><a routerLink="/home" fragment="services" (click)="menu.set(false)">{{store.content().navServices}}</a><a routerLink="/home" fragment="gallery" (click)="menu.set(false)">{{store.content().navGallery}}</a><a routerLink="/home" fragment="prices" (click)="menu.set(false)">{{store.content().navPrices}}</a><a routerLink="/home" fragment="team" (click)="menu.set(false)">{{store.content().navTeam}}</a><a routerLink="/home" fragment="reviews" (click)="menu.set(false)">{{store.content().navReviews}}</a><a routerLink="/home" fragment="visit" (click)="menu.set(false)">{{store.content().navVisit}}</a><a routerLink="/owner/login" (click)="menu.set(false)">{{store.content().ownerButton}}</a></nav>}
</header>}<main id="top"><router-outlet/></main>
@if(!isEntry()){<footer><div class="wrap foot"><div><strong class="serif big">{{store.content().footerTitle}}</strong><p class="muted">{{store.content().footerText}}</p></div>
<div><p>{{store.content().footerLine}}@if(store.settings().phone){ · {{store.settings().phone}}}</p><p><a routerLink="/owner/login">{{store.content().footerOwnerButton}}</a></p></div></div></footer>
<div class="mobilebar">@if(store.settings().phone){<a class="btn ghost" [href]="telHref()">{{store.content().mobileCallButton}}</a>}<a class="btn" routerLink="/home" fragment="book">{{store.content().mobileBookButton}}</a></div>}}`,
styles:[`
.loadscreen{min-height:100dvh;display:grid;place-items:center;padding:24px;background:var(--bg);color:var(--text);text-align:center}
.loadcard{max-width:420px;display:grid;justify-items:center;gap:10px}
.loadbrand{font-family:var(--font-entry-script);font-size:clamp(44px,9vw,68px);line-height:.95;color:var(--accent);margin:0}
.spinner{width:42px;height:42px;border-radius:50%;border:4px solid var(--border);border-top-color:var(--primary);animation:spin .9s linear infinite}
.load-actions{justify-content:center;flex-wrap:wrap}
@keyframes spin{to{transform:rotate(360deg)}}
@media(prefers-reduced-motion:reduce){.spinner{animation:none}}
.topstrip{background:var(--surface-alt);font-size:13px}.strip{display:flex;justify-content:space-between;gap:12px;flex-wrap:wrap;padding-top:7px;padding-bottom:7px}.strip>span{min-width:0;overflow-wrap:anywhere}.strip i{display:inline-block;width:9px;height:9px;border-radius:50%;background:#b3261e;margin-right:7px}.strip i.open{background:#1f7a3d}.strip a{color:var(--text);font-weight:600;text-decoration:none}
header{position:sticky;top:0;z-index:30;background:var(--bg);border-bottom:1px solid var(--border)}
.bar{display:flex;justify-content:space-between;align-items:center;gap:16px;padding-top:12px;padding-bottom:12px}.brand{text-decoration:none;color:var(--accent);line-height:1}.logo{font-family:var(--font-entry-script);font-size:44px;font-weight:400;line-height:.85}.brand small{display:block;letter-spacing:.12em;font-size:10px;color:var(--muted);font-weight:700}
nav.desktop{display:none;gap:22px}nav.desktop a{color:var(--text);text-decoration:none;font-weight:600}.burger{display:none;background:none;border:0;font-size:24px;color:var(--text);cursor:pointer}.mobile{display:grid;gap:12px;padding-top:12px;padding-bottom:16px}.mobile a{color:var(--text);font-weight:600;text-decoration:none}
footer{background:var(--surface-alt);border-top:1px solid var(--border);margin-top:20px}.foot{display:flex;justify-content:space-between;gap:24px;flex-wrap:wrap;padding-top:32px;padding-bottom:32px}.big{font-size:26px}.mobilebar{display:none}
@media(min-width:1024px){nav.desktop{display:flex}}@media(max-width:767px){.strip{font-size:12px}.strip a{white-space:nowrap}.bar{flex-wrap:nowrap;gap:8px;padding-top:9px;padding-bottom:9px}.brand{flex:1 1 auto;min-width:0;overflow:hidden}.logo{display:block;font-size:clamp(30px,10vw,38px);white-space:normal;overflow:hidden}.brand small{font-size:9px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}.burger{display:grid;place-items:center;flex:0 0 44px;width:44px;height:44px;min-width:44px;min-height:44px;padding:0;border:1px solid var(--border);border-radius:50%;background:var(--surface-alt);color:var(--accent);font-size:20px;line-height:1}.mobile a{min-height:44px;display:flex;align-items:center}.foot{flex-direction:column;gap:14px}.mobilebar{padding-bottom:calc(10px + env(safe-area-inset-bottom))}.mobilebar .btn{min-height:48px}.centre{display:none}.actions{flex:0 0 auto;flex-wrap:nowrap;gap:6px}.actions>a.btn{display:none}.actions .modebtn{position:relative;flex:0 0 44px;width:44px;height:44px;min-height:44px;padding:0;overflow:hidden;border:1px solid var(--border);border-radius:50%;background:var(--surface-alt);color:var(--accent);font-size:0;line-height:0}.actions .modebtn::before{content:'☾';position:absolute;inset:0;display:grid;place-items:center;font-size:20px;line-height:1}.actions .modebtn[aria-pressed='true']::before{content:'☀'}.mobilebar{display:grid;grid-template-columns:1fr 1fr;gap:10px;position:fixed;left:0;right:0;bottom:0;z-index:40;background:var(--bg);border-top:1px solid var(--border);padding:10px 16px}}`]})
export class AppComponent implements OnInit{menu=signal(false);isEntry=signal(typeof location!=='undefined'&&(location.pathname==='/'||location.pathname===''));isOwner=signal(typeof location!=='undefined'&&location.pathname.startsWith('/owner'));constructor(public store:StoreService,public theme:ThemeService,private reveal:ScrollRevealService,router:Router){effect(()=>{const name=this.store.settings().name?.trim();if(name)document.title=name;});router.events.pipe(filter(e=>e instanceof NavigationEnd)).subscribe(e=>{const url=(e as NavigationEnd).urlAfterRedirects.split(/[?#]/)[0];this.isEntry.set(url==='/'||url==='');this.isOwner.set(url.startsWith('/owner'));this.menu.set(false);if(!url.startsWith('/owner'))void this.store.refreshSettings();const name=this.store.settings().name?.trim();if(name)setTimeout(()=>document.title=name);});}telHref():string{const digits=(this.store.settings().phone||'').replace(/[^\d+]/g,'');return 'tel:'+(digits.startsWith('0')?'+251'+digits.slice(1):digits);}ngOnInit():void{this.theme.init();this.reveal.init();void this.store.init();window.addEventListener('focus',()=>void this.store.refreshSettings());document.addEventListener('visibilitychange',()=>{if(document.visibilityState==='visible')void this.store.refreshSettings();});}}
