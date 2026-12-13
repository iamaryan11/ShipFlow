import { spawn } from 'child_process';
import crypto from 'crypto';
import fs from 'fs/promises';
import path from 'path';

function runCommand(command, args, options = {}) {
    return new Promise((resolve, reject) => {
        const child = spawn(command, args, {
            ...options,
            env: { ...process.env, ...options.env }
        });

        let stdout = '';
        let stderr = '';

        child.stdout.on('data', (chunk) => {
            const text = chunk.toString();
            stdout += text;
            if (options.onLog) options.onLog(text);
        });

        child.stderr.on('data', (chunk) => {
            const text = chunk.toString();
            stderr += text;
            if (options.onLog) options.onLog(text);
        });

        child.on('error', (err) => reject(err));
        child.on('close', (code) => {
            if (code === 0) {
                resolve({ stdout, stderr });
            } else {
                reject(new Error(`${command} exited with code ${code}:\n${stderr || stdout}`));
            }
        });
    });
}

/**
 * Builds an OCI Docker image from a repository without a Dockerfile using Railpack + Buildx.
 *
 * @param {Object} params
 * @param {string} params.repoDir - Absolute path to the cloned repository
 * @param {string} params.imageTag - Target Docker image tag (e.g., "shipflow-img-123")
 * @param {Record<string, string>} [params.envVars] - Optional build/runtime env vars
 * @param {string} [params.cacheKey] - Optional cache prefix (e.g., projectId)
 * @param {string} [params.startCommand] - Optional custom start command passed to `railpack prepare --start-cmd`
 * @param {(line: string) => void} [params.onLog] - Optional log callback
 */
export async function buildWithRailpack({
    repoDir,
    imageTag,
    envVars = {},
    cacheKey = '',
    startCommand = '',
    onLog = (line) => process.stdout.write(line)
}) {
    const workDir = path.join(repoDir, '.shipflow-build');
    await fs.mkdir(workDir, { recursive: true });

    const planPath = path.join(workDir, 'railpack-plan.json');
    const infoPath = path.join(workDir, 'railpack-info.json');

    try {
        // 1. Prepare build plan and inspect project metadata
        const prepareArgs = [
            'prepare',
            repoDir,
            '--plan-out', planPath,
            '--info-out', infoPath
        ];

        if (startCommand) {
            prepareArgs.push('--start-cmd', startCommand);
        }

        const envEntries = Object.entries(envVars);
        for (const [key, val] of envEntries) {
            prepareArgs.push('--env', `${key}=${val}`);
        }

        onLog(`[Railpack] Analyzing repository and generating build plan...\n`);
        await runCommand('railpack', prepareArgs, { onLog });

        const infoRaw = await fs.readFile(infoPath, 'utf-8').catch(() => '{}');
        const buildInfo = JSON.parse(infoRaw);

        // 2. Build image via Docker Buildx using Railpack's BuildKit frontend
        const buildxArgs = [
            'buildx', 'build',
            '--build-arg', 'BUILDKIT_SYNTAX=ghcr.io/railwayapp/railpack-frontend',
            '-f', planPath,
            '-t', imageTag,
            '--load'
        ];

        if (cacheKey) {
            buildxArgs.push('--build-arg', `cache-key=${cacheKey}`);
        }

        // Pass env vars as BuildKit secrets + secrets-hash for proper layer invalidation
        const childEnv = {};
        if (envEntries.length > 0) {
            const secretLines = envEntries
                .sort(([a], [b]) => a.localeCompare(b))
                .map(([k, v]) => `${k}=${v}`)
                .join('\n');

            const secretsHash = crypto.createHash('sha256').update(secretLines).digest('hex');
            buildxArgs.push('--build-arg', `secrets-hash=${secretsHash}`);

            for (const [key, val] of envEntries) {
                childEnv[key] = String(val);
                buildxArgs.push('--secret', `id=${key},env=${key}`);
            }
        }

        buildxArgs.push(repoDir);

        onLog(`[Railpack] Building OCI image '${imageTag}' via BuildKit...\n`);
        await runCommand('docker', buildxArgs, { env: childEnv, onLog });

        return {
            imageTag,
            buildInfo
        };
    } finally {
        // Clean up temporary plan files so they don't pollute the workspace
        await fs.rm(workDir, { recursive: true, force: true }).catch(() => {});
    }
}