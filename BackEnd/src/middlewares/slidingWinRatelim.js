import {redisClient} from "../configs/redisDb.js";
const windowSize=3600; // will put this in env afterwards
const maxRequest=60;

// will use it as a middleware
export async function rateLimiter(req,res,next){
    try{
        const key=`IP:${req.ip}`;
        const current_time=Date.now()/1000;
        const window_time=current_time-windowSize;
        await redisClient.zRemRangeByScore(key,0,window_time)
        const numberOfRequest=await redisClient.zCard(key);

        if(numberOfRequest>=maxRequest){
            throw new Error(`Number of requests exceeded, kindly visit later`)
        }
        await redisClient.zAdd(key,[{score:current_time,value:`${current_time}:${Math.random()}`}])

        await redisClient.expire(key,windowSize);

        // when everything is fine:
        next();
    }catch(err){
        console.log(`An error occured from redis rateLimiter ${err}`)
        res.send("Error occured from rateLimiter ",err);
    }
}