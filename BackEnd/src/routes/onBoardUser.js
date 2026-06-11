
import express from 'express';


import { register } from '../Controllers/auth.js';
import { adminRegister } from '../Controllers/adminAuth.js';
import { adminMiddleware } from '../middlewares/adminMiddleware.js';
export const onBoardRouter=express.Router();



onBoardRouter.post('/onboard-user',register);

// kyuki only existing admin can create new admisn
onBoardRouter.post('/genesis',adminMiddleware,adminRegister)




