import mongoose from 'mongoose';
const {Schema} =mongoose;
// getting flashback seeing this new method:
const userSchema=new Schema({
    userName:{
        type:String,
        required:true,
        unique:true,
        minLength:3,
        maxLength:20,
    },
    emailId:{
        type:String,
        required:true,
        unique:true,
    },
    password:{
        type:String,
        required:true,
    },
    pursuit:{
        type:String,
        enum:['normalUser','shipFlowAdmin'],
        default:'normalUser'
    },
    tier:{
        type:String,
        enum: ["PLAYGROUND", "FORGE", "TITAN"],
        default:"PLAYGROUND",
    },
    subscription:{
    status:{type:String,enum:["ACTIVE","CANCELLED"],default:"ACTIVE"},
    startedAt:Date,
    endsAt:Date
  }
},{timestamps:true})  
export const User=mongoose.model('user',userSchema);