import express from 'express';
import { getPaths } from '../configs/sharedVarsController.js';
import {cloneRepo} from '../Controllers/gitRepoController.js';
import { runDockerode } from '../Controllers/dockerodeController.js';
import { dockerAid } from '../Controllers/dockerHelper.js';
const repoRoute=express.Router();
repoRoute.post('/clone-repo',getPaths,cloneRepo,dockerAid); // we have to run the userMiddleware before the getPaths middleware (should be for now its a config file I may fix this)
// for paid plans we will be making another middleware as welll 

// we will not be calling the dockerode function from gitRepocontroller rather we will runn that from the repoRoute(.... at the end)


// repoRoute.post('/clone-repo',getPaths,cloneRepo, async(req,res)=>{
//     try {
//         // Pass the required data from the request object to the docker function
//         await runDockerode(req.absolutePath, req.dockerfilePath, req.folderName);
//         res.send("Build started successfully");
//     } catch (err) {
//         res.status(500).send(err.message);
//     }
// }); // we have to run the userMiddleware before the getPaths middleware (should be for now its a config file I may fix this)


export default repoRoute;