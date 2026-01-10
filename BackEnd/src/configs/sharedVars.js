import path from 'path';
import { fileURLToPath } from 'url';

const __filename=fileURLToPath(import.meta.url);
const __dirname=path.dirname(__filename);

export const folderName=`check-this`;
export const absolutePath=path.join(__dirname,`../../temp`,folderName);
export const dockerfilePath=path.join(absolutePath,'Dockerfile');

// created this file to avoid circular dependency issue between the git and docker Controller