// console.log('Backend Begins.....')
import express from 'express';
import {createServer} from 'http';
import {Server} from 'socket.io';
const app=express();
const mainServer=createServer(app);
const io=new Server(mainServer,{
    cors:{origin:"*"} // (only for testing purpose) bdal dena isko, not safe for prod
});
app.get('/',(req,res)=>{
    res.send('Hello ShipFlow, All good');
})

io.on('connection',(socket)=>{
    console.log('user is connected ', socket.id);
    socket.emit('status', 'Welcome to ShipFlow');
})
mainServer.listen(1111,()=>{
    console.log('Both server are running at port number 1111')
})