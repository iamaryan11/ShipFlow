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
            throw pipelineError; 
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