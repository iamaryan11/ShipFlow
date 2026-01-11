import express from 'express';
import {cloneRepo} from '../Controllers/gitRepoController';
const repoRoute=express.Router();
repoRoute.post('/clone-repo',cloneRepo); // we have to run userMiddleware here
// for paid plans we will be making another middleware as welll
export default repoRoute;