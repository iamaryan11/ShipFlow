import Docker from 'dockerode';
import getPort,{portNumbers} from 'get-port';
import path from 'path';
import fs from 'fs';
import tar from 'tar-fs';
import os from 'os';
// import {nodeDefaultdockerfile} from '../docker/templates/node.dockerfile.js';
import { decrypt_env } from '../helpers/encryp-decrpy.js';
import { Project } from '../models/project.js';

const macSocket=`${os.homedir()}/.docker/run/docker.sock`;
const defaultSocket='/var/run/docker.sock';
const selectedSocket=fs.existsSync(macSocket)?macSocket:defaultSocket;
const docker=new Docker({socketPath:selectedSocket});

export async function runDockerode(absolutePath, dockerfilePath, folderName, projectInfo) {
    // const projectId=req.projectInfo._id;
    // console.log('project from dockercontroller is ',projectId);
    // console.log('thik hai this is from dockercontroller ',projectInfo)
    // console.log('here is the check for projectid from docker controller ',projectInfo._id)
    console.log('absolute path from dockerodeController ', absolutePath);
    console.log('dockerFilepath from dockerodeController ', dockerfilePath);

    console.log('ye hai project info ', projectInfo);
    const projectId = projectInfo._id;
    const project = await Project.findById(projectId);
    const imageName = `${folderName.toLowerCase()}-${projectId}-image`;

    // commenting the portion for generating the nodedefault docker as now we handling it from utils folder
    // try {
    //     // fs.writeFileSync(dockerfilePath,nodeDefaultdockerfile);
    //     console.log('Generated default dockerfile');
    // } catch(err){
    //     console.log('Failed to write Dockerfile',err);
    //     return; 
    // }

    // docker file wgera chlne k bdd hi tar.pack krna hai:
    const pack = tar.pack(absolutePath);

    try {
        console.log('Docker started building the image...');

        // Wrap the old callback build method into a clean, modern Promise
        const buildStream = await docker.buildImage(pack, { t: imageName });

        await new Promise((resolve, reject) => {
            docker.modem.followProgress(
                buildStream,
                (err, output) => {
                    if (err) return reject(err);
                    
                    // Inspect output to catch structural errors inside the Dockerfile stream
                    const hasError = output && output.some(log => log.error || log.errorDetail);
                    if (hasError) {
                        const errorLog = output.find(log => log.error);
                        return reject(new Error(errorLog ? errorLog.error : "Dockerfile build compilation crashed."));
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

        console.log('Successfully built the image. Now creating container...');

        // generate 4 digit dynamic ports, can we do it using get-port..?
        // yhn pr makeportrange se generate krke DB me save krna hai and .createContainer kr andr port bindings bhi check krni hai
        // const assignedPort = await getPort({ port: [1111, 1112, 1113, 8080] });
        // console.log(`Assigned free port: ${assignedPort}`);

        const assignedPort = await getPort({
            port: portNumbers(1024, 9999)
        });
        console.log(`Generated free host port from get port PortNumbers: ${assignedPort}`);

        await Project.findByIdAndUpdate(projectId, {
            port: assignedPort,
            status: `Deploying`
        });
        console.log(`Port mapping sucesfully saved to the database`);

        console.log(`Crearing container linked to host port: ${assignedPort}`);

        // Handle decrypted environment variables
        const environmentVariables = project.envVariables.map(e => {
            try {
                return `${e.key}=${decrypt_env(e.value)}`;
            } catch (err) {
                console.error(`decryption rrror on [${e.key}]:`, err.message);
                return `${e.key}=ERROR_UNABLE_TO_DECRYPT`;
            }
        });

        // Await the creation of the container directly
        const container = await docker.createContainer({
            Image: imageName,
            name: `container-${folderName.toLowerCase()}-${projectId}-${Date.now()}`,
            // here we have to enter the envs bhaii chlo krte as soon as i will get time
            Env: environmentVariables,
            // ExposedPorts:{ '1112/tcp':{} },
            ExposedPorts: { '8000/tcp': {} },
            HostConfig: {
                PortBindings: {
                    '8000/tcp': [{ HostPort: assignedPort.toString() }]
                }
            }
        });

        // Await container boot sequence
        await container.start();
        
        // console.log('Container is running at http://localhost:1111');
        console.log(`container running at: URL: http://localhost:${assignedPort}`);

        // Cleanup after container is confirmed running
        if (fs.existsSync(absolutePath)) {
            fs.rmSync(absolutePath, { recursive: true });
            console.log('Cleaned up temp files.');
        }

        // check if this is the correct place to put this to write this snippet:
        // YES! Placing it here guarantees it only runs after container.start() resolves successfully.
        const updatedProject = await Project.findByIdAndUpdate(
            projectId, 
            { 
                containerId: container.id, // Safely captured from the newly created container instance!
                status: 'Ready' 
            },
            // { new: true }
            {returnDocument:'after'}
        );
        console.log(`Deployement succesfull, logged from dockerController`, updatedProject);

    } catch (err) {
        // console.log('Error occurred during build process: ', err);
        await Project.findByIdAndUpdate(projectId, { status: 'Failed' });
        console.log(`Critical pipeline failure occured`, err);
    }
}

// Moved the Logic: The block starting with docker.createContainer was moved inside the onFinished function.

// Lowercase Tags: Docker does not allow uppercase characters in image tags. If your Postman request sends "folderName": "MyProject", the build would fail. I added .toLowerCase() to handle this.

// Cleanup Timing: I moved the fs.rmSync inside the successful container start callback. If you delete the folder while the build is still running, the build will fail because it loses its source files.

// Error Handling: Added checks to stop the execution if the build fails, so it doesn't try to start a non-existent container.