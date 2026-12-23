export type Category = 'Hair' | 'Makeup' | 'Nails' | 'Bridal & Packages';
export const CATEGORIES: Category[] = ['Hair', 'Makeup', 'Nails', 'Bridal & Packages'];
export interface Service { id:string; name:string; category:Category; description:string; price:number; durationMin:number; imageUrl:string; active:boolean; popular?:boolean; }
export interface Branch { id:string; name:string; location:string; phone:string; hours:string; mapUrl:string; mapQuery:string; isActive:boolean; sortOrder:number; }
export interface Worker { id:string; branchId?:string; branchName?:string; name:string; role:string; specialties:Category[]; bio:string; rating:number; ratingAverage?:number; ratingCount?:number; imageUrl:string; active:boolean; days?:number[]; startTime?:string; endTime?:string; }
export interface WorkerRating { id:string; bookingId:string; workerId:string; workerName:string; serviceName:string; customerName:string; displayName:string; stars:number; comment:string; hidden:boolean; bookingDate:string; bookingTime:string; bookingCode:string; createdAt:string; updatedAt:string; }
export interface WorkerRanking { id:string; name:string; role:string; imageUrl:string; active:boolean; ratingAverage:number; ratingCount:number; totalRatings:number; }
export interface WorkerRatingsOverview { ranking:WorkerRanking[]; totalRatings:number; visibleRatings:number; recent:WorkerRating[]; }
export interface GalleryItem { id:string; title:string; category:Category; imageUrl:string; caption:string; }
export interface Review { id:string; name:string; area?:string; service:string; rating:number; text:string; }
export type BookingStatus='pending'|'confirmed'|'cancelled'|'finished'|'no-show'|'released';
export interface Booking { id:string; code:string; serviceId:string; workerId:string; branchId?:string; branchName?:string; date:string; time:string; customerName:string; phone:string; status:BookingStatus; notes?:string; walkIn?:boolean; }
export interface BlockedSlot { id:string; date:string; time:string; workerId:string; reason:string; }
export interface WebsiteContent {
  topStripText:string; headerBrand:string; headerSubtitle:string;
  navServices:string; navGallery:string; navPrices:string; navTeam:string; navReviews:string; navVisit:string;
  ownerButton:string; bookButton:string; mobileCallButton:string; mobileBookButton:string;
  heroEyebrow:string; heroTitle:string; heroText:string; heroPrimaryButton:string; heroSecondaryButton:string;
  heroStats:{value:string;label:string}[]; heroCaptionTitle:string; heroCaptionText:string;
  doors:{name:string;text:string;imageUrl:string}[];
  servicesHeading:string; servicesText:string; servicesSearchPlaceholder:string; servicesEmptyText:string;
  bridalEyebrow:string; bridalTitle:string; bridalText:string; bridalButton:string; bridalNote:string; bridalImageUrl:string;
  galleryHeading:string; galleryText:string; galleryEmptyText:string;
  priceHeading:string; priceText:string; teamHeading:string; teamText:string; teamBookPrefix:string;
  smallTitle:string; smallText:string; smallImageUrl:string; reviewsHeading:string;
  bookingHeading:string; bookingText:string; upcomingHeading:string; upcomingEmptyText:string;
  cancelHeading:string; cancelText:string;
  visitHeading:string; hoursHeading:string; weekdayHoursLabel:string; weekdayHours:string;
  sundayHoursLabel:string; sundayHours:string; hoursNote:string; questionsHeading:string;
  faqs:{question:string;answer:string}[];
  footerTitle:string; footerText:string; footerLine:string; footerOwnerButton:string;
}
export interface SalonSettings { name:string; tagline:string; phone:string; telegram:string; address:string; openTime:string; closeTime:string; slotMinutes:number; openDays:number[]; heroImageUrl?:string; content?:WebsiteContent; }
export interface Theme { name:string; bg:string; surface:string; surfaceAlt:string; text:string; muted:string; primary:string; primaryText:string; accent:string; border:string; }
