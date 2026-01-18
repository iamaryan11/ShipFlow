import path from 'path';
import { fileURLToPath } from 'url';

const __filename=fileURLToPath(import.meta.url);
const __dirname=path.dirname(__filename);


export async function getPaths(req,res,next){

// export const folderName=`check-this`;
// export const absolutePath=path.join(__dirname,`../../temp`,folderName);
// export const dockerfilePath=path.join(absolutePath,'Dockerfile');

// const userRepoUrl=`https://github.com/iamaryan11/setup`;
try{
    const {folderName,userRepoUrl}=req.body;
    console.log(folderName)
    console.log(userRepoUrl)

    req.absolutePath=path.join(__dirname,`../../temp`,folderName);
    req.dockerfilePath=path.join(absolutePath,'Dockerfile')
    next();

}catch(err){
    res.send(`Error occured while generating the required paths ${err}`)
    next(err)
}
// created this file to avoid circular dependency issue between the git and docker Controller

}