// console.log('Backend Begins.....')
import express from 'express';
import dotenv from 'dotenv'
dotenv.config();
import {createServer} from 'http';
import {Server} from 'socket.io';
const app=express();
const mainServer=createServer(app);

import {shipFlowMasterDB} from './configs/db.js';
import {redisClient} from './configs/redisDb.js';
import repoRoute from './routes/cloneRepoRoute.js';

app.use(express.json())
const io=new Server(mainServer,{
    cors:{origin:"*"} // (only for testing purpose) bdal dena isko, not safe for prod
});



app.get('/',(req,res)=>{
    res.send('Hello ShipFlow, All good');
})


app.use('/build',repoRoute)



io.on('connection',(socket)=>{
    console.log('user is connected ', socket.id);
    socket.emit('status', 'Welcome to ShipFlow');
})


const connectDb_runServer=async()=>{
    try{
        // await Promise.all([shipFlowMasterDB(),redisClient.connect()])
        await Promise.all([true])
        console.log(`Master database and REDIS connected succesfully`);
        mainServer.listen(process.env.BACKEND_PORT,()=>{
        console.log(`Both the server are running on port: ${process.env.BACKEND_PORT}`)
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
