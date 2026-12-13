import crypto from 'crypto';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const baseTempDir = path.resolve(__dirname, '../../temp');

export async function getPaths(req, res, next) {
    try {
        const { folderName, name, repoUrl, userRepoUrl } = req.body;

        // Fallback to project `name` if `folderName` isn't sent in req.body
        const rawFolder = (folderName || name || 'app').toLowerCase().replace(/[^a-z0-9-]/g, '-');
        const buildUuid = crypto.randomUUID().slice(0, 8);
        const uniqueBuildFolder = `${rawFolder}-${buildUuid}`;

        // Ensure parent temp/ directory exists
        fs.mkdirSync(baseTempDir, { recursive: true });

        req.folderName = rawFolder;
        req.userRepoUrl = userRepoUrl || repoUrl;
        req.absolutePath = path.join(baseTempDir, uniqueBuildFolder);

        // Leave null until gitRepoController clones & checks if a custom Dockerfile exists
        req.dockerfilePath = null;

        console.log('Assigned isolated build path:', req.absolutePath);
        next();
    } catch (err) {
        console.error('Error occurred while generating the required paths:', err);
        return res.status(500).json({
            error: `Error occurred while generating the required paths: ${err.message}`
        });
    }
}