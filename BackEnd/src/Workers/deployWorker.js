// import { Worker } from 'bullmq';
// import IORedis from 'ioredis';
// // import { redisConfig } from '../Config/redisConfig.js';
// import { redisConfig } from '../configs/redisBullconfig.js';
// import { runDockerode } from '../Controllers/dockerodeController.js';
// import {Project} from '../models/project.js';

// // Dedicated connection for holding the queue processing locks
// // const workerConnection = new IORedis(redisConfig);
// const workerConnection = new IORedis(redisConfig.connectionString, {
//     maxRetriesPerRequest: null,
//     tls:redisConfig.tls
// });

// console.log('worker listening for jobs');


// const deployWorker = new Worker(
//     'shipflow-deployments', 
//     async (job) => {
//         console.log(` [Job ${job.id}] Worker picked up deployment for project.`);
        
//         // Extract parameters passed from the dockerAid controller payload
//         // const { absolutePath, dockerfilePath, folderName, projectInfo } = job.data;
//         const { absolutePath, dockerfilePath, folderName, projectInfo, projectId } = job.data;

//         console.log('check kro job data hai bhi hamare pass ya nhi ',job.data)
//         // console.log('PROJECT INFO KYA HAI ABHI ',projectInfo)
//         console.log('project info to tha nhi humare pass,kya projectid hai ',projectId)



//         try {
//             // 1. Update DB Status to Building
//             // await Project.findByIdAndUpdate(projectInfo._id, { status: 'Building' });
//             await Project.findByIdAndUpdate(projectId, { status: 'Building' });
//             // console.log(`Project ${projectInfo._id} status updated to 'Building'`);
//             console.log(`Project ${projectId} status updated to 'Building'`);


//             await runDockerode(absolutePath, dockerfilePath, folderName, projectInfo);
            
//             console.log(`[Job ${job.id}] runDockerode finished execution successfully.`);
            
//             await Project.findByIdAndUpdate(projectInfo._id, { status: 'Ready' });

//             return { success: true };

//         } catch (pipelineError) {
//             console.error(` [Job ${job.id}] Background Pipeline crashed:`, pipelineError.message);
            
//             // Gracefully catch the error so your app doesn't go offline
//             await Project.findByIdAndUpdate(projectInfo._id, { status: 'Failed' });
            
//             throw pipelineError; // Let BullMQ mark the job status as "failed" in dashboard
//         }
//     },
//     {
//         connection: workerConnection,
//         concurrency: 1 
//     }
// );

// export default deployWorker;


import { Worker } from 'bullmq';
import IORedis from 'ioredis';
import { redisConfig } from '../configs/redisBullconfig.js';
import { runDockerode } from '../Controllers/dockerodeController.js';
import { Project } from '../models/project.js';

export const workerConnection = new IORedis(redisConfig.connectionString, {
    maxRetriesPerRequest: null,
    tls: redisConfig.tls
});

export const deployWorker = new Worker(
    'shipflow-deployments',
    async (job) => {
        const { absolutePath, dockerfilePath, folderName, projectInfo, projectId } = job.data;
        const targetProjectId = projectId || projectInfo?._id;

        console.log(`[Job ${job.id}] Picked up deployment for project: ${targetProjectId}`);

        try {
            await Project.findByIdAndUpdate(targetProjectId, { status: 'Building' });
            console.log(`Project ${targetProjectId} status updated to 'Building'`);

            await runDockerode(absolutePath, dockerfilePath, folderName, projectInfo);

            console.log(`[Job ${job.id}] Deployment pipeline completed for project: ${targetProjectId}`);
            return { success: true };

        } catch (pipelineError) {
            console.error(`[Job ${job.id}] Background Pipeline crashed:`, pipelineError.message);
            await Project.findByIdAndUpdate(targetProjectId, { status: 'Failed' });
            throw pipelineError; // Marks job as 'failed' in BullMQ
        }
    },
    {
        connection: workerConnection,
        concurrency: 1
    }
);

deployWorker.on('completed', (job) => {
    console.log(`[BullMQ] Job ${job.id} completed.`);
});

deployWorker.on('failed', (job, err) => {
    console.error(`[BullMQ] Job ${job?.id} failed: ${err.message}`);
});

export default deployWorker;