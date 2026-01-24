// import Docker from 'dockerode';
// import path from 'path';
// import fs from 'fs';
// import tar from 'tar-fs';
// import os from 'os';
// // import {__filename,__dirname,absolutePath} from './gitRepoController.js'; 
// // import {absolutePath,dockerfilePath,folderName} from '../configs/sharedVarsController.js';
// import {nodeDefaultdockerfile} from '../docker/templates/node.dockerfile.js';

// // console.log({absolutePath})
// // const newabsolutePath=await absolutePath;
// // console.log(newabsolutePath)

// const macSocket = `${os.homedir()}/.docker/run/docker.sock`;
// const defaultSocket = '/var/run/docker.sock';
// const selectedSocket = fs.existsSync(macSocket) ? macSocket : defaultSocket;
// const docker=new Docker({socketPath:selectedSocket});
// // const dockerfilePath=path.join(absolutePath,'Dockerfile');

// //clone repo k bdd ye function chlega 
// export async function runDockerode(absolutePath, dockerfilePath, folderName) {
//     // socket.io se emit krwana hai yhn ki dockerode is....you know aryan

//     // ek script se detect kro backend node me hai ya python (so that we can use default dockerfile accordingly if user doesnot have one) we will be doing this afterwards 

//     // yhn se hum shuru krenge college mein docker desktop use krne se phle check krlena college wifi issue na de(this is going to be the biggest trouble while building this project aryna), mongodb me to dega hi wo aryan for sure...
//     try{
//         // if(fs.existsSync check for default docker file)
//         fs.writeFileSync(dockerfilePath,nodeDefaultdockerfile);
//         console.log('Generated default dockerfile')
//     }catch(err){
//         console.log('Failed to run dockerode, initial stage error ',err);
//     }

//     const pack=tar.pack(absolutePath);
//     try{
//         docker.buildImage(pack,{t:`${folderName}-image`},
//             function(err,stream){
//                 if(err){
//                     console.error('Error occured while building the docker Image ',err);
//                     return;
//                 }
//                 if(!stream){
//                     console.error('Stream is giving a null value ',err)
//                 }
//                 console.log('docker started building the image');

//                 // we use followProgress for live build logs (we will send them to the frontend using socket.io)
//                 docker.modem.followProgress(stream,onFinished,onProgress);
//                 function onFinished(err,ouput){
//                     if(err){
//                         console.error('Build error occured ',err);
//                     }else{
//                         console.log('Succesfully build the image for your git repo...');
//                         // to cleanup the cloned..
//                         fs.rmSync(absolutePath,{recursive:true})
//                     }
//                 }
//                 function onProgress(event){
//                     if(event.stream){
//                         // this is impp as this gives the stream ouput likes what is going on in the dockerode right now like npm install etc etc..
//                         process.stdout.write(event.stream);
//                     }
//                 }
//                 //container bhi bnana pdega
//                 docker.createContainer({
//                     // Image:`check-this:latest`,
//                     Image:`${folderName.toLowerCase()}-image`,
//                     name:`container-${Date.now()}`,
//                     ExposedPorts:{'3000/tcp':{}},
//                     HostConfig:{
//                         PortBindings:{
//                             '3000/tcp':[{HostPort:'1111'}] // may need to change this to 1111(your port number)
//                         }
//                     }
//                 },function(err,container){
//                     if(err){
//                         console.error('Error occured while creating the container ',err)
//                         return;
//                     }
//                     container.start(function(err,data){
//                         if(err){
//                             console.error('Error occured while starting the container ',err)
//                         }
//                         console.log('Container is running at http://localhost:1111')
//                     })
//                 })
//             }
//         )
//     }catch(err){
//         console.log('Error occured while building the image: ', err)
//     }
// }

// await runDockerode()
import Docker from 'dockerode';
import getPort from 'get-port';
import path from 'path';
import fs from 'fs';
import tar from 'tar-fs';
import os from 'os';
import { nodeDefaultdockerfile } from '../docker/templates/node.dockerfile.js';

const macSocket = `${os.homedir()}/.docker/run/docker.sock`;
const defaultSocket = '/var/run/docker.sock';
const selectedSocket = fs.existsSync(macSocket) ? macSocket : defaultSocket;
const docker = new Docker({ socketPath: selectedSocket });

export async function runDockerode(absolutePath, dockerfilePath, folderName) {
    // Docker images MUST be lowercase
    const imageName = `${folderName.toLowerCase()}-image`;

    try {
        fs.writeFileSync(dockerfilePath, nodeDefaultdockerfile);
        console.log('Generated default dockerfile');
    } catch (err) {
        console.log('Failed to write Dockerfile', err);
        return; // Stop if we can't write the file
    }

    const pack = tar.pack(absolutePath);

    try {
        docker.buildImage(pack, { t: imageName }, function (err, stream) {
            if (err || !stream) {
                console.error('Error occurred while building the docker Image ', err);
                return;
            }

            console.log('Docker started building the image...');

            docker.modem.followProgress(stream, onFinished, onProgress);

            function onProgress(event) {
                if (event.stream) {
                    process.stdout.write(event.stream);
                }
            }

            async function onFinished(err, output) {
                if (err) {
                    console.error('Build error occurred ', err);
                    return;
                }
                
                console.log('Successfully built the image. Now creating container...');

                // --- CHANGE: CREATE CONTAINER INSIDE onFinished ---
                const assignedPort = await getPort({ port: [1111, 1112, 1113, 8080] });
                console.log(`Assigned free port: ${assignedPort}`);
                docker.createContainer({
                    Image: imageName,
                    name: `container-${folderName.toLowerCase()}-${Date.now()}`,
                    ExposedPorts: { '3000/tcp': {} },
                    HostConfig: {
                        PortBindings: {
                            '3000/tcp': [{ HostPort: assignedPort.toString() }]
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
                            fs.rmSync(absolutePath, { recursive: true });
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