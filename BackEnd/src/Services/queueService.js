import { deployQueue } from '../Queues/deployQueue.js';


export async function addDeploymentToQueue(projectId, payload) {
    const { absolutePath, dockerfilePath, folderName,projectInfo } = payload;
    console.log('projectInfo from queueService.js is ', projectInfo);
    const jobName = `deploy-job-${projectId}-${Date.now()}`;
    
    const jobData = {
        absolutePath,
        dockerfilePath:dockerfilePath||null,
        folderName,
        projectInfo,
        projectId,

    };

    const jobOptions = {
        removeOnComplete: { age: 3600 },  // Clean up history after 1 hour
        removeOnFail: { age: 86400 }      // Keep failures for 24 hours to debug
    };

    // Add to the queue and return the job object (so the controller can grab the ID)
    return await deployQueue.add(jobName, jobData, jobOptions);
}