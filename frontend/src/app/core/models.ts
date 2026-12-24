export type Category = 'Hair' | 'Makeup' | 'Nails' | 'Bridal & Packages';
export const CATEGORIES: Category[] = ['Hair', 'Makeup', 'Nails', 'Bridal & Packages'];
export interface Service { id:string; name:string; category:Category; description:string; price:number; durationMin:number; imageUrl:string; active:boolean; popular?:boolean; }
export interface Branch { id:string; name:string; location:string; phone:string; hours:string; mapUrl:string; mapQuery:string; isActive:boolean; sortOrder:number; }
export interface Worker { id:string; branchId?:string; branchName?:string; name:string; role:string; specialties:Category[]; serviceIds?:string[]; bio:string; rating:number; ratingAverage?:number; ratingCount?:number; imageUrl:string; active:boolean; days?:number[]; startTime?:string; endTime?:string; }
export interface WorkerRating { id:string; bookingId:string; workerId:string; workerName:string; serviceName:string; customerName:string; displayName:string; stars:number; comment:string; hidden:boolean; bookingDate:string; bookingTime:string; bookingCode:string; createdAt:string; updatedAt:string; }
export interface WorkerRanking { id:string; name:string; role:string; imageUrl:string; active:boolean; ratingAverage:number; ratingCount:number; totalRatings:number; }
export interface WorkerRatingsOverview { ranking:WorkerRanking[]; totalRatings:number; visibleRatings:number; recent:WorkerRating[]; }
export interface GalleryItem { id:string; title:string; category:Category; imageUrl:string; caption:string; }
export interface Review { id:string; name:string; area?:string; service:string; rating:number; text:string; }
export type BookingStatus='pending'|'confirmed'|'cancelled'|'finished'|'no-show'|'released';
export interface BookingServiceItem { id:string; serviceId:string; name:string; category?:string; price:number; durationMin:number; }
export interface Booking { id:string; code:string; serviceId:string; serviceIds?:string[]; services?:BookingServiceItem[]; serviceNames?:string; mainServiceId?:string; mainServiceName?:string; mainServiceDurationMin?:number|null; durationMin?:number; endTime?:string; finishTime?:string; nextAvailableTime?:string; workerId:string; serviceName?:string; workerName?:string; branchId?:string; branchName?:string; date:string; time:string; customerName:string; phone:string; status:BookingStatus; notes?:string; walkIn?:boolean; totalPrice?:number|null; financeEntryId?:string|null; paymentStatus?:FinanceStatus|null; paymentTotal?:number|null; amountPaid?:number|null; balanceDue?:number|null; refundDue?:number|null; }
export type FinanceEntryType='income'|'expense';
export type FinanceStatus='expected'|'partial'|'paid'|'void'|'refund_due'|'refunded';
export type PaymentMethod='Cash'|'Telebirr'|'Bank transfer'|'Card'|'Other';
export interface FinanceEntry { id:string; entryType:FinanceEntryType; source:'manual'|'booking'|'recurring'; bookingId?:string|null; serviceId?:string|null; branchId?:string|null; workerId?:string|null; recurringId?:string|null; entryDate:string; category:string; amount:number; tipAmount:number; amountPaid:number; refundedAmount:number; receivedAmount:number; totalDue:number; balanceDue:number; refundDue:number; status:FinanceStatus; paymentMethod?:PaymentMethod|null; paymentDate?:string|null; counterparty:string; reference:string; note:string; serviceName?:string|null; branchName?:string|null; workerName?:string|null; bookingCode?:string|null; bookingStatus?:BookingStatus|null; bookingCustomer?:string|null; bookingPhone?:string|null; bookingTime?:string|null; currency:string; createdAt:string; updatedAt:string; }
export interface FinancePayment { id:string; entryId:string; kind:'payment'|'refund'; amount:number; paymentMethod:PaymentMethod; paymentDate:string; reference:string; note:string; entryType?:FinanceEntryType; category?:string; serviceName?:string|null; branchName?:string|null; workerName?:string|null; createdAt:string; updatedAt:string; }
export interface FinanceRecurring { id:string; category:string; amount:number; branchId?:string|null; branchName?:string|null; counterparty:string; paymentMethod:PaymentMethod; reference:string; note:string; dayOfMonth:number; nextDueDate:string; lastPaidDate?:string|null; isActive:boolean; due?:boolean; overdue?:boolean; }
export interface FinanceBudget { id:string; category:string; branchId?:string|null; branchName?:string|null; monthlyAmount:number; month:string; spent:number; remaining:number; percent:number; warning:'ok'|'near'|'over'; }
export interface FinanceBreakdown { key:string; label:string; expected:number; received:number; outstanding:number; expenses:number; count:number; }
export interface FinanceOverview { summary:{expectedIncome:number;receivedIncome:number;outstandingBalance:number;refundDue:number;expenses:number;netProfit:number;projectedNet:number;incomeCount:number;expenseCount:number}; groupBy:'day'|'week'|'month'; chart:{label:string;expectedIncome:number;receivedIncome:number;expenses:number;net:number}[]; categories:FinanceBreakdown[]; services:FinanceBreakdown[]; workers:FinanceBreakdown[]; branches:FinanceBreakdown[]; dailyClosing:{method:PaymentMethod;incomeReceived:number;refunds:number;expensesPaid:number;net:number}[]; entries:FinanceEntry[]; payments:FinancePayment[]; bookingPayments:FinanceEntry[]; recurring:FinanceRecurring[]; budgets:FinanceBudget[]; categoryOptions:{income:string[];expense:string[]}; paymentMethods:PaymentMethod[]; }

export interface BlockedSlot { id:string; date:string; time:string; endTime?:string; workerId:string; reason:string; }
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
