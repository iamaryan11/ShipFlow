import { Queue } from 'bullmq';
import { redisConfig } from '../configs/redisBullconfig.js';
import IORedis from 'ioredis';

// Create a dedicated connection instance for the queue producer
// const queueConnection = new IORedis(redisConfig);

const queueConnection = new IORedis(redisConfig.connectionString, {
    tls: redisConfig.tls
});

export const deployQueue = new Queue('shipflow-deployments', {
    connection: queueConnection
});

console.log('BullMQ: Deployment Queue initialized cleanly');