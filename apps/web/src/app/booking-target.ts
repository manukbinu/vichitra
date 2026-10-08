import { createContext, useContext } from 'react';

/**
 * Pages register their main booking CTA (a callback ref) so the floating pill appears
 * only after that CTA has scrolled out of view.
 */
export const BookingTargetContext = createContext<(el: Element | null) => void>(() => {});

export function useBookingTarget(): (el: Element | null) => void {
  return useContext(BookingTargetContext);
}

/** Route handle: a theme forced by the route (category pages, 404). */
export interface RouteHandle {
  theme?: 'agni' | 'chandra' | 'kaal';
}
