import { Component, computed, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { StoreService } from '../../core/store.service';
import { Branch, CATEGORIES, Category, GalleryItem, Worker } from '../../core/models';
import { DomSanitizer, SafeResourceUrl } from '@angular/platform-browser';
import { PictureComponent } from '../../shared/picture.component';
import { BookingComponent } from '../booking/booking.component';
import { RateWorkerComponent } from '../rate-worker/rate-worker.component';
@Component({selector:'app-home',standalone:true,imports:[FormsModule,PictureComponent,BookingComponent,RateWorkerComponent],template:`
<section class="hero wrap"><div>
@if(c().heroEyebrow){<p class="eyebrow">{{c().heroEyebrow}}</p>}
@if(c().heroTitle){<h1>{{c().heroTitle}}</h1>}
@if(c().heroText){<p class="muted lead">{{c().heroText}}</p>}
<p class="row"><a class="btn" href="#book">{{c().heroPrimaryButton}}</a><a class="btn ghost" href="#services">{{c().heroSecondaryButton}}</a></p>
@if(visibleStats().length){<div class="stats">@for(st of visibleStats();track $index){<div><strong>{{st.value}}</strong><span>{{st.label}}</span></div>}</div>}
</div><figure class="herofig"><app-picture [src]="store.settings().heroImageUrl || ''" [alt]="store.settings().name" size="hero" focus="person"/>
@if(c().heroCaptionTitle || c().heroCaptionText){<figcaption>@if(c().heroCaptionTitle){<strong>{{c().heroCaptionTitle}}</strong><br>}{{c().heroCaptionText}}</figcaption>}</figure></section>

<section class="wrap doors">
@for(d of doors();track d.name){<button class="door" [class.wide]="d.name==='Nails'" (click)="chooseCat(d.name)"><app-picture [src]="d.img" [alt]="d.name" size="door" [focus]="d.name==='Nails' ? 'nails' : 'person'"/><span class="doorlabel"><strong>{{d.label}}</strong><small>{{d.text}} →</small></span></button>}
</section>

<section id="services" class="block wrap"><h2>{{c().servicesHeading}}</h2>
<p class="muted">{{c().servicesText}}</p>
<div class="tools"><div class="row">@for(c of filters;track c){<button class="chip" [class.on]="cat()===c" (click)="cat.set(c)">{{c}}</button>}</div>
<input type="search" [placeholder]="c().servicesSearchPlaceholder" [(ngModel)]="query" (ngModelChange)="querySig.set($event)"></div>
@if(filtered().length===0){<p class="card">{{c().servicesEmptyText}}</p>}
<div class="grid compact-grid">@for(s of filtered();track s.id){<article class="card service">
<div class="pic"><app-picture [src]="s.imageUrl" [alt]="s.name" size="service" [focus]="s.category==='Nails' ? 'nails' : 'person'"/><span class="pic-chip">{{s.category}}</span>@if(s.popular){<span class="pic-chip popular-chip">Popular</span>}</div>
<div class="pad"><h3>{{s.name}}</h3><p class="muted service-desc">{{s.description}}</p>
<p class="row between price-row"><span class="price">{{s.price.toLocaleString()}} birr</span><span class="time-chip">about {{duration(s.durationMin)}}</span></p>
<button class="btn small bookbtn" (click)="bookService(s.id)">Book</button></div></article>}</div></section>

@if(c().bridalTitle || c().bridalText || c().bridalImageUrl){<section class="wrap"><div class="bridal"><div class="bridalpic"><app-picture [src]="c().bridalImageUrl" alt="" size="wide" focus="person"/></div>
<div class="bridaltext"><p class="eyebrow">{{c().bridalEyebrow}}</p><h2>{{c().bridalTitle}}</h2>
<p style="white-space:pre-line">{{c().bridalText}}</p>
<button class="btn" (click)="bookServiceByName('Bride\\'s full package')">{{c().bridalButton}}</button>
@if(c().bridalNote){<p class="muted">{{c().bridalNote}}</p>}</div></div></section>}

<section id="gallery" class="block wrap"><h2>{{c().galleryHeading}}</h2><p class="muted">{{c().galleryText}}</p>
<div class="row filter-row">@for(c of filters;track c){<button class="chip" [class.on]="gcat()===c" (click)="gcat.set(c)">{{c}}</button>}</div>
@if(gfiltered().length===0){<p class="card">{{c().galleryEmptyText}}</p>}
<div class="grid compact-grid">@for(g of gfiltered();track g.id;let i=$index){<figure class="gfig" (click)="lightbox.set(i)"><div class="pic"><app-picture [src]="g.imageUrl" [alt]="g.title" size="gallery" [focus]="g.category==='Nails' ? 'nails' : 'person'"/><span class="pic-chip view-chip">View</span></div><figcaption><span class="gtitle"><strong>{{g.title}}</strong><span class="badge">{{g.category}}</span></span>@if(g.caption){<span class="gcaption">{{g.caption}}</span>}</figcaption></figure>}</div></section>
@if(lightbox()!==null){<div class="lightbox" (click)="lightbox.set(null)"><div class="lb" (click)="$event.stopPropagation()"><div class="row between"><strong>{{gfiltered()[lightbox()!].title}}</strong><button class="chip" (click)="lightbox.set(null)">✕ Close</button></div>
<img [src]="gfiltered()[lightbox()!].imageUrl.split('#')[0]" [alt]="gfiltered()[lightbox()!].title">
<div class="row between"><button class="chip" (click)="step(-1)">← Prev</button><button class="chip" (click)="step(1)">Next →</button></div></div></div>}

<section id="prices" class="wrap"><div class="pricelist"><h2>{{c().priceHeading}}</h2><p class="muted">{{c().priceText}}</p>
<div class="pricegrid">@for(c of categories;track c){<div><h3 class="accent">{{c}}</h3>@for(s of byCat(c);track s.id){<p class="prow"><span>{{s.name}}</span><strong>{{s.price.toLocaleString()}} birr</strong></p>}</div>}</div></div></section>

<section id="team" class="block wrap"><h2>{{c().teamHeading}}</h2><p class="muted">{{c().teamText}}</p>
<div class="row filter-row" role="group" aria-label="Filter team by branch"><button class="chip" [class.on]="!teamBranch()" (click)="teamBranch.set('')">All branches</button>@for(br of store.activeBranches();track br.id){<button class="chip" [class.on]="teamBranch()===br.id" (click)="teamBranch.set(br.id)">{{br.name}}</button>}</div>
<div class="grid team-grid">@for(w of teamWorkers();track w.id){<article class="card service worker"><div class="pic"><app-picture [src]="w.imageUrl" [alt]="w.name" size="team" focus="person"/></div>
<div class="pad"><h3>{{w.name}}</h3><p class="accent"><strong>{{w.role}}</strong></p>@if(store.workerBranchLabel(w)){<p><span class="badge">{{store.workerBranchLabel(w)}}</span></p>}<p class="worker-rating">{{ratingText(w)}}</p><p class="muted worker-bio">{{w.bio}}</p><p class="muted worker-days">In the salon: {{days(w.days)}} · {{store.workerHoursDisplay(w)}}</p>
<button class="btn ghost small" (click)="bookWorker(w)">{{c().teamBookPrefix}} {{w.name}}</button></div></article>}</div>
@if(teamWorkers().length===0){<p class="card">No workers are listed at this branch yet.</p>}
@if(c().smallTitle || c().smallText || c().smallImageUrl){<div class="smallplace"><div class="pic"><app-picture [src]="c().smallImageUrl" alt="" size="wide" focus="person"/></div>
<div>@if(c().smallTitle){<h2>{{c().smallTitle}}</h2>}@if(c().smallText){<p>{{c().smallText}}</p>}</div></div>}

@if(store.reviews().length){<section id="reviews" class="wrap"><h2>{{c().reviewsHeading}}</h2><div class="card review"><p class="stars">★★★★★</p>
<p class="quote">“{{currentReview()?.text}}”</p>
<p><strong>{{currentReview()?.name}}</strong>@if(currentReview()?.area){ · {{currentReview()?.area}}}@if(currentReview()?.service){ · {{currentReview()?.service}}}</p>
<div class="row"><button class="chip" (click)="reviewStep(-1)">← Prev</button><span>{{reviewIdx()+1}} of {{store.reviews().length}}</span><button class="chip" (click)="reviewStep(1)">Next →</button></div></div></section>}

<app-booking id="book"/>

<app-rate-worker/>

<section id="visit" class="block wrap"><h2>{{c().visitHeading}}</h2>
@if(store.activeBranches().length>1){<p class="muted">We have {{store.activeBranches().length}} branches — choose the one nearest you.</p>}
@else if(store.activeBranches().length===0){<p class="muted">Branch details will appear here soon.</p>}
<div class="branch-cards">@for(br of store.activeBranches();track br.id){<article class="card branch-card">
<h3>{{br.name}}</h3>
@if(br.location){<p class="branch-loc">{{br.location}}</p>}
@if(br.phone){<p>Phone / WhatsApp: <a [href]="'tel:'+telHref(br.phone)">{{br.phone}}</a></p>}
<p class="muted branch-hours">{{store.branchHoursDisplay(br)}}</p>
@if(br.mapUrl || br.mapQuery || br.location){<iframe class="branch-map" [src]="mapEmbed(br)" [title]="'Map to '+br.name" loading="lazy" referrerpolicy="no-referrer-when-downgrade" allowfullscreen></iframe>}
<p class="row branch-actions">@if(br.mapUrl || br.mapQuery || br.location){<a class="btn small" [href]="store.branchMapOpenUrl(br)" target="_blank" rel="noopener">Open in Google Maps</a>}<button class="btn ghost small" (click)="bookBranch(br.id)">Book at this branch</button></p>
</article>}</div>
<div class="two visit-grid"><div><p><strong>{{store.settings().name}}</strong>@if(store.settings().address){<br><span style="white-space:pre-line">{{store.settings().address}}</span>}</p>
@if(store.settings().phone){<p>Phone / WhatsApp: <a [href]="'tel:'+telHref(store.settings().phone)">{{store.settings().phone}}</a></p>}
@if(store.settings().telegram){<p>Telegram: {{store.settings().telegram}}</p>}
<h3>{{c().hoursHeading}}</h3><p class="prow"><span>{{c().weekdayHoursLabel}}</span><strong>{{c().weekdayHours}}</strong></p><p class="prow"><span>{{c().sundayHoursLabel}}</span><strong>{{c().sundayHours}}</strong></p>
@if(c().hoursNote){<p class="muted">{{c().hoursNote}}</p>}</div>
@if(c().faqs.length){<div><h2>{{c().questionsHeading}}</h2>@for(f of c().faqs;track $index){<details class="card faq"><summary>{{f.question}}</summary><p class="muted">{{f.answer}}</p></details>}</div>}</div></section>`,
styles:[`
.hero{display:grid;gap:32px;align-items:center;padding-top:24px;padding-bottom:32px}h1{font-size:clamp(38px,4.6vw,56px);font-weight:600}.lead{font-size:18px}.stats{display:grid;grid-template-columns:repeat(3,1fr);gap:16px;margin-top:28px}.stats strong{display:block;font-family:var(--font-heading);font-size:29px;color:var(--accent)}.stats span{color:var(--muted);font-size:14px}
.herofig{margin:0 auto;position:relative;width:100%;max-width:500px}.herofig ::ng-deep .frame{border-radius:160px 160px 24px 24px;background:var(--surface-alt)}.herofig figcaption{position:absolute;left:16px;bottom:16px;max-width:calc(100% - 32px);box-sizing:border-box;background:color-mix(in srgb,var(--surface) 95%,transparent);border-radius:16px;padding:12px 16px;box-shadow:0 8px 24px rgba(0,0,0,.18)}
.doors{display:grid;grid-template-columns:1fr 1fr;gap:12px}.door{position:relative;border:0;padding:0;background:none;cursor:pointer;text-align:left}.door.wide{grid-column:span 2}.door.wide ::ng-deep .frame{height:190px}.door ::ng-deep .frame{border-radius:24px}.doorlabel{position:absolute;left:0;right:0;bottom:0;padding:36px 16px 14px;color:#fff;background:linear-gradient(transparent,rgba(0,0,0,.55));border-radius:0 0 24px 24px}.doorlabel strong{font-family:var(--font-heading);font-size:24px;display:block}.doorlabel small{font-size:14px}
.tools{display:flex;justify-content:space-between;gap:16px;flex-wrap:wrap;margin:18px 0}.tools input{max-width:280px}.service{padding:0;overflow:hidden;display:flex;flex-direction:column}.service .pic ::ng-deep .frame{border-radius:0}.pad{padding:14px;flex:1;display:flex;flex-direction:column}.pad .bookbtn{margin-top:auto}.between{justify-content:space-between}.bookbtn{width:100%}
/* Compact Our services / Recent work pictures only: normal readable text,
   three columns on desktop, same page wrap/margins as other sections. */
.tools{margin-top:16px;margin-bottom:16px}
.filter-row{margin-top:14px;margin-bottom:16px}
.compact-grid{gap:20px;grid-template-columns:repeat(2,minmax(0,1fr))}
@media(min-width:1024px){.compact-grid{grid-template-columns:repeat(3,minmax(0,1fr))}}
.compact-grid .service,.compact-grid .gfig{border-radius:22px;box-shadow:0 8px 24px rgba(69,50,39,.08);transition:transform .25s ease,box-shadow .25s ease}
.compact-grid .service:hover,.compact-grid .gfig:hover{transform:translateY(-4px);box-shadow:0 16px 34px rgba(69,50,39,.15)}
.compact-grid>*:nth-child(4n+2){background:color-mix(in srgb,var(--surface-alt) 26%,var(--surface))}
.compact-grid>*:nth-child(4n+3){border-color:color-mix(in srgb,var(--accent) 38%,var(--border))}
.compact-grid .pic{position:relative;overflow:hidden}.compact-grid .pic ::ng-deep .frame{border-radius:0}
.pic-chip{position:absolute;top:12px;left:12px;z-index:2;padding:4px 11px;border-radius:999px;background:color-mix(in srgb,var(--surface) 94%,transparent);color:var(--text);border:1px solid color-mix(in srgb,var(--border) 80%,transparent);font-size:13px;font-weight:700;line-height:1.4;box-shadow:0 4px 14px rgba(0,0,0,.12)}
.popular-chip{left:auto;right:12px;background:var(--primary);color:var(--primary-text);border-color:transparent}
.view-chip{left:auto;right:12px;opacity:0;transform:translateY(-3px);transition:opacity .25s ease,transform .25s ease}
.gfig:hover .view-chip,.gfig:focus-within .view-chip{opacity:1;transform:none}
.compact-grid .pad{padding:18px;gap:9px}
.compact-grid .pad h3{font-size:23px;margin:0}
.service-desc{margin:0;font-size:16.5px;line-height:1.55;display:-webkit-box;-webkit-line-clamp:3;-webkit-box-orient:vertical;overflow:hidden}
.price-row{margin:2px 0 4px}
.compact-grid .price{font-size:21px}
.time-chip{padding:3px 9px;border-radius:999px;background:var(--surface-alt);color:var(--muted);font-size:14px;font-weight:600}
.compact-grid .bookbtn{padding:9px 20px;font-size:15px}
.gfig{background:var(--surface);border:1px solid var(--border);overflow:hidden}
.gfig figcaption{padding:16px 18px 18px}
.gtitle{display:flex;align-items:flex-start;justify-content:space-between;gap:10px}
.gtitle strong{font-family:var(--font-heading);font-size:21px;line-height:1.3}
.gcaption{display:block;margin-top:6px;color:var(--muted);font-size:16px;line-height:1.5;display:-webkit-box;-webkit-line-clamp:2;-webkit-box-orient:vertical;overflow:hidden}
@media(max-width:767px){.compact-grid{gap:10px}.compact-grid .service,.compact-grid .gfig{border-radius:17px}.compact-grid .pad{padding:14px;gap:7px}.compact-grid .pad h3{font-size:19px}.service-desc{font-size:15px;line-height:1.45}.compact-grid .price{font-size:18px}.time-chip{font-size:12.5px;padding:3px 8px}.pic-chip{top:8px;left:8px;padding:4px 9px;font-size:12px}.popular-chip,.view-chip{left:auto;right:8px}.gfig figcaption{padding:13px 14px 14px}.gtitle{display:block}.gtitle strong{font-size:18px}.gtitle .badge{margin-top:6px}.gcaption{font-size:14.5px}.compact-grid .bookbtn{padding:8px 12px;font-size:14.5px}}

/* Meet the girls: compact worker cards, same page margins */
.team-grid{gap:16px;grid-template-columns:repeat(2,minmax(0,1fr))}
@media(min-width:1024px){.team-grid{grid-template-columns:repeat(4,minmax(0,1fr))}}
.team-grid .worker{border-radius:20px;box-shadow:0 8px 24px rgba(69,50,39,.08)}
.team-grid .pad{padding:13px 14px 14px;gap:5px}
.team-grid .pad h3{font-size:20px;margin:0;line-height:1.25}
.team-grid .pad p{margin:0;font-size:15px;line-height:1.45}
.worker-bio{display:-webkit-box;-webkit-line-clamp:2;-webkit-box-orient:vertical;overflow:hidden}
.worker-days{font-size:14px}.worker-rating{color:var(--accent);font-weight:700}
.team-grid .btn{margin-top:8px;align-self:flex-start;padding:7px 14px;font-size:14.5px}
@media(max-width:767px){.team-grid{gap:10px}.team-grid .worker{border-radius:17px}.team-grid .pad{padding:11px 12px 12px}.team-grid .pad h3{font-size:17px}.team-grid .pad p{font-size:13.5px}.worker-days{font-size:12.5px}.team-grid .btn{padding:7px 11px;font-size:13.5px}}
@media(prefers-reduced-motion:reduce){.compact-grid .service,.compact-grid .gfig,.view-chip{transition:none}.compact-grid .service:hover,.compact-grid .gfig:hover{transform:none}}
.bridal{background:var(--surface-alt);border-radius:24px;overflow:hidden;display:grid}.bridalpic ::ng-deep .frame{border-radius:0}.bridaltext{padding:28px}
.gfig{margin:0;cursor:pointer}.lightbox{position:fixed;inset:0;background:rgba(0,0,0,.9);z-index:60;display:grid;place-items:center;padding:16px}.lb{max-width:768px;width:100%;color:#fff}.lb img{display:block;width:auto;max-width:100%;max-height:70vh;object-fit:contain;margin:12px auto}
.pricelist{background:var(--surface-alt);border-radius:24px;padding:24px}.pricegrid{display:grid;gap:24px}.accent{color:var(--accent)}.prow{display:flex;justify-content:space-between;gap:16px;align-items:flex-start}.prow strong{text-align:right;overflow-wrap:anywhere}.branch-hours{overflow-wrap:anywhere}.prow{border-bottom:1px solid var(--border);padding:8px 0;margin:0}
.smallplace{background:var(--surface-alt);border-radius:24px;overflow:hidden;display:grid;margin-top:24px}.smallplace>div:last-child{padding:28px}.smallplace{align-items:center}.smallplace .pic ::ng-deep .frame{border-radius:0}
.review{padding:32px}.stars{color:var(--accent);letter-spacing:.2em}.quote{font-family:var(--font-heading);font-style:italic;font-size:25px;line-height:1.4}
.branch-cards{display:grid;gap:20px;margin:20px 0 32px}@media(min-width:768px){.branch-cards{grid-template-columns:repeat(2,minmax(0,1fr))}}
.branch-card{padding:20px;display:flex;flex-direction:column;gap:6px;min-width:0;box-shadow:0 8px 24px rgba(69,50,39,.08)}
.branch-card h3{margin:0}.branch-card p{margin:0;overflow-wrap:anywhere}.branch-loc{font-weight:600}
.branch-map{width:100%;height:250px;border:0;border-radius:16px;margin-top:10px;background:var(--surface-alt)}
.branch-actions{margin-top:12px!important}.branch-actions .btn{flex:1}
@media(max-width:767px){.branch-cards{gap:14px}.branch-card{padding:16px}.branch-map{height:210px}.branch-actions .btn{flex:1 1 100%}}
.two{display:grid;gap:32px}.faq{margin-bottom:12px;padding:16px}summary{cursor:pointer;font-weight:700}
@media(min-width:768px){.hero{grid-template-columns:1fr 1fr;padding-top:56px;padding-bottom:56px}.doors{grid-template-columns:repeat(3,1fr)}.door.wide{grid-column:auto}.door.wide ::ng-deep .frame{height:240px}.bridal{grid-template-columns:1fr 1fr}.pricegrid{grid-template-columns:1fr 1fr}.smallplace{grid-template-columns:1fr 1fr}.two{grid-template-columns:1fr 1fr}.bookbtn{width:auto}.pricelist{padding:40px}}

@media(max-width:767px){.hero{gap:22px;padding-top:18px;padding-bottom:24px}h1{font-size:36px}.lead{font-size:17px}.hero .row .btn{flex:1}.stats{gap:10px}.stats strong{font-size:24px}.stats span{font-size:12.5px}.herofig{max-width:100%}.herofig figcaption{left:12px;right:12px;bottom:12px;padding:10px 13px}.doors{gap:10px}.doorlabel{padding:30px 12px 12px}.doorlabel strong{font-size:21px}.tools{align-items:stretch}.tools input{max-width:none;width:100%}.tools .row{width:100%;flex-wrap:nowrap;overflow-x:auto;padding-bottom:4px}.tools .chip,.filter-row .chip{flex:0 0 auto}.filter-row{flex-wrap:nowrap;overflow-x:auto;padding-bottom:4px}.bridaltext,.smallplace>div:last-child{padding:22px}.pricelist{padding:22px}.prow{gap:12px}.prow strong{white-space:normal;text-align:right;overflow-wrap:anywhere}.branch-hours{overflow-wrap:anywhere}.lightbox{padding:10px}.lb{max-height:94dvh;overflow:auto}.lb img{max-height:62dvh}}
@media(max-width:380px){h1{font-size:32px}.stats{grid-template-columns:repeat(3,minmax(0,1fr))}.compact-grid{gap:8px}.compact-grid .pad{padding:11px}.compact-grid .pad h3{font-size:17px}.service-desc{font-size:14px}.gcaption{font-size:13.5px}}
`]})
export class HomeComponent{
 categories=CATEGORIES; filters=['All',...CATEGORIES] as const;
 cat=signal<'All'|Category>('All'); gcat=signal<'All'|Category>('All');
 query=''; querySig=signal(''); lightbox=signal<number|null>(null); reviewIdx=signal(0); teamBranch=signal('');
 c=computed(()=>this.store.content());
 visibleStats=computed(()=>this.c().heroStats.filter(st=>st.value?.trim()||st.label?.trim()));
 currentReview=computed(()=>{const list=this.store.reviews();return list.length?list[Math.min(this.reviewIdx(),list.length-1)]:undefined;});
 doors=computed(()=>{const cats:Category[]=['Hair','Makeup','Nails'];
   return this.c().doors.map((d,i)=>({name:cats[i],label:d.name,text:d.text,img:d.imageUrl}));});
 filtered=computed(()=>{const q=this.querySig().trim().toLowerCase();return this.store.services().filter(s=>s.active&&(this.cat()==='All'||s.category===this.cat())&&(!q||`${s.name} ${s.description} ${s.category}`.toLowerCase().includes(q)));});
 gfiltered=computed(()=>this.store.gallery().filter(g=>this.gcat()==='All'||g.category===this.gcat()));
 teamWorkers=computed(()=>{const br=this.store.resolveBranchId(this.teamBranch());
   return this.store.workers().filter(w=>w.active&&(!br||!w.branchId||w.branchId===br));});
 constructor(public store:StoreService,private sanitizer:DomSanitizer){}
 mapEmbed(br:Branch):SafeResourceUrl{return this.sanitizer.bypassSecurityTrustResourceUrl(this.store.branchMapEmbedUrl(br));}
 telHref(phone:string){return phone.replace(/[^+\d]/g,'');}
 bookBranch(id:string){localStorage.setItem('book-branch',id);localStorage.removeItem('book-worker');document.getElementById('book')?.scrollIntoView({behavior:'smooth'});window.dispatchEvent(new Event('book-prefill'));}
 chooseCat(c:Category){this.cat.set(c);document.getElementById('services')?.scrollIntoView({behavior:'smooth'});}
 byCat(c:Category){return this.store.services().filter(s=>s.active&&s.category===c);}
 duration(m:number){return m<60?`${m} min`:`${(m/60).toString().replace('.5','.5')}hr`;}
 ratingText(w:{ratingAverage?:number;ratingCount?:number}){const n=w.ratingCount??0;return n>0?`★ ${(w.ratingAverage??0).toFixed(1)} · ${n} ${n===1?'rating':'ratings'}`:'No ratings yet';}
 days(d?:number[]){const n=['Sun','Mon','Tue','Wed','Thu','Fri','Sat'];return (d??[]).map(x=>n[x]).join(', ');}
 bookService(id:string){localStorage.setItem('book-service',id);document.getElementById('book')?.scrollIntoView({behavior:'smooth'});window.dispatchEvent(new Event('book-prefill'));}
 bookServiceByName(name:string){const s=this.store.services().find(x=>x.name===name);if(s)this.bookService(s.id);}
 bookWorker(w:Worker){localStorage.setItem('book-worker',w.id);if(w.branchId)localStorage.setItem('book-branch',w.branchId);document.getElementById('book')?.scrollIntoView({behavior:'smooth'});window.dispatchEvent(new Event('book-prefill'));}
 step(d:number){const n=this.gfiltered().length;this.lightbox.set(((this.lightbox()??0)+d+n)%n);}
 reviewStep(d:number){const n=this.store.reviews().length;if(n)this.reviewIdx.set((this.reviewIdx()+d+n)%n);}
}
