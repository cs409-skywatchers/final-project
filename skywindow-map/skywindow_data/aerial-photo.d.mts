export function aerialPhoto(lat: number, lng: number): {
  url: string; caption: string; credit: string; kind: 'aerial_reference'
} | null
