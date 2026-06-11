import path from 'path';
import { fileURLToPath } from 'url';

const __filename=fileURLToPath(import.meta.url);
const __dirname=path.dirname(__filename);
console.log('Directory name is ',__dirname);
const newPath=path.resolve(__dirname,'../../temp')
console.log('new path is ', newPath);

export async function getPaths(req,res,next){

// export const folderName=`check-this`;
// export const absolutePath=path.join(__dirname,`../../temp`,folderName);
// export const dockerfilePath=path.join(absolutePath,'Dockerfile');

// const userRepoUrl=`https://github.com/iamaryan11/setup`;
try{

    // important note: aryan the foldername should be all lower case (ek check lgadena aur convert kr dena)
    const {folderName,userRepoUrl}=req.body;
    console.log(folderName)
    console.log(userRepoUrl)

    // const newPath=path.resolve(__dirname,'../../temp')
    // console.log('new path is ', newPath);
    // req.absolutePath=path.join(__dirname,`../../temp`,folderName);
    // const absolutePath=path.join(__dirname,`../../temp`,folderName);
    // console.log(absolutePath)

    // // req.dockerfilePath=path.join(absolutePath,'Dockerfile')
    // const dockerfilePath=path.join(absolutePath,'Dockerfile')
    // console.log(dockerfilePath)

    //  this is what we do we tie them with request so that next middleware or function can see them
        req.folderName = folderName;
        req.userRepoUrl = userRepoUrl;
        // req.absolutePath = path.join(__dirname, `../../temp`, folderName);
        // req.absolutePath = path.join(__dirname, `../../temp`, folderName);

        // fixed the path error:
        req.absolutePath=path.resolve(__dirname,'../../temp');

        console.log('the absolute path fixed one is ',req.absolutePath);

        
        req.dockerfilePath = path.join(req.absolutePath, 'Dockerfile');
        next()

}catch(err){
    res.send(`Error occured while generating the required paths ${err}`)
    next(err)
}
// created this file to avoid circular dependency issue between the git and docker Controller

}