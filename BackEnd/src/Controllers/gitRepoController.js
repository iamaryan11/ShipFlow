import simpleGit from 'simple-git';
import path from 'path';
import fs from 'fs';
import {fileURLToPath} from 'url';
import {io} from '../index.js'
import tar from 'tar-fs'; // need to bundle the files, rather then passing them as object to the docker(for mac only)

const git=simpleGit();
const __filename=fileURLToPath(import.meta.url);
const __dirname=path.dirname(__filename);


// will be inside a function afterwards (right now its just basiz setup)
const userRepoUrl=`https://github.com/iamaryan11/setup`; // will make this dynamic afterwards

const folderName=`check-this`; // will also make this dynamic

const absolutePath=path.join(__dirname,`../../temp`,folderName) // absolute path and not relative cause I think that's what docker wants from me

// dockerfilePath --> will write this in dockerController
// io.on('connection')
async function cloneRepo(){
    // we will clone the repo first:
    try{
        if(!fs.existsSync(absolutePath)){
            // we have checked first so that folder exists krta hai, to app crash na krde
            // socket.emit('logss','cloning your repository')
            io.emit('cloning your repo')
            await git.clone(userRepoUrl,absolutePath);
            console.log('clone successfull') // we will emit this using socket.io later on

        }
    }catch(error){
        console.log(`Error cloning the repo, the link might be broken or the repo is private ${error}`)
        return;
        // we will send the logs from here to using socket.io
    }
}
await cloneRepo();