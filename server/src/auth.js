import jwt from 'jsonwebtoken'

export const COOKIE_NAME = 'sw_token'
const MAX_AGE_MS = 7*24*60*60*1000

if (!process.env.JWT_SECRET){
    throw new Error('JWT_SECRET is not set')
}

export function setAuthCookie(res, userId){
    const token = jwt.sign({sub: userId}, process.env.JWT_SECRET, {expiresIn:'7d'})
    res.cookie(COOKIE_NAME, token, {httpOnly:true, sameSite:'lax',secure: process.env.NODE_ENV === 'production', maxAge: MAX_AGE_MS})
}

export function clearAuthCookie(res){
    res.clearCookie(COOKIE_NAME, {httpOnly:true,sameSite:'lax',secure: process.env.NODE_ENV === 'production'})
}