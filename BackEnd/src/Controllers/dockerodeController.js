import Docker from 'dockerode';
import getPort,{portNumbers} from 'get-port';
import path from 'path';
import fs from 'fs';
import tar from 'tar-fs';
import os from 'os';
// import {nodeDefaultdockerfile} from '../docker/templates/node.dockerfile.js';
import { decrypt_env } from '../helpers/encryp-decrpy.js';
import { Project } from '../models/project.js';

import { registerProjectRoute } from '../Services/caddyService.js';
import { addDeploymentToQueue } from '../Services/queueService.js';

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

        // work on internal port;

        // Handle decrypted environment variables (commented for handling internal port)

        // const environmentVariables = project.envVariables.map(e => {
        //     try {
        //         return `${e.key}=${decrypt_env(e.value)}`;
        //     } catch (err) {
        //         console.error(`decryption rrror on [${e.key}]:`, err.message);
        //         return `${e.key}=ERROR_UNABLE_TO_DECRYPT`;
        //     }
        // });

        
        let internalContainerPort="8000";
        const environmentVariables=project.envVariables.map(e=>{
            try {
                const decryptedValue=decrypt_env(e.value);

                // If this specific key is 'PORT', capture its decrypted value!
                if(e.key.toUpperCase()==='PORT'){
                    internalContainerPort=decryptedValue.trim();
                }
                // Return exactly what your setup was returning before
                return `${e.key}=${decryptedValue}`;
            }catch(err){
                console.error(`decryption rrror on [${e.key}]:`, err.message);
                return `${e.key}=ERROR_UNABLE_TO_DECRYPT`;
            }
        });

        const dockerPortKey=`${internalContainerPort}/tcp`;
        console.log('Internal targeted port decrypted is ', dockerPortKey)





        // Await the creation of the container directly
        const container = await docker.createContainer({
            Image: imageName,
            name: `container-${folderName.toLowerCase()}-${projectId}-${Date.now()}`,
            // here we have to enter the envs bhaii chlo krte as soon as i will get time
            Env: environmentVariables,
            // ExposedPorts:{ '1112/tcp':{} },
            // ExposedPorts: { '8000/tcp': {} },
            ExposedPorts: {[dockerPortKey]:{}},
            HostConfig: {
                PortBindings: {
                    [dockerPortKey]:[{HostPort:assignedPort.toString() }]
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
                internalPort:internalContainerPort,
                status: 'Reverse Proxy in progress' 
            },
            // { new: true }
            {returnDocument:'after'}
        );
        console.log(`Deployement succesfull, logged from dockerController`, updatedProject);

        // for caddy configuration right now:
        console.log('logg the project document from dockerode controller so that we can know, its fine for caddy intergration ', updatedProject);

        const chosenSubdomain=updatedProject.subdomain;
    
        // do we really need to make another DB call or can we use assingedPort direclty please check aryan
        const portFromDb=updatedProject.port; 

        await registerProjectRoute(chosenSubdomain,portFromDb);

        const projectLiveon=`${chosenSubdomain}.shipflow.in`;
        console.log('Hello user apka project live hai at: ',projectLiveon)
        updatedProject.liveUrl=projectLiveon;
        updatedProject.status="Ready";
        await updatedProject.save();

        console.log(`Web App deployed successfully, Live url: ${chosenSubdomain}.shipflow.in on port ${portFromDb}`);


    } catch (err) {
        // console.log('Error occurred during build process: ', err);
        await Project.findByIdAndUpdate(projectId, { status: 'Failed' });
        console.log(`Critical pipeline failure occured`, err);
    }
}

