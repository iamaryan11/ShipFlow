import bcrypt from 'bcrypt';
import jwt from 'jsonwebtoken';
import { redisClient } from "../configs/redisDb.js";
import { User } from "../models/user.js";
import { validateUserOnboardPaylaod } from "../utils/validateUser.js";
export async function adminRegister(req,res,next){
    try{
        validateUserOnboardPaylaod(req.body);
        const{userName,emailId,password}=req.body;

        req.body.password=await bcrypt.hash(password,10);

        const user=await User.create(req.body);

        const token=jwt.sign({_id:user._id,emailId:user.emailId,pursuit:user.pursuit},process.env.JWT_KEY,{expiresIn:60*60});

        res.cookie('token',token,{maxAge:60*60*1000});

        const sendAdminOnboardReply={
            userName:user.userName,
            emailId:user.emailId, // we not send this later
            _id:user._id, // will not send this later
            pursuit:user.pursuit,
        }
        res.status(201).json({
            message:`Admin registered successfully`,
        })
    }
    catch(err){
        console.log(`An error occured while registering admin ${err}`)
        res.status(500).json({
            message:`An error occured while registering as Admin ${err}`
        })
    }
}