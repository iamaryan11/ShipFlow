import mongoose from 'mongoose';
export async function shipFlowMasterDB(){
    await mongoose.connect(process.env.DB_URI)
}
