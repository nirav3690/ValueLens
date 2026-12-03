const pointsPerDollar = 100;

const offers = [
  { id: 'flight', category: 'travel', title: 'Flight booking discount', valueUSD: 25,
    description: 'Apply a sample discount to a domestic flight booked through a travel platform.' },
  { id: 'train', category: 'travel', title: 'Train ticket discount', valueUSD: 8,
    description: 'Try exchanging points for a discount on a rail booking.' },
  { id: 'hotel', category: 'travel', title: 'Hotel booking discount', valueUSD: 20,
    description: 'Use points toward a sample hotel reservation.' },
  { id: 'streaming', category: 'subscriptions', title: 'Streaming subscription credit', valueUSD: 12,
    description: 'Cover part of a monthly video or music subscription.' },
  { id: 'shopping', category: 'gift-cards', title: 'Shopping gift card', valueUSD: 15,
    description: 'Practice redeeming a gift card for an online marketplace.' },
  { id: 'dining', category: 'dining', title: 'Restaurant voucher', valueUSD: 10,
    description: 'Put points toward a meal at a participating restaurant in the simulation.' },
  { id: 'delivery', category: 'dining', title: 'Food delivery credit', valueUSD: 6,
    description: 'Apply a sample credit to a takeaway or delivery order.' },
  { id: 'cashback', category: 'cashback', title: 'Points to cashback', valueUSD: 10,
    description: 'Convert points into a simulated cash credit.' },
].map(offer => ({ ...offer, points: offer.valueUSD * pointsPerDollar }));

module.exports = { offers, pointsPerDollar };
