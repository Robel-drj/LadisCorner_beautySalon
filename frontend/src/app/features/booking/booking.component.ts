import { Component, effect, OnDestroy, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { ActivatedRoute } from '@angular/router';
import { StoreService } from '../../core/store.service';
import { Booking, CATEGORIES, Category, Service } from '../../core/models';
import { bookingStartTimes, bookingWindow, eligibleWorkers, formatDuration, isBookingSlotExpired, lastBookingStart, selectedServiceTotals, workerAvailableForSlot } from './booking-logic';
import { ETHIOPIAN_MONTHS, ethiopianDaysInMonth, ethiopianToGregorianIso, formatBothCalendars, formatBothTimes, formatEthiopian, formatEthiopianTime, formatEuropean, formatEuropeanTime, gregorianIsoToEthiopian } from '../../core/ethiopian-calendar';
@Component({selector:'app-booking',standalone:true,imports:[FormsModule],template:`
<section class="block wrap"><div class="card bookcard"><h2>{{store.content().bookingHeading}}</h2>
<p class="muted">{{store.content().bookingText}}</p>
@if(done();as b){<div class="success"><h3>ተመዝግቧል — request received, {{b.customerName.split(' ')[0]}}!</h3>
<p>Service: <strong>{{store.bookingServiceLabel(b)}}</strong><br>@if(branchLabel(b)){Branch: <strong>{{branchLabel(b)}}</strong>@if(branchLocation(b)){ — {{branchLocation(b)}}}<br>}With: {{store.workerName(b.workerId)}}@if((b.services?.length??0)>1&&b.mainServiceName){ (main worker for {{b.mainServiceName}})}<br>When: {{bothDates(b.date)}}<br>Start: {{bothTimes(b.time)}}@if(bookingFinish(b)){<br>Finish: {{bothTimes(bookingFinish(b))}}@if(b.durationMin){ · {{durationLabel(b.durationMin)}}}}@if(bookingNext(b)){<br>Next booking can start: {{bothTimes(bookingNext(b))}}}<br>Total price: {{price(b)}} birr@if(b.durationMin){ · {{durationLabel(b.durationMin)}}} — pay at salon<br>Booking code: <strong class="code">{{b.code}}</strong><br>Status: Waiting for the salon to confirm — we will call you</p>
<p class="muted">Your time is held for you. Please arrive 10 minutes early@if(branchLabel(b)){ at {{branchLabel(b)}}}.</p>
<button class="btn ghost" (click)="done.set(null)">Book another appointment</button></div>}
@else{<form (ngSubmit)="submit()"><div class="formgrid">
<div class="full"><label>1. Choose your branch</label>
<div class="branchgrid" role="group" aria-label="Choose your branch">
@for(br of store.activeBranches();track br.id){<button type="button" class="branchcard" [class.on]="branchId===br.id" [attr.aria-pressed]="branchId===br.id" (click)="chooseBranch(br.id)"><strong>{{br.name}}</strong>@if(br.location){<span>{{br.location}}</span>}<span class="branchhours">{{store.branchHoursDisplay(br)}}</span></button>}
</div>
@if(store.activeBranches().length===0){<p class="muted">Booking is not available yet. Please check again soon.</p>}
@else if(!branchId){<p class="muted">Choose a branch first — then you will see the workers at that branch.</p>}
@else if(branchWorkers().length===0){<p class="error">No workers are listed at this branch yet.</p>}
@if(mainWorkerMessage()){<p class="muted">{{mainWorkerMessage()}}</p>}
@if(noCapableMessage()){<p class="error">{{noCapableMessage()}}</p>@if(branchWithCapable();as alt){<p><button type="button" class="btn ghost" (click)="chooseBranch(alt.id)">Book at {{alt.name}} instead</button></p>}}</div>
<div><label>Your name</label><input name="name" [(ngModel)]="name" required placeholder="Your full name"></div>
<div><label>Phone number</label><input name="phone" [(ngModel)]="phone" required inputmode="tel" placeholder="Phone number"></div>
<div class="servicedd-wrap"><label>Services or packages — choose one or more</label>
<button type="button" class="servicedd" [class.open]="dropdownOpen()" aria-haspopup="true" [attr.aria-expanded]="dropdownOpen()" (click)="toggleDropdown()">
<span class="ddtext">{{dropdownText()}}</span><span class="ddchevron" aria-hidden="true"></span></button>
@if(dropdownOpen()){<div class="ddpanel" role="group" aria-label="Choose one or more services or packages">
<div class="ddscroll">
@for(c of dropdownCategories;track c){@if(byCat(c).length){<div class="ddhead">{{c==='Bridal & Packages'?'Packages':c}} — choose one or more</div>
@for(svc of byCat(c);track svc.id){<label class="ddrow" [class.on]="isSelected(svc.id)">
<input type="checkbox" [name]="'service-'+svc.id" [checked]="isSelected(svc.id)" (change)="toggleService(svc.id,$any($event.target).checked)">
<span class="ddmain"><strong>{{svc.name}}</strong><span>{{svc.category}} · {{durationLabel(svc.durationMin)}}</span></span>
<strong class="ddprice">{{svc.price.toLocaleString()}} birr</strong>
@if(isSelected(svc.id)){<span class="selectedmark" aria-label="Selected">✓</span>}
</label>}}}
</div>
<div class="ddfooter" aria-live="polite">
<strong>Selected services</strong>
@if(selectedServices().length){<ul class="selectedlist">@for(svc of selectedServices();track svc.id){<li><span>✓ {{svc.name}} <span class="muted">({{svc.category}})</span></span><strong>{{svc.price.toLocaleString()}} birr</strong></li>}</ul>}
@else{<p class="error">Please tick at least one service or package above.</p>}
<div class="totalline"><span>Total price</span><strong>{{totalPrice().toLocaleString()}} birr</strong></div>
<div class="muted">Total time: {{durationLabel(totalDuration())}}</div>
<button type="button" class="btn dddone" (click)="closeDropdown()">Done</button>
</div>
</div>}
</div>
<div><label>Who do you want?</label><select name="worker" [(ngModel)]="workerId" [disabled]="!branchId" (ngModelChange)="workerId=$event;time='';refreshAvailability()"><option value="any">{{branchId?'First available at this branch':'Choose a branch first'}}</option>
@for(w of capableWorkers();track w.id){<option [value]="w.id">{{w.name}} — {{w.role}}@if(w.days?.length){ ({{days(w.days)}})}</option>}</select></div>
<div class="full summary selectedsummary" aria-live="polite">
<strong>Selected services</strong>
@if(selectedServices().length){<ul class="selectedlist">@for(svc of selectedServices();track svc.id){<li><span>✓ {{svc.name}} <span class="muted">({{svc.category}})</span></span><strong>{{svc.price.toLocaleString()}} birr</strong></li>}</ul>}
@else{<p class="error">Please tick at least one service or package in the dropdown above.</p>}
<div class="totalline"><span>Total price</span><strong>{{totalPrice().toLocaleString()}} birr</strong></div>
<div class="muted">Total time: {{durationLabel(totalDuration())}}</div></div>
<div class="full"><label>Day — choose your calendar</label>
<div class="caltoggle" role="group" aria-label="Choose calendar">
<button type="button" class="chip" [class.on]="calendar==='ethiopian'" (click)="setCalendar('ethiopian')">Ethiopian calendar · የኢትዮጵያ ቀን መቁጠሪያ</button>
<button type="button" class="chip" [class.on]="calendar==='european'" (click)="setCalendar('european')">European calendar (Gregorian)</button></div>
@if(calendar==='ethiopian'){<div class="ethgrid">
<div><label>Ethiopian day</label><select name="ethDay" [(ngModel)]="ethDay" (ngModelChange)="onEthiopianChange()">@for(d of ethDays();track d){<option [ngValue]="d">{{d}}</option>}</select></div>
<div><label>Ethiopian month</label><select name="ethMonth" [(ngModel)]="ethMonth" (ngModelChange)="onEthiopianChange()">@for(m of ethMonths;track m.name;let i=$index){<option [ngValue]="i+1">{{m.amharic}} · {{m.name}}</option>}</select></div>
<div><label>Ethiopian year</label><select name="ethYear" [(ngModel)]="ethYear" (ngModelChange)="onEthiopianChange()">@for(y of ethYears();track y){<option [ngValue]="y">{{y}}</option>}</select></div></div>
<p class="muted">European date: <strong>{{europeanLabel()}}</strong></p>}
@else{<input type="date" name="date" [(ngModel)]="date" [min]="today" (ngModelChange)="onEuropeanChange($event)" required>
<p class="muted">Ethiopian date: <strong>{{ethiopianLabel()}}</strong></p>}
</div>
<div class="full"><label>Time · {{bothDates(date)}} ({{calendar==='ethiopian'?'Ethiopian time · የኢትዮጵያ ሰዓት':'European time'}})</label><div class="slots">@for(t of displaySlots();track t){<button type="button" class="chip slotbtn" [class.on]="time===t" [disabled]="slotDisabled(t)" (click)="time=t" [attr.aria-label]="bothTimes(t)"><span class="slotmain">{{primaryTime(t)}}</span><span class="slotsub">{{secondaryTime(t)}}</span></button>}</div>
@if(availabilityLoading()){<p class="muted">Checking available times…</p>}
@else if(noTimesMessage()){<p class="error">{{noTimesMessage()}}</p>}
@if(lateStartMessage()){<p class="muted">{{lateStartMessage()}}</p>}
@if(time&&selectedWindow();as win){<div class="summary timesummary" aria-live="polite">
<strong>Your booking time</strong><br>
Start: <strong>{{bothTimes(win.time)}}</strong><br>
Total duration: <strong>{{durationLabel(win.durationMin)}}</strong><br>
Finish: <strong>{{bothTimes(win.finishTime)}}</strong><br>
Next booking can start at: <strong>{{bothTimes(win.nextAvailableTime)}}</strong>
</div>}</div>
<div class="full"><label>Anything we should know? (optional)</label><textarea name="notes" [(ngModel)]="notes" rows="3" placeholder="e.g. It is for my sister's wedding. My hair is long. I will bring a photo of the style."></textarea></div>
</div>@if(error()){<p class="error">{{error()}}</p>}
<p class="row" style="margin-top:20px"><button class="btn" type="submit" [disabled]="busy()">{{busy()?'Sending…':'Book this time'}}</button><span class="muted">No payment now — pay at the salon, cash or Telebirr.</span></p></form>}
</div>
<h3 style="margin-top:36px">{{store.content().upcomingHeading}}</h3>
@if(upcoming().length===0){<p class="muted">{{store.content().upcomingEmptyText}}</p>}
@for(b of upcoming();track b.id){<p class="card upcoming">{{bothDates(b.date)}} · {{bothTimes(b.time)}}@if(bookingFinish(b)){–{{bothTimes(bookingFinish(b))}}}@if(b.durationMin){ ({{durationLabel(b.durationMin)}})}@if(bookingNext(b)){ · next booking {{bothTimes(bookingNext(b))}}} — {{store.bookingServiceLabel(b)}} · {{price(b)}} birr with {{store.workerName(b.workerId)}}@if(branchLabel(b)){ · <strong>{{branchLabel(b)}}</strong>} · {{b.status}} · code {{b.code}}</p>}
<form class="cancelbox" (ngSubmit)="cancel()"><h3>{{store.content().cancelHeading}}</h3><p class="muted">{{store.content().cancelText}}</p>
<div class="formgrid"><div><label>Booking code</label><input name="ccode" [(ngModel)]="cancelCode" placeholder="LULIT-XXXXX" required></div>
<div><label>Phone number</label><input name="cphone" [(ngModel)]="cancelPhone" inputmode="tel" required></div></div>
@if(cancelMsg()){<p [class.error]="!cancelOk()" [class.ok]="cancelOk()">{{cancelMsg()}}</p>}
<p><button class="btn ghost" type="submit">Cancel my booking</button></p></form></section>`,
styles:[`.bookcard{padding:24px;box-shadow:0 12px 32px rgba(69,50,39,.10)}@media(min-width:768px){.bookcard{padding:40px}.formgrid{display:grid;grid-template-columns:1fr 1fr;gap:0 20px}.full{grid-column:span 2}}
.slots{display:flex;flex-wrap:wrap;gap:8px}.slotbtn{display:flex;flex-direction:column;align-items:center;gap:1px;line-height:1.25;padding:8px 14px;border-radius:16px}.slotmain{font-weight:700;font-size:16px}.slotsub{font-size:12px;opacity:.75;font-weight:500}.chip:disabled{opacity:.45;text-decoration:line-through;cursor:not-allowed;background:var(--surface-alt)}
.branchgrid{display:grid;grid-template-columns:repeat(auto-fit,minmax(min(240px,100%),1fr));gap:12px}.branchcard{display:flex;flex-direction:column;align-items:flex-start;gap:2px;text-align:left;padding:14px 16px;border:1px solid var(--border);border-radius:16px;background:var(--surface);color:var(--text);font:inherit;cursor:pointer;min-height:44px}.branchcard strong{font-family:var(--font-heading);font-size:19px}.branchcard span{color:var(--muted);font-size:14px;line-height:1.4}.branchcard .branchhours{font-size:13px}.branchcard.on{border-color:var(--primary);background:var(--surface-alt);box-shadow:inset 0 0 0 1px var(--primary)}
.servicedd-wrap{position:relative;z-index:60}
.servicedd{width:100%;display:flex;align-items:center;justify-content:space-between;gap:12px;padding:11px 14px;border:1px solid var(--border);border-radius:14px;background:var(--surface);color:var(--text);font:inherit;text-align:left;cursor:pointer;min-height:48px}
.servicedd.open{border-color:var(--primary);box-shadow:0 0 0 1px var(--primary)}
.ddtext{overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.ddchevron{flex:0 0 auto;width:9px;height:9px;border-right:2px solid var(--muted);border-bottom:2px solid var(--muted);transform:rotate(45deg);transition:transform .18s ease;margin-right:3px}
.servicedd.open .ddchevron{transform:rotate(225deg)}
.ddpanel{position:absolute;top:calc(100% + 6px);left:0;right:0;z-index:70;display:flex;flex-direction:column;max-height:min(72vh,600px);background:var(--surface);border:1px solid var(--border);border-radius:16px;box-shadow:0 18px 44px rgba(69,50,39,.24);overflow:hidden}
.ddscroll{overflow-y:auto;-webkit-overflow-scrolling:touch;padding:6px}
.ddhead{padding:12px 12px 6px;font-weight:700;font-size:14px;color:var(--muted)}
.ddrow{display:flex;align-items:center;gap:12px;width:100%;min-height:56px;margin:2px 0;padding:10px 12px;border:1px solid transparent;border-radius:12px;background:var(--surface);color:var(--text);font:inherit;text-align:left;cursor:pointer}
.ddrow:hover{background:var(--surface-alt)}
.ddrow.on{background:var(--surface-alt);border-color:var(--primary);box-shadow:inset 0 0 0 1px var(--primary)}
.ddrow input[type="checkbox"]{width:26px;height:26px;min-height:26px;flex:0 0 26px;margin:0;padding:0;accent-color:var(--primary);cursor:pointer}
.ddradio{width:20px;height:20px;flex:0 0 20px;border:2px solid var(--border);border-radius:50%;background:var(--surface)}
.ddradio.on{border-color:var(--primary);background:var(--primary);box-shadow:inset 0 0 0 3px var(--surface)}
.ddmain{display:flex;flex-direction:column;gap:1px;flex:1;min-width:0;line-height:1.35}
.ddmain span{color:var(--muted);font-size:14px}
.ddprice{white-space:nowrap}
.selectedmark{flex:0 0 auto;width:26px;height:26px;display:inline-flex;align-items:center;justify-content:center;border-radius:50%;background:var(--primary);color:var(--primary-text,#fff);font-weight:700}
.ddfooter{border-top:1px solid var(--border);background:var(--surface-alt);padding:14px 16px;line-height:1.5}
.dddone{width:100%;margin-top:12px}
.selectedsummary{margin-top:4px}.timesummary{margin-top:14px}.selectedlist{list-style:none;margin:10px 0;padding:0}.selectedlist li{display:flex;justify-content:space-between;gap:16px;padding:7px 0;border-bottom:1px solid var(--border)}.totalline{display:flex;justify-content:space-between;align-items:center;gap:16px;margin-top:10px;font-size:19px}.totalline strong{font-size:26px}.summary{padding:14px 16px;border:1px solid var(--border);border-radius:16px;background:var(--surface-alt);line-height:1.55}
.code{font-size:22px;color:var(--accent)}.error{color:#b3261e;font-weight:600}.ok{color:#176b2c;font-weight:600}.cancelbox{background:var(--surface-alt);border-radius:16px;padding:24px;margin-top:24px}.upcoming{padding:14px 18px}.caltoggle{display:flex;flex-wrap:wrap;gap:8px;margin-bottom:12px}.ethgrid{display:grid;grid-template-columns:1fr 2fr 1fr;gap:12px}@media(max-width:560px){.ethgrid{grid-template-columns:1fr 1fr}.ethgrid>div:last-child{grid-column:span 2}}@media(max-width:767px){.bookcard{padding:18px;border-radius:18px}.cancelbox{padding:18px}.caltoggle .chip{flex:1}.slots{display:grid!important;grid-template-columns:repeat(3,minmax(0,1fr));gap:8px}.slots .chip{width:100%;padding:10px 6px}.upcoming{padding:14px}.upcoming .row{align-items:flex-start}.code{font-size:20px;overflow-wrap:anywhere}}@media(max-width:767px){.ddpanel{max-height:68vh}.servicedd{font-size:16px;padding:12px 14px}}@media(max-width:380px){.slots{grid-template-columns:repeat(2,minmax(0,1fr))}}`]})
export class BookingComponent implements OnDestroy{
 categories=CATEGORIES;
 dropdownCategories:Category[]=['Bridal & Packages','Hair','Makeup','Nails'];
 // Salon timezone, NOT the visitor's browser timezone: a browser set to
 // another country (e.g. late-night PST) must not make every salon time
 // look "already past" when it is still morning in Addis Ababa.
 private salonNow(){const p=new Intl.DateTimeFormat('en-CA',{timeZone:'Africa/Addis_Ababa',year:'numeric',month:'2-digit',day:'2-digit',hour:'2-digit',minute:'2-digit',hourCycle:'h23'}).formatToParts(new Date());const g=(t:string)=>p.find(x=>x.type===t)?.value??'';return{date:`${g('year')}-${g('month')}-${g('day')}`,minutes:(Number(g('hour'))%24)*60+Number(g('minute'))};}
 today=this.salonNow().date;
 serviceId='';selectedIds:string[]=[];workerId='any';branchId='';date=this.today;time='';name='';phone='';notes='';
 calendar:'ethiopian'|'european'='ethiopian';
 ethMonths=ETHIOPIAN_MONTHS;
 private ethToday=gregorianIsoToEthiopian(this.today)??{year:2019,month:1,day:1};
 ethYear=this.ethToday.year;ethMonth=this.ethToday.month;ethDay=this.ethToday.day;
 cancelCode='';cancelPhone='';busy=signal(false);error=signal('');done=signal<Booking|null>(null);
 cancelMsg=signal('');cancelOk=signal(false);
 dropdownOpen=signal(false);
 availability=signal<{time:string;endTime?:string;finishTime?:string;nextAvailableTime?:string;available:boolean}[]|null>(null);
 availabilityLoading=signal(false);
 private availabilitySeq=0;
 private onDocumentClick=(e:Event)=>{if(this.dropdownOpen()&&!(e.target as HTMLElement)?.closest?.('.servicedd-wrap'))this.closeDropdown();};
 private onDocumentKeydown=(e:KeyboardEvent)=>{if(e.key==='Escape')this.closeDropdown();};
 private prefill=()=>{const s=localStorage.getItem('book-service');this.selectedIds=[];const w=localStorage.getItem('book-worker');const br=localStorage.getItem('book-branch');if(s){this.serviceId=s;this.selectedIds=[s];}if(br)this.branchId=this.store.resolveBranchId(br);if(w){this.workerId=w;this.syncBranchFromWorker();}else if(br){this.workerId='any';}this.time='';this.ensureWorkerValid();this.refreshAvailability();};
 constructor(public store:StoreService,route:ActivatedRoute){
  this.serviceId=route.snapshot.queryParamMap.get('service')??localStorage.getItem('book-service')??'';this.selectedIds=this.serviceId?[this.serviceId]:[];
  this.workerId=route.snapshot.queryParamMap.get('worker')??localStorage.getItem('book-worker')??'any';
  this.branchId=this.store.resolveBranchId(route.snapshot.queryParamMap.get('branch')??localStorage.getItem('book-branch'));
  this.syncBranchFromWorker();
  window.addEventListener('book-prefill',this.prefill);document.addEventListener('click',this.onDocumentClick);document.addEventListener('keydown',this.onDocumentKeydown);void this.store.refreshMyBookings();
  setTimeout(()=>{if(!this.selectedIds.length){const first=this.store.services().find(s=>s.active&&s.category!=='Bridal & Packages')??this.store.services()[0];if(first)this.applyServiceSelection(first.id);}this.refreshAvailability();},0);
  // Branches/workers may arrive after this form opens (placeholders are
  // replaced by real records): keep the chosen branch/worker valid.
  effect(()=>{const branches=this.store.activeBranches();const workers=this.store.workers();const services=this.store.services();
   const later=()=>setTimeout(()=>this.refreshAvailability(),0);
   if(this.branchId&&!branches.some(b=>b.id===this.branchId)){
    const mapped=this.store.resolveBranchId(this.branchId);
    if(mapped&&mapped!==this.branchId){this.branchId=mapped;this.workerId='any';this.time='';later();}
    else if(!mapped){this.branchId='';this.workerId='any';this.time='';}
   }
   if(this.workerId!=='any'&&workers.length){
    const w=workers.find(x=>x.id===this.workerId);
    if(!w){this.workerId='any';this.time='';later();}
    else if(w.branchId&&!this.branchId){this.branchId=w.branchId;later();}
    else if(w.branchId&&this.branchId&&w.branchId!==this.branchId&&branches.some(b=>b.id===w.branchId)){
     // Worker was pre-chosen (Book with X): follow her branch.
     this.branchId=w.branchId;this.time='';later();}
   }
   // Saved/pre-chosen worker who cannot do the selected services at
   // this branch: reset to First available once real data has loaded.
   if(workers.length&&services.length&&this.branchId&&this.selectedServiceIds().length
     &&this.ensureWorkerValid())later();
  });
 }
 ngOnDestroy(){window.removeEventListener('book-prefill',this.prefill);document.removeEventListener('click',this.onDocumentClick);document.removeEventListener('keydown',this.onDocumentKeydown);}
 setCalendar(c:'ethiopian'|'european'){this.calendar=c;this.syncEthiopianFromDate();}
 private syncEthiopianFromDate(){const e=gregorianIsoToEthiopian(this.date);if(e){this.ethYear=e.year;this.ethMonth=e.month;this.ethDay=e.day;}}
 ethDays(){return Array.from({length:ethiopianDaysInMonth(this.ethYear,this.ethMonth)},(_,i)=>i+1);}
 ethYears(){return Array.from({length:6},(_,i)=>this.ethToday.year+i);}
 onEthiopianChange(){
  const max=ethiopianDaysInMonth(this.ethYear,this.ethMonth);
  if(this.ethDay>max)this.ethDay=max;
  const iso=ethiopianToGregorianIso({year:this.ethYear,month:this.ethMonth,day:this.ethDay});
  if(iso){this.date=iso;this.refreshAvailability();}
 }
 onEuropeanChange(iso:string){this.date=iso;this.syncEthiopianFromDate();this.refreshAvailability();}
 ethiopianLabel(){return formatEthiopian(this.date);}
 europeanLabel(){return formatEuropean(this.date);}
 bothDates(iso:string){return formatBothCalendars(iso);}
 bothTimes(t:string){return formatBothTimes(t);}
 // Time labels follow the chosen calendar; the stored slot never changes.
 primaryTime(t:string){return this.calendar==='ethiopian'?formatEthiopianTime(t):formatEuropeanTime(t);}
 secondaryTime(t:string){return this.calendar==='ethiopian'?formatEuropeanTime(t):formatEthiopianTime(t)+' Ethiopian';}
 branchWorkers(){return this.store.workersForBranch(this.branchId);}
 branchLabel(b:Booking){return this.store.bookingBranchLabel(b);}
 branchLocation(b:Booking){return this.store.branchById(b.branchId)?.location??'';}
 /** Customer must choose the branch first; changing it resets the
  * worker and time so nobody books a worker at the wrong branch. */
 chooseBranch(id:string){
  if(this.branchId===id)return;
  this.branchId=id;this.workerId='any';this.time='';
  try{localStorage.setItem('book-branch',id);}catch{/* ignore */}
  this.refreshAvailability();
 }
 private syncBranchFromWorker(){
  if(this.workerId==='any')return;
  const w=this.store.workers().find(x=>x.id===this.workerId);
  if(w?.branchId)this.branchId=w.branchId;
 }
 byCat(c:string){return this.store.services().filter(s=>s.active&&s.category===c);}
 days(d?:number[]){const n=['Sun','Mon','Tue','Wed','Thu','Fri','Sat'];return (d??[]).map(x=>n[x]).join(', ');}
 upcoming(){return this.store.myBookings().filter(b=>['pending','confirmed','finished'].includes(b.status)&&b.date>=this.today).sort((a,b)=>(a.date+a.time).localeCompare(b.date+b.time));}
 price(b:Booking){return this.store.bookingTotalPrice(b).toLocaleString();}
 durationLabel(min:number){return formatDuration(min);}
 selectedWindow(){
  if(!this.time||!this.totalDuration())return null;
  const day=new Date(`${this.date}T12:00:00Z`).getUTCDay();
  const {open}=this.store.hoursForDay(day);
  return bookingWindow({time:this.time,durationMin:this.totalDuration(),slotMinutes:this.store.bookingStep(),openTime:open});
 }
 bookingFinish(b:Booking){
  if(b.finishTime||b.endTime)return (b.finishTime||b.endTime)!;
  return b.durationMin?bookingWindow({time:b.time,durationMin:b.durationMin,slotMinutes:this.store.bookingStep()}).finishTime:'';
 }
 bookingNext(b:Booking){
  if(b.nextAvailableTime)return b.nextAvailableTime;
  return b.durationMin?bookingWindow({time:b.time,durationMin:b.durationMin,slotMinutes:this.store.bookingStep()}).nextAvailableTime:'';
 }
 private mins(t:string){const[h,m]=t.split(':').map(Number);return h*60+(m||0);}
 private service(){return this.selectedServices()[0];}
 packages(){return this.byCat('Bridal & Packages');}
 selectedServices():Service[]{
  return this.selectedIds.map(id=>this.store.services().find(s=>s.id===id&&s.active)).filter((s):s is Service=>!!s);
 }
 selectedServiceIds(){return this.selectedServices().map(s=>s.id);}
 selectedLabel(){return selectedServiceTotals(this.selectedServices()).label;}
 totalPrice(){return selectedServiceTotals(this.selectedServices()).totalPrice;}
 totalDuration(){return selectedServiceTotals(this.selectedServices()).durationMin;}
 isSelected(id:string){return this.selectedIds.includes(id);}
 private applyServiceSelection(id:string){
  this.selectedIds=[id];this.serviceId=id;
 }
 /** Workers at a branch who can do the selected service/package.
  * Mirrors the backend: linked serviceIds first, specialties fallback. */
 eligibilityAtBranch(branchId:string){
  return eligibleWorkers(this.store.workersForBranch(branchId),this.selectedServices());
 }
 capableAtBranch(branchId:string){
  return this.eligibilityAtBranch(branchId).workers;
 }
 /** Nobody can do everything: longest service chooses the main worker. */
 mainWorkerMessage(){
  if(!this.branchId||this.selectedServices().length<=1)return '';
  const e=this.eligibilityAtBranch(this.branchId);
  if(!e.fallback||!e.mainService||!e.workers.length)return '';
  return `Main worker will be chosen for ${e.mainService.name} (${this.durationLabel(e.mainService.durationMin)}). Salon will arrange the other selected services.`;
 }
 capableWorkers(){return this.capableAtBranch(this.branchId);}
 /** Another branch that does have a worker for this service, if any. */
 branchWithCapable(){
  if(!this.branchId||this.capableWorkers().length)return null;
  return this.store.activeBranches().find(b=>b.id!==this.branchId&&this.capableAtBranch(b.id).length>0)??null;
 }
 noCapableMessage(){
  if(!this.branchId||!this.selectedServiceIds().length||this.capableWorkers().length)return '';
  const svc=this.service();
  const branch=this.store.branchById(this.branchId);
  const alt=this.branchWithCapable();
  const main=this.eligibilityAtBranch(this.branchId).mainService;
  const wanted=this.selectedServices().length>1&&main?main.name:(this.selectedLabel()||svc?.name||'this service');
  return `No worker for ${wanted} at ${branch?.name??'this branch'} yet. `
    +(alt?`Please choose ${alt.name}, or the owner must assign a worker to this branch in the dashboard.`
         :'The owner must assign a worker for it in the dashboard.');
 }
 /** If the chosen worker cannot do the selected service at the
  * selected branch, fall back to First available instead of leaving
  * every time disabled. Returns true when it reset the worker. */
 private ensureWorkerValid(){
  if(this.workerId==='any')return false;
  if(this.capableWorkers().some(w=>w.id===this.workerId))return false;
  this.workerId='any';this.time='';
  return true;
 }
 toggleDropdown(){this.dropdownOpen.update(v=>!v);}
 closeDropdown(){this.dropdownOpen.set(false);}
 /** Closed dropdown field text: selected names/count + total. */
 dropdownText(){
  const selected=this.selectedServices();
  if(!selected.length)return 'Choose one or more services or packages';
  const names=selected.length<=2?selected.map(s=>s.name).join(' + ')
    :`${selected.length} selected`;
  return `${names} — ${this.totalPrice().toLocaleString()} birr`;
 }
 /** Every Hair/Makeup/Nails/package row is a checkbox; ticking keeps
  * the panel open so several categories can be combined. */
 toggleService(id:string,checked:boolean){
  this.time='';
  this.selectedIds=checked
    ? [...new Set([...this.selectedIds,id])]
    : this.selectedIds.filter(x=>x!==id);
  this.serviceId=this.selectedIds[0]??'';
  this.ensureWorkerValid();
  this.refreshAvailability();
 }
 /** Workers who could take this booking on the chosen day/time.
  * Missing worker days/hours follow the salon hours for that day. */
 private workersFor(t:string){
  const day=new Date(`${this.date}T12:00:00Z`).getUTCDay();
  const dur=this.totalDuration()||60;
  const {open,close}=this.store.hoursForDay(day);
  const pool=this.workerId==='any'?this.capableWorkers():this.capableWorkers().filter(w=>w.id===this.workerId);
  return pool.filter(w=>workerAvailableForSlot(w,
    {day,time:t,durationMin:dur,salonOpen:open,salonClose:close}));
 }
 displaySlots(){
  const api=this.availability();
  const day=new Date(`${this.date}T12:00:00Z`).getUTCDay();
  const {open,close}=this.store.hoursForDay(day);
  const local=bookingStartTimes(open,close,this.store.bookingStep());
  const base=api?.length?api.map(s=>s.time):local;
  return [...new Set([...base,...local])].sort();
 }
 slotDisabled(t:string){
  if(!this.branchId||!this.date||!this.selectedServiceIds().length)return true;
  const day=new Date(`${this.date}T12:00:00Z`).getUTCDay();
  const settings=this.store.settings();
  if(settings.openDays?.length&&!settings.openDays.includes(day))return true;
  // Saved salon hours (Mon-Sat from settings, Sunday from the
  // owner-editable Sunday hours). A combined booking must also FINISH
  // before closing, so late starts are disabled.
  const {open,close}=this.store.hoursForDay(day,settings);
  const dur=this.totalDuration()||60;
  if(this.mins(t)<this.mins(open)||this.mins(t)+dur>this.mins(close))return true;
  if(this.workersFor(t).length===0)return true;
  const now=this.salonNow();
  if(this.date<now.date)return true;
  // Africa/Addis_Ababa salon time (not PC/browser local time): with
  // half-hour starts, 5:00 stays open until 5:30 and 5:30 until 6:00.
  if(isBookingSlotExpired(this.date,t,now.date,now.minutes,this.store.bookingStep()))return true;
  const api=this.availability();
  if(api){const slot=api.find(s=>s.time===t);if(slot)return !slot.available;}
  return this.store.isSlotTaken(this.date,t,this.workerId,this.branchId,dur);
 }
 /** Explain disabled late starts: the combined services must finish
  * before closing, so starts after the last fitting start are off. */
 lateStartMessage(){
  if(!this.branchId||!this.date||!this.selectedServiceIds().length)return '';
  const day=new Date(`${this.date}T12:00:00Z`).getUTCDay();
  const settings=this.store.settings();
  if(settings.openDays?.length&&!settings.openDays.includes(day))return '';
  const {open,close}=this.store.hoursForDay(day,settings);
  const dur=this.totalDuration();
  if(!dur)return '';
  const hasLateStart=this.displaySlots().some(t=>this.mins(t)+dur>this.mins(close));
  if(!hasLateStart)return '';
  const last=lastBookingStart({openTime:open,closeTime:close,durationMin:dur,slotMinutes:this.store.bookingStep()});
  if(!last)return `Selected services take ${this.durationLabel(dur)} and cannot finish before closing at ${this.bothTimes(close)}. Please choose fewer services or another day.`;
  return `Late times are disabled because selected services take ${this.durationLabel(dur)} and must finish before closing at ${this.bothTimes(close)}. Last start is ${this.bothTimes(last)}.`;
 }
 noTimesMessage(){
  if(!this.branchId)return 'Choose your branch above first, then pick a time.';
  if(this.noCapableMessage())return this.noCapableMessage();
  if(!this.selectedIds.length)return 'Please choose at least one service or package.';
  if(!this.date||!this.selectedServiceIds().length)return '';
  if(this.displaySlots().some(t=>!this.slotDisabled(t)))return '';
  const svc=this.service();
  if(this.workerId!=='any'&&this.capableWorkers().every(w=>w.id!==this.workerId)){
   const w=this.store.workers().find(x=>x.id===this.workerId);
   const main=this.eligibilityAtBranch(this.branchId).mainService;return `${w?.name??'That worker'} cannot do ${this.selectedServices().length>1&&main?`the longest selected service (${main.name})`:`all selected services (${this.selectedLabel()||svc?.name||'this service'})`}. Please choose another worker, or “First available”.`;
  }
  const now=this.salonNow();
  if(this.date===now.date)return 'No times are left today for this service. Please choose tomorrow or another day.';
  return 'No times are available on this day for this service and worker. Please choose another day or another worker.';
 }
 async refreshAvailability(){
  const seq=++this.availabilitySeq;
  if(this.time&&this.slotDisabled(this.time))this.time='';
  if(!this.date||!this.selectedServiceIds().length){this.availability.set(null);this.availabilityLoading.set(false);return;}
  // Drop the previous service/date answer while checking, so stale
  // all-disabled slots never flash for the new selection.
  this.availability.set(null);
  this.availabilityLoading.set(true);
  const slots=await this.store.getAvailability(this.date,this.workerId,this.selectedServiceIds(),this.branchId);
  if(seq!==this.availabilitySeq)return;
  this.availability.set(slots);
  this.availabilityLoading.set(false);
  if(this.time&&this.slotDisabled(this.time))this.time='';
 }
 async submit(){
  this.error.set('');
  this.branchId=this.store.resolveBranchId(this.branchId);
  if(!this.branchId)return this.error.set('Please choose your branch first.');
  if(this.workerId!=='any'&&!this.branchWorkers().some(w=>w.id===this.workerId)){
   this.workerId='any';this.time='';
   return this.error.set('That worker is at the other branch. Please choose a worker at this branch and pick a time again.');
  }
  if(!this.selectedServiceIds().length)return this.error.set('Please choose at least one service or package.');
  if(!this.time||this.slotDisabled(this.time))return this.error.set('Please choose an available time.');
  if(this.name.trim().length<2)return this.error.set('Please enter your name.');
  if(!/^(\+251|0)?[79]\d{8}$/.test(this.phone.replace(/[\s-]/g,'')))return this.error.set('Please enter a valid Ethiopian phone number.');
  this.busy.set(true);
  try{const b=await this.store.createBooking({serviceId:this.selectedServiceIds()[0],serviceIds:this.selectedServiceIds(),workerId:this.workerId,branchId:this.branchId,date:this.date,time:this.time,customerName:this.name.trim(),phone:this.phone.trim(),notes:this.notes.trim()});
  this.done.set(b);this.time='';this.refreshAvailability();}catch{this.error.set('That time could not be booked — it may have just been taken. Please pick another time.');this.refreshAvailability();}
  finally{this.busy.set(false);}
 }
 async cancel(){const ok=await this.store.cancelBooking(this.cancelCode,this.cancelPhone);this.cancelOk.set(ok);
 this.cancelMsg.set(ok?'Your booking has been cancelled. We hope to see you another day!':'We could not find that booking. Check the code and phone number.');
 if(ok){this.cancelCode='';this.cancelPhone='';this.refreshAvailability();}}
}
