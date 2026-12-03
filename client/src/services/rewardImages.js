const offerImages = {
  flight: 'flight', train: 'train', hotel: 'hotel', streaming: 'streaming',
  shopping: 'gift', dining: 'dining', delivery: 'dining', cashback: 'cashback',
}

const benefitImages = {
  travel_credit: 'flight', hotel_credit: 'hotel', lounge_visit: 'hotel',
  dining_credit: 'dining', entertainment_credit: 'streaming', retail_credit: 'gift',
}

const imageUrl = name => import.meta.env.BASE_URL + 'rewards/' + name + '.jpg'

export const offerImage = id => imageUrl(offerImages[id] ?? 'gift')
export const benefitImage = category => imageUrl(benefitImages[category] ?? 'cashback')
