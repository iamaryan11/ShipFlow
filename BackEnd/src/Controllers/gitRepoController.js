// import simpleGit from 'simple-git';
// import fs from 'fs';
// import isGitHubUrl from 'is-github-url';
// import { encrypt_env } from '../helpers/encryp-decrpy.js';
// import { Project } from '../models/project.js';
// import { findCustomDockerfile } from '../utils/detector.js';

// const git = simpleGit();

// export async function cloneRepo(req, res, next) {
//     const userId = req.result._id;
//     const { name, repoUrl, subdomain, envVariables = [] } = req.body;
//     const passedAbsolutePath = req.absolutePath;

//     try {
//         if (!name || !repoUrl || !subdomain) {
//             return res.status(400).json({ error: 'Project name, repoUrl, and subdomain are required.' });
//         }

//         if (!fs.existsSync(passedAbsolutePath)) {
//             if (!isGitHubUrl(repoUrl, { repository: true })) {
//                 return res.status(400).json({ error: 'The provided repo URL is invalid.' });
//             }

//             const encryptEnvVars = envVariables
//                 .map((single_env) => {
//                     const { key, value } = single_env;
//                     if (!key || value === undefined || value === null || value === '') {
//                         throw new Error(`Missing fields in the env object for key: ${key}`);
//                     }
//                     return {
//                         key: key.trim(),
//                         value: encrypt_env(value.toString())
//                     };
//                 })
//                 .filter((item) => item !== null);

//             const projectPayload = {
//                 name: name || 'Untitled Project',
//                 repoUrl,
//                 envVariables: encryptEnvVars,
//                 owner: userId,
//                 subdomain: subdomain.toLowerCase().trim(),
//                 status: 'Queue'
//             };

//             const project = await Project.create(projectPayload);
//             req.projectInfo = project;

//             await git.clone(repoUrl, passedAbsolutePath);
//             console.log(`Clone successful for ${repoUrl}`);

//             // Detect custom Dockerfile; if null, worker will build with Railpack
//             const customDockerfilePath = findCustomDockerfile(passedAbsolutePath);
//             req.dockerfilePath = customDockerfilePath;

//             if (customDockerfilePath) {
//                 console.log(`Custom Dockerfile detected at: ${customDockerfilePath}`);
//             } else {
//                 console.log(`No Dockerfile found — queued for zero-config Railpack build.`);
//             }
//         }

//         next();
//     } catch (error) {
//         console.error(`Error in cloneRepo:`, error);
//         if (!res.headersSent) {
//             return res.status(500).json({
//                 error: error.message || 'Error cloning the repository.'
//             });
//         }
//     }
// }


import simpleGit from 'simple-git';
import fs from 'fs';
import path from 'path';
import isGitHubUrl from 'is-github-url';
import { encrypt_env } from '../helpers/encryp-decrpy.js';
import { Project } from '../models/project.js';
import { findCustomDockerfile } from '../utils/detector.js';

const git = simpleGit();

export async function cloneRepo(req, res, next) {
    const userId = req.result._id;
    const { name, repoUrl, subdomain, envVariables = [], rootDirectory = '.' } = req.body;
    const passedAbsolutePath = req.absolutePath;

    try {
        if (!name || !repoUrl || !subdomain) {
            return res.status(400).json({ error: 'Project name, repoUrl, and subdomain are required.' });
        }

        // Prevent path traversal (e.g., "../../etc")
        const normalizedRoot = path.normalize(rootDirectory || '.').replace(/^(\.\.(\/|\\|$))+/, '');

        if (!fs.existsSync(passedAbsolutePath)) {
            if (!isGitHubUrl(repoUrl, { repository: true })) {
                return res.status(400).json({ error: 'The provided repo URL is invalid.' });
            }

            const encryptEnvVars = envVariables
                .map((single_env) => {
                    const { key, value } = single_env;
                    if (!key || value === undefined || value === null || value === '') {
                        throw new Error(`Missing fields in the env object for key: ${key}`);
                    }
                    return {
                        key: key.trim(),
                        value: encrypt_env(value.toString())
                    };
                })
                .filter((item) => item !== null);

            await git.clone(repoUrl, passedAbsolutePath);
            console.log(`Clone successful for ${repoUrl}`);

            let effectiveRoot = normalizedRoot;

            // Only auto-detect a subfolder if rootDirectory wasn't specified AND there is no root Dockerfile
            if (effectiveRoot === '.' && !findCustomDockerfile(passedAbsolutePath)) {
                const rootHasApp = ['package.json', 'requirements.txt', 'go.mod', 'index.html']
                    .some((f) => fs.existsSync(path.join(passedAbsolutePath, f)));

                if (!rootHasApp) {
                    for (const candidate of ['BackEnd', 'backend', 'server', 'api']) {
                        const candidatePath = path.join(passedAbsolutePath, candidate);
                        if (fs.existsSync(candidatePath) && fs.statSync(candidatePath).isDirectory()) {
                            effectiveRoot = candidate;
                            console.log(`Auto-detected monorepo rootDirectory: '${effectiveRoot}'`);
                            break;
                        }
                    }
                }
            }

            const resolvedRepoRoot = path.resolve(passedAbsolutePath);
            const buildContextPath = path.resolve(resolvedRepoRoot, effectiveRoot);

            if (!buildContextPath.startsWith(resolvedRepoRoot + path.sep) && buildContextPath !== resolvedRepoRoot) {
                fs.rmSync(passedAbsolutePath, { recursive: true, force: true });
                return res.status(400).json({
                    error: `Invalid rootDirectory '${rootDirectory}': path escapes repository root.`
                });
            }

            if (!fs.existsSync(buildContextPath) || !fs.statSync(buildContextPath).isDirectory()) {
                fs.rmSync(passedAbsolutePath, { recursive: true, force: true });
                return res.status(400).json({
                    error: `Invalid rootDirectory '${rootDirectory}': directory does not exist in repository.`
                });
            }

            const projectPayload = {
                name: name || 'Untitled Project',
                repoUrl,
                envVariables: encryptEnvVars,
                owner: userId,
                subdomain: subdomain.toLowerCase().trim(),
                rootDirectory: effectiveRoot,
                status: 'Queue'
            };

            const project = await Project.create(projectPayload);
            req.projectInfo = project;

            // Check for custom Dockerfile inside the target rootDirectory (e.g., BackEnd/Dockerfile)
            const customDockerfilePath = findCustomDockerfile(buildContextPath);
            req.dockerfilePath = customDockerfilePath;

            if (customDockerfilePath) {
                console.log(`Custom Dockerfile detected at: ${customDockerfilePath}`);
            } else {
                console.log(`No Dockerfile found in '${effectiveRoot}' — queued for zero-config Railpack build.`);
            }
        }

        next();
    } catch (error) {
        console.error(`Error in cloneRepo:`, error);
        if (!res.headersSent) {
            return res.status(500).json({
                error: error.message || 'Error cloning the repository.'
            });
        }
    }
}