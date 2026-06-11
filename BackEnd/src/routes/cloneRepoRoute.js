import express from 'express';
import { getPaths } from '../configs/sharedVarsController.js';
import {cloneRepo} from '../Controllers/gitRepoController.js';
import { runDockerode } from '../Controllers/dockerodeController.js';
import { dockerAid } from '../Controllers/dockerHelper.js';
import { userMiddleware } from '../middlewares/userMiddleware.js';

const repoRoute=express.Router();

repoRoute.post('/clone-repo',userMiddleware,getPaths,cloneRepo,dockerAid); 




export default repoRoute;