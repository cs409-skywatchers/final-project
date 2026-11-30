import { authHandlers } from './auth'
import { fieldUpdateHandlers } from './fieldUpdates'
import { photoHandlers } from './photos'
import { reviewHandlers } from './reviews'
import { savedHandlers } from './saved'
import { spotHandlers } from './spots'

export const handlers = [
  ...spotHandlers, ...authHandlers, ...savedHandlers, ...reviewHandlers, ...fieldUpdateHandlers, ...photoHandlers,
]
