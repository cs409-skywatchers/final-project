import { authHandlers } from './auth'
import { fieldUpdateHandlers } from './fieldUpdates'
import { photoHandlers } from './photos'
import { reviewHandlers } from './reviews'
import { savedHandlers } from './saved'
import { spotHandlers } from './spots'
import { profileHandlers } from './profile'

export const handlers = [
  ...spotHandlers, ...authHandlers, ...savedHandlers, ...reviewHandlers, ...fieldUpdateHandlers, ...photoHandlers, ...profileHandlers,
]
