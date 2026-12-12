import { User } from "../models/user.js";
import bcrypt from 'bcrypt';
import jwt from 'jsonwebtoken';
import { redisClient } from "../configs/redisDb.js";
import { validateUserOnboardPaylaod } from "../utils/validateUser.js";

export async function register(req,res,next){
    try{
        const {userName,emailId,password}=req.body;
        // console.log(req.body)
        validateUserOnboardPaylaod(req.body);
        console.log(req.body)
        if(!userName||!emailId||!password){
            // res.send(`Please enter all the information`);
            throw new Error('Some fields are missing, kindly recheck')
        }
        req.body.password=await bcrypt.hash(password,10);
        req.body.pursuit='normalUser'; 
        const user=await User.create(req.body);

        const token=jwt.sign({_id:user._id,emailId:emailId,pursuit:'normalUser'},process.env.JWT_KEY,{expiresIn:60*60})
        // console.log(user.userName)
        // console.log(user)
        const sendUserRegisterResponse={
            userName:user.userName,
            emailId:user.emailId, // dont send this later
            _id:user._id, // dont send this later too
            pursuit:user.pursuit,
        }
        res.cookie('token',token,{maxAge:60*60*1000});
        res.status(201).json({
            user:sendUserRegisterResponse,
            message:'User Registered succesfully'
        })
    }catch(err){
        console.log(err)
        res.status(500).json({
            message:`An error occured while regitering the user ${err}`,
        })
    }
}



export async function login(req,res,next){
    try{
        const {emailId,password}=req.body;
        if(!emailId||!password){
            throw new Error("Invalid credentials");
        }
        const user=await User.findOne({emailId});
        console.log(user.userName);
        console.log(user.password);
        const match_password=await bcrypt.compare(password,user.password)

        if(!match_password){
            throw new Error('Invalid Credentials');
        }

        const sendUserLoginResponse={
            userName:user.userName,
            emailId:user.emailId,
            _id:user._id,
            pursuit:user.pursuit,
        }

        const token=jwt.sign({_id:user._id,emailId:user.emailId,pursuit:user.pursuit},process.env.JWT_KEY,{expiresIn:60*60*1000});
        res.cookie('token',token,{maxAge: 60*60*1000});
        res.status(200).json({
            user:sendUserLoginResponse,
            message:`Login sucessful`,
        })

    }catch(err){
        console.log(err);
        res.status(500).json({
            message:`An error occured while logging In ${err}`,
        })
    }
}

export async function logout(req,res,next){
    try{
        const {token}=req.cookies;
        console.log(`the cookies object ${req.cookies}`)
        console.log(token);

        const payload=jwt.decode(token);
        console.log(`logging the payload for checking purpose ${payload}`)
        await redisClient.set(`token:${token}`,'Blocked');
        await redisClient.expiresAt(`token:${token}`,payload.exp);

        // expire the token as soon as this function runs(user hits logout)
        res.cookie("token",null,{expires:new Date(Date.now())});
        res.send("Logged Out succefully");

    }
    catch(err){
        // res.status(503).send() OR we will send the res in json 
        res.status(503).json({
            message:`Error occured while logging out the user ${err}`
        })
    }
}

