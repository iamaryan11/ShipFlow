import express from 'express';
import { getPaths } from '../configs/sharedVarsController';
import {cloneRepo} from '../Controllers/gitRepoController';
import { runDockerode } from '../Controllers/dockerodeController';
const repoRoute=express.Router();
repoRoute.post('/clone-repo',getPaths,cloneRepo,runDockerode); // we have to run the userMiddleware before the getPaths middleware (should be for now its a config file I may fix this)
// for paid plans we will be making another middleware as welll 

// we will not be calling the dockerode function from gitRepocontroller rather we will runn that from the repoRoute(.... at the end)
export default repoRoute;