import Docker from 'dockerode';
import fs from 'fs';
import path from 'path';
import tar from 'tar-fs';
import os from 'os';
import { decrypt_env } from '../helpers/encryp-decrpy.js';
import { Project } from '../models/project.js';
import { registerProjectRoute } from '../Services/caddyService.js';
import { buildWithRailpack } from '../Services/railpackBuilder.js';

const macSocket = `${os.homedir()}/.docker/run/docker.sock`;
const defaultSocket = '/var/run/docker.sock';
const selectedSocket = fs.existsSync(macSocket) ? macSocket : defaultSocket;
const docker = new Docker({ socketPath: selectedSocket });

const DOCKER_NETWORK_NAME = 'platform-net';

export async function runDockerode(absolutePath, dockerfilePath, folderName, projectInfo) {
    const projectId = projectInfo._id.toString();
    const project = await Project.findById(projectId);

    if (!project) {
        console.error(`Project ${projectId} not found in database.`);
        return;
    }

    const sanitizedSlug = folderName.toLowerCase().replace(/[^a-z0-9-]/g, '-');
    const imageName = `shipflow-${sanitizedSlug}-${projectId}:latest`;
    const containerName = `shipflow-${projectId}`;
    const customStartCommand = (project.startCommand || '').trim();

    try {
        const normalizedRoot = path.normalize(project.rootDirectory || '.').replace(/^(\.\.(\/|\\|$))+/, '');
        const resolvedRepoRoot = path.resolve(absolutePath);
        const buildContextPath = path.resolve(resolvedRepoRoot, normalizedRoot);

        if (!buildContextPath.startsWith(resolvedRepoRoot + path.sep) && buildContextPath !== resolvedRepoRoot) {
            throw new Error(`Invalid rootDirectory '${project.rootDirectory}': path escapes repository root.`);
        }

        if (!fs.existsSync(buildContextPath) || !fs.statSync(buildContextPath).isDirectory()) {
            throw new Error(`Invalid rootDirectory '${project.rootDirectory}': directory does not exist in build context.`);
        }

        // 1. Decrypt env vars upfront so both Railpack (build-time) and Docker (runtime) can use them
        let internalContainerPort = '8000';
        let hasPortEnv = false;
        let hasBePortEnv = false;
        const decryptedEnvMap = {};
        const environmentVariables = [];

        for (const e of project.envVariables) {
            try {
                const decryptedValue = decrypt_env(e.value);
                const upperKey = e.key.toUpperCase();

                if (upperKey === 'PORT') {
                    internalContainerPort = decryptedValue.trim();
                    hasPortEnv = true;
                } else if (upperKey === 'BE_PORT') {
                    internalContainerPort = decryptedValue.trim();
                    hasBePortEnv = true;
                }

                decryptedEnvMap[e.key] = decryptedValue;
                environmentVariables.push(`${e.key}=${decryptedValue}`);
            } catch (err) {
                console.error(`Decryption error on [${e.key}]:`, err.message);
                environmentVariables.push(`${e.key}=ERROR_UNABLE_TO_DECRYPT`);
            }
        }

        // Inject PORT (required by Railpack start commands) & BE_PORT (for custom apps)
        if (!hasPortEnv) {
            environmentVariables.push(`PORT=${internalContainerPort}`);
            decryptedEnvMap['PORT'] = internalContainerPort;
        }
        if (!hasBePortEnv) {
            environmentVariables.push(`BE_PORT=${internalContainerPort}`);
        }

        // 2. Branch: Custom Dockerfile vs Zero-Config Railpack Build
        const contextDockerfile = path.join(buildContextPath, 'Dockerfile');
        const resolvedDockerfile =
            dockerfilePath && fs.existsSync(dockerfilePath)
                ? dockerfilePath
                : fs.existsSync(contextDockerfile)
                    ? contextDockerfile
                    : null;

        if (resolvedDockerfile) {
            console.log(
                `[Build] Custom Dockerfile found (${resolvedDockerfile}). Building image via dockerode from '${normalizedRoot}': ${imageName}...`
            );
            const pack = tar.pack(buildContextPath);
            const buildStream = await docker.buildImage(pack, { t: imageName });

            await new Promise((resolve, reject) => {
                docker.modem.followProgress(
                    buildStream,
                    (err, output) => {
                        if (err) return reject(err);

                        const hasError = output && output.some((log) => log.error || log.errorDetail);
                        if (hasError) {
                            const errorLog = output.find((log) => log.error);
                            return reject(
                                new Error(errorLog ? errorLog.error : 'Dockerfile build compilation crashed.')
                            );
                        }
                        resolve(output);
                    },
                    (event) => {
                        if (event.stream) {
                            process.stdout.write(event.stream);
                        }
                    }
                );
            });
        } else {
            console.log(
                `[Build] No Dockerfile found in '${normalizedRoot}'. Building image via Railpack: ${imageName}...`
            );
            const { buildInfo } = await buildWithRailpack({
                repoDir: buildContextPath,
                imageTag: imageName,
                envVars: decryptedEnvMap,
                cacheKey: projectId,
                startCommand: customStartCommand
            });
            console.log(`[Build] Railpack build complete. Detected providers:`, buildInfo?.providers || 'auto');
        }

        console.log('Successfully built image. Preparing container configuration...');

        await Project.findByIdAndUpdate(projectId, {
            status: 'Deploying'
        });

        // 3. Remove any existing container with the same name (handles clean redeployments)
        try {
            const oldContainer = docker.getContainer(containerName);
            await oldContainer.remove({ force: true });
            console.log(`Removed previous container instance: ${containerName}`);
        } catch (err) {
            if (err.statusCode !== 404) throw err;
        }

        console.log(
            `Creating container [${containerName}] attached to [${DOCKER_NETWORK_NAME}] on internal port ${internalContainerPort}...`
        );

        const containerOptions = {
            Image: imageName,
            name: containerName,
            Env: environmentVariables,
            HostConfig: {
                Memory: 512 * 1024 * 1024, // 512MB RAM cap per container
                SecurityOpt: ['no-new-privileges'],
                RestartPolicy: { Name: 'unless-stopped' }
            },
            NetworkingConfig: {
                EndpointsConfig: {
                    [DOCKER_NETWORK_NAME]: {
                        Aliases: [containerName]
                    }
                }
            }
        };

        if (customStartCommand) {
            containerOptions.Cmd = ['sh', '-c', customStartCommand];
        }

        const container = await docker.createContainer(containerOptions);

        await container.start();
        console.log(
            `Container [${containerName}] started internally on ${DOCKER_NETWORK_NAME}:${internalContainerPort}`
        );

        const updatedProject = await Project.findByIdAndUpdate(
            projectId,
            {
                containerId: container.id,
                containerName: containerName,
                internalPort: internalContainerPort,
                status: 'Reverse Proxy in progress'
            },
            { returnDocument: 'after' }
        );

        const chosenSubdomain = updatedProject.subdomain;

        // 4. Route subdomain directly to internal Docker DNS name + internal port
        await registerProjectRoute(chosenSubdomain, containerName, internalContainerPort);

        const projectLiveOn = `https://${chosenSubdomain}.shipflow.in`;
        updatedProject.liveUrl = projectLiveOn;
        updatedProject.status = 'Ready';
        await updatedProject.save();

        console.log(
            `Web App deployed successfully! Live URL: ${projectLiveOn} -> internal ${containerName}:${internalContainerPort}`
        );
    } catch (err) {
        await Project.findByIdAndUpdate(projectId, { status: 'Failed' });
        console.error('Critical pipeline failure occurred:', err);
        throw err;
    } finally {
        if (absolutePath && fs.existsSync(absolutePath)) {
            fs.rmSync(absolutePath, { recursive: true, force: true });
            console.log('Cleaned up temp build directory.');
        }
    }
}