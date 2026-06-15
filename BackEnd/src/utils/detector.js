import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';


const __filename=fileURLToPath(import.meta.url);
const __dirname=path.dirname(__filename);
export function detectTechStack(repoPath) {
        // when user have their own docker file
    if (fs.existsSync(path.join(repoPath, 'Dockerfile'))) {
        return { type: 'CUSTOM', file: 'Dockerfile' };
    }

    // for node we will look for package.json
    if (fs.existsSync(path.join(repoPath, 'package.json'))) {
        return { type: 'NODE', file: 'package.json' };
    }

    // for Python / Django / Flask
    if (fs.existsSync(path.join(repoPath, 'requirements.txt')) || fs.existsSync(path.join(repoPath, 'manage.py'))) {
        return { type: 'PYTHON', file: 'requirements.txt' };
    }

    // for Go
    if (fs.existsSync(path.join(repoPath, 'go.mod'))) {
        return { type: 'GO', file: 'go.mod' };
    }

    throw new Error("Unsupported tech stack: No recognizable framework files found.");
}


export function generateFallbackDockerfile(detectedStack,absoluteRepoPath){
    const fallBackTemplatepPath=path.resolve(__dirname,'../docker/templates');

    // ek br path ko log krlo:
    console.log('check for the fall back dockerfile path from utils folder ',fallBackTemplatepPath);

    // in the if statements below from detectedStack i did : detectedStack.type reversed it cause we have already passed the type from gitRepocontroller

    let templateFileName='';
    if(detectedStack==='NODE'){
        templateFileName='node.dockerfile';
    }
    else if(detectedStack==='PYTHON'){
        templateFileName='python.dockerfile';
    }
    else if(detectedStack==='GO'){
        templateFileName='go.dockerfile';
    }
    else{
        throw new Error(`No default docker templates available for the detected tech stack ${detectedStack}`)
    }

    // important pay attention aryan (you might confuse yourself for variable namings)

    const fullDefaultTemplatePath=path.join(fallBackTemplatepPath,templateFileName);

    const loadingFilePath=path.join(absoluteRepoPath,'Dockerfile');

    if(!fs.existsSync(fullDefaultTemplatePath)){
        throw new Error(`DefaultTemplate file ${templateFileName}not configured for ${detectedStack}`);
    }

    const defaultDockerfileContent=fs.readFileSync(fullDefaultTemplatePath,'utf-8');
    fs.writeFileSync(loadingFilePath,defaultDockerfileContent);

}