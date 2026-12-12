// console.log('Backend Begins.....')
import express from 'express';
import dotenv from 'dotenv'
dotenv.config();
import {createServer} from 'http';
import {Server} from 'socket.io';
import cookieParser from 'cookie-parser'
const app=express();
const mainServer=createServer(app);

import {shipFlowMasterDB} from './configs/db.js';
import {redisClient} from './configs/redisDb.js';
import repoRoute from './routes/cloneRepoRoute.js';
import { onBoardRouter } from './routes/onBoardUser.js';
import { authRouter } from './routes/authRouter.js';
import { rateLimiter } from './middlewares/slidingWinRatelim.js';
import { initializeCaddy } from './Services/caddyService.js';
import lifecycleRouter from './routes/projectLifecycleRoute.js';

app.use(express.json())
app.use(cookieParser())
app.use(rateLimiter);
const io=new Server(mainServer,{
    cors:{origin:"*"} // (only for testing purpose) bdal dena isko, not safe for prod
});



app.get('/',(req,res)=>{
    res.send('Hello ShipFlow, All good');
})

app.use('/user',onBoardRouter);
app.use('/user',authRouter);

// api endpoint: localhost/priviliged/genesis
app.use('/priviliged',onBoardRouter)
app.use('/build',repoRoute)
app.use('/project',lifecycleRouter);



io.on('connection',(socket)=>{
    console.log('user is connected ', socket.id);
    socket.emit('status', 'Welcome to ShipFlow');
})


const connectDb_runServer=async()=>{
    try{
        await Promise.all([shipFlowMasterDB(),redisClient.connect(),initializeCaddy()])
        // await Promise.all([shipFlowMasterDB()])
        // await Promise.all([true])
        console.log(`Master database and REDIS connected succesfully`);
        mainServer.listen(process.env.BACKEND_PORT,()=>{
        console.log(`Server up on port: ${process.env.BACKEND_PORT}`)
})
    }catch(error){
        console.log(`Error occured while connecting to the master database ${error}`);
    }

}

connectDb_runServer()
export {io};



// mainServer.listen(1111,()=>{
//     console.log('Both server are running at port number 1111')
// })
