import jwt from 'jsonwebtoken'
import {COOKIE_NAME} from "../auth.js";

export function requireAuth(req, res, next){
    const token = req.cookies?.[COOKIE_NAME]
    if (!token){
        return res.status(401).json({error:'auth_required'})
    }
    try{
        const payload = jwt.verify(token,process.env.JWT_SECRET,{algorithms:['HS256']})
        req.userId = payload.sub
        next()
    }
    catch{
        return res.status(401).json({error:'auth_required'})
    }
}