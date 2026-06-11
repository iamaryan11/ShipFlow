import jwt from 'jsonwebtoken';
import { User } from '../models/user.js';
import { redisClient } from '../configs/redisDb.js';

export async function userMiddleware(req,res,next){
    // middlewares me we use the next() kyuki hume uske bdd kuch karana hai like login ye fir koi specific services provide krni ho, paid plans etc
    try{
        // console.log(req)
        // console.log(req.cookies.token)
        // console.log('here is the cookies object ',req.cookies)
        const {token}=req.cookies;
        // console.log(`the token is ${token}`)
        // console.log('the token in the clean print is ',token)
        if(!token){
            throw new Error(`Token is not present for this user`);
        }

        // we verify the obtained token here from the jwt.verify
        const payload= jwt.verify(token,process.env.JWT_KEY);
        const {_id}=payload;
        if(!_id){
            throw new Error(`Invalid token Id, (Id not present)`)
        }

        const result=await User.findById(_id);

        if(!result){
            throw new Error(`User does not exist`)
        }

        // check whether the token is not in redis blocked token list
        const IsBlocked=await redisClient.exists(`token:${token}`);
        if(IsBlocked){
            throw new Error(`Token is blocked`)
        }
        req.result=result;

        // if everything is fine then only run the next(), like login or some other services
        next();
    }
    catch(err){
        console.log(`Error from user middleware ${err}`)
        res.status(500).json({
            message:`An error occured from the user middleware ${err}`,
        })
    }
}

// in the same flow we check user ne konsi services le rkhi hai just like this finding them by the id (fetching their info from db, as jb bhi wo kuch buy krenge to wo db me to update hoga hi)