// npm i express
// npm i socket.io

// --> i learned that also need to import the dotenv and config if i want to use them seperately in some files like RedisDB etc


// -->  "scripts": {

//     "dev":"nodemon src/index.js",
//     "start":"node src/index.js"
//   },

// import simpleGit from 'simple-git';
// import Docker from 'dockerode';
// import path from 'path';
// import fs from 'fs';
// import { fileURLToPath } from 'url';
// import tar from 'tar-fs'; // You need this to bundle the files

// const git = simpleGit();
// const docker = new Docker();

// const __filename = fileURLToPath(import.meta.url);
// const __dirname = path.dirname(__filename);

// let userRepoUrl = `https://github.com/iamaryan11/setup`; // we will get this from git-Service.js
// let folderName = `check-two`; // get this from git-Service.js
// let absolutePath = path.join(__dirname, 'temp', folderName); // get this from git-Service.js --> will be like : BackEnd/temp/folderName(for now:check-two)
// const dockerfilePath = path.join(absolutePath, 'Dockerfile');

// async function init() {
//     // 1. Clone the repo
//     try {
//         if (!fs.existsSync(absolutePath)) // check krlo wo phle se to exist nhi krti
//             {
//             await git.clone(userRepoUrl, absolutePath);
//             console.log('Clone successful');
//         }
//     } catch (error) {
//         console.log('The link is broken or the repo is private ', error);
//         return;
//     }

//     //. yhn se shuru hota hai docker-Service.js
//     // 2. Write the default Dockerfile
//     const defaultDockerfile = `
// FROM node:20-slim
// WORKDIR /app
// COPY package*.json ./
// RUN npm install
// COPY . .
// EXPOSE 3000
// CMD ["node", "index.js"]
// `;

//     try {
//         fs.writeFileSync(dockerfilePath, defaultDockerfile);
//         console.log("Generated default Dockerfile.");
//     } catch (err) {
//         console.error("Failed to create Dockerfile", err);
//     }

//     // 3. Create a Tar Stream of the folder (Crucial for Mac M4)
//     // This bundles all files (including the new Dockerfile) into one stream
//     const pack = tar.pack(absolutePath);

//     // 4. Build the Image using the Stream
//     try {
//         // NOTE: We pass 'pack' directly, NOT an object with context/src
//         docker.buildImage(pack, { t: `${folderName}-image` }, function (err, stream) {
//             if (err) {
//                 console.error('Error during build call:', err);
//                 return;
//             }
 
//             if (!stream) {
//                 console.error('Stream is null. Check if Docker Desktop is running.');
//                 return;
//             }

//             console.log('Docker started building the image...');

//             // Use followProgress to actually see the build logs in your console
//             docker.modem.followProgress(stream, onFinished, onProgress);

//             function onFinished(err, output) {
//                 if (err) console.error('Build Error:', err);
//                 else console.log('Successfully built image!');
//             }

//             function onProgress(event) {
//                 if (event.stream) {
//                     process.stdout.write(event.stream); // This prints the "npm install" logs etc.
//                 }
//             }

//             // this is imp added this to create a container after docker builds the image
//             // 1. Define container options
//     docker.createContainer({
//         Image: 'check-two-image:latest',
//         name: `container-${Date.now()}`, // Give it a unique name
//         ExposedPorts: { '3000/tcp': {} }, // Match the EXPOSE in your Dockerfile
//         HostConfig: {
//             PortBindings: { '3000/tcp': [{ HostPort: '8080' }] } // Map Mac port 8080 -> Container 3000
//         }
//     }, function (err, container) {
//         if (err) return console.error("Container creation failed:", err);

//         // 2. Start the container
//         container.start(function (err, data) {
//             if (err) return console.error("Container start failed:", err);
//             console.log("Container is running! Visit http://localhost:8080");
//         });
//     });


//         });
//     } catch (error) {
//         console.log('Error occurred while building the image:', error);
//     }
// }

// init();


// // createContainer me image name aise pass krenge: `${folderName}-image`
