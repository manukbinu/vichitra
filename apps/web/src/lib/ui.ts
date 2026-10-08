/**
 * Interface chrome that settings.json has no field for yet: accessibility labels, nav
 * labels, section labels on /events and lightbox controls. Everything the owner writes
 * (headings, copy, CTAs, names, FAQ, contact details) comes from the content files.
 * Kept in one place so these can move into a future `settings.ui` section unchanged.
 */
export const UI = {
  skipToContent: 'Skip to content',
  home: 'Home',
  mainNav: 'Main',
  footerNav: 'Footer',
  events: 'Events & offers',
  contact: 'Contact',
  menu: 'Menu',
  closeMenu: 'Close menu',
  book: 'Book',
  call: 'Call',
  whatsapp: 'WhatsApp',
  instagram: 'Instagram',
  email: 'Email',
  bookOptions: 'Booking options',
  announcement: 'Announcement',
  dismissAnnouncement: 'Dismiss announcement',
  loading: 'Loading',
  pageLoading: 'Loading page',
  // Category pages + lightbox
  filterByTag: 'Filter designs',
  allTags: 'All',
  designs: 'Designs',
  bookDesign: 'Book this design on WhatsApp',
  closeDesign: 'Close',
  prevDesign: 'Previous design',
  nextDesign: 'Next design',
  designOf: (i: number, n: number) => `${i} of ${n}`,
  tomorrowTry: (name: string) => `Tomorrow, try ${name}`,
  noMatches: 'No designs with this tag yet.',
  // Events
  liveNow: 'Live now',
  comingUp: 'Coming up',
  past: 'Past',
  starts: 'Starts',
  ends: 'Ends',
  ended: 'Ended',
  copyCode: 'Copy code',
  copied: 'Copied',
  couponCode: 'Coupon code',
  venue: 'Venue',
  directions: 'Directions',
  // Visit
  hours: 'Hours',
  closed: 'Closed',
  address: 'Address',
  showMap: 'Show map',
  mapNote: 'Loads Google Maps',
  openInMaps: 'Open in Google Maps',
  mapTitle: 'Studio location map',
  // Errors
  errorHeading: 'This page could not load.',
  errorBody: 'Please reload. You can still reach us on WhatsApp or by phone.',
  reload: 'Reload',
  // Misc
  explore: 'Explore',
  backHome: 'Back to home',
  followHandle: (handle: string) => `@${handle.replace(/^@/, '')}`,
} as const;
