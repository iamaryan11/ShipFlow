import fs from 'fs';
import path from 'path';
// check if the cloned repo contains the dockerfile to build the project, if yes return the full path else return null to trigger railpack
export function findCustomDockerfile(repoPath) {
    const candidates = ['Dockerfile', 'dockerfile'];
    for (const filename of candidates) {
        const fullPath = path.join(repoPath, filename);
        if (fs.existsSync(fullPath) && fs.statSync(fullPath).isFile()) {
            return fullPath;
        }
    }
    return null;
}