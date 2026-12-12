import Docker from 'dockerode';
import fs from 'fs';
import os from 'os';
import { Project } from '../models/project.js';
import { registerProjectRoute, removeProjectRoute } from '../Services/caddyService.js';

const macSocket = `${os.homedir()}/.docker/run/docker.sock`;
const defaultSocket = '/var/run/docker.sock';
const selectedSocket = fs.existsSync(macSocket) ? macSocket : defaultSocket;
const docker = new Docker({ socketPath: selectedSocket });


export async function stopProjectContainer(req, res) {
    try {
        const { projectId } = req.params;
        const project = await Project.findById(projectId);
        if (!project) return res.status(404).json({ error: 'Project not found' });

        const targetId = project.containerId || `shipflow-${project._id}`;
        const container = docker.getContainer(targetId);

        const info = await container.inspect();
        if (info.State.Running) {
            await container.stop({ t: 10 }); 
        }


        if (project.subdomain) {
            await removeProjectRoute(project.subdomain);
        }

        project.status = 'Stopped';
        await project.save();

        return res.status(200).json({
            success: true,
            message: `Project ${project.subdomain} stopped.`,
            status: project.status
        });
    } catch (err) {
        console.error('Stop container failed:', err.message);
        return res.status(500).json({ error: `Failed to stop container: ${err.message}` });
    }
}

// POST /project/:projectId/start
export async function startProjectContainer(req, res) {
    try {
        const { projectId } = req.params;
        const project = await Project.findById(projectId);
        if (!project) return res.status(404).json({ error: 'Project not found' });

        const containerName = project.containerName || `shipflow-${project._id}`;
        const container = docker.getContainer(project.containerId || containerName);

        const info = await container.inspect();
        if (!info.State.Running) {
            await container.start();
        }

        // Re-register Caddy HTTPS route on platform-net
        const internalPort = project.internalPort || '8000';
        await registerProjectRoute(project.subdomain, containerName, internalPort);

        project.status = 'Ready';
        await project.save();

        return res.status(200).json({
            success: true,
            message: `Project ${project.subdomain} is live again.`,
            liveUrl: `https://${project.subdomain}.shipflow.in`,
            status: project.status
        });
    } catch (err) {
        console.error('Start container failed:', err.message);
        return res.status(500).json({ error: `Failed to start container: ${err.message}` });
    }
}

// POST /project/:projectId/restart
export async function restartProjectContainer(req, res) {
    try {
        const { projectId } = req.params;
        const project = await Project.findById(projectId);
        if (!project) return res.status(404).json({ error: 'Project not found' });

        const containerName = project.containerName || `shipflow-${project._id}`;
        const container = docker.getContainer(project.containerId || containerName);

        await container.restart({ t: 10 });

        const internalPort = project.internalPort || '8000';
        await registerProjectRoute(project.subdomain, containerName, internalPort);

        project.status = 'Ready';
        await project.save();

        return res.status(200).json({
            success: true,
            message: `Project ${project.subdomain} restarted.`,
            status: project.status
        });
    } catch (err) {
        console.error('Restart container failed:', err.message);
        return res.status(500).json({ error: `Failed to restart container: ${err.message}` });
    }
}

// DELETE /project/:projectId
export async function deleteProjectContainer(req, res) {
    try {
        const { projectId } = req.params;
        const project = await Project.findById(projectId);
        if (!project) return res.status(404).json({ error: 'Project not found' });

        // 1. Remove Caddy route first
        if (project.subdomain) {
            await removeProjectRoute(project.subdomain);
        }

        // 2. Force-remove running or stopped container (ignore 404 if already gone)
        const targetId = project.containerId || `shipflow-${project._id}`;
        try {
            const container = docker.getContainer(targetId);
            await container.remove({ force: true, v: true });
        } catch (dockerErr) {
            if (dockerErr.statusCode !== 404) throw dockerErr;
        }

        // 3. Remove project record from MongoDB
        await Project.findByIdAndDelete(projectId);

        return res.status(200).json({
            success: true,
            message: 'Project, container, and proxy route deleted cleanly.'
        });
    } catch (err) {
        console.error('Delete project failed:', err.message);
        return res.status(500).json({ error: `Failed to delete project: ${err.message}` });
    }
}