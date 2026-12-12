import mongoose from 'mongoose';
const {Schema}=mongoose;
const projectSchema=new Schema({
    name:{
        type:String,
        required:true,
        minLength:3,
        maxLength:15,
    },
    repoUrl:{
        type:String,
        required:true,
    },
    subdomain:{
        type:String,
        unique:true,
    },
    port:{
        type:Number,
    },
    containerId:{
        type:String, //dfo012de aise hoti hai you have seen this while setup
    },
    status:{
        type:String,
        enum:['Idle','Queue','Building','Reverse Proxy in progress','Ready','Failed','Stopped'],
        default:'Building',
    },
//     resources: { // will see this afterwards
//     cpu: Number,
//     ram: Number,
//     sleepAfter: Number,
//     maxBuildTime: Number
//   },
//      createdUnderTier: {
//     type: String,
//     enum: ["PLAYGROUND", "FORGE", "TITAN"]
//   }
    envVariables:[{
        // type:Map,
        // of:String
        key:String,
        value:String
    }],
    
    internalPort: { type: String, default: "8000" },

    liveUrl:{type:String},

    owner:{
        type:mongoose.Schema.Types.ObjectId,
        ref:'User',
        // required:true, change this after you are done writing authFlow
    },

},{timestamps:true});
export const Project=mongoose.model('project',projectSchema);