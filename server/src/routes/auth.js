import {Router} from 'express'
import bcrypt from 'bcryptjs'
import {z} from 'zod'
import {supabase} from "../db.js";
import {setAuthCookie, clearAuthCookie} from "../auth.js";
import {requireAuth} from "../middleware/requireAuth.js";

const router = Router()

const registerSchema = z.object({
    email: z.string().trim().toLowerCase().email().max(254),
    username: z.string().trim().min(3).max(30),
    password: z.string().min(8, 'Password must be at least 8 characters')
        .refine((p)=>Buffer.byteLength(p)<=72,'Password is too long')
})

router.post('/register',async (req,res) => {
    const parsed = registerSchema.safeParse(req.body ?? {})
    if (!parsed.success){
        return res.status(400).json({
            error: 'validation_error',
            fields: parsed.error.flatten().fieldErrors
        })
    }
    const {email, username, password} = parsed.data
    const password_hash = await bcrypt.hash(password, 12)
    const {data,error} = await supabase.from('users').insert({email, username, password_hash})
        .select('id,email,username,created_at').single()
    if (error){
        if (error.code === '23505'){
            const field = error.message.includes('username') ? 'username':'email'
            return res.status(409).json({error:'already_exists',field})
        }
        console.error(error)
        return res.status(500).json({error:'server_error'})
    }
    setAuthCookie(res,data.id)
    res.status(201).json({user:data})
})

const loginSchema = z.object({
    email: z.string().trim().toLowerCase().email(),
    password: z.string().min(1)
})

const DUMMY_HASH = bcrypt.hashSync('not-a-real-password',12)

router.post('/login',async (req,res) => {
    const parsed = loginSchema.safeParse(req.body ?? {})
    if (!parsed.success){
        return res.status(400).json({error: 'validation_error'})
    }
    const {email,password} = parsed.data
    const {data: user, error} = await supabase.from('users')
        .select('id,email,username,password_hash,created_at').eq('email',email).maybeSingle()
    if (error){
        console.error(error)
        return res.status(500).json({error:'server_error'})
    }
    const ok = await bcrypt.compare(password,user?.password_hash ?? DUMMY_HASH)
    if (!user || !ok){
        return res.status(401).json({error:'invalid_credentials'})
    }

    setAuthCookie(res,user.id)
    const {password_hash, ...safeUser} = user
    res.json({user: safeUser})
})

router.get('/me',requireAuth,async (req,res) => {
    const {data: user, error} = await supabase.from('users').select('id,email,username,created_at')
        .eq('id',req.userId).maybeSingle()
    if (error){
        console.error(error)
        return res.status(500).json({error:'server_error'})
    }
    if (!user){
        clearAuthCookie(res)
        return res.status(401).json({error:'auth_required'})
    }
    res.json({user})
})

router.post('/logout',(_req,res) => {
    clearAuthCookie(res)
    res.status(204).end()
})

export default router