import { Component, effect, OnDestroy, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { ActivatedRoute } from '@angular/router';
import { StoreService } from '../../core/store.service';
import { Booking, CATEGORIES } from '../../core/models';
import { canWorkerDoService, workerAvailableForSlot } from './booking-logic';
import { ETHIOPIAN_MONTHS, ethiopianDaysInMonth, ethiopianToGregorianIso, formatBothCalendars, formatBothTimes, formatEthiopian, formatEthiopianTime, formatEuropean, formatEuropeanTime, gregorianIsoToEthiopian } from '../../core/ethiopian-calendar';
@Component({selector:'app-booking',standalone:true,imports:[FormsModule],template:`
<section class="block wrap"><div class="card bookcard"><h2>{{store.content().bookingHeading}}</h2>
<p class="muted">{{store.content().bookingText}}</p>
@if(done();as b){<div class="success"><h3>ተመዝግቧል — request received, {{b.customerName.split(' ')[0]}}!</h3>
<p>Service: <strong>{{store.serviceName(b.serviceId)}}</strong><br>@if(branchLabel(b)){Branch: <strong>{{branchLabel(b)}}</strong>@if(branchLocation(b)){ — {{branchLocation(b)}}}<br>}With: {{store.workerName(b.workerId)}}<br>When: {{bothDates(b.date)}} at {{bothTimes(b.time)}}<br>Price: {{price(b)}} birr — pay at salon<br>Booking code: <strong class="code">{{b.code}}</strong><br>Status: Waiting for the salon to confirm — we will call you</p>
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
@if(noCapableMessage()){<p class="error">{{noCapableMessage()}}</p>@if(branchWithCapable();as alt){<p><button type="button" class="btn ghost" (click)="chooseBranch(alt.id)">Book at {{alt.name}} instead</button></p>}}</div>
<div><label>Your name</label><input name="name" [(ngModel)]="name" required placeholder="Your full name"></div>
<div><label>Phone number</label><input name="phone" [(ngModel)]="phone" required inputmode="tel" placeholder="Phone number"></div>
<div><label>Service</label><select name="service" [(ngModel)]="serviceId" (ngModelChange)="onServiceChange($event)" required>
@for(c of categories;track c){<optgroup [label]="c">@for(s of byCat(c);track s.id){<option [value]="s.id">{{s.name}} — {{s.price.toLocaleString()}} birr</option>}</optgroup>}</select></div>
<div><label>Who do you want?</label><select name="worker" [(ngModel)]="workerId" [disabled]="!branchId" (ngModelChange)="workerId=$event;time='';refreshAvailability()"><option value="any">{{branchId?'First available at this branch':'Choose a branch first'}}</option>
@for(w of capableWorkers();track w.id){<option [value]="w.id">{{w.name}} — {{w.role}}@if(w.days?.length){ ({{days(w.days)}})}</option>}</select></div>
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
@else if(noTimesMessage()){<p class="error">{{noTimesMessage()}}</p>}</div>
<div class="full"><label>Anything we should know? (optional)</label><textarea name="notes" [(ngModel)]="notes" rows="3" placeholder="e.g. It is for my sister's wedding. My hair is long. I will bring a photo of the style."></textarea></div>
</div>@if(error()){<p class="error">{{error()}}</p>}
<p class="row" style="margin-top:20px"><button class="btn" type="submit" [disabled]="busy()">{{busy()?'Sending…':'Book this time'}}</button><span class="muted">No payment now — pay at the salon, cash or Telebirr.</span></p></form>}
</div>
<h3 style="margin-top:36px">{{store.content().upcomingHeading}}</h3>
@if(upcoming().length===0){<p class="muted">{{store.content().upcomingEmptyText}}</p>}
@for(b of upcoming();track b.id){<p class="card upcoming">{{bothDates(b.date)}} · {{bothTimes(b.time)}} — {{store.serviceName(b.serviceId)}} with {{store.workerName(b.workerId)}}@if(branchLabel(b)){ · <strong>{{branchLabel(b)}}</strong>} · {{b.status}} · code {{b.code}}</p>}
<form class="cancelbox" (ngSubmit)="cancel()"><h3>{{store.content().cancelHeading}}</h3><p class="muted">{{store.content().cancelText}}</p>
<div class="formgrid"><div><label>Booking code</label><input name="ccode" [(ngModel)]="cancelCode" placeholder="LULIT-XXXXX" required></div>
<div><label>Phone number</label><input name="cphone" [(ngModel)]="cancelPhone" inputmode="tel" required></div></div>
@if(cancelMsg()){<p [class.error]="!cancelOk()" [class.ok]="cancelOk()">{{cancelMsg()}}</p>}
<p><button class="btn ghost" type="submit">Cancel my booking</button></p></form></section>`,
styles:[`.bookcard{padding:24px;box-shadow:0 12px 32px rgba(69,50,39,.10)}@media(min-width:768px){.bookcard{padding:40px}.formgrid{display:grid;grid-template-columns:1fr 1fr;gap:0 20px}.full{grid-column:span 2}}
.slots{display:flex;flex-wrap:wrap;gap:8px}.slotbtn{display:flex;flex-direction:column;align-items:center;gap:1px;line-height:1.25;padding:8px 14px;border-radius:16px}.slotmain{font-weight:700;font-size:16px}.slotsub{font-size:12px;opacity:.75;font-weight:500}.chip:disabled{opacity:.45;text-decoration:line-through;cursor:not-allowed;background:var(--surface-alt)}
.branchgrid{display:grid;grid-template-columns:repeat(auto-fit,minmax(min(240px,100%),1fr));gap:12px}.branchcard{display:flex;flex-direction:column;align-items:flex-start;gap:2px;text-align:left;padding:14px 16px;border:1px solid var(--border);border-radius:16px;background:var(--surface);color:var(--text);font:inherit;cursor:pointer;min-height:44px}.branchcard strong{font-family:var(--font-heading);font-size:19px}.branchcard span{color:var(--muted);font-size:14px;line-height:1.4}.branchcard .branchhours{font-size:13px}.branchcard.on{border-color:var(--primary);background:var(--surface-alt);box-shadow:inset 0 0 0 1px var(--primary)}
.code{font-size:22px;color:var(--accent)}.error{color:#b3261e;font-weight:600}.ok{color:#176b2c;font-weight:600}.cancelbox{background:var(--surface-alt);border-radius:16px;padding:24px;margin-top:24px}.upcoming{padding:14px 18px}.caltoggle{display:flex;flex-wrap:wrap;gap:8px;margin-bottom:12px}.ethgrid{display:grid;grid-template-columns:1fr 2fr 1fr;gap:12px}@media(max-width:560px){.ethgrid{grid-template-columns:1fr 1fr}.ethgrid>div:last-child{grid-column:span 2}}@media(max-width:767px){.bookcard{padding:18px;border-radius:18px}.cancelbox{padding:18px}.caltoggle .chip{flex:1}.slots{display:grid!important;grid-template-columns:repeat(3,minmax(0,1fr));gap:8px}.slots .chip{width:100%;padding:10px 6px}.upcoming{padding:14px}.upcoming .row{align-items:flex-start}.code{font-size:20px;overflow-wrap:anywhere}}@media(max-width:380px){.slots{grid-template-columns:repeat(2,minmax(0,1fr))}}`]})
export class BookingComponent implements OnDestroy{
 categories=CATEGORIES;
 // Salon timezone, NOT the visitor's browser timezone: a browser set to
 // another country (e.g. late-night PST) must not make every salon time
 // look "already past" when it is still morning in Addis Ababa.
 private salonNow(){const p=new Intl.DateTimeFormat('en-CA',{timeZone:'Africa/Addis_Ababa',year:'numeric',month:'2-digit',day:'2-digit',hour:'2-digit',minute:'2-digit',hourCycle:'h23'}).formatToParts(new Date());const g=(t:string)=>p.find(x=>x.type===t)?.value??'';return{date:`${g('year')}-${g('month')}-${g('day')}`,minutes:(Number(g('hour'))%24)*60+Number(g('minute'))};}
 today=this.salonNow().date;
 serviceId='';workerId='any';branchId='';date=this.today;time='';name='';phone='';notes='';
 calendar:'ethiopian'|'european'='ethiopian';
 ethMonths=ETHIOPIAN_MONTHS;
 private ethToday=gregorianIsoToEthiopian(this.today)??{year:2019,month:1,day:1};
 ethYear=this.ethToday.year;ethMonth=this.ethToday.month;ethDay=this.ethToday.day;
 cancelCode='';cancelPhone='';busy=signal(false);error=signal('');done=signal<Booking|null>(null);
 cancelMsg=signal('');cancelOk=signal(false);
 availability=signal<{time:string;available:boolean}[]|null>(null);
 availabilityLoading=signal(false);
 private availabilitySeq=0;
 private prefill=()=>{const s=localStorage.getItem('book-service');const w=localStorage.getItem('book-worker');const br=localStorage.getItem('book-branch');if(s)this.serviceId=s;if(br)this.branchId=this.store.resolveBranchId(br);if(w){this.workerId=w;this.syncBranchFromWorker();}else if(br){this.workerId='any';}this.time='';this.ensureWorkerValid();this.refreshAvailability();};
 constructor(public store:StoreService,route:ActivatedRoute){
  this.serviceId=route.snapshot.queryParamMap.get('service')??localStorage.getItem('book-service')??'';
  this.workerId=route.snapshot.queryParamMap.get('worker')??localStorage.getItem('book-worker')??'any';
  this.branchId=this.store.resolveBranchId(route.snapshot.queryParamMap.get('branch')??localStorage.getItem('book-branch'));
  this.syncBranchFromWorker();
  window.addEventListener('book-prefill',this.prefill);void this.store.refreshMyBookings();
  setTimeout(()=>{if(!this.serviceId)this.serviceId=this.store.services()[0]?.id??'';this.refreshAvailability();},0);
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
   // Saved/pre-chosen worker who cannot do the selected package at
   // this branch: reset to First available once real data has loaded.
   if(workers.length&&services.length&&this.branchId&&this.serviceId
     &&this.ensureWorkerValid())later();
  });
 }
 ngOnDestroy(){window.removeEventListener('book-prefill',this.prefill);}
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
 price(b:Booking){return this.store.services().find(s=>s.id===b.serviceId)?.price.toLocaleString()??'';}
 private mins(t:string){const[h,m]=t.split(':').map(Number);return h*60+(m||0);}
 private service(){return this.store.services().find(s=>s.id===this.serviceId);}
 /** Workers at a branch who can do the selected service/package.
  * Mirrors the backend: linked serviceIds first, specialties fallback. */
 capableAtBranch(branchId:string){
  const svc=this.service();
  return this.store.workersForBranch(branchId).filter(w=>canWorkerDoService(w,svc));
 }
 capableWorkers(){return this.capableAtBranch(this.branchId);}
 /** Another branch that does have a worker for this service, if any. */
 branchWithCapable(){
  if(!this.branchId||this.capableWorkers().length)return null;
  return this.store.activeBranches().find(b=>b.id!==this.branchId&&this.capableAtBranch(b.id).length>0)??null;
 }
 noCapableMessage(){
  if(!this.branchId||!this.serviceId||this.capableWorkers().length)return '';
  const svc=this.service();
  const branch=this.store.branchById(this.branchId);
  const alt=this.branchWithCapable();
  return `No worker for ${svc?.name??'this service'} at ${branch?.name??'this branch'} yet. `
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
 onServiceChange(id:string){
  this.serviceId=id;this.time='';
  this.ensureWorkerValid();
  this.refreshAvailability();
 }
 /** Workers who could take this booking on the chosen day/time.
  * Missing worker days/hours follow the salon hours for that day. */
 private workersFor(t:string){
  const day=new Date(`${this.date}T12:00:00Z`).getUTCDay();
  const dur=this.service()?.durationMin??60;
  const {open,close}=this.store.hoursForDay(day);
  const pool=this.workerId==='any'?this.capableWorkers():this.capableWorkers().filter(w=>w.id===this.workerId);
  return pool.filter(w=>workerAvailableForSlot(w,
    {day,time:t,durationMin:dur,salonOpen:open,salonClose:close}));
 }
 displaySlots(){
  const api=this.availability();
  const base=api?.length?api.map(s=>s.time):this.store.slots();
  return [...new Set([...base,...this.store.slots()])].sort();
 }
 slotDisabled(t:string){
  if(!this.branchId||!this.date||!this.serviceId)return true;
  const day=new Date(`${this.date}T12:00:00Z`).getUTCDay();
  const settings=this.store.settings();
  if(settings.openDays?.length&&!settings.openDays.includes(day))return true;
  // Saved salon hours (Mon-Sat from settings, Sunday from the
  // owner-editable Sunday hours). A long package must also FINISH
  // before closing, so late starts are disabled.
  const {open,close}=this.store.hoursForDay(day,settings);
  const dur=this.service()?.durationMin??60;
  if(this.mins(t)<this.mins(open)||this.mins(t)+dur>this.mins(close))return true;
  if(this.workersFor(t).length===0)return true;
  const now=this.salonNow();
  if(this.date<now.date)return true;
  // Grace period in Africa/Addis_Ababa salon time (not PC/browser local
  // time): a slot stays open through its whole hour and disables when
  // the next hour starts. E.g. Ethiopian 7:00 stays open at 7:17, 7:45
  // and 7:59, and disables at 8:00 if it was not booked.
  if(this.date===now.date&&this.mins(t)+60<=now.minutes)return true;
  const api=this.availability();
  if(api){const slot=api.find(s=>s.time===t);if(slot)return !slot.available;}
  return this.store.isSlotTaken(this.date,t,this.workerId,this.branchId);
 }
 noTimesMessage(){
  if(!this.branchId)return 'Choose your branch above first, then pick a time.';
  if(this.noCapableMessage())return this.noCapableMessage();
  if(!this.date||!this.serviceId)return '';
  if(this.displaySlots().some(t=>!this.slotDisabled(t)))return '';
  const svc=this.service();
  if(this.workerId!=='any'&&this.capableWorkers().every(w=>w.id!==this.workerId)){
   const w=this.store.workers().find(x=>x.id===this.workerId);
   return `${w?.name??'That worker'} does not do ${svc?.name??'this service'}. Please choose another worker, or “First available”.`;
  }
  const now=this.salonNow();
  if(this.date===now.date)return 'No times are left today for this service. Please choose tomorrow or another day.';
  return 'No times are available on this day for this service and worker. Please choose another day or another worker.';
 }
 async refreshAvailability(){
  const seq=++this.availabilitySeq;
  if(this.time&&this.slotDisabled(this.time))this.time='';
  if(!this.date||!this.serviceId){this.availability.set(null);return;}
  // Drop the previous service/date answer while checking, so stale
  // all-disabled slots never flash for the new selection.
  this.availability.set(null);
  this.availabilityLoading.set(true);
  const slots=await this.store.getAvailability(this.date,this.workerId,this.serviceId,this.branchId);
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
  if(!this.serviceId)return this.error.set('Please choose a service.');
  if(!this.time||this.slotDisabled(this.time))return this.error.set('Please choose an available time.');
  if(this.name.trim().length<2)return this.error.set('Please enter your name.');
  if(!/^(\+251|0)?[79]\d{8}$/.test(this.phone.replace(/[\s-]/g,'')))return this.error.set('Please enter a valid Ethiopian phone number.');
  this.busy.set(true);
  try{const b=await this.store.createBooking({serviceId:this.serviceId,workerId:this.workerId,branchId:this.branchId,date:this.date,time:this.time,customerName:this.name.trim(),phone:this.phone.trim(),notes:this.notes.trim()});
  this.done.set(b);this.time='';this.refreshAvailability();}catch{this.error.set('That time could not be booked — it may have just been taken. Please pick another time.');this.refreshAvailability();}
  finally{this.busy.set(false);}
 }
 async cancel(){const ok=await this.store.cancelBooking(this.cancelCode,this.cancelPhone);this.cancelOk.set(ok);
 this.cancelMsg.set(ok?'Your booking has been cancelled. We hope to see you another day!':'We could not find that booking. Check the code and phone number.');
 if(ok){this.cancelCode='';this.cancelPhone='';this.refreshAvailability();}}
}
