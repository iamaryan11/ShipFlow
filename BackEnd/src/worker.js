import dotenv from 'dotenv';
dotenv.config();

import { shipFlowMasterDB } from './configs/db.js';
import { deployWorker, workerConnection } from './Workers/deployWorker.js';

async function startWorker() {
    try {
        console.log('Starting up shipFlow background build worker');
        // console.log('Booting ShipFlow Background Build Worker...');
        await shipFlowMasterDB();
        console.log('Worker connected to Master Database. Listening for BullMQ jobs');
    } catch (error) {
        console.error('Worker failed to connect to Master Database:', error);
        process.exit(1);
    }
}

// Graceful shutdown: finish current Docker build before exiting on Ctrl+C / SIGTERM
async function shutdown(signal) {
    console.log(`\nReceived ${signal}. Closing worker gracefully...`);
    try {
        await deployWorker.close();
        await workerConnection.quit();
        console.log('Worker and Redis connections closed cleanly.');
        process.exit(0);
    } catch (err) {
        console.error('Error during worker shutdown:', err);
        process.exit(1);
    }
}

process.on('SIGINT', () => shutdown('SIGINT'));
process.on('SIGTERM', () => shutdown('SIGTERM'));

startWorker();