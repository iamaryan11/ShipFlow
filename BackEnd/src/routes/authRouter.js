import express from 'express'
import { register,login,logout } from '../Controllers/auth.js';
import { userMiddleware } from '../middlewares/userMiddleware.js';
export const authRouter=express.Router();


authRouter.post('/login',login)
authRouter.post('/logout',userMiddleware,logout);