// Community content from the design's prototype, attached to real Spots near Champaign.
// Every other Spot keeps its real unknowns and has none of this.
import type { Answer, Direction, FieldUpdateKind, Hazard } from '../../api/contract'

interface Entry {
  overnightParking: Answer
  cellService: Answer
  gettingThere: string
  terrain: string
  horizon: string
  parkingNote: string
  hazards: Hazard[]
  viewingDirections: Direction[]
  ratings: [accessibility: number, darkness: number, safety: number]
  ratingCount: number
  photoCount: number
  heroCamera: string
  reviews: [author: string, date: string, text: string, camera: string][]
  updates: [kind: FieldUpdateKind, text: string, hoursAgo: number, author: string][]
}

export const COMMUNITY: Record<string, Entry> = {
  'atlas:233496': {
    overnightParking: 'yes', cellService: 'yes',
    gettingThere: 'Follow the gravel road past the nature center; the observing field is the second lot on the left.',
    terrain: 'Flat mowed grass, tripod-friendly', horizon: 'Open north and east; tree line to the south',
    parkingNote: 'Observing-field lot, open 24 hours', hazards: [], viewingDirections: ['north', 'east'],
    ratings: [4.6, 4.9, 4.7], ratingCount: 42, photoCount: 31, heroCamera: 'f/2.8 · 20s · ISO 3200',
    reviews: [
      ['Daniel', '2026-10-14', 'Milky Way core was obvious to the naked eye. Flat field, no stray lights except a faint dome toward Danville.', 'Sony A7 III · 20mm · f/1.8 · 15s · ISO 3200'],
      ['Leah', '2026-09-20', 'Had the field to ourselves after 9 pm. The lot is right beside the field, so hauling gear is easy.', 'Canon R6 · 14mm · f/2.8 · 20s · ISO 3200'],
    ],
    updates: [['road_access', 'Road to the observing field was regraded last week', 72, 'Daniel'], ['new_lighting', 'Farmhouse light to the south is now on a motion sensor', 336, 'Leah']],
  },
  'atlas:247943': {
    overnightParking: 'no', cellService: 'yes',
    gettingThere: 'The main gate locks at sunset. Use the roadside pullout just west of the gate and walk in about 200 m.',
    terrain: 'Open meadow, uneven ground', horizon: 'Wide open to the south',
    parkingNote: 'Gate closes at sunset; roadside only after dark', hazards: ['uneven_footing', 'unlit_trail'], viewingDirections: ['south'],
    ratings: [3.6, 4.0, 4.1], ratingCount: 27, photoCount: 12, heroCamera: 'f/1.8 · 10s · ISO 3200',
    reviews: [
      ['Maya', '2026-09-08', "Gorgeous southern horizon, but you can't drive in after dark. Bring a red headlamp for the walk.", 'Canon R6 · 24mm · f/1.4 · 10s · ISO 2500'],
      ['Ben', '2026-08-17', 'The walk in from the pullout is easy with a red light. The meadow horizon is the best part.', 'Nikon Z6 · 20mm · f/1.8 · 13s · ISO 2500'],
    ],
    updates: [['gate_closure', 'Main gate locked after sunset; use the roadside pullout', 48, 'Maya'], ['weather_ground', 'Meadow is soggy near the river after rain', 168, 'Omar']],
  },
  'atlas:233753': {
    overnightParking: 'yes', cellService: 'yes',
    gettingThere: 'Check in with the campground host before sunset; the meadow past loop A has the clearest view.',
    terrain: 'Grassy campsites, mostly level', horizon: 'Peoria glow low to the southeast',
    parkingNote: 'Campground lot, overnight with a camping permit', hazards: [], viewingDirections: ['north', 'west'],
    ratings: [4.3, 4.0, 4.4], ratingCount: 19, photoCount: 8, heroCamera: 'f/2 · 15s · ISO 6400',
    reviews: [
      ['Chris', '2026-08-23', "Great for a camp-and-stargaze night with the family. Peoria's glow is there but stays low.", 'Nikon Z6 · 14mm · f/2.8 · 20s · ISO 3200'],
      ['Ana', '2026-07-11', 'Good campsites and decent darkness overhead. Bring bug spray in summer.', 'Sony A7 III · 24mm · f/1.4 · 8s · ISO 3200'],
    ],
    updates: [['gate_closure', 'Campground loop B closed for repairs', 168, 'Chris']],
  },
  'atlas:233541': {
    overnightParking: 'yes', cellService: 'no',
    gettingThere: 'Park at the pullout about 200 m past the forest headquarters; the firebreak clearing is a five-minute walk.',
    terrain: 'Soft sand; bring tripod pads', horizon: 'Pines on most sides; open clearings',
    parkingNote: 'Roadside pullouts, open 24 hours', hazards: ['uneven_footing', 'wildlife'], viewingDirections: ['north', 'east', 'south'],
    ratings: [3.8, 4.6, 4.0], ratingCount: 14, photoCount: 10, heroCamera: 'f/2.8 · 25s · ISO 3200',
    reviews: [
      ['Leah', '2026-10-02', 'Seriously dark for central Illinois. Sand gets everywhere, so tripod pads helped a lot.', 'Fujifilm X-T4 · 16mm · f/1.4 · 13s · ISO 3200'],
      ['Omar', '2026-09-15', 'Clearings in the pines frame the sky nicely. Soft sand under the tripod, though.', 'Canon R5 · 15mm · f/2 · 15s · ISO 3200'],
    ],
    updates: [['weather_ground', 'Sand trails impassable after heavy rain', 24, 'Leah'], ['road_access', 'County road to the north pullout was regraded', 504, 'Ben']],
  },
  'atlas:233465': {
    overnightParking: 'yes', cellService: 'no',
    gettingThere: 'Use the lakeside lot by the boat ramp, and switch to parking lights before the last curve.',
    terrain: 'Firm grass by the lake', horizon: 'Open over the lake to the west',
    parkingNote: 'Campground lot, overnight with a permit', hazards: ['flooding'], viewingDirections: ['west'],
    ratings: [4.0, 4.8, 4.3], ratingCount: 21, photoCount: 15, heroCamera: 'f/2.8 · 20s · ISO 6400',
    reviews: [
      ['Omar', '2026-07-19', "The darkest sky I've found within a few hours of Champaign. No signal, so tell someone your plan.", 'Sony A7 IV · 20mm · f/1.8 · 20s · ISO 6400'],
      ['Maya', '2026-10-05', 'Dark enough for the zodiacal light in spring. The campground goes quiet after 10 pm.', 'Fujifilm X-T5 · 16mm · f/1.4 · 15s · ISO 3200'],
    ],
    updates: [['new_lighting', "Farmer's floodlight active to the north", 6, 'Omar'], ['road_access', 'Park road stays open after dark for registered campers', 720, 'Ana']],
  },
  'atlas:233567': {
    overnightParking: 'yes', cellService: 'no',
    gettingThere: 'The Observation Trail lot is paved and open all night; the overlook is a quarter-mile walk on stone.',
    terrain: 'Sandstone ledges; watch your footing', horizon: 'Sweeping view south and west',
    parkingNote: 'Observation-trail lot, open 24 hours', hazards: ['steep_drop_offs', 'uneven_footing'], viewingDirections: ['south', 'west'],
    ratings: [4.1, 5.0, 4.2], ratingCount: 64, photoCount: 48, heroCamera: 'f/1.8 · 13s · ISO 3200',
    reviews: [
      ['Priya', '2026-10-21', 'Unreal. The rock formations make every frame. Watch the ledges in the dark.', 'Canon R5 · 15mm · f/2 · 13s · ISO 3200'],
      ['Daniel', '2026-09-03', 'Arrive before dusk to learn the ledges. The darkest site in the state for us.', 'Sony A7 IV · 14mm · f/1.8 · 15s · ISO 3200'],
    ],
    updates: [['weather_ground', 'Valley fog most mornings this week', 48, 'Priya'], ['road_access', 'Gravel road to the lot has a few deep ruts', 168, 'Chris']],
  },
  'atlas:233539': {
    overnightParking: 'no', cellService: 'yes',
    gettingThere: 'Arrive before 10 pm when the lot gate closes; the dam walkway faces west, away from Chicago.',
    terrain: 'Lawn by the lake, level', horizon: 'Chicago glow to the east',
    parkingNote: 'Lot closes at 10 pm', hazards: [], viewingDirections: ['west'],
    ratings: [4.5, 3.2, 4.5], ratingCount: 33, photoCount: 9, heroCamera: 'f/2.8 · 8s · ISO 1600',
    reviews: [
      ['Ben', '2026-06-12', "Fine for the Moon and planets, too bright for faint targets. The new boat-launch lights don't help.", 'iPhone 15 Pro · Night mode · 10s'],
      ['Chris', '2026-05-09', 'Easy access and feels safe, but the glow to the east is strong.', 'Pixel 8 · Astrophotography mode · 4 min'],
    ],
    updates: [['new_lighting', 'New LED lights at the boat launch', 120, 'Ben']],
  },
  'atlas:233433': {
    overnightParking: 'no', cellService: 'yes',
    gettingThere: 'Use the lodge lot after dark; the overlook trails close at sunset.',
    terrain: 'Rocky bluff overlooks', horizon: 'Open over the river to the north',
    parkingNote: 'Lots close at sunset', hazards: ['steep_drop_offs'], viewingDirections: ['north'],
    ratings: [4.4, 3.4, 4.0], ratingCount: 51, photoCount: 20, heroCamera: 'f/2.8 · 10s · ISO 1600',
    reviews: [
      ['Ana', '2026-05-18', 'Lovely at sunset, but the trails close after dark. Good for a quick river shot from the lodge lot.', 'Nikon Z5 · 24mm · f/2.8 · 8s · ISO 1600'],
      ['Priya', '2026-04-10', 'Good for planets from the lodge lot. Not a deep-sky site.', 'Canon R6 · 50mm · f/2 · 2s · ISO 800'],
    ],
    updates: [['gate_closure', 'Overlook trails closed after dark; use the lodge lot', 96, 'Ana']],
  },
}
