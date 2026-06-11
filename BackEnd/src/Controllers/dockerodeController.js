import Docker from 'dockerode';
import getPort from 'get-port';
import path from 'path';
import fs from 'fs';
import tar from 'tar-fs';
import os from 'os';
import {nodeDefaultdockerfile} from '../docker/templates/node.dockerfile.js';
import { decrypt_env } from '../helpers/encryp-decrpy.js';
import { Project } from '../models/project.js';

const macSocket=`${os.homedir()}/.docker/run/docker.sock`;
const defaultSocket='/var/run/docker.sock';
const selectedSocket=fs.existsSync(macSocket)?macSocket:defaultSocket;
const docker=new Docker({socketPath:selectedSocket});

export async function runDockerode(absolutePath,dockerfilePath,folderName,projectInfo) {
    // const projectId=req.projectInfo._id;
    // console.log('project from dockercontroller is ',projectId);
    // console.log('thik hai this is from dockercontroller ',projectInfo)
    // console.log('here is the check for projectid from docker controller ',projectInfo._id)
    console.log('absolute path from dockerodeController ',absolutePath);
    console.log('dockerFilepath from dockerodeController ',dockerfilePath)


    console.log('ye hai project info ',projectInfo);
    const projectId=projectInfo._id;
    const project=await Project.findById(projectId);
    const imageName=`${folderName.toLowerCase()}-${projectId}-image`;
    try {
        fs.writeFileSync(dockerfilePath,nodeDefaultdockerfile);
        console.log('Generated default dockerfile');
    } catch(err){
        console.log('Failed to write Dockerfile',err);
        return; 
    }

// script to detect the error point:


















    const pack=tar.pack(absolutePath);

    try {
        docker.buildImage(pack,{t:imageName},function (err,stream){
            if (err||!stream){
                console.error('Error occurred while building the docker Image ', err);
                return;
            }
            console.log('Docker started building the image...');
            docker.modem.followProgress(stream,onFinished,onProgress);
            function onProgress(event){
                if (event.stream){
                    process.stdout.write(event.stream);
                }
            }

            async function onFinished(err,output) {
                if(err){
                    console.error('Build error occurred ', err);
                    return;
                }   
                console.log('Successfully built the image. Now creating container...');

                // generate 4 digit dynamic ports, can we do it using get-port..?
                const assignedPort = await getPort({ port: [1111, 1112, 1113, 8080] });
                console.log(`Assigned free port: ${assignedPort}`);



                docker.createContainer({
                    Image: imageName,
                    name: `container-${folderName.toLowerCase()}-${projectId}-${Date.now()}`,
                    // here we have to enter the envs bhaii chlo krte as soon as i will get time
                    Env: project.envVariables.map(e => {
                          try {
                                return `${e.key}=${decrypt_env(e.value)}`;
                        } catch (err) {
                                 console.error(`decryption rrror on [${e.key}]:`, err.message);
                                 return `${e.key}=ERROR_UNABLE_TO_DECRYPT`;
                                  }
    }),
                    ExposedPorts:{ '1112/tcp':{} },
                    HostConfig: {
                        PortBindings: {
                            '1112/tcp': [{ HostPort: assignedPort.toString() }]
                        }
                    }
                }, function (err, container) {
                    if (err) {
                        console.error('Error occurred while creating the container ', err);
                        return;
                    }
                    
                    container.start(function (err, data) {
                        if (err) {
                            console.error('Error occurred while starting the container ', err);
                            return;
                        }
                        // console.log('Container is running at http://localhost:1111');
                        console.log(`container running at: URL: http://localhost:${assignedPort}`);
                        // Cleanup after container is confirmed running
                        if (fs.existsSync(absolutePath)) {
                            fs.rmSync(absolutePath,{recursive: true });
                            console.log('Cleaned up temp files.');
                        }
                    });
                });
            }
        });
    } catch (err) {
        console.log('Error occurred during build process: ', err);
    }
}

// Moved the Logic: The block starting with docker.createContainer was moved inside the onFinished function.

// Lowercase Tags: Docker does not allow uppercase characters in image tags. If your Postman request sends "folderName": "MyProject", the build would fail. I added .toLowerCase() to handle this.

// Cleanup Timing: I moved the fs.rmSync inside the successful container start callback. If you delete the folder while the build is still running, the build will fail because it loses its source files.

// Error Handling: Added checks to stop the execution if the build fails, so it doesn't try to start a non-existent container.