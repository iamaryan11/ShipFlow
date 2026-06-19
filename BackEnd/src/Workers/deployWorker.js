import { Worker } from 'bullmq';
import IORedis from 'ioredis';
// import { redisConfig } from '../Config/redisConfig.js';
import { redisConfig } from '../configs/redisBullconfig.js';
import { runDockerode } from '../Controllers/dockerodeController.js';
import {Project} from '../models/project.js';

// Dedicated connection for holding the queue processing locks
// const workerConnection = new IORedis(redisConfig);
const workerConnection = new IORedis(redisConfig.connectionString, {
    maxRetriesPerRequest: null,
    tls:redisConfig.tls
});

console.log('Deploy Worker is online and listening for ShipFlow jobs...');


const deployWorker = new Worker(
    'shipflow-deployments', 
    async (job) => {
        console.log(` [Job ${job.id}] Worker picked up deployment for project.`);
        
        // Extract parameters passed from the dockerAid controller payload
        // const { absolutePath, dockerfilePath, folderName, projectInfo } = job.data;
        const { absolutePath, dockerfilePath, folderName, projectInfo, projectId } = job.data;

        console.log('check kro job data hai bhi hamare pass ya nhi ',job.data)
        // console.log('PROJECT INFO KYA HAI ABHI ',projectInfo)
        console.log('project info to tha nhi humare pass,kya projectid hai ',projectId)



        try {
            // 1. Update DB Status to Building
            // await Project.findByIdAndUpdate(projectInfo._id, { status: 'Building' });
            await Project.findByIdAndUpdate(projectId, { status: 'Building' });
            // console.log(`Project ${projectInfo._id} status updated to 'Building'`);
            console.log(`Project ${projectId} status updated to 'Building'`);


            await runDockerode(absolutePath, dockerfilePath, folderName, projectInfo);
            
            console.log(`[Job ${job.id}] runDockerode finished execution flawlessly.`);
            
            await Project.findByIdAndUpdate(projectInfo._id, { status: 'Ready' });

            return { success: true };

        } catch (pipelineError) {
            console.error(` [Job ${job.id}] Background Pipeline crashed:`, pipelineError.message);
            
            // Gracefully catch the error so your app doesn't go offline
            await Project.findByIdAndUpdate(projectInfo._id, { status: 'Failed' });
            
            throw pipelineError; // Let BullMQ mark the job status as "failed" in dashboard
        }
    },
    {
        connection: workerConnection,
        concurrency: 1 // 🔒 Process 1 deployment at a time sequentially
    }
);

export default deployWorker;