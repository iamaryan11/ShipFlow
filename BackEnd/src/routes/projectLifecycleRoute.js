import express from 'express';
import {
    stopProjectContainer,
    startProjectContainer,
    restartProjectContainer,
    deleteProjectContainer
} from '../Controllers/containerLifecycleController.js';

import { userMiddleware } from '../middlewares/userMiddleware.js';
const lifecycleRouter = express.Router();

lifecycleRouter.post('/:projectId/stop',userMiddleware,stopProjectContainer);
lifecycleRouter.post('/:projectId/start',userMiddleware,startProjectContainer);
lifecycleRouter.post('/:projectId/restart', userMiddleware,restartProjectContainer);
lifecycleRouter.delete('/:projectId',userMiddleware,deleteProjectContainer);

export default lifecycleRouter;