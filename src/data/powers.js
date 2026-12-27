// Power-ups that turn up on the track. Numbers here are safe to change.
// time: seconds it lasts (0: works at once). share: how often it turns up against the others. icon: drawn in a 24 by 24 box.
export const COIN = 5; // credits for each coin
export const POWERS = {
  nitro: { name: 'Full boost', text: 'Your boost tank is full', color: '#ff7a1a', time: 0, share: 5, icon: 'M13.5 1.500 4 14h6.500L9 22.500 20 9.500h-7z' },
  shield: { name: 'Shield', text: 'Hits can’t hurt you', color: '#3d8bff', time: 8, share: 4, icon: 'M12 1.500 21 5v7c0 5-3.800 8.700-9 10.500C6.800 20.700 3 17 3 12V5z' },
  magnet: { name: 'Coin magnet', text: 'Coins come to you', color: '#ff3d5e', time: 10, share: 4, icon: 'M3 3h6v9a3 3 0 0 0 6 0V3h6v9a9 9 0 0 1-18 0z' },
  double: { name: 'Double coins', text: 'Every coin counts twice', color: '#ffc21a', time: 12, share: 3, icon: 'M9 3a7 7 0 1 0 0 14A7 7 0 0 0 9 3zM17.500 7.500a8.500 8.500 0 0 1-8 11.400 7 7 0 1 0 8-11.400z' },
  repair: { name: 'Repair', text: 'Good as new', color: '#2fd07a', time: 0, share: 3, icon: 'M9 2h6v7h7v6h-7v7H9v-7H2V9h7z' },
  charge: { name: 'Pulse charge', text: 'Three shots, ready now', color: '#18c8f0', time: 0, share: 3, icon: 'M12 2a10 10 0 1 0 0 20 10 10 0 0 0 0-20zm0 4a6 6 0 1 1 0 12 6 6 0 0 1 0-12zm0 3.500a2.500 2.500 0 1 0 0 5 2.500 2.500 0 0 0 0-5z' },
  jammer: { name: 'Radio jammer', text: 'Every police car drops back', color: '#a667ff', time: 0, share: 4, police: true, icon: 'M11 9h2l3 13h-8zM12 3a3 3 0 1 1 0 6 3 3 0 0 1 0-6zM4 1.500 6 3a7 7 0 0 0 0 7L4 11.500a9.500 9.500 0 0 1 0-10zM20 1.500a9.500 9.500 0 0 1 0 10L18 10a7 7 0 0 0 0-7z' },
};
