// Flights and trains to and from Thiruvananthapuram, for delegates planning their journey.
// Sources (read December 2026): Wikipedia, "Thiruvananthapuram International Airport" (airlines and
// destinations) and "Thiruvananthapuram Central railway station" (major trains); Netravati Express
// running days from RailYatri. Airline routes change by season, so the page tells visitors to check
// with the airline or IRCTC before booking. No timings are given here on purpose: they change.

export interface FlightRoute { city: string; airlines: string[] }
export interface Train { number: string; name: string; route: string; note?: string }

export const AIRPORT = {
  name: 'Thiruvananthapuram International Airport (TRV)',
  distance: 'About 15 km from Hotel Udayasamudra, Kovalam: a 20 to 25 minute drive.',
};

export const DOMESTIC_FLIGHTS: FlightRoute[] = [
  { city: 'Delhi', airlines: ['Air India', 'IndiGo'] },
  { city: 'Mumbai', airlines: ['Air India', 'IndiGo'] },
  { city: 'Navi Mumbai', airlines: ['IndiGo'] },
  { city: 'Bengaluru', airlines: ['Air India Express', 'IndiGo'] },
  { city: 'Chennai', airlines: ['Air India Express', 'IndiGo'] },
  { city: 'Hyderabad', airlines: ['Air India Express', 'IndiGo'] },
  { city: 'Pune', airlines: ['IndiGo'] },
  { city: 'Kochi', airlines: ['Air India Express', 'IndiGo'] },
  { city: 'Kannur', airlines: ['Air India Express', 'IndiGo'] },
  { city: 'Mangaluru', airlines: ['Air India Express'] },
  { city: 'Tiruchirappalli', airlines: ['Air India Express'] },
];

export const INTERNATIONAL_FLIGHTS: FlightRoute[] = [
  { city: 'Dubai', airlines: ['Emirates', 'Air India Express'] },
  { city: 'Abu Dhabi', airlines: ['Etihad Airways', 'Air Arabia', 'Air India Express'] },
  { city: 'Sharjah', airlines: ['Air Arabia', 'Air India Express', 'IndiGo'] },
  { city: 'Doha', airlines: ['Qatar Airways', 'Air India Express'] },
  { city: 'Muscat', airlines: ['Oman Air', 'Air India Express'] },
  { city: 'Bahrain', airlines: ['Gulf Air', 'Air India Express'] },
  { city: 'Kuwait City', airlines: ['Kuwait Airways', 'Jazeera Airways'] },
  { city: 'Riyadh and Dammam', airlines: ['Air India Express'] },
  { city: 'Singapore', airlines: ['Scoot'] },
  { city: 'Kuala Lumpur', airlines: ['Malaysia Airlines', 'AirAsia'] },
  { city: 'Colombo', airlines: ['SriLankan Airlines'] },
  { city: 'Malé', airlines: ['IndiGo', 'Maldivian'] },
];

export const STATION = {
  name: 'Thiruvananthapuram Central (TVC)',
  distance: 'About 13 km from Hotel Udayasamudra, Kovalam: a 25 to 30 minute drive.',
};

export const TRAINS: Train[] = [
  { number: '12625 / 12626', name: 'Kerala Express', route: 'New Delhi' },
  { number: '12431 / 12432', name: 'Rajdhani Express', route: 'Delhi (Hazrat Nizamuddin)', note: 'Not daily' },
  { number: '16346 / 16345', name: 'Netravati Express', route: 'Mumbai (Lokmanya Tilak Terminus)', note: 'Daily' },
  { number: '12624 / 12623', name: 'Chennai Mail', route: 'Chennai' },
  { number: '16122 / 16121', name: 'Amrit Bharat Express', route: 'Chennai' },
  { number: '20630 / 20629', name: 'Sabari Express', route: 'Hyderabad' },
  { number: '20634 / 20633', name: 'Vande Bharat Express', route: 'Kasaragod, via Kochi' },
  { number: '20632 / 20631', name: 'Vande Bharat Express', route: 'Mangaluru, via Kochi' },
];
