import { mockId } from './seed';

/** Stores where customers collect Click & Collect orders. The first two are the warehouses. */
export const collectionStores = [
  { name: 'Trafford Park, Manchester', addressLine1: '14 Trafford Park Road', townCity: 'Manchester', postcode: 'M17 1AB', phone: '0161 496 0142', hours: 'Mon to Fri 7:00–17:30, Sat 8:00–12:00', instructions: 'Use the trade counter entrance at the side.', active: true },
  { name: 'Aston Cross, Birmingham', addressLine1: 'Unit 14, Meridian Business Park', townCity: 'Birmingham', postcode: 'B46 1HT', phone: '0121 496 0118', hours: 'Mon to Fri 7:00–17:00', instructions: '', active: true },
].map((store, i) => ({ id: mockId('0801', i + 1), ...store }));
