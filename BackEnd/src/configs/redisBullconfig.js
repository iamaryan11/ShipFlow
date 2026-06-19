import IORedis from 'ioredis';
import dotenv from 'dotenv';
dotenv.config();

const DEPLOY_REDIS_URL = process.env.REDIS_BULLMQ_ACC_URL;

if (!DEPLOY_REDIS_URL) {
    console.error("Missing DEPLOY_REDIS_URL in your .env file!");
}

export const redisConfig = {
    connectionString: DEPLOY_REDIS_URL,
    maxRetriesPerRequest: null, 
    tls: DEPLOY_REDIS_URL?.startsWith('rediss://') ? {} : undefined 
};

console.log('BullMQ cloud infrastructure config loaded');