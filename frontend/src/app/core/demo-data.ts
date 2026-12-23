import { Booking, Branch, GalleryItem, Review, SalonSettings, Service, Worker } from './models';
import { DEFAULT_CONTENT } from './website-content';
/** Exact demo content/photos shown until / if the API is unreachable. */
export const DEMO_SETTINGS: SalonSettings = { name:'Hilina Beauty Salon and Spa', tagline:'Hair, makeup, nails & bridal beauty in the heart of Bole.', phone:'0911 23 45 67', telegram:'@LadiesCornerBeautySalon', address:'Bole Medhanialem, near Edna Mall\nAddis Ababa, Ethiopia', openTime:'09:00', closeTime:'20:00', slotMinutes:60, openDays:[0,1,2,3,4,5,6], heroImageUrl:'assets/photos/hair-1.jpg', content:DEFAULT_CONTENT };
/** Two placeholder branches shown until / if the branches API is
 * unreachable (old backend). The owner renames/edits the real branches
 * in the dashboard Branches tab; these are never sent as real records
 * unless the owner saves them against a backend that accepts them. */
export const DEMO_BRANCHES: Branch[] = [
  { id:'branch-1', name:'Branch 1', location:'Wesen, around Kota Zero', phone:'0911 23 45 67', hours:'Mon–Sat 09:00–20:00 · Sun 10:00–18:00', mapUrl:'', mapQuery:'Hilina Beauty Salon', isActive:true, sortOrder:1 },
  { id:'branch-2', name:'Branch 2', location:'Around Salitamret', phone:'0911 23 45 67', hours:'Mon–Sat 09:00–20:00 · Sun 10:00–18:00', mapUrl:'', mapQuery:'Around Salitamret', isActive:true, sortOrder:2 },
];
export const DEMO_SERVICES: Service[] = [
  { id:'s1', name:"Albaso / Shuruba styling", category:"Hair", description:"Traditional braided front with soft curls at the back, finished with oil shine.", price:1800, durationMin:120, imageUrl:'assets/photos/albaso.jpg', active:true, popular:true },
  { id:'s2', name:"Wash, blow-dry & style", category:"Hair", description:"Gentle wash, deep conditioner, blow-dry and curls or straight finish.", price:650, durationMin:60, imageUrl:'assets/photos/blowdry.jpg', active:true, popular:false },
  { id:'s3', name:"Haircut & finish", category:"Hair", description:"Cut shaped to your face, washed and styled before you leave.", price:500, durationMin:45, imageUrl:'assets/photos/haircut.jpg', active:true, popular:false },
  { id:'s4', name:"Braids — medium, with extensions", category:"Hair", description:"Neat parts, not too tight. Bring your own hair or buy from the salon.", price:2500, durationMin:240, imageUrl:'assets/photos/braids.jpg', active:true, popular:false },
  { id:'s5', name:"Hair colour", category:"Hair", description:"Full colour or highlights. We check your hair first and tell you honestly what it can take.", price:2200, durationMin:150, imageUrl:'assets/photos/colour.jpg', active:true, popular:false },
  { id:'s6', name:"Keratin / smoothing treatment", category:"Hair", description:"For frizzy hair that is hard to manage. Lasts about 3 months with care.", price:4500, durationMin:180, imageUrl:'assets/photos/keratin.jpg', active:true, popular:false },
  { id:'s7', name:"Everyday makeup", category:"Makeup", description:"Soft, natural look for work, photos or a day out. Lashes included if you want them.", price:1200, durationMin:45, imageUrl:'assets/photos/makeup-natural.jpg', active:true, popular:false },
  { id:'s8', name:"Party / evening makeup", category:"Makeup", description:"Full glam with lashes, contour and a lip colour that lasts the night.", price:1800, durationMin:60, imageUrl:'assets/photos/makeup-party.jpg', active:true, popular:true },
  { id:'s9', name:"Bridal makeup", category:"Makeup", description:"Trial session included. We match your skin tone properly — no grey face in photos.", price:3500, durationMin:90, imageUrl:'assets/photos/bridal-makeup.jpg', active:true, popular:false },
  { id:'s10', name:"Eyebrow shaping & tint", category:"Makeup", description:"Clean shape that still looks like your own brows.", price:350, durationMin:25, imageUrl:'assets/photos/brows.jpg', active:true, popular:false },
  { id:'s11', name:"Classic manicure", category:"Nails", description:"Soak, cuticle care, shaping and polish in your colour.", price:450, durationMin:40, imageUrl:'assets/photos/nails-classic.jpg', active:true, popular:false },
  { id:'s12', name:"Gel polish — hands", category:"Nails", description:"Shiny gel that stays 2–3 weeks. French tips available.", price:800, durationMin:50, imageUrl:'assets/photos/nails-gel.jpg', active:true, popular:true },
  { id:'s13', name:"Acrylic / gel extensions", category:"Nails", description:"Almond, square or coffin shape, with simple nail art included.", price:1600, durationMin:90, imageUrl:'assets/photos/nails-extensions.jpg', active:true, popular:false },
  { id:'s14', name:"Pedicure with foot scrub", category:"Nails", description:"Warm soak, scrub, massage and polish. Your feet will thank you.", price:700, durationMin:55, imageUrl:'assets/photos/pedicure.jpg', active:true, popular:false },
  { id:'s15', name:"Bride's full package", category:"Bridal & Packages", description:"Hair (albaso or updo), bridal makeup, nails and lashes. Trial day included, tea and snacks on the day.", price:8500, durationMin:240, imageUrl:'assets/photos/bride-package.jpg', active:true, popular:true },
  { id:'s16', name:"Bridesmaids package (per person)", category:"Bridal & Packages", description:"Hair styling, party makeup and gel nails for the bride's girls.", price:2800, durationMin:120, imageUrl:'assets/photos/bridesmaids.jpg', active:true, popular:false },
  { id:'s17', name:"Mels / traditional day package", category:"Bridal & Packages", description:"Traditional hairstyle with gold accessories styling, makeup and henna-ready hands care.", price:5500, durationMin:180, imageUrl:'assets/photos/mels.jpg', active:true, popular:false },
  { id:'s18', name:"Weekend glow package", category:"Bridal & Packages", description:"Wash & style, everyday makeup and gel nails — ready for Saturday.", price:2400, durationMin:130, imageUrl:'assets/photos/curls.jpg', active:true, popular:false },
];
export const DEMO_WORKERS: Worker[] = [
  { id:'w1', branchId:'branch-1', branchName:'Branch 1', name:"Meron", role:"Owner · Bridal hair & albaso", specialties:["Hair", "Bridal & Packages"], bio:"10 years doing wedding hair in Addis. If it is your big day, ask for Meron.", rating:5, imageUrl:'assets/photos/worker-meron.jpg', active:true, days:[1, 2, 3, 4, 5, 6], startTime:'09:00', endTime:'20:00' },
  { id:'w2', branchId:'branch-1', branchName:'Branch 1', name:"Selam", role:"Makeup artist", specialties:["Makeup", "Bridal & Packages"], bio:"Known for soft glam that still looks like you. Good with sensitive skin.", rating:5, imageUrl:'assets/photos/worker-selam.jpg', active:true, days:[0, 2, 3, 4, 5, 6], startTime:'09:00', endTime:'20:00' },
  { id:'w3', branchId:'branch-2', branchName:'Branch 2', name:"Tigist", role:"Braids & colour", specialties:["Hair"], bio:"Fast, neat braids that are not painful. She will tell you if a colour will damage your hair.", rating:5, imageUrl:'assets/photos/worker-tigist.jpg', active:true, days:[1, 2, 3, 4, 5], startTime:'09:00', endTime:'20:00' },
  { id:'w4', branchId:'branch-2', branchName:'Branch 2', name:"Hanna", role:"Nails", specialties:["Nails"], bio:"French tips and clean gel work. Very patient with nail art pictures from your phone.", rating:5, imageUrl:'assets/photos/worker-hanna.jpg', active:true, days:[0, 3, 4, 5, 6], startTime:'09:00', endTime:'20:00' },
];
export const DEMO_GALLERY: GalleryItem[] = [
  { id:'g1', title:"Albaso with netela — mels day", category:"Bridal & Packages", imageUrl:'assets/photos/mels.jpg', caption:"Albaso with netela — mels day" },
  { id:'g2', title:"Bridal hair & gold set", category:"Hair", imageUrl:'assets/photos/albaso.jpg', caption:"Bridal hair & gold set" },
  { id:'g3', title:"Makeup finishing touch", category:"Makeup", imageUrl:'assets/photos/makeup-party.jpg', caption:"Makeup finishing touch" },
  { id:'g4', title:"French gel nails", category:"Nails", imageUrl:'assets/photos/nails-gel.jpg', caption:"French gel nails" },
  { id:'g5', title:"Fresh manicure", category:"Nails", imageUrl:'assets/photos/nails-almond.jpg', caption:"Fresh manicure" },
  { id:'g6', title:"Party makeup in progress", category:"Makeup", imageUrl:'assets/photos/makeup-application.jpg', caption:"Party makeup in progress" },
  { id:'g7', title:"Inside our salon in Bole", category:"Hair", imageUrl:'assets/photos/salon-interior.jpg', caption:"Inside our salon in Bole" },
  { id:'g8', title:"Bridesmaids together", category:"Bridal & Packages", imageUrl:'assets/photos/bridesmaids.jpg', caption:"Bridesmaids together" },
  { id:'g9', title:"Red gel nails", category:"Nails", imageUrl:'assets/photos/nails-red.jpg', caption:"Red gel nails" },
  { id:'g10', title:"Sleek keratin finish", category:"Hair", imageUrl:'assets/photos/keratin.jpg', caption:"Sleek keratin finish" },
];
export const DEMO_REVIEWS: Review[] = [
  { id:'r1', name:"Bethlehem T.", area:"Bole", service:"Bride's full package", rating:5, text:"Meron did my albaso for my mels. It stayed beautiful the whole day and she was so calm when I was nervous. My mother also did her hair here." },
  { id:'r2', name:"Rahel A.", area:"CMC", service:"Party makeup", rating:5, text:"Finally a salon that matches my skin colour correctly for makeup. No light face. Selam understands Habesha skin." },
  { id:'r3', name:"Marta G.", area:"Gerji", service:"Gel polish", rating:5, text:"Hanna's gel nails last me three weeks, even with washing dishes at home. I book every month now." },
  { id:'r4', name:"Saron D.", area:"Summit", service:"Hair colour advice", rating:5, text:"Prices are fair and they don't push you to buy things. Tigist told me to wait before colouring because my hair was weak. I trust them." },
]; 
export const DEMO_BOOKINGS: Booking[] = [];
